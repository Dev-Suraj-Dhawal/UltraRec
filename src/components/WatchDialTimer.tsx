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

const TICKS = Array.from({ length: 60 }, (_, i) => i);

export function WatchDialTimer({
  state,
  elapsed,
  countdown,
  convertProgress,
  format,
  quality,
  audioLevel,
}: WatchDialTimerProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 30 });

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
  const activeSeconds = elapsed % 60;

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
          rx: Number(((0.5 - ny) * 10).toFixed(2)),
          ry: Number(((nx - 0.5) * 10).toFixed(2)),
          gx: Math.round(nx * 100),
          gy: Math.round(ny * 100),
        });
      }}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0, gx: 50, gy: 30 })}
    >
      {/* Machined 3D Bezel & Crown Accent */}
      <div className="watch-crown" aria-hidden="true" />
      <div className="watch-bezel">
        {/* Sunburst Guilloché Dial Face */}
        <div className="watch-dial">
          {/* 60-Tick Chapter Ring & Sweeping Automatic Hand */}
          <svg className="watch-ticks-svg" viewBox="0 0 200 200" aria-hidden="true">
            <circle className="watch-rotor-track" cx="100" cy="100" r="88" />
            <circle
              className="watch-rotor-arc"
              cx="100"
              cy="100"
              r="88"
              style={{
                strokeDasharray: 553,
                strokeDashoffset: 553 - (553 * (sweepDeg % 360 || (state === 'converting' && convertProgress === 100 ? 360 : 0))) / 360,
              }}
            />
            {TICKS.map((i) => {
              const major = i % 5 === 0;
              const lit = isLive && i <= activeSeconds;
              return (
                <line
                  key={i}
                  x1="100"
                  y1={major ? 10 : 13}
                  x2="100"
                  y2={major ? 19 : 17}
                  transform={`rotate(${i * 6} 100 100)`}
                  className={`watch-tick ${major ? 'major' : ''} ${lit ? 'lit' : ''}`}
                />
              );
            })}
            {/* Automatic Sweeping Second Hand */}
            <g transform={`rotate(${sweepDeg} 100 100)`} className="watch-hand-group">
              <line x1="100" y1="100" x2="100" y2="22" className="watch-second-hand" />
              <circle cx="100" cy="100" r="3.5" className="watch-pinion" />
            </g>
          </svg>

          {/* Recessed 3D Digital Dial Aperture */}
          <div className="watch-digital-window">
            <span className="watch-aperture-tag">{STATE_LABEL[state]}</span>
            <span className="watch-aperture-time">{displayValue}</span>
            <span className="watch-aperture-meta">
              {format.toUpperCase()} · {QUALITY_LABEL[quality]}
            </span>
          </div>

          {/* Sapphire Crystal Dynamic Reflection */}
          <div className="watch-sapphire-glare" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
