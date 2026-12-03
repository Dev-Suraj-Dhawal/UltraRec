import { detectRecorderConfig, type DevicePreset, type FitMode, type FrameStyle } from './recorder';

export interface FastResizeOptions {
  blob: Blob;
  preset: DevicePreset;
  fitMode: FitMode;
  frameStyle?: FrameStyle;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

/**
 * GPU-accelerated video resizer using offscreen <canvas> + hardware MediaRecorder.
 * Supports Studio Frame (rounded corners + padded backdrop) and Blur/Crop/Pad modes.
 */
export async function fastResizeVideo({
  blob,
  preset,
  fitMode,
  frameStyle = 'none',
  onProgress,
  signal,
}: FastResizeOptions): Promise<{ blob: Blob; format: 'mp4' | 'webm' }> {
  const srcUrl = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.src = srcUrl;
  video.playsInline = true;
  video.preload = 'auto';

  let audioCtx: AudioContext | null = null;
  let animId = 0;

  const cleanup = () => {
    if (animId) cancelAnimationFrame(animId);
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(srcUrl);
    audioCtx?.close().catch(() => {});
  };

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Failed to load source video for resizing.'));
    });

    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    const srcW = video.videoWidth || 1920;
    const srcH = video.videoHeight || 1080;
    const dstW = preset.width;
    const dstH = preset.height;

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    // Precompute contain & cover rectangles
    const padRatio = frameStyle === 'studio' ? 0.86 : 1;
    const containScale = Math.min((dstW * padRatio) / srcW, (dstH * padRatio) / srcH);
    const containW = Math.round(srcW * containScale);
    const containH = Math.round(srcH * containScale);
    const containX = Math.round((dstW - containW) / 2);
    const containY = Math.round((dstH - containH) / 2);

    const coverScale = Math.max(dstW / srcW, dstH / srcH);
    const coverW = Math.round(srcW * coverScale);
    const coverH = Math.round(srcH * coverScale);
    const coverX = Math.round((dstW - coverW) / 2);
    const coverY = Math.round((dstH - coverH) / 2);

    const drawRoundedVideo = (x: number, y: number, w: number, h: number, radius: number) => {
      if (radius <= 0) {
        ctx.drawImage(video, x, y, w, h);
        return;
      }
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.clip();
      ctx.drawImage(video, x, y, w, h);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.lineWidth = Math.max(2, Math.round(Math.min(w, h) * 0.004));
      ctx.strokeStyle = 'rgba(255, 122, 61, 0.45)';
      ctx.stroke();
      ctx.restore();
    };

    const drawFrame = () => {
      const cornerRadius = frameStyle === 'studio' ? Math.round(Math.min(containW, containH) * 0.035) : 0;

      if (fitMode === 'blur') {
        // GPU-accelerated blurred background + crisp centered foreground
        ctx.save();
        ctx.filter = 'blur(26px) brightness(0.65)';
        ctx.drawImage(video, coverX - 24, coverY - 24, coverW + 48, coverH + 48);
        ctx.restore();
        drawRoundedVideo(containX, containY, containW, containH, cornerRadius);
      } else if (fitMode === 'cover' && frameStyle === 'none') {
        ctx.drawImage(video, coverX, coverY, coverW, coverH);
      } else {
        const bgGrad = ctx.createLinearGradient(0, 0, dstW, dstH);
        bgGrad.addColorStop(0, '#141210');
        bgGrad.addColorStop(1, '#241B15');
        ctx.fillStyle = frameStyle === 'studio' ? bgGrad : '#0C0B0A';
        ctx.fillRect(0, 0, dstW, dstH);
        drawRoundedVideo(containX, containY, containW, containH, cornerRadius);
      }
    };

    // Route video audio silently through AudioContext so original audio stays synced
    audioCtx = new AudioContext();
    const sourceNode = audioCtx.createMediaElementSource(video);
    const destNode = audioCtx.createMediaStreamDestination();
    sourceNode.connect(destNode);

    const canvasStream = canvas.captureStream(30);
    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...destNode.stream.getAudioTracks(),
    ]);

    // Prefer native hardware MP4; fall back to WebM if browser doesn't support native MP4
    const nativeMp4 = detectRecorderConfig('mp4');
    const useNativeMp4 = nativeMp4.mode === 'native-mp4';
    const targetConfig = useNativeMp4 ? nativeMp4 : detectRecorderConfig('webm');
    const outputFormat: 'mp4' | 'webm' = useNativeMp4 ? 'mp4' : 'webm';

    const recorder = new MediaRecorder(combinedStream, {
      mimeType: targetConfig.mimeType,
      videoBitsPerSecond: 6_000_000,
    });

    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const resultPromise = new Promise<{ blob: Blob; format: 'mp4' | 'webm' }>((resolve, reject) => {
      recorder.onstop = () => {
        if (signal?.aborted) {
          reject(new DOMException('Aborted', 'AbortError'));
          return;
        }
        const outBlob = new Blob(chunks, {
          type: outputFormat === 'mp4' ? 'video/mp4' : 'video/webm',
        });
        resolve({ blob: outBlob, format: outputFormat });
      };
      recorder.onerror = () => reject(new Error('Hardware encoder error during resize.'));
    });

    const onAbort = () => {
      if (recorder.state !== 'inactive') recorder.stop();
      video.pause();
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    const renderLoop = () => {
      if (signal?.aborted || video.ended) return;
      drawFrame();
      if (Number.isFinite(video.duration) && video.duration > 0) {
        onProgress?.(Math.min(99, Math.round((video.currentTime / video.duration) * 100)));
      }
      animId = requestAnimationFrame(renderLoop);
    };

    video.onended = () => {
      drawFrame();
      onProgress?.(100);
      if (recorder.state !== 'inactive') recorder.stop();
    };

    // Draw initial frame, start hardware recorder, and play source video
    drawFrame();
    recorder.start(250);
    await video.play();
    animId = requestAnimationFrame(renderLoop);

    return await resultPromise;
  } finally {
    cleanup();
  }
}
