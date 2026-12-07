import { useRef, useState, useCallback, useEffect } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import MediaPlayer from './components/MediaPlayer';
import {
  BrandMark,
  IconCamera,
  IconDownload,
  IconEdit,
  IconMic,
  IconMoon,
  IconPause,
  IconPlay,
  IconRecord,
  IconResize,
  IconSnapshot,
  IconSpeaker,
  IconStop,
  IconSun,
  IconTimer,
  IconTrash,
  IconTrim,
  StudioStageIllustration,
} from './components/Icons';
import { fastResizeVideo, renderCompositeFrame } from './utils/fastResize';
import {
  clearAllRecordingsInDb,
  deleteRecordingFromDb,
  loadSavedRecordings,
  saveRecordingToDb,
  updateRecordingNameInDb,
} from './utils/storage';
import {
  BITRATE_MAP,
  CRF_MAP,
  DEVICE_PRESETS,
  captureVideoFrame,
  copyVideoFrameToClipboard,
  detectRecorderConfig,
  formatBytes,
  formatDuration,
  generateId,
  sanitizeFilename,
  type DevicePreset,
  type ExportFormat,
  type FitMode,
  type FrameStyle,
  type Quality,
  type RecorderMode,
  type Recording,
  type RecordingState,
} from './utils/recorder';
import './index.css';

// ─── FFmpeg singleton ────────────────────────────────────────────────────────
const ffmpeg = new FFmpeg();

export default function App() {
  const [state, setState] = useState<RecordingState>('idle');
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [activeRecId, setActiveRecId] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [countdown, setCountdown] = useState(0);

  // Settings
  const [captureMode, setCaptureMode] = useState<'screen' | 'camera'>('screen');
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [quality, setQuality] = useState<Quality>('medium');
  const [micEnabled, setMicEnabled] = useState(true);
  const [systemAudio, setSystemAudio] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [countdownEnabled, setCountdownEnabled] = useState(true);

  // UI & Editing state
  const [convertProgress, setConvertProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [ffmpegLoaded, setFfmpegLoaded] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  // Quick Trim state
  const [trimOpen, setTrimOpen] = useState(false);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [trimming, setTrimming] = useState(false);

  // Screen Size / Device Converter & Studio Frame state
  const [resizeOpen, setResizeOpen] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('mobile-9-16');
  const [fitMode, setFitMode] = useState<FitMode>('blur');
  const frameStyle: FrameStyle = 'none';
  const [panX, setPanX] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [resizing, setResizing] = useState(false);
  const [resizeProgress, setResizeProgress] = useState(0);
  const [exportingGif, setExportingGif] = useState(false);
  const [frameCopied, setFrameCopied] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Live Mic Mute & VU Level Meter state
  const [micMuted, setMicMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  // Interactive 3D Console Tilt
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  // Refs
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const recordedChunks = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rawStreamsRef = useRef<MediaStream[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const liveStageVideoRef = useRef<HTMLVideoElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const resizePreviewCanvasRef = useRef<HTMLCanvasElement>(null);
  const resizeAbortRef = useRef<AbortController | null>(null);
  const micTrackRef = useRef<MediaStreamTrack | null>(null);
  const vuRafRef = useRef<number | null>(null);

  const elapsedRef = useRef(0);
  const formatRef = useRef<ExportFormat>(format);
  const qualityRef = useRef<Quality>(quality);
  const activeModeRef = useRef<RecorderMode>(detectRecorderConfig(format).mode);

  const detectedConfig = detectRecorderConfig(format);
  const activeRecording = recordings.find(r => r.id === activeRecId) ?? null;
  const selectedPreset = DEVICE_PRESETS.find(p => p.id === selectedPresetId) ?? DEVICE_PRESETS[2];
  const totalLibraryBytes = recordings.reduce((acc, r) => acc + r.size, 0);

  useEffect(() => { formatRef.current = format; }, [format]);
  useEffect(() => { qualityRef.current = quality; }, [quality]);

  // Load persisted recordings from IndexedDB on mount
  useEffect(() => {
    loadSavedRecordings().then((saved) => {
      if (saved.length > 0) {
        setRecordings(saved);
        setActiveRecId(saved[0].id);
      }
    });
  }, []);

  // Only preload FFmpeg when browser needs remuxing/transcoding for MP4
  useEffect(() => {
    if (detectedConfig.mode === 'remux-h264' || detectedConfig.mode === 'transcode-mp4') {
      ffmpeg.load().then(() => setFfmpegLoaded(true)).catch(() => {});
    } else {
      setFfmpegLoaded(true);
    }
  }, [detectedConfig.mode]);

  // Recording duration timer
  useEffect(() => {
    if (state === 'recording') {
      timerRef.current = setInterval(() => {
        setElapsed(e => {
          const next = e + 1;
          elapsedRef.current = next;
          return next;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      if (state === 'idle') {
        setElapsed(0);
        elapsedRef.current = 0;
      }
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [state]);

  // Apply theme to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const cleanupStreams = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (vuRafRef.current) {
      cancelAnimationFrame(vuRafRef.current);
      vuRafRef.current = null;
    }
    micTrackRef.current = null;
    setMicMuted(false);
    setAudioLevel(0);
    streamRef.current?.getTracks().forEach(t => t.stop());
    rawStreamsRef.current.forEach(s => s.getTracks().forEach(t => t.stop()));
    rawStreamsRef.current = [];
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    if (liveVideoRef.current) liveVideoRef.current.srcObject = null;
    if (liveStageVideoRef.current) liveStageVideoRef.current.srcObject = null;
  }, []);

  const stopRecording = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
      cleanupStreams();
      setState('idle');
      return;
    }

    mediaRecorder.current?.stop();
    cleanupStreams();

    const mode = activeModeRef.current;
    if (mode === 'remux-h264' || mode === 'transcode-mp4') {
      setState('converting');
    }
  }, [cleanupStreams]);

  const addSavedRecording = useCallback((blob: Blob, fmt: ExportFormat, duration: number) => {
    const url = URL.createObjectURL(blob);
    const id = generateId();
    const rec: Recording = {
      id,
      url,
      blob,
      name: `Recording ${new Date().toLocaleTimeString()}`,
      duration,
      size: blob.size,
      timestamp: Date.now(),
      format: fmt,
    };
    setRecordings(prev => [rec, ...prev]);
    setActiveRecId(id);
    setTrimOpen(false);
    setState('done');
    void saveRecordingToDb(rec);
  }, []);

  const handleStop = useCallback(async () => {
    const duration = elapsedRef.current;
    const activeFormat = formatRef.current;
    const activeQuality = qualityRef.current;
    const mode = activeModeRef.current;

    // ── Tier 1: Zero-conversion Native MP4 or Native WebM (instant!) ──
    if (mode === 'native-mp4' || mode === 'native-webm') {
      const targetMime = mode === 'native-mp4' ? 'video/mp4' : 'video/webm';
      const blob = new Blob(recordedChunks.current, { type: targetMime });
      addSavedRecording(blob, activeFormat, duration);
      return;
    }

    // ── Tier 2: Fast H.264 Stream-Copy Remuxing OR Ultrafast Transcode ──
    const webmBlob = new Blob(recordedChunks.current, { type: 'video/webm' });
    try {
      if (!ffmpeg.loaded) await ffmpeg.load();

      const onProgress = ({ progress }: { progress: number }) => {
        setConvertProgress(Math.min(100, Math.max(0, Math.round(progress * 100))));
      };
      ffmpeg.on('progress', onProgress);

      const data = new Uint8Array(await webmBlob.arrayBuffer());
      await ffmpeg.writeFile('input.webm', data);

      const ffmpegArgs = mode === 'remux-h264'
        ? ['-i', 'input.webm', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', 'output.mp4']
        : ['-i', 'input.webm', '-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-crf', CRF_MAP[activeQuality], '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', 'output.mp4'];

      await ffmpeg.exec(ffmpegArgs);

      const mp4Data = await ffmpeg.readFile('output.mp4');
      ffmpeg.off('progress', onProgress);

      const mp4Bytes = mp4Data instanceof Uint8Array ? new Uint8Array(mp4Data) : new TextEncoder().encode(mp4Data);
      const mp4Blob = new Blob([mp4Bytes], { type: 'video/mp4' });

      await ffmpeg.deleteFile('input.webm').catch(() => {});
      await ffmpeg.deleteFile('output.mp4').catch(() => {});

      setConvertProgress(0);
      addSavedRecording(mp4Blob, 'mp4', duration);
    } catch {
      setError('MP4 conversion failed. Saved as WebM instead.');
      setConvertProgress(0);
      addSavedRecording(webmBlob, 'webm', duration);
    }
  }, [addSavedRecording]);

  const startRecording = useCallback(async () => {
    setError(null);
    try {
      let primaryStream: MediaStream;
      let camStream: MediaStream | null = null;

      if (captureMode === 'camera') {
        primaryStream = await navigator.mediaDevices.getUserMedia({
          video: { frameRate: 60, width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: 'user' },
          audio: false,
        });
        rawStreamsRef.current = [primaryStream];
      } else {
        primaryStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: 60, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: systemAudio,
        });
        rawStreamsRef.current = [primaryStream];

        // Optional Webcam PiP stream
        if (cameraEnabled) {
          try {
            camStream = await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: 480 }, height: { ideal: 480 }, facingMode: 'user' },
              audio: false,
            });
            rawStreamsRef.current.push(camStream);
          } catch {
            setError('Camera permission denied — recording screen without webcam.');
          }
        }
      }

      // Audio mixing
      const audioStreams: MediaStream[] = [];
      if (captureMode === 'screen' && systemAudio && primaryStream.getAudioTracks().length > 0) {
        audioStreams.push(new MediaStream(primaryStream.getAudioTracks()));
      }
      if (micEnabled) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
          });
          micTrackRef.current = micStream.getAudioTracks()[0] ?? null;
          setMicMuted(false);
          rawStreamsRef.current.push(micStream);
          audioStreams.push(micStream);
        } catch {
          micTrackRef.current = null;
          // Mic permission denied — continue without mic
        }
      } else {
        micTrackRef.current = null;
      }

      // Video track: direct 60fps or Canvas PiP compositor
      let videoTrack: MediaStreamTrack;
      if (camStream) {
        const screenVid = document.createElement('video');
        screenVid.srcObject = primaryStream;
        screenVid.muted = true;
        await screenVid.play();

        const camVid = document.createElement('video');
        camVid.srcObject = camStream;
        camVid.muted = true;
        await camVid.play();

        const settings = primaryStream.getVideoTracks()[0].getSettings();
        const canvas = document.createElement('canvas');
        canvas.width = settings.width || 1920;
        canvas.height = settings.height || 1080;
        const ctx = canvas.getContext('2d')!;

        const drawFrame = () => {
          ctx.drawImage(screenVid, 0, 0, canvas.width, canvas.height);

          // Draw circular webcam PiP in bottom-right corner
          const size = Math.round(Math.min(canvas.width, canvas.height) * 0.2);
          const margin = Math.round(size * 0.16);
          const cx = canvas.width - margin - size / 2;
          const cy = canvas.height - margin - size / 2;
          const radius = size / 2;

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();

          // Center-crop camera to square
          const cw = camVid.videoWidth || 480;
          const ch = camVid.videoHeight || 480;
          const side = Math.min(cw, ch);
          ctx.drawImage(camVid, (cw - side) / 2, (ch - side) / 2, side, side, cx - radius, cy - radius, size, size);
          ctx.restore();

          // Subtle accent border around camera bubble
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.lineWidth = Math.max(3, Math.round(size * 0.025));
          ctx.strokeStyle = '#3B82F6';
          ctx.stroke();

          animFrameRef.current = requestAnimationFrame(drawFrame);
        };
        animFrameRef.current = requestAnimationFrame(drawFrame);

        const canvasStream = canvas.captureStream(30);
        videoTrack = canvasStream.getVideoTracks()[0];
      } else {
        videoTrack = primaryStream.getVideoTracks()[0];
      }

      const tracks: MediaStreamTrack[] = [videoTrack];

      if (audioStreams.length === 1) {
        tracks.push(...audioStreams[0].getAudioTracks());
      } else if (audioStreams.length > 1) {
        const audioCtx = new AudioContext();
        audioCtxRef.current = audioCtx;
        const dest = audioCtx.createMediaStreamDestination();
        audioStreams.forEach(s => audioCtx.createMediaStreamSource(s).connect(dest));
        tracks.push(...dest.stream.getAudioTracks());
      }

      // Start real-time WebAudio VU meter when any audio source is active
      if (audioStreams.length > 0) {
        try {
          const vuCtx = audioCtxRef.current ?? new AudioContext();
          if (!audioCtxRef.current) audioCtxRef.current = vuCtx;
          const analyser = vuCtx.createAnalyser();
          analyser.fftSize = 256;
          audioStreams.forEach(s => vuCtx.createMediaStreamSource(s).connect(analyser));
          const buf = new Uint8Array(analyser.frequencyBinCount);
          const tickVu = () => {
            analyser.getByteFrequencyData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) sum += buf[i];
            const avg = sum / buf.length;
            setAudioLevel(Math.min(100, Math.round((avg / 110) * 100)));
            vuRafRef.current = requestAnimationFrame(tickVu);
          };
          vuRafRef.current = requestAnimationFrame(tickVu);
        } catch {
          // Ignore VU meter errors if audio context is restricted
        }
      }

      const mixedStream = new MediaStream(tracks);
      streamRef.current = mixedStream;

      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = mixedStream;
        liveVideoRef.current.play().catch(() => {});
      }

      const { mode, mimeType } = detectRecorderConfig(format);
      activeModeRef.current = mode;

      mediaRecorder.current = new MediaRecorder(mixedStream, {
        mimeType,
        videoBitsPerSecond: BITRATE_MAP[quality],
      });
      recordedChunks.current = [];

      mediaRecorder.current.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.current.push(e.data);
      };
      mediaRecorder.current.onstop = handleStop;

      primaryStream.getVideoTracks()[0].onended = () => stopRecording();

      const beginCapture = () => {
        mediaRecorder.current?.start(250);
        setState('recording');
      };

      if (countdownEnabled) {
        setCountdown(3);
        setState('countdown');
        let c = 3;
        countdownTimerRef.current = setInterval(() => {
          c -= 1;
          if (c <= 0) {
            if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
            setCountdown(0);
            beginCapture();
          } else {
            setCountdown(c);
          }
        }, 1000);
      } else {
        beginCapture();
      }
    } catch (err) {
      cleanupStreams();
      const msg = err instanceof Error ? err.message : 'Failed to start recording';
      setError(msg.includes('Permission denied') ? 'Screen share permission denied. Please allow screen recording.' : msg);
    }
  }, [captureMode, format, quality, micEnabled, systemAudio, cameraEnabled, countdownEnabled, handleStop, stopRecording, cleanupStreams]);

  const pauseResume = useCallback(() => {
    if (!mediaRecorder.current) return;
    if (state === 'recording') {
      mediaRecorder.current.pause();
      setState('paused');
    } else if (state === 'paused') {
      mediaRecorder.current.resume();
      setState('recording');
    }
  }, [state]);

  const toggleMicMute = useCallback(() => {
    const track = micTrackRef.current;
    if (!track) return;
    track.enabled = !track.enabled;
    setMicMuted(!track.enabled);
  }, []);

  // Global keyboard shortcuts (Alt+R: Start/Stop, Alt+P: Pause/Resume, Alt+M: Mute/Unmute Mic)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        if (state === 'idle' || state === 'done') startRecording();
        else if (state === 'recording' || state === 'paused' || state === 'countdown') stopRecording();
      } else if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (state === 'recording' || state === 'paused') pauseResume();
      } else if (e.altKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        if (state === 'recording' || state === 'paused') toggleMicMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state, startRecording, stopRecording, pauseResume, toggleMicMute]);

  const downloadRecording = (rec: Recording) => {
    const a = document.createElement('a');
    a.href = rec.url;
    a.download = `${sanitizeFilename(rec.name)}.${rec.format}`;
    a.click();
  };

  const deleteRecording = (id: string) => {
    const target = recordings.find(r => r.id === id);
    if (target) URL.revokeObjectURL(target.url);
    setRecordings(prev => prev.filter(r => r.id !== id));
    void deleteRecordingFromDb(id);
    if (activeRecId === id) {
      setActiveRecId(null);
      setTrimOpen(false);
    }
  };

  const clearAllRecordings = () => {
    recordings.forEach(r => URL.revokeObjectURL(r.url));
    setRecordings([]);
    setActiveRecId(null);
    setTrimOpen(false);
    setResizeOpen(false);
    void clearAllRecordingsInDb();
  };

  const commitRename = (id: string) => {
    const trimmed = editingName.trim();
    if (trimmed) {
      setRecordings(prev => prev.map(r => r.id === id ? { ...r, name: trimmed } : r));
      void updateRecordingNameInDb(id, trimmed);
    }
    setEditingId(null);
  };

  const handleImportVideo = async (file: File) => {
    if (!file.type.startsWith('video/')) {
      setError('Please select a valid video file (MP4, WebM, MOV).');
      return;
    }
    setError(null);
    const url = URL.createObjectURL(file);
    let duration = 0;
    try {
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.src = url;
      duration = await new Promise<number>((resolve) => {
        probe.onloadedmetadata = () => resolve(Number.isFinite(probe.duration) ? Math.round(probe.duration) : 0);
        probe.onerror = () => resolve(0);
      });
    } catch {
      duration = 0;
    }

    const id = generateId();
    const fmt: ExportFormat = file.name.toLowerCase().endsWith('.webm') ? 'webm' : 'mp4';
    const rec: Recording = {
      id,
      url,
      blob: file,
      name: file.name.replace(/\.[^.]+$/, '') || 'Imported Video',
      duration,
      size: file.size,
      timestamp: Date.now(),
      format: fmt,
    };
    setRecordings(prev => [rec, ...prev]);
    setActiveRecId(id);
    setTrimOpen(false);
    setResizeOpen(false);
    void saveRecordingToDb(rec);
  };

  const handleTrim = async () => {
    if (!activeRecording || trimEnd <= trimStart) return;
    setTrimming(true);
    setError(null);
    try {
      if (!ffmpeg.loaded) await ffmpeg.load();
      const ext = activeRecording.format;
      const inFile = `trim_in.${ext}`;
      const outFile = `trim_out.${ext}`;

      await ffmpeg.writeFile(inFile, new Uint8Array(await activeRecording.blob.arrayBuffer()));
      await ffmpeg.exec([
        '-ss', trimStart.toFixed(2),
        '-to', trimEnd.toFixed(2),
        '-i', inFile,
        '-c', 'copy',
        outFile,
      ]);

      const outData = await ffmpeg.readFile(outFile);
      const bytes = outData instanceof Uint8Array ? new Uint8Array(outData) : new TextEncoder().encode(outData);
      const trimmedBlob = new Blob([bytes], { type: ext === 'mp4' ? 'video/mp4' : 'video/webm' });

      await ffmpeg.deleteFile(inFile).catch(() => {});
      await ffmpeg.deleteFile(outFile).catch(() => {});

      const url = URL.createObjectURL(trimmedBlob);
      const id = generateId();
      const rec: Recording = {
        id,
        url,
        blob: trimmedBlob,
        name: `${activeRecording.name} (Trimmed)`,
        duration: Math.max(1, Math.round(trimEnd - trimStart)),
        size: trimmedBlob.size,
        timestamp: Date.now(),
        format: ext,
      };
      setRecordings(prev => [rec, ...prev]);
      setActiveRecId(id);
      setTrimOpen(false);
      void saveRecordingToDb(rec);
    } catch {
      setError('Quick trim failed for this clip.');
    } finally {
      setTrimming(false);
    }
  };

  const handleResize = async (preset: DevicePreset) => {
    if (!activeRecording || resizing) return;
    const controller = new AbortController();
    resizeAbortRef.current = controller;
    setResizing(true);
    setResizeProgress(0);
    setError(null);
    try {
      const { blob: resizedBlob, format: outFormat } = await fastResizeVideo({
        blob: activeRecording.blob,
        preset,
        fitMode,
        frameStyle,
        panX,
        zoom,
        onProgress: setResizeProgress,
        signal: controller.signal,
      });

      const url = URL.createObjectURL(resizedBlob);
      const id = generateId();
      const rec: Recording = {
        id,
        url,
        blob: resizedBlob,
        name: `${activeRecording.name} (${preset.ratio})`,
        duration: activeRecording.duration,
        size: resizedBlob.size,
        timestamp: Date.now(),
        format: outFormat,
      };
      setRecordings(prev => [rec, ...prev]);
      setActiveRecId(id);
      setResizeOpen(false);
      void saveRecordingToDb(rec);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError('Screen size conversion failed for this clip.');
      }
    } finally {
      resizeAbortRef.current = null;
      setResizing(false);
      setResizeProgress(0);
    }
  };

  const handleExportGif = async () => {
    if (!activeRecording || exportingGif) return;
    setExportingGif(true);
    setError(null);
    try {
      if (!ffmpeg.loaded) await ffmpeg.load();
      const ext = activeRecording.format;
      const inFile = `gif_in.${ext}`;
      const outFile = 'output.gif';

      await ffmpeg.writeFile(inFile, new Uint8Array(await activeRecording.blob.arrayBuffer()));
      await ffmpeg.exec([
        '-i', inFile,
        '-vf', 'fps=12,scale=720:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer',
        outFile,
      ]);

      const outData = await ffmpeg.readFile(outFile);
      const bytes = outData instanceof Uint8Array ? new Uint8Array(outData) : new TextEncoder().encode(outData);
      const gifBlob = new Blob([bytes], { type: 'image/gif' });

      await ffmpeg.deleteFile(inFile).catch(() => {});
      await ffmpeg.deleteFile(outFile).catch(() => {});

      const gifUrl = URL.createObjectURL(gifBlob);
      const a = document.createElement('a');
      a.href = gifUrl;
      a.download = `${sanitizeFilename(activeRecording.name)}.gif`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(gifUrl), 5000);
    } catch {
      setError('GIF export failed for this clip.');
    } finally {
      setExportingGif(false);
    }
  };

  const isRecordingActive = state === 'recording' || state === 'paused' || state === 'countdown';

  // Render pixel-accurate live preview in Resize Panel whenever framing options change
  useEffect(() => {
    if (!resizeOpen || resizing) return;
    const video = previewVideoRef.current;
    const canvas = resizePreviewCanvasRef.current;
    if (!video || !canvas || !video.videoWidth || !video.videoHeight) return;

    const maxEdge = 280;
    const scale = Math.min(maxEdge / selectedPreset.width, maxEdge / selectedPreset.height);
    canvas.width = Math.max(2, Math.round(selectedPreset.width * scale));
    canvas.height = Math.max(2, Math.round(selectedPreset.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderCompositeFrame(ctx, video, video.videoWidth, video.videoHeight, {
      dstW: canvas.width,
      dstH: canvas.height,
      fitMode,
      frameStyle,
      panX,
      zoom,
    });
  }, [resizeOpen, resizing, selectedPreset, fitMode, frameStyle, panX, zoom, activeRecId, videoDuration]);

  // Attach live MediaStream synchronously as soon as live preview elements mount
  useEffect(() => {
    const stream = streamRef.current;
    if (!isRecordingActive || !stream) return;
    [liveVideoRef.current, liveStageVideoRef.current].forEach(el => {
      if (el && el.srcObject !== stream) {
        el.srcObject = stream;
        el.play().catch(() => {});
      }
    });
  }, [isRecordingActive, state]);

  return (
    <div className="app-shell">
      {/* ── Header ── */}
      <header className="app-header">
        <div className="header-brand">
          <BrandMark className="brand-mark" />
          <span className="brand-name">UltraRec</span>
          <span className="brand-badge">STUDIO</span>
        </div>

        <nav className="header-actions" aria-label="Studio status and shortcuts">
          <div className="trust-pill" title="All recording and processing runs locally in your browser">
            <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 2.5 4 5v4.5c0 4 2.6 7.4 6 8.5 3.4-1.1 6-4.5 6-8.5V5l-6-2.5Z" />
              <path d="m7.5 10 1.8 1.8 3.2-3.6" />
            </svg>
            <span>Local</span>
            <span className="pill-sep" aria-hidden="true" />
            <span className="pill-fps">60fps</span>
          </div>

          <div className="shortcut-cluster" role="group" aria-label="Quick capture shortcuts">
            <button
              type="button"
              className="shortcut-chip"
              onClick={() => {
                if (state === 'idle' || state === 'done') startRecording();
                else if (isRecordingActive) stopRecording();
              }}
              disabled={state === 'converting'}
              title="Start or Stop recording (Alt + R)"
            >
              <kbd>Alt</kbd>
              <kbd>R</kbd>
              <span>{isRecordingActive ? 'Stop' : 'Record'}</span>
            </button>
            <button
              type="button"
              className="shortcut-chip"
              onClick={pauseResume}
              disabled={state !== 'recording' && state !== 'paused'}
              title="Pause or Resume recording (Alt + P)"
            >
              <kbd>Alt</kbd>
              <kbd>P</kbd>
              <span>{state === 'paused' ? 'Resume' : 'Pause'}</span>
            </button>
          </div>

          <button
            className="btn-icon"
            onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle theme"
            title="Toggle theme"
          >
            {theme === 'dark' ? <IconSun width={16} height={16} /> : <IconMoon width={16} height={16} />}
          </button>
        </nav>
      </header>

      <main className="app-main">
        {error && (
          <div className="error-banner" role="alert">
            <span>⚠️ {error}</span>
            <button className="btn-close" onClick={() => setError(null)} aria-label="Dismiss">✕</button>
          </div>
        )}

        <div className="layout-grid">
          {/* ── Left panel: Dynamic 3D Modular Puzzle Console ── */}
          <section
            className="panel panel-controls console-3d-deck"
            aria-label="Recording controls"
            style={{
              transform: `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            }}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
              const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
              setTilt({ rx: Number((-ny * 3.5).toFixed(2)), ry: Number((nx * 3.5).toFixed(2)) });
            }}
            onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
          >
            {/* ── Module 1: Orange Transport Block ── */}
            <div className="mod-block mod-block-orange">
              <div className="recorder-hero">
                <div className="hero-dial-wrap">
                  <div className={`wave-bars ${state === 'recording' ? 'wave-active' : ''}`} aria-hidden="true">
                    <span /><span /><span /><span /><span /><span />
                  </div>

                  <div className={`status-ring ${state === 'recording' ? 'ring-recording' : state === 'paused' ? 'ring-paused' : state === 'converting' ? 'ring-converting' : state === 'countdown' ? 'ring-countdown' : ''}`}>
                    <div className="status-ring-inner">
                      {state === 'countdown' ? (
                        <span className="countdown-display">{countdown}</span>
                      ) : state === 'recording' || state === 'paused' ? (
                        <span className="timer-display">{formatDuration(elapsed)}</span>
                      ) : state === 'converting' ? (
                        <span className="converting-pct">{convertProgress}%</span>
                      ) : (
                        <IconRecord className="idle-svg" width={36} height={36} />
                      )}
                    </div>
                  </div>

                  <div className={`wave-bars ${state === 'recording' ? 'wave-active' : ''}`} aria-hidden="true">
                    <span /><span /><span /><span /><span /><span />
                  </div>
                </div>

                <p className="status-label">
                  {state === 'idle' && 'Ready to capture'}
                  {state === 'countdown' && `Starting in ${countdown}…`}
                  {state === 'recording' && <><span className="dot-live" aria-hidden="true" /> Live Recording</>}
                  {state === 'paused' && 'Recording Paused'}
                  {state === 'converting' && `Exporting ${format.toUpperCase()}…`}
                  {state === 'done' && 'Clip Ready'}
                </p>
              </div>

              <div className="control-row">
                {!isRecordingActive && state !== 'converting' && (
                  <button
                    className="btn btn-primary btn-large"
                    onClick={state === 'done' ? () => { setState('idle'); setActiveRecId(null); } : startRecording}
                  >
                    <IconRecord width={18} height={18} />
                    {state === 'done' ? 'New Recording' : 'Start Recording'}
                  </button>
                )}
                {state === 'countdown' && (
                  <button className="btn btn-danger btn-large" onClick={stopRecording}>
                    Cancel Countdown
                  </button>
                )}
                {(state === 'recording' || state === 'paused') && (
                  <>
                    <button className="btn btn-warning" onClick={pauseResume}>
                      {state === 'paused' ? <><IconPlay width={16} height={16} /> Resume</> : <><IconPause width={16} height={16} /> Pause</>}
                    </button>
                    {micTrackRef.current && (
                      <button
                        type="button"
                        className={`btn ${micMuted ? 'btn-muted-active' : 'btn-secondary'}`}
                        onClick={toggleMicMute}
                        title="Mute or Unmute Microphone (Alt + M)"
                      >
                        <IconMic width={16} height={16} />
                        {micMuted ? 'Muted' : 'Mic On'}
                      </button>
                    )}
                    <button className="btn btn-danger" onClick={stopRecording}>
                      <IconStop width={16} height={16} /> Stop
                    </button>
                  </>
                )}
              </div>

              {isRecordingActive && (micEnabled || systemAudio) && (
                <div className="vu-meter-wrap" aria-label="Live audio input level">
                  <span className="vu-label">{micMuted ? 'MIC MUTED' : 'AUDIO LEVEL'}</span>
                  <div className="vu-track">
                    <div
                      className="vu-fill"
                      style={{ width: `${micMuted && !systemAudio ? 0 : audioLevel}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {!isRecordingActive && state !== 'converting' && (
              <>
                {/* ── Module 2: Green Format & Bitrate Block ── */}
                <div className="mod-block mod-block-green">
                  <div className="setting-group">
                    <span className="setting-label">Output Format</span>
                    <div className="segmented-control" role="radiogroup" aria-label="Export Format">
                      {(['mp4', 'webm'] as const).map(fmt => (
                        <button
                          key={fmt}
                          type="button"
                          role="radio"
                          aria-checked={format === fmt}
                          className={`seg-btn ${format === fmt ? 'active' : ''}`}
                          onClick={() => setFormat(fmt)}
                        >
                          {fmt === 'mp4' ? 'MP4 · H.264' : 'WebM · VP9'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="setting-group">
                    <span className="setting-label">Bitrate Quality</span>
                    <div className="segmented-control" role="radiogroup" aria-label="Quality">
                      {([
                        { id: 'low', label: '2.5M' },
                        { id: 'medium', label: '5M' },
                        { id: 'high', label: '10M' },
                      ] as const).map(q => (
                        <button
                          key={q.id}
                          type="button"
                          role="radio"
                          aria-checked={quality === q.id}
                          className={`seg-btn ${quality === q.id ? 'active' : ''}`}
                          onClick={() => setQuality(q.id)}
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* ── Module 3: Blue Capture Sources Block ── */}
                <div className="mod-block mod-block-blue">
                  <div className="setting-group">
                    <span className="setting-label">Capture Mode</span>
                    <div className="segmented-control" role="radiogroup" aria-label="Capture Mode">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={captureMode === 'screen'}
                        className={`seg-btn ${captureMode === 'screen' ? 'active' : ''}`}
                        onClick={() => setCaptureMode('screen')}
                      >
                        Screen
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={captureMode === 'camera'}
                        className={`seg-btn ${captureMode === 'camera' ? 'active' : ''}`}
                        onClick={() => setCaptureMode('camera')}
                      >
                        Camera Only
                      </button>
                    </div>
                  </div>

                  <div className="setting-group">
                    <span className="setting-label">Capture Sources</span>
                    <div className="source-matrix">
                      <button
                        type="button"
                        className={`source-card source-pz-mic ${micEnabled ? 'active' : ''}`}
                        onClick={() => setMicEnabled(v => !v)}
                        aria-pressed={micEnabled}
                      >
                        <IconMic width={17} height={17} />
                        <span>Microphone</span>
                      </button>
                      {captureMode === 'screen' && (
                        <>
                          <button
                            type="button"
                            className={`source-card source-pz-sys ${systemAudio ? 'active' : ''}`}
                            onClick={() => setSystemAudio(v => !v)}
                            aria-pressed={systemAudio}
                          >
                            <IconSpeaker width={17} height={17} />
                            <span>System Audio</span>
                          </button>
                          <button
                            type="button"
                            className={`source-card source-pz-cam ${cameraEnabled ? 'active' : ''}`}
                            onClick={() => setCameraEnabled(v => !v)}
                            aria-pressed={cameraEnabled}
                          >
                            <IconCamera width={17} height={17} />
                            <span>Camera PiP</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className={`source-card source-pz-timer ${countdownEnabled ? 'active' : ''}`}
                        onClick={() => setCountdownEnabled(v => !v)}
                        aria-pressed={countdownEnabled}
                      >
                        <IconTimer width={17} height={17} />
                        <span>3s Timer</span>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {isRecordingActive && (
              <div className="live-preview-wrap">
                <video
                  ref={liveVideoRef}
                  className="live-preview"
                  autoPlay
                  muted
                  playsInline
                  aria-label="Live recording preview"
                />
                <span className="live-badge">{state === 'countdown' ? 'PREVIEW' : 'LIVE'}</span>
              </div>
            )}

            {/* ── Module 4: Amber Ultra Fast Engine Block ── */}
            <div className="mod-block mod-block-yellow engine-status-bar">
              <span className="engine-status-text">
                {detectedConfig.mode === 'native-mp4' && 'Hardware-accelerated direct MP4 recording'}
                {detectedConfig.mode === 'remux-h264' && (ffmpegLoaded ? 'Fast H.264 stream-copy remuxing ready' : 'Preparing fast MP4 remux engine…')}
                {detectedConfig.mode === 'transcode-mp4' && (ffmpegLoaded ? 'MP4 encoding engine ready' : 'Preparing MP4 engine in background…')}
                {detectedConfig.mode === 'native-webm' && 'Direct VP9 WebM capture (instant save)'}
              </span>
              <span className="engine-pill">
                {detectedConfig.mode === 'native-mp4' || detectedConfig.mode === 'native-webm' ? 'Ultra Fast' : ffmpegLoaded ? 'Ready' : 'Loading'}
              </span>
            </div>
          </section>

          {/* ── Right panel: Live Monitor, Preview, Quick Tools & History ── */}
          <section
            className={`panel panel-preview ${dragActive ? 'panel-drag-active' : ''}`}
            aria-label="Preview and recordings"
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleImportVideo(file);
            }}
          >
            <input
              ref={importInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportVideo(file);
                e.target.value = '';
              }}
            />
            {isRecordingActive ? (
              <div className="preview-section">
                <div className="preview-header">
                  <h2 className="section-title">
                    {state === 'countdown' ? `Standby — Starting in ${countdown}s` : state === 'paused' ? 'Live Monitor — Paused' : 'Live Studio Monitor'}
                  </h2>
                  <span className="live-stage-pill">
                    <span className="dot-live" aria-hidden="true" />
                    {state === 'countdown' ? 'PREVIEW' : formatDuration(elapsed)}
                  </span>
                </div>
                <div className="live-stage-frame">
                  <video
                    ref={liveStageVideoRef}
                    className="live-stage-video"
                    autoPlay
                    muted
                    playsInline
                    aria-label="Live recording stage monitor"
                  />
                </div>
              </div>
            ) : activeRecording ? (
              <div className="preview-section">
                <div className="preview-header">
                  <h2 className="section-title">Preview — {activeRecording.name}</h2>
                  <div className="preview-toolbar">
                    <button
                      className="btn-tool"
                      onClick={() => previewVideoRef.current && captureVideoFrame(previewVideoRef.current, activeRecording.name)}
                      title="Save current video frame as PNG"
                    >
                      <IconSnapshot width={15} height={15} /> Snapshot
                    </button>
                    <button
                      className={`btn-tool ${frameCopied ? 'btn-tool-active' : ''}`}
                      onClick={async () => {
                        if (!previewVideoRef.current) return;
                        const ok = await copyVideoFrameToClipboard(previewVideoRef.current);
                        if (ok) {
                          setFrameCopied(true);
                          setTimeout(() => setFrameCopied(false), 1800);
                        } else {
                          setError('Clipboard image copy is not supported in this browser.');
                        }
                      }}
                      title="Copy current video frame to clipboard (Ctrl+V in Slack/GitHub)"
                    >
                      {frameCopied ? '✓ Copied' : 'Copy Frame'}
                    </button>
                    <button
                      className={`btn-tool ${trimOpen ? 'btn-tool-active' : ''}`}
                      onClick={() => { setTrimOpen(o => !o); setResizeOpen(false); }}
                      title="Trim start/end of video losslessly"
                    >
                      <IconTrim width={15} height={15} /> Trim
                    </button>
                    <button
                      className={`btn-tool ${resizeOpen ? 'btn-tool-active' : ''}`}
                      onClick={() => { setResizeOpen(o => !o); setTrimOpen(false); }}
                      title="Convert screen size & Studio Frame for Mobile, Desktop, or Social"
                    >
                      <IconResize width={15} height={15} /> Resize
                    </button>
                    <button
                      className="btn-tool"
                      onClick={handleExportGif}
                      disabled={exportingGif}
                      title="Export as animated GIF for GitHub, Slack & Notion"
                    >
                      {exportingGif ? 'Exporting GIF…' : 'GIF'}
                    </button>
                    <button
                      className="btn-tool btn-tool-primary"
                      onClick={() => downloadRecording(activeRecording)}
                      title="Download recording"
                    >
                      <IconDownload width={15} height={15} /> {activeRecording.format.toUpperCase()}
                    </button>
                  </div>
                </div>

                <MediaPlayer
                  src={activeRecording.url}
                  videoRef={previewVideoRef}
                  onDurationLoaded={(dur) => {
                    setVideoDuration(dur);
                    setTrimStart(0);
                    setTrimEnd(dur);
                  }}
                />

                {resizeOpen && (
                  <div className="resize-panel">
                    <div className="resize-header">
                      <span className="resize-title">Screen Size Converter</span>
                      <div className="resize-toggles">
                        <div className="fit-toggle" role="group" aria-label="Fit mode">
                        <button
                          type="button"
                          className={`fit-btn ${fitMode === 'blur' ? 'active' : ''}`}
                          onClick={() => setFitMode('blur')}
                          title="Preserves 100% of your scene with dynamic ambient backdrop (no cropping)"
                        >
                          Smart Fit
                        </button>
                        <button
                          type="button"
                          className={`fit-btn ${fitMode === 'cover' ? 'active' : ''}`}
                          onClick={() => setFitMode('cover')}
                          title="Fill entire frame edge-to-edge (pan & zoom)"
                        >
                          Fill (Crop)
                        </button>
                        <button
                          type="button"
                          className={`fit-btn ${fitMode === 'contain' ? 'active' : ''}`}
                          onClick={() => setFitMode('contain')}
                          title="Fit entire video inside solid dark frame (no cropping)"
                        >
                          Clean Pad
                        </button>
                        </div>
                      </div>
                    </div>

                    {resizing ? (
                      <div className="resize-progress-wrap">
                        <div className="resize-progress-bar">
                          <div className="resize-progress-fill" style={{ width: `${resizeProgress}%` }} />
                        </div>
                        <div className="resize-progress-row">
                          <span className="resize-progress-text">Hardware-accelerated GPU resize… {resizeProgress}%</span>
                          <button
                            type="button"
                            className="btn-tool"
                            onClick={() => resizeAbortRef.current?.abort()}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="resize-workbench">
                        <div className="resize-preview-col">
                          <canvas
                            ref={resizePreviewCanvasRef}
                            className="resize-live-canvas"
                            aria-label={`Live preview for ${selectedPreset.label}`}
                          />
                          <span className="resize-preview-badge">
                            {selectedPreset.ratio} · {selectedPreset.width}×{selectedPreset.height}
                          </span>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ width: '100%' }}
                            onClick={() => handleResize(selectedPreset)}
                          >
                            Export {selectedPreset.ratio} Video
                          </button>
                        </div>

                        <div className="resize-controls-col">
                          {fitMode === 'cover' && (
                            <div className="framing-controls">
                              <div className="framing-row">
                                <span className="framing-label">Focus Area</span>
                                <div className="fit-toggle">
                                  <button type="button" className={`fit-btn ${panX <= -0.5 ? 'active' : ''}`} onClick={() => setPanX(-1)}>Left</button>
                                  <button type="button" className={`fit-btn ${Math.abs(panX) < 0.2 ? 'active' : ''}`} onClick={() => setPanX(0)}>Center</button>
                                  <button type="button" className={`fit-btn ${panX >= 0.5 ? 'active' : ''}`} onClick={() => setPanX(1)}>Right</button>
                                </div>
                              </div>
                              <div className="trim-sliders">
                                <label className="trim-field">
                                  <span>Pan X: {Math.round(panX * 100)}%</span>
                                  <input type="range" min={-1} max={1} step={0.05} value={panX} onChange={e => setPanX(Number(e.target.value))} />
                                </label>
                                <label className="trim-field">
                                  <span>Zoom: {zoom.toFixed(1)}x</span>
                                  <input type="range" min={1} max={2} step={0.1} value={zoom} onChange={e => setZoom(Number(e.target.value))} />
                                </label>
                              </div>
                            </div>
                          )}

                          <div className="preset-grid">
                            {DEVICE_PRESETS.map(preset => (
                              <button
                                key={preset.id}
                                type="button"
                                className={`preset-card ${selectedPreset.id === preset.id ? 'preset-card-selected' : ''}`}
                                onClick={() => setSelectedPresetId(preset.id)}
                              >
                                <div className="preset-card-top">
                                  <span
                                    className="preset-frame-preview"
                                    style={{ aspectRatio: `${preset.width} / ${preset.height}` }}
                                    aria-hidden="true"
                                  />
                                  <span className="preset-ratio-pill">{preset.ratio}</span>
                                </div>
                                <span className="preset-label">{preset.label}</span>
                                <span className="preset-dims">{preset.width} × {preset.height}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {trimOpen && videoDuration > 0 && (
                  <div className="trim-bar">
                    <div className="trim-sliders">
                      <label className="trim-field">
                        <span>Start: {formatDuration(trimStart)}</span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0, trimEnd - 0.5)}
                          step={0.5}
                          value={trimStart}
                          onChange={e => setTrimStart(Number(e.target.value))}
                        />
                      </label>
                      <label className="trim-field">
                        <span>End: {formatDuration(trimEnd)}</span>
                        <input
                          type="range"
                          min={Math.min(videoDuration, trimStart + 0.5)}
                          max={videoDuration}
                          step={0.5}
                          value={trimEnd}
                          onChange={e => setTrimEnd(Number(e.target.value))}
                        />
                      </label>
                    </div>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={handleTrim}
                      disabled={trimming || trimEnd <= trimStart}
                    >
                      {trimming ? 'Trimming…' : 'Save Trimmed Clip'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="preview-placeholder">
                <span className="vf-corner vf-tl" aria-hidden="true" />
                <span className="vf-corner vf-tr" aria-hidden="true" />
                <span className="vf-corner vf-bl" aria-hidden="true" />
                <span className="vf-corner vf-br" aria-hidden="true" />
                <StudioStageIllustration className="stage-illustration" />
                <h2 className="placeholder-title">
                  Studio <span className="placeholder-title-accent">Stage</span>
                </h2>
                <p className="placeholder-subtitle">Zero-upload screen, webcam, and audio capture with hardware MP4 export.</p>
                <div className="workflow-steps" aria-hidden="true">
                  <span className="workflow-step"><em>01</em> Pick Screen</span>
                  <span className="workflow-sep">→</span>
                  <span className="workflow-step"><em>02</em> Capture</span>
                  <span className="workflow-sep">→</span>
                  <span className="workflow-step"><em>03</em> Trim &amp; Resize</span>
                </div>
                <button
                  type="button"
                  className="btn-tool stage-import-btn"
                  onClick={() => importInputRef.current?.click()}
                >
                  + Import Local Video (MP4 / WebM)
                </button>
              </div>
            )}

            {recordings.length > 0 && (
              <div className="recordings-section">
                <div className="recordings-header">
                  <h2 className="section-title">
                    Saved Library ({recordings.length}) · {formatBytes(totalLibraryBytes)}
                  </h2>
                  <div className="recordings-header-actions">
                    <button
                      type="button"
                      className="btn-tool"
                      onClick={() => importInputRef.current?.click()}
                      title="Import a local MP4 or WebM video to edit or resize"
                    >
                      + Import
                    </button>
                    <button
                      type="button"
                      className="btn-tool"
                      onClick={clearAllRecordings}
                      title="Delete all saved recordings from browser storage"
                    >
                      Clear All
                    </button>
                  </div>
                </div>
                <ul className="recordings-list" role="list">
                  {recordings.map(rec => (
                    <li key={rec.id} className={`recording-item ${rec.id === activeRecId ? 'active' : ''}`}>
                      {editingId === rec.id ? (
                        <form
                          className="rename-form"
                          onSubmit={(e) => { e.preventDefault(); commitRename(rec.id); }}
                        >
                          <input
                            className="rename-input"
                            value={editingName}
                            onChange={e => setEditingName(e.target.value)}
                            onBlur={() => commitRename(rec.id)}
                            autoFocus
                            aria-label="Recording name"
                          />
                        </form>
                      ) : (
                        <button
                          className="recording-info"
                          onClick={() => { setActiveRecId(rec.id); setTrimOpen(false); }}
                          aria-label={`Preview ${rec.name}`}
                        >
                          <span className="rec-format-badge">{rec.format.toUpperCase()}</span>
                          <div className="rec-meta">
                            <span className="rec-name">{rec.name}</span>
                            <span className="rec-details">
                              {formatDuration(rec.duration)} · {formatBytes(rec.size)}
                            </span>
                          </div>
                        </button>
                      )}
                      <div className="recording-actions">
                        <button
                          className="btn-icon-sm"
                          onClick={() => { setEditingId(rec.id); setEditingName(rec.name); }}
                          aria-label="Rename recording"
                          title="Rename"
                        ><IconEdit width={14} height={14} /></button>
                        <button
                          className="btn-icon-sm"
                          onClick={() => downloadRecording(rec)}
                          aria-label="Download recording"
                          title="Download"
                        ><IconDownload width={14} height={14} /></button>
                        <button
                          className="btn-icon-sm btn-icon-danger"
                          onClick={() => deleteRecording(rec.id)}
                          aria-label="Delete recording"
                          title="Delete"
                        ><IconTrash width={14} height={14} /></button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </main>

      <footer className="app-footer">
        <div className="footer-left">
          <BrandMark className="footer-brand-mark" />
          <div className="footer-copy">
            <span className="footer-title">
              UltraRec Studio · Built by{' '}
              <a
                href="https://surajdhawal.com.np/"
                target="_blank"
                rel="noopener noreferrer"
                className="footer-author-link"
              >
                Suraj Dhawal
              </a>
            </span>
            <span className="footer-sub">100% in-browser capture · Zero uploads · Recordings stay on your device</span>
          </div>
        </div>

        <div className="footer-links" aria-label="Creator and project links">
          <a
            href="https://surajdhawal.com.np/"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link-chip"
            title="Suraj Dhawal Portfolio"
          >
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="10" cy="10" r="7.5" />
              <path d="M2.8 10h14.4M10 2.5a11 11 0 0 1 0 15M10 2.5a11 11 0 0 0 0 15" />
            </svg>
            Portfolio
          </a>
          <a
            href="https://www.linkedin.com/in/surajdhawal/"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link-chip"
            title="Suraj Dhawal on LinkedIn"
          >
            <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path d="M4.5 3A1.5 1.5 0 1 0 4.5 6 1.5 1.5 0 0 0 4.5 3ZM3.2 7.5h2.6V17H3.2V7.5Zm5 0h2.5v1.3h.04c.35-.66 1.2-1.36 2.46-1.36 2.63 0 3.12 1.73 3.12 3.98V17h-2.6v-4.95c0-1.18-.02-2.7-1.64-2.7-1.65 0-1.9 1.29-1.9 2.61V17H8.2V7.5Z" />
            </svg>
            LinkedIn
          </a>
          <a
            href="https://github.com/Dev-Suraj-Dhawal/UltraRec"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link-chip"
            title="UltraRec Source on GitHub"
          >
            <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" clipRule="evenodd" d="M10 2a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38l-.01-1.36c-2.22.48-2.69-1.07-2.69-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.82 1.23.82.72 1.23 1.88.87 2.34.67.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.65 7.65 0 0 1 4 0c1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48l-.01 2.2c0 .21.14.46.55.38A8 8 0 0 0 10 2Z" />
            </svg>
            GitHub
          </a>
        </div>
      </footer>
    </div>
  );
}
