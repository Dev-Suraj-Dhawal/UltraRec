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
import {
  BITRATE_MAP,
  CRF_MAP,
  DEVICE_PRESETS,
  captureVideoFrame,
  detectRecorderConfig,
  formatBytes,
  formatDuration,
  generateId,
  sanitizeFilename,
  type DevicePreset,
  type ExportFormat,
  type FitMode,
  type Quality,
  type RecorderMode,
  type Recording,
  type RecordingState,
} from './utils/recorder';
import {
  getQuests,
  getRankInfo,
  loadStats,
  saveStats,
  type GamificationStats,
} from './utils/gamification';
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

  // Screen Size / Device Converter state
  const [resizeOpen, setResizeOpen] = useState(false);
  const [fitMode, setFitMode] = useState<FitMode>('blur');
  const [resizing, setResizing] = useState(false);
  const [resizeProgress, setResizeProgress] = useState(0);

  // Gamification HUD state
  const [stats, setStats] = useState<GamificationStats>(loadStats);
  const [xpToast, setXpToast] = useState<string | null>(null);
  const xpToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  const elapsedRef = useRef(0);
  const formatRef = useRef<ExportFormat>(format);
  const qualityRef = useRef<Quality>(quality);
  const activeModeRef = useRef<RecorderMode>(detectRecorderConfig(format).mode);

  const detectedConfig = detectRecorderConfig(format);
  const activeRecording = recordings.find(r => r.id === activeRecId) ?? null;
  const rank = getRankInfo(stats.xp);
  const quests = getQuests(stats);

  const awardXp = useCallback((amount: number, reason: string, patch?: Partial<GamificationStats>) => {
    setStats(prev => {
      const next: GamificationStats = {
        ...prev,
        ...patch,
        xp: prev.xp + amount,
      };
      saveStats(next);
      return next;
    });
    setXpToast(`+${amount} XP · ${reason}`);
    if (xpToastTimerRef.current) clearTimeout(xpToastTimerRef.current);
    xpToastTimerRef.current = setTimeout(() => setXpToast(null), 2600);
  }, []);

  useEffect(() => { formatRef.current = format; }, [format]);
  useEffect(() => { qualityRef.current = quality; }, [quality]);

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
    streamRef.current?.getTracks().forEach(t => t.stop());
    rawStreamsRef.current.forEach(s => s.getTracks().forEach(t => t.stop()));
    rawStreamsRef.current = [];
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    if (liveVideoRef.current) liveVideoRef.current.srcObject = null;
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
    awardXp(50, 'Clip Captured', { recordingsCount: stats.recordingsCount + 1 });
  }, [awardXp, stats.recordingsCount]);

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
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 60, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: systemAudio,
      });
      rawStreamsRef.current = [displayStream];

      // Optional Webcam PiP stream
      let camStream: MediaStream | null = null;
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

      // Audio mixing
      const audioStreams: MediaStream[] = [];
      if (systemAudio && displayStream.getAudioTracks().length > 0) {
        audioStreams.push(new MediaStream(displayStream.getAudioTracks()));
      }
      if (micEnabled) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
          });
          rawStreamsRef.current.push(micStream);
          audioStreams.push(micStream);
        } catch {
          // Mic permission denied — continue without mic
        }
      }

      // Video track: direct 60fps or Canvas PiP compositor
      let videoTrack: MediaStreamTrack;
      if (camStream) {
        const screenVid = document.createElement('video');
        screenVid.srcObject = displayStream;
        screenVid.muted = true;
        await screenVid.play();

        const camVid = document.createElement('video');
        camVid.srcObject = camStream;
        camVid.muted = true;
        await camVid.play();

        const settings = displayStream.getVideoTracks()[0].getSettings();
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
          ctx.strokeStyle = '#E5A93C';
          ctx.stroke();

          animFrameRef.current = requestAnimationFrame(drawFrame);
        };
        animFrameRef.current = requestAnimationFrame(drawFrame);

        const canvasStream = canvas.captureStream(30);
        videoTrack = canvasStream.getVideoTracks()[0];
      } else {
        videoTrack = displayStream.getVideoTracks()[0];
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

      displayStream.getVideoTracks()[0].onended = () => stopRecording();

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
  }, [format, quality, micEnabled, systemAudio, cameraEnabled, countdownEnabled, handleStop, stopRecording, cleanupStreams]);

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

  // Global keyboard shortcuts (Alt+R: Start/Stop, Alt+P: Pause/Resume)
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state, startRecording, stopRecording, pauseResume]);

  const downloadRecording = (rec: Recording) => {
    const a = document.createElement('a');
    a.href = rec.url;
    a.download = `${sanitizeFilename(rec.name)}.${rec.format}`;
    a.click();
    awardXp(10, 'Clip Exported', { downloadsCount: stats.downloadsCount + 1 });
  };

  const deleteRecording = (id: string) => {
    const target = recordings.find(r => r.id === id);
    if (target) URL.revokeObjectURL(target.url);
    setRecordings(prev => prev.filter(r => r.id !== id));
    if (activeRecId === id) {
      setActiveRecId(null);
      setTrimOpen(false);
    }
  };

  const commitRename = (id: string) => {
    const trimmed = editingName.trim();
    if (trimmed) {
      setRecordings(prev => prev.map(r => r.id === id ? { ...r, name: trimmed } : r));
    }
    setEditingId(null);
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
      awardXp(20, 'Clip Trimmed', { trimsCount: stats.trimsCount + 1 });
    } catch {
      setError('Quick trim failed for this clip.');
    } finally {
      setTrimming(false);
    }
  };

  const handleResize = async (preset: DevicePreset) => {
    if (!activeRecording || resizing) return;
    setResizing(true);
    setResizeProgress(0);
    setError(null);
    try {
      if (!ffmpeg.loaded) await ffmpeg.load();
      const onProgress = ({ progress }: { progress: number }) => {
        setResizeProgress(Math.min(100, Math.max(0, Math.round(progress * 100))));
      };
      ffmpeg.on('progress', onProgress);

      const ext = activeRecording.format;
      const inFile = `resize_in.${ext}`;
      const outFile = `resize_out.mp4`;

      await ffmpeg.writeFile(inFile, new Uint8Array(await activeRecording.blob.arrayBuffer()));

      const { width: w, height: h } = preset;

      let filterArgs: string[];
      if (fitMode === 'blur') {
        const filterComplex =
          `[0:v]split=2[bg][fg];` +
          `[bg]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=24,setsar=1[bg_blur];` +
          `[fg]scale=${w}:${h}:force_original_aspect_ratio=decrease,setsar=1[fg_scaled];` +
          `[bg_blur][fg_scaled]overlay=(W-w)/2:(H-h)/2,setsar=1[v]`;
        filterArgs = ['-filter_complex', filterComplex, '-map', '[v]', '-map', '0:a?'];
      } else if (fitMode === 'cover') {
        filterArgs = [
          '-vf',
          `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`,
        ];
      } else {
        filterArgs = [
          '-vf',
          `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:#0d0f14,setsar=1`,
        ];
      }

      await ffmpeg.exec([
        '-i', inFile,
        ...filterArgs,
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-tune', 'zerolatency',
        '-crf', '22',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-movflags', '+faststart',
        outFile,
      ]);

      const outData = await ffmpeg.readFile(outFile);
      ffmpeg.off('progress', onProgress);

      const bytes = outData instanceof Uint8Array ? new Uint8Array(outData) : new TextEncoder().encode(outData);
      const resizedBlob = new Blob([bytes], { type: 'video/mp4' });

      await ffmpeg.deleteFile(inFile).catch(() => {});
      await ffmpeg.deleteFile(outFile).catch(() => {});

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
        format: 'mp4',
      };
      setRecordings(prev => [rec, ...prev]);
      setActiveRecId(id);
      setResizeOpen(false);
      awardXp(30, `Resized ${preset.ratio}`, { resizesCount: stats.resizesCount + 1 });
    } catch {
      setError('Screen size conversion failed for this clip.');
    } finally {
      setResizing(false);
      setResizeProgress(0);
    }
  };

  const isRecordingActive = state === 'recording' || state === 'paused' || state === 'countdown';

  return (
    <div className="app-shell">
      {/* ── Header HUD ── */}
      <header className="app-header">
        <div className="header-brand">
          <BrandMark className="brand-mark" />
          <span className="brand-name">UltraRec</span>
          <span className="brand-badge">LVL {rank.level}</span>
        </div>

        <div className="hud-xp-wrap" title={`${rank.title} · ${stats.xp} Total XP`}>
          <div className="hud-xp-meta">
            <span className="hud-rank-title">{rank.title}</span>
            <span className="hud-xp-numbers">
              {rank.nextLevelXp > 0 ? `${rank.currentLevelXp} / ${rank.nextLevelXp} XP` : `${stats.xp} XP · MAX`}
            </span>
          </div>
          <div className="hud-xp-track">
            <div className="hud-xp-fill" style={{ width: `${rank.progressPct}%` }} />
          </div>
        </div>

        <nav className="header-actions">
          <span className="trust-pill">
            {stats.xp} XP
          </span>
          <span className="shortcut-hint" title="Keyboard shortcuts: Alt+R to Start/Stop, Alt+P to Pause/Resume">
            <kbd>Alt</kbd>+<kbd>R</kbd> Record · <kbd>Alt</kbd>+<kbd>P</kbd> Pause
          </span>
          <button
            className="btn-icon"
            onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle theme"
            title="Toggle theme"
          >
            {theme === 'dark' ? <IconSun width={18} height={18} /> : <IconMoon width={18} height={18} />}
          </button>
        </nav>
      </header>

      <main className="app-main">
        {xpToast && (
          <div className="xp-toast" role="status" aria-live="polite">
            {xpToast}
          </div>
        )}
        {error && (
          <div className="error-banner" role="alert">
            <span>⚠️ {error}</span>
            <button className="btn-close" onClick={() => setError(null)} aria-label="Dismiss">✕</button>
          </div>
        )}

        <div className="layout-grid">
          {/* ── Left panel: Controls ── */}
          <section className="panel panel-controls" aria-label="Recording controls">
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
                  <button className="btn btn-danger" onClick={stopRecording}>
                    <IconStop width={16} height={16} /> Stop
                  </button>
                </>
              )}
            </div>

            {!isRecordingActive && state !== 'converting' && (
              <div className="settings-grid">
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

                <div className="setting-group">
                  <span className="setting-label">Capture Sources</span>
                  <div className="source-matrix">
                    <button
                      type="button"
                      className={`source-card ${micEnabled ? 'active' : ''}`}
                      onClick={() => setMicEnabled(v => !v)}
                      aria-pressed={micEnabled}
                    >
                      <IconMic width={17} height={17} />
                      <span>Microphone</span>
                    </button>
                    <button
                      type="button"
                      className={`source-card ${systemAudio ? 'active' : ''}`}
                      onClick={() => setSystemAudio(v => !v)}
                      aria-pressed={systemAudio}
                    >
                      <IconSpeaker width={17} height={17} />
                      <span>System Audio</span>
                    </button>
                    <button
                      type="button"
                      className={`source-card ${cameraEnabled ? 'active' : ''}`}
                      onClick={() => setCameraEnabled(v => !v)}
                      aria-pressed={cameraEnabled}
                    >
                      <IconCamera width={17} height={17} />
                      <span>Camera PiP</span>
                    </button>
                    <button
                      type="button"
                      className={`source-card ${countdownEnabled ? 'active' : ''}`}
                      onClick={() => setCountdownEnabled(v => !v)}
                      aria-pressed={countdownEnabled}
                    >
                      <IconTimer width={17} height={17} />
                      <span>3s Timer</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {isRecordingActive && (
              <div className="live-preview-wrap">
                <video
                  ref={liveVideoRef}
                  className="live-preview"
                  muted
                  playsInline
                  aria-label="Live recording preview"
                />
                <span className="live-badge">{state === 'countdown' ? 'PREVIEW' : 'LIVE'}</span>
              </div>
            )}

            <div className="engine-status-bar">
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

          {/* ── Right panel: Preview, Quick Tools & History ── */}
          <section className="panel panel-preview" aria-label="Preview and recordings">
            {activeRecording ? (
              <div className="preview-section">
                <div className="preview-header">
                  <h2 className="section-title">Preview — {activeRecording.name}</h2>
                  <div className="preview-toolbar">
                    <button
                      className="btn-tool"
                      onClick={() => {
                        if (previewVideoRef.current) {
                          captureVideoFrame(previewVideoRef.current, activeRecording.name);
                          awardXp(15, 'Frame Snapshot', { snapshotsCount: stats.snapshotsCount + 1 });
                        }
                      }}
                      title="Save current video frame as PNG"
                    >
                      <IconSnapshot width={15} height={15} /> Snapshot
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
                      title="Convert screen size for Mobile, Desktop, or Social"
                    >
                      <IconResize width={15} height={15} /> Resize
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
                      <span className="resize-title">📐 Screen Size Converter</span>
                      <div className="fit-toggle" role="group" aria-label="Fit mode">
                        <button
                          type="button"
                          className={`fit-btn ${fitMode === 'blur' ? 'active' : ''}`}
                          onClick={() => setFitMode('blur')}
                          title="Blurred background with full uncropped video centered (Reels/Shorts style)"
                        >
                          Blur BG
                        </button>
                        <button
                          type="button"
                          className={`fit-btn ${fitMode === 'cover' ? 'active' : ''}`}
                          onClick={() => setFitMode('cover')}
                          title="Fill entire frame edge-to-edge (center crop)"
                        >
                          Fill (Crop)
                        </button>
                        <button
                          type="button"
                          className={`fit-btn ${fitMode === 'contain' ? 'active' : ''}`}
                          onClick={() => setFitMode('contain')}
                          title="Fit entire video inside dark frame (no cropping)"
                        >
                          Dark Pad
                        </button>
                      </div>
                    </div>

                    {resizing ? (
                      <div className="resize-progress-wrap">
                        <div className="resize-progress-bar">
                          <div className="resize-progress-fill" style={{ width: `${resizeProgress}%` }} />
                        </div>
                        <span className="resize-progress-text">Converting screen size… {resizeProgress}%</span>
                      </div>
                    ) : (
                      <div className="preset-grid">
                        {DEVICE_PRESETS.map(preset => (
                          <button
                            key={preset.id}
                            type="button"
                            className="preset-card"
                            onClick={() => handleResize(preset)}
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
                      {trimming ? 'Trimming…' : '✂️ Save Trimmed Clip'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="preview-placeholder">
                <StudioStageIllustration className="stage-illustration" />
                <h2 className="placeholder-title">
                  Mission <span className="placeholder-title-accent">Control</span>
                </h2>
                <p className="placeholder-subtitle">Capture clips, trim, and resize to earn XP and unlock creator ranks.</p>
                <div className="quest-board" aria-label="Creator Quests">
                  {quests.map(q => (
                    <div key={q.id} className={`quest-row ${q.completed ? 'quest-done' : ''}`}>
                      <span className="quest-check" aria-hidden="true">{q.completed ? '✓' : '○'}</span>
                      <span className="quest-title">{q.title}</span>
                      <span className="quest-xp">+{q.rewardXp} XP</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {recordings.length > 0 && (
              <div className="recordings-section">
                <h2 className="section-title">Recordings ({recordings.length})</h2>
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
        <span>UltraRec — 100% in-browser, no uploads, no server. Your recordings stay on your device.</span>
        <span className="footer-right">Secure · Fast · Local</span>
      </footer>
    </div>
  );
}
