import { useRef, useState, useCallback, useEffect } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import './index.css';

// ─── FFmpeg singleton ────────────────────────────────────────────────────────
const ffmpeg = new FFmpeg();

// ─── Types ───────────────────────────────────────────────────────────────────
type RecordingState = 'idle' | 'recording' | 'paused' | 'converting' | 'done';
type ExportFormat = 'mp4' | 'webm';
type Quality = 'low' | 'medium' | 'high';

interface Recording {
  id: string;
  url: string;
  name: string;
  duration: number;
  size: number;
  timestamp: number;
  format: ExportFormat;
}

const QUALITY_MAP: Record<Quality, string> = {
  low: '-crf 32 -preset ultrafast',
  medium: '-crf 23 -preset fast',
  high: '-crf 18 -preset slow',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function generateId(): string {
  return `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// ─── Component ───────────────────────────────────────────────────────────────
export default function App() {
  const [state, setState] = useState<RecordingState>('idle');
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [quality, setQuality] = useState<Quality>('medium');
  const [micEnabled, setMicEnabled] = useState(true);
  const [systemAudio, setSystemAudio] = useState(true);
  const [convertProgress, setConvertProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [ffmpegLoaded, setFfmpegLoaded] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const recordedChunks = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const elapsedRef = useRef(0);
  const formatRef = useRef<ExportFormat>(format);
  const qualityRef = useRef<Quality>(quality);

  useEffect(() => { formatRef.current = format; }, [format]);
  useEffect(() => { qualityRef.current = quality; }, [quality]);

  // Load FFmpeg eagerly for instant conversion
  useEffect(() => {
    ffmpeg.load().then(() => setFfmpegLoaded(true)).catch(() => {});
  }, []);

  // Timer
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

  const stopRecording = useCallback(() => {
    mediaRecorder.current?.stop();
    streamRef.current?.getTracks().forEach(t => t.stop());
    if (liveVideoRef.current) liveVideoRef.current.srcObject = null;
    setState('converting');
  }, []);

  const handleStop = useCallback(async () => {
    const blob = new Blob(recordedChunks.current, { type: 'video/webm' });
    const size = blob.size;
    const duration = elapsedRef.current;
    const activeFormat = formatRef.current;
    const activeQuality = qualityRef.current;

    if (activeFormat === 'webm') {
      const url = URL.createObjectURL(blob);
      const rec: Recording = { id: generateId(), url, name: `Recording ${new Date().toLocaleTimeString()}`, duration, size, timestamp: Date.now(), format: 'webm' };
      setRecordings(prev => [rec, ...prev]);
      setPreviewUrl(url);
      setState('done');
      return;
    }

    // MP4 conversion via FFmpeg.wasm
    try {
      if (!ffmpeg.loaded) await ffmpeg.load();

      const onProgress = ({ progress }: { progress: number }) => {
        setConvertProgress(Math.min(100, Math.max(0, Math.round(progress * 100))));
      };
      ffmpeg.on('progress', onProgress);

      const data = new Uint8Array(await blob.arrayBuffer());
      await ffmpeg.writeFile('input.webm', data);

      const [crf, preset] = QUALITY_MAP[activeQuality].split(' -preset ');
      const crfVal = crf.replace('-crf ', '');

      await ffmpeg.exec([
        '-i', 'input.webm',
        '-c:v', 'libx264',
        '-crf', crfVal,
        '-preset', preset ?? 'fast',
        '-c:a', 'aac',
        '-movflags', '+faststart',
        'output.mp4',
      ]);

      const mp4Data = await ffmpeg.readFile('output.mp4');
      ffmpeg.off('progress', onProgress);

      const mp4Bytes = mp4Data instanceof Uint8Array ? new Uint8Array(mp4Data) : new TextEncoder().encode(mp4Data);
      const mp4Blob = new Blob([mp4Bytes], { type: 'video/mp4' });
      const url = URL.createObjectURL(mp4Blob);

      // Cleanup FS
      await ffmpeg.deleteFile('input.webm').catch(() => {});
      await ffmpeg.deleteFile('output.mp4').catch(() => {});

      const rec: Recording = { id: generateId(), url, name: `Recording ${new Date().toLocaleString()}`, duration, size: mp4Blob.size, timestamp: Date.now(), format: 'mp4' };
      setRecordings(prev => [rec, ...prev]);
      setPreviewUrl(url);
      setConvertProgress(0);
      setState('done');
    } catch {
      setError('MP4 conversion failed. Saved as WebM instead.');
      const url = URL.createObjectURL(blob);
      const rec: Recording = { id: generateId(), url, name: `Recording ${new Date().toLocaleTimeString()}`, duration, size, timestamp: Date.now(), format: 'webm' };
      setRecordings(prev => [rec, ...prev]);
      setPreviewUrl(url);
      setConvertProgress(0);
      setState('done');
    }
  }, []);

  const startRecording = useCallback(async () => {
    setError(null);
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 60, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: systemAudio,
      });

      const tracks = [...displayStream.getVideoTracks()];

      if (micEnabled) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
          tracks.push(...micStream.getAudioTracks());
        } catch {
          // Mic permission denied — continue without mic
        }
      }

      if (systemAudio && displayStream.getAudioTracks().length > 0) {
        tracks.push(...displayStream.getAudioTracks());
      }

      const mixedStream = new MediaStream(tracks);
      streamRef.current = mixedStream;

      // Show live preview
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = mixedStream;
        liveVideoRef.current.play().catch(() => {});
      }

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm;codecs=vp8,opus';

      mediaRecorder.current = new MediaRecorder(mixedStream, { mimeType });
      recordedChunks.current = [];

      mediaRecorder.current.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.current.push(e.data);
      };

      mediaRecorder.current.onstop = handleStop;
      mediaRecorder.current.start(250); // collect every 250ms for reliability
      setState('recording');

      // Auto-stop when user ends screen share
      displayStream.getVideoTracks()[0].onended = () => stopRecording();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start recording';
      setError(msg.includes('Permission denied') ? 'Screen share permission denied. Please allow screen recording.' : msg);
    }
  }, [micEnabled, systemAudio, handleStop, stopRecording]);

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

  const downloadRecording = (rec: Recording) => {
    const a = document.createElement('a');
    a.href = rec.url;
    a.download = `ultrarec_${new Date(rec.timestamp).toISOString().slice(0, 19).replace(/:/g, '-')}.${rec.format}`;
    a.click();
  };

  const deleteRecording = (id: string) => {
    setRecordings(prev => prev.filter(r => r.id !== id));
    if (recordings.find(r => r.id === id)?.url === previewUrl) setPreviewUrl(null);
  };

  const isRecordingActive = state === 'recording' || state === 'paused';

  return (
    <div className="app-shell">
      {/* ── Header ── */}
      <header className="app-header">
        <div className="header-brand">
          <span className="brand-icon" aria-hidden="true">⚡</span>
          <span className="brand-name">UltraRec</span>
          <span className="brand-badge">PRO</span>
        </div>
        <nav className="header-actions">
          <button
            className="btn-icon"
            onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle theme"
            title="Toggle theme"
          >
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
        </nav>
      </header>

      <main className="app-main">
        {/* ── Error banner ── */}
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
              {/* Live preview / status ring */}
              <div className={`status-ring ${state === 'recording' ? 'ring-recording' : state === 'paused' ? 'ring-paused' : state === 'converting' ? 'ring-converting' : ''}`}>
                <div className="status-ring-inner">
                  {state === 'recording' || state === 'paused' ? (
                    <span className="timer-display">{formatDuration(elapsed)}</span>
                  ) : state === 'converting' ? (
                    <span className="converting-pct">{convertProgress}%</span>
                  ) : (
                    <span className="idle-icon" aria-hidden="true">🎬</span>
                  )}
                </div>
              </div>

              {/* Status label */}
              <p className="status-label">
                {state === 'idle' && 'Ready to record'}
                {state === 'recording' && <><span className="dot-live" aria-hidden="true" /> Recording…</>}
                {state === 'paused' && '⏸ Paused'}
                {state === 'converting' && `Converting to ${format.toUpperCase()}…`}
                {state === 'done' && '✅ Recording saved!'}
              </p>
            </div>

            {/* ── Control buttons ── */}
            <div className="control-row">
              {!isRecordingActive && state !== 'converting' && (
                <button
                  className="btn btn-primary btn-large"
                  onClick={state === 'done' ? () => { setState('idle'); setPreviewUrl(null); } : startRecording}
                >
                  {state === 'done' ? '🔄 New Recording' : '▶ Start Recording'}
                </button>
              )}
              {isRecordingActive && (
                <>
                  <button className="btn btn-warning" onClick={pauseResume}>
                    {state === 'paused' ? '▶ Resume' : '⏸ Pause'}
                  </button>
                  <button className="btn btn-danger" onClick={stopRecording}>
                    ⏹ Stop
                  </button>
                </>
              )}
            </div>

            {/* ── Settings ── */}
            {!isRecordingActive && state !== 'converting' && (
              <div className="settings-grid">
                <div className="setting-group">
                  <label className="setting-label" htmlFor="format-select">Export Format</label>
                  <select id="format-select" className="select" value={format} onChange={e => setFormat(e.target.value as ExportFormat)}>
                    <option value="mp4">MP4 (H.264)</option>
                    <option value="webm">WebM (VP9)</option>
                  </select>
                </div>

                {format === 'mp4' && (
                  <div className="setting-group">
                    <label className="setting-label" htmlFor="quality-select">Quality</label>
                    <select id="quality-select" className="select" value={quality} onChange={e => setQuality(e.target.value as Quality)}>
                      <option value="high">High (CRF 18)</option>
                      <option value="medium">Medium (CRF 23)</option>
                      <option value="low">Low (CRF 32)</option>
                    </select>
                  </div>
                )}

                <div className="setting-group">
                  <label className="setting-label">Audio Sources</label>
                  <div className="toggle-row">
                    <label className="toggle">
                      <input type="checkbox" checked={micEnabled} onChange={e => setMicEnabled(e.target.checked)} />
                      <span className="toggle-track" />
                      <span className="toggle-text">Microphone</span>
                    </label>
                    <label className="toggle">
                      <input type="checkbox" checked={systemAudio} onChange={e => setSystemAudio(e.target.checked)} />
                      <span className="toggle-track" />
                      <span className="toggle-text">System Audio</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* ── Live preview (small) ── */}
            {isRecordingActive && (
              <div className="live-preview-wrap">
                <video
                  ref={liveVideoRef}
                  className="live-preview"
                  muted
                  playsInline
                  aria-label="Live recording preview"
                />
                <span className="live-badge">LIVE</span>
              </div>
            )}

            {/* FFmpeg loading notice */}
            {!ffmpegLoaded && format === 'mp4' && (
              <p className="notice">⏳ Preparing MP4 engine in background…</p>
            )}
          </section>

          {/* ── Right panel: Preview & History ── */}
          <section className="panel panel-preview" aria-label="Preview and recordings">
            {previewUrl ? (
              <div className="preview-section">
                <h2 className="section-title">Preview</h2>
                <video
                  src={previewUrl}
                  controls
                  className="preview-video"
                  preload="metadata"
                  aria-label="Recorded video preview"
                />
              </div>
            ) : (
              <div className="preview-placeholder" aria-hidden="true">
                <span className="placeholder-icon">🎥</span>
                <p>Your recording will appear here</p>
              </div>
            )}

            {recordings.length > 0 && (
              <div className="recordings-section">
                <h2 className="section-title">Recordings ({recordings.length})</h2>
                <ul className="recordings-list" role="list">
                  {recordings.map(rec => (
                    <li key={rec.id} className={`recording-item ${rec.url === previewUrl ? 'active' : ''}`}>
                      <button
                        className="recording-info"
                        onClick={() => setPreviewUrl(rec.url)}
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
                      <div className="recording-actions">
                        <button
                          className="btn-icon-sm"
                          onClick={() => downloadRecording(rec)}
                          aria-label="Download recording"
                          title="Download"
                        >⬇</button>
                        <button
                          className="btn-icon-sm btn-icon-danger"
                          onClick={() => deleteRecording(rec.id)}
                          aria-label="Delete recording"
                          title="Delete"
                        >🗑</button>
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
        <p>UltraRec — 100% in-browser, no uploads, no server. Your recordings stay on your device.</p>
      </footer>
    </div>
  );
}
