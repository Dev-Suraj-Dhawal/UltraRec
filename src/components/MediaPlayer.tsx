import { useEffect, useRef, useState, useCallback, type RefObject } from 'react';
import { formatDuration } from '../utils/recorder';

interface MediaPlayerProps {
  src: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  onDurationLoaded?: (duration: number) => void;
}

const SPEEDS = [0.5, 1, 1.25, 1.5, 2] as const;

export default function MediaPlayer({ src, videoRef, onDurationLoaded }: MediaPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoDims, setVideoDims] = useState<{ w: number; h: number } | null>(null);

  // Reset playback state when source changes
  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setSpeedIdx(1);
    setVideoDims(null);
  }, [src]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [videoRef]);

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    if (videoRef.current) videoRef.current.currentTime = next;
    setCurrentTime(next);
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    const nextMuted = !muted;
    v.muted = nextMuted;
    setMuted(nextMuted);
  };

  const handleVolume = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setVolume(val);
    setMuted(val === 0);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
    }
  };

  const cycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (videoRef.current) videoRef.current.playbackRate = SPEEDS[nextIdx];
  };

  const togglePiP = async () => {
    const v = videoRef.current;
    if (!v || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await v.requestPictureInPicture();
      }
    } catch {
      // Ignore if PiP is unavailable
    }
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection
    }
  };

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      className={`player-shell ${isFullscreen ? 'player-fullscreen' : ''}`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.code === 'Space') {
          e.preventDefault();
          togglePlay();
        }
      }}
      aria-label="Video player"
    >
      <div
        className={`player-stage ${videoDims && videoDims.h > videoDims.w ? 'player-stage-portrait' : ''}`}
        onClick={togglePlay}
      >
        <video
          ref={videoRef}
          src={src}
          className="preview-video"
          style={videoDims ? { aspectRatio: `${videoDims.w} / ${videoDims.h}` } : undefined}
          preload="metadata"
          playsInline
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.videoWidth && v.videoHeight) {
              setVideoDims({ w: v.videoWidth, h: v.videoHeight });
            }
            const dur = v.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setDuration(dur);
              onDurationLoaded?.(dur);
            }
          }}
        />
        {!playing && (
          <button
            type="button"
            className="player-center-play"
            aria-label="Play video"
            onClick={(e) => { e.stopPropagation(); togglePlay(); }}
          >
            ▶
          </button>
        )}
      </div>

      <div className="player-controls">
        {/* Scrub bar */}
        <div className="player-scrubber-wrap">
          <input
            type="range"
            className="player-scrubber"
            min={0}
            max={duration || 0}
            step={0.05}
            value={currentTime}
            onChange={handleSeek}
            aria-label="Seek video"
            style={{ background: `linear-gradient(to right, var(--accent) ${progressPct}%, rgba(255,255,255,0.18) ${progressPct}%)` }}
          />
        </div>

        <div className="player-bar">
          <div className="player-bar-left">
            <button
              type="button"
              className="player-btn"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              title={playing ? 'Pause (Space)' : 'Play (Space)'}
            >
              {playing ? '⏸' : '▶'}
            </button>

            <div className="player-volume">
              <button
                type="button"
                className="player-btn"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                title={muted ? 'Unmute' : 'Mute'}
              >
                {muted || volume === 0 ? '🔇' : volume < 0.5 ? '🔉' : '🔊'}
              </button>
              <input
                type="range"
                className="player-volume-slider"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={handleVolume}
                aria-label="Volume"
              />
            </div>

            <span className="player-time">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
          </div>

          <div className="player-bar-right">
            <button
              type="button"
              className="player-btn player-speed"
              onClick={cycleSpeed}
              title="Playback speed"
              aria-label="Cycle playback speed"
            >
              {SPEEDS[speedIdx]}x
            </button>

            {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
              <button
                type="button"
                className="player-btn"
                onClick={togglePiP}
                title="Picture-in-Picture"
                aria-label="Picture-in-Picture"
              >
                ⧉
              </button>
            )}

            <button
              type="button"
              className="player-btn"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? '⛶' : '⛶'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
