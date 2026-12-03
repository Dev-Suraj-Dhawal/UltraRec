import { detectRecorderConfig, type DevicePreset, type FitMode, type FrameStyle } from './recorder';

export interface CompositeConfig {
  dstW: number;
  dstH: number;
  fitMode: FitMode;
  frameStyle: FrameStyle;
  panX?: number; // -1 (left) to 1 (right)
  panY?: number; // -1 (top) to 1 (bottom)
  zoom?: number; // 1.0 to 2.5
}

export interface FastResizeOptions {
  blob: Blob;
  preset: DevicePreset;
  fitMode: FitMode;
  frameStyle?: FrameStyle;
  panX?: number;
  panY?: number;
  zoom?: number;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

/**
 * Pixel-accurate frame compositor shared by both the instant live preview
 * and the hardware-accelerated MediaRecorder export pipeline.
 */
export function renderCompositeFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement,
  srcW: number,
  srcH: number,
  { dstW, dstH, fitMode, frameStyle, panX = 0, panY = 0, zoom = 1 }: CompositeConfig
): void {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const padRatio = frameStyle === 'studio' ? 0.88 : 1;
  const containScale = Math.min((dstW * padRatio) / srcW, (dstH * padRatio) / srcH);
  const containW = Math.round(srcW * containScale);
  const containH = Math.round(srcH * containScale);
  const containX = Math.round((dstW - containW) / 2);
  const containY = Math.round((dstH - containH) / 2);

  const coverBaseScale = Math.max(dstW / srcW, dstH / srcH);
  const coverScale = coverBaseScale * Math.max(1, zoom);
  const coverW = Math.round(srcW * coverScale);
  const coverH = Math.round(srcH * coverScale);
  const maxOffsetX = Math.max(0, (coverW - dstW) / 2);
  const maxOffsetY = Math.max(0, (coverH - dstH) / 2);
  const coverX = Math.round((dstW - coverW) / 2 - panX * maxOffsetX);
  const coverY = Math.round((dstH - coverH) / 2 - panY * maxOffsetY);

  const drawRoundedForeground = (x: number, y: number, w: number, h: number, radius: number, withShadow: boolean) => {
    if (withShadow) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = Math.round(Math.min(dstW, dstH) * 0.035);
      ctx.shadowOffsetY = Math.round(Math.min(dstW, dstH) * 0.012);
      ctx.fillStyle = '#0C0B0A';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    if (radius > 0) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.clip();
    }
    ctx.drawImage(source, x, y, w, h);
    ctx.restore();

    if (radius > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.lineWidth = Math.max(2, Math.round(Math.min(w, h) * 0.004));
      ctx.strokeStyle = 'rgba(255, 122, 61, 0.45)';
      ctx.stroke();
      ctx.restore();
    }
  };

  const cornerRadius = frameStyle === 'studio' ? Math.round(Math.min(containW, containH) * 0.032) : 0;

  if (fitMode === 'blur') {
    // CapCut-style blurred ambient backdrop + crisp uncropped foreground with elevation
    const bgScale = coverBaseScale * 1.12;
    const bgW = Math.round(srcW * bgScale);
    const bgH = Math.round(srcH * bgScale);
    const bgX = Math.round((dstW - bgW) / 2);
    const bgY = Math.round((dstH - bgH) / 2);

    ctx.save();
    ctx.filter = 'blur(28px) brightness(0.58) saturate(1.15)';
    ctx.drawImage(source, bgX - 24, bgY - 24, bgW + 48, bgH + 48);
    ctx.restore();

    // Subtle dark scrim for text readability
    ctx.fillStyle = 'rgba(12, 11, 10, 0.22)';
    ctx.fillRect(0, 0, dstW, dstH);

    drawRoundedForeground(containX, containY, containW, containH, cornerRadius, true);
  } else if (fitMode === 'cover') {
    if (frameStyle === 'studio') {
      const bgGrad = ctx.createLinearGradient(0, 0, dstW, dstH);
      bgGrad.addColorStop(0, '#141210');
      bgGrad.addColorStop(1, '#241B15');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, dstW, dstH);

      const insetW = Math.round(dstW * 0.9);
      const insetH = Math.round(dstH * 0.9);
      const insetX = Math.round((dstW - insetW) / 2);
      const insetY = Math.round((dstH - insetH) / 2);
      const insetRadius = Math.round(Math.min(insetW, insetH) * 0.032);

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(insetX, insetY, insetW, insetH, insetRadius);
      ctx.clip();
      ctx.drawImage(source, coverX, coverY, coverW, coverH);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(insetX, insetY, insetW, insetH, insetRadius);
      ctx.lineWidth = Math.max(2, Math.round(Math.min(insetW, insetH) * 0.004));
      ctx.strokeStyle = 'rgba(255, 122, 61, 0.45)';
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.drawImage(source, coverX, coverY, coverW, coverH);
    }
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, dstW, dstH);
    bgGrad.addColorStop(0, '#141210');
    bgGrad.addColorStop(1, '#241B15');
    ctx.fillStyle = frameStyle === 'studio' ? bgGrad : '#0C0B0A';
    ctx.fillRect(0, 0, dstW, dstH);
    drawRoundedForeground(containX, containY, containW, containH, cornerRadius, frameStyle === 'studio');
  }
}

/**
 * GPU-accelerated video resizer using offscreen <canvas> + hardware MediaRecorder.
 * Uses requestVideoFrameCallback when available for frame-exact accuracy.
 */
export async function fastResizeVideo({
  blob,
  preset,
  fitMode,
  frameStyle = 'none',
  panX = 0,
  panY = 0,
  zoom = 1,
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
  let rvfcId = 0;

  type VideoWithRVFC = HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: () => void) => number;
    cancelVideoFrameCallback?: (id: number) => void;
  };
  const rvfcVideo = video as VideoWithRVFC;

  const cleanup = () => {
    if (animId) cancelAnimationFrame(animId);
    if (rvfcId && rvfcVideo.cancelVideoFrameCallback) rvfcVideo.cancelVideoFrameCallback(rvfcId);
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

    const drawCurrent = () => {
      renderCompositeFrame(ctx, video, srcW, srcH, {
        dstW,
        dstH,
        fitMode,
        frameStyle,
        panX,
        panY,
        zoom,
      });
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

    const nativeMp4 = detectRecorderConfig('mp4');
    const useNativeMp4 = nativeMp4.mode === 'native-mp4';
    const targetConfig = useNativeMp4 ? nativeMp4 : detectRecorderConfig('webm');
    const outputFormat: 'mp4' | 'webm' = useNativeMp4 ? 'mp4' : 'webm';

    const recorder = new MediaRecorder(combinedStream, {
      mimeType: targetConfig.mimeType,
      videoBitsPerSecond: 8_000_000,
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

    const updateProgress = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        onProgress?.(Math.min(99, Math.round((video.currentTime / video.duration) * 100)));
      }
    };

    const scheduleNextFrame = () => {
      if (signal?.aborted || video.ended) return;
      if (rvfcVideo.requestVideoFrameCallback) {
        rvfcId = rvfcVideo.requestVideoFrameCallback(() => {
          drawCurrent();
          updateProgress();
          scheduleNextFrame();
        });
      } else {
        animId = requestAnimationFrame(() => {
          drawCurrent();
          updateProgress();
          scheduleNextFrame();
        });
      }
    };

    video.onended = () => {
      drawCurrent();
      onProgress?.(100);
      if (recorder.state !== 'inactive') recorder.stop();
    };

    drawCurrent();
    recorder.start(250);
    await video.play();
    scheduleNextFrame();

    return await resultPromise;
  } finally {
    cleanup();
  }
}
