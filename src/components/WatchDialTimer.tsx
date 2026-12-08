import { useState } from 'react';
import { formatDuration, type ExportFormat, type Quality, type RecordingState } from '../utils/recorder';

interface WatchDialTimerProps {
  state: RecordingState;
  elapsed: number;
  countdown: number;
  convertProgress: number;
  format: ExportFormat;
  quality: Quality;
  audioLevel: number;
}

const QUALITY_LABEL: Record<Quality, string> = {
  low: '2.5M',
  medium: '5M',
  high: '10M',
};

const STATE_LABEL: Record<RecordingState, string> = {
  idle: 'STANDBY',
  countdown: 'ARMED',
  recording: 'REC',
  paused: 'PAUSED',
  converting: 'EXPORT',
  done: 'READY',
};

const TICKS = Array.from({ length: 24 }, (_, i) => i);

export function WatchDialTimer({
  state,
  elapsed,
  countdown,
  convertProgress,
  format,
  quality,
  audioLevel,
}: WatchDialTimerProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 35 });

  const displayValue =
    state === 'countdown'
      ? `00:0${countdown}`
      : state === 'converting'
        ? `${convertProgress}%`
        : formatDuration(elapsed);

  const sweepDeg =
    state === 'converting'
      ? (convertProgress / 100) * 360
      : state === 'countdown'
        ? ((3 - countdown) / 3) * 360
        : (elapsed % 60) * 6;

  const isLive = state === 'recording';
  const isBusy = state === 'converting' || state === 'countdown';
  const activeTick = Math.floor(((elapsed % 60) / 60) * TICKS.length);
  const arcLen = 2 * Math.PI * 38;
  const arcPct = sweepDeg % 360 || (state === 'converting' && convertProgress === 100 ? 360 : 0);

  return (
    <div
      className={`watch-case ${isLive ? 'watch-live' : ''} ${isBusy ? 'watch-busy' : ''}`}
      aria-label={`Chronograph timer: ${STATE_LABEL[state]} ${displayValue}`}
      style={{
        transform: `perspective(720px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        ['--gx' as string]: `${tilt.gx}%`,
        ['--gy' as string]: `${tilt.gy}%`,
        ['--vu' as string]: (audioLevel / 100).toFixed(2),
      }}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width;
        const ny = (e.clientY - r.top) / r.height;
        setTilt({
          rx: Number(((0.5 - ny) * 6).toFixed(2)),
          ry: Number(((nx - 0.5) * 6).toFixed(2)),
          gx: Math.round(nx * 100),
          gy: Math.round(ny * 100),
        });
      }}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0, gx: 50, gy: 35 })}
    >
      <div className="watch-crown" aria-hidden="true" />
      <div className="watch-bezel">
        <div className="watch-dial">
          {/* Left: Automatic Mechanical Chronograph Sub-Dial */}
          <div className="watch-subdial">
            <svg className="watch-ticks-svg" viewBox="0 0 100 100" aria-hidden="true">
              <circle className="watch-rotor-track" cx="50" cy="50" r="38" />
              <circle
                className="watch-rotor-arc"
                cx="50"
                cy="50"
                r="38"
                style={{
                  strokeDasharray: arcLen,
                  strokeDashoffset: arcLen - (arcLen * arcPct) / 360,
                }}
              />
              {TICKS.map((i) => {
                const major = i % 2 === 0;
                const lit = isLive && i <= activeTick;
                return (
                  <line
                    key={i}
                    x1="50"
                    y1={major ? 5 : 7}
                    x2="50"
                    y2={major ? 11 : 10}
                    transform={`rotate(${i * 15} 50 50)`}
                    className={`watch-tick ${major ? 'major' : ''} ${lit ? 'lit' : ''}`}
                  />
                );
              })}
              <g transform={`rotate(${sweepDeg} 50 50)`} className="watch-hand-group">
                <line x1="50" y1="50" x2="50" y2="14" className="watch-second-hand" />
                <circle cx="50" cy="50" r="3.2" className="watch-pinion" />
              </g>
            </svg>
          </div>

          {/* Right: Recessed 3D Digital Aperture */}
          <div className="watch-digital-window">
            <div className="watch-aperture-top">
              <span className="watch-aperture-tag">{STATE_LABEL[state]}</span>
              <span className="watch-aperture-meta">
                {format.toUpperCase()} · {QUALITY_LABEL[quality]}
              </span>
            </div>
            <span className="watch-aperture-time">{displayValue}</span>
          </div>

          {/* Sapphire Crystal Dynamic Reflection */}
          <div className="watch-sapphire-glare" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
