export type RecordingState = 'idle' | 'countdown' | 'recording' | 'paused' | 'converting' | 'done';
export type ExportFormat = 'mp4' | 'webm';
export type Quality = 'low' | 'medium' | 'high';
export type RecorderMode = 'native-mp4' | 'remux-h264' | 'transcode-mp4' | 'native-webm';
export type FitMode = 'blur' | 'cover' | 'contain';
export type FrameStyle = 'none' | 'studio';

export interface DevicePreset {
  id: string;
  label: string;
  ratio: string;
  width: number;
  height: number;
  icon: string;
}

export const DEVICE_PRESETS: DevicePreset[] = [
  { id: 'desktop-1080', label: 'Desktop HD', ratio: '16:9', width: 1920, height: 1080, icon: '🖥️' },
  { id: 'desktop-720', label: 'Desktop 720p', ratio: '16:9', width: 1280, height: 720, icon: '💻' },
  { id: 'mobile-9-16', label: 'Mobile / Reels', ratio: '9:16', width: 1080, height: 1920, icon: '📱' },
  { id: 'square-1-1', label: 'Square', ratio: '1:1', width: 1080, height: 1080, icon: '⬜' },
  { id: 'portrait-4-5', label: 'Social Feed', ratio: '4:5', width: 1080, height: 1350, icon: '📲' },
  { id: 'tablet-4-3', label: 'Tablet', ratio: '4:3', width: 1440, height: 1080, icon: '📟' },
];

export interface Recording {
  id: string;
  url: string;
  blob: Blob;
  name: string;
  duration: number;
  size: number;
  timestamp: number;
  format: ExportFormat;
}

export const BITRATE_MAP: Record<Quality, number> = {
  low: 2_500_000,
  medium: 5_000_000,
  high: 10_000_000,
};

export const CRF_MAP: Record<Quality, string> = {
  low: '30',
  medium: '24',
  high: '19',
};

export function formatDuration(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function generateId(): string {
  return `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function sanitizeFilename(name: string): string {
  return name.trim().replace(/[<>:"/\\|?*]+/g, '_').replace(/\s+/g, '_') || 'ultrarec_recording';
}

export function detectRecorderConfig(format: ExportFormat): { mode: RecorderMode; mimeType: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { mode: 'native-webm', mimeType: 'video/webm' };
  }

  if (format === 'mp4') {
    const nativeMp4 = [
      'video/mp4;codecs=avc1.64002A,mp4a.40.2',
      'video/mp4;codecs=avc1.4D4028,mp4a.40.2',
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4;codecs=h264,aac',
      'video/mp4',
    ].find(t => MediaRecorder.isTypeSupported(t));
    if (nativeMp4) return { mode: 'native-mp4', mimeType: nativeMp4 };

    const h264Webm = [
      'video/webm;codecs=h264,opus',
      'video/webm;codecs=h264',
    ].find(t => MediaRecorder.isTypeSupported(t));
    if (h264Webm) return { mode: 'remux-h264', mimeType: h264Webm };

    const fallbackWebm = [
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9,opus',
      'video/webm',
    ].find(t => MediaRecorder.isTypeSupported(t)) ?? 'video/webm';
    return { mode: 'transcode-mp4', mimeType: fallbackWebm };
  }

  const webm = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ].find(t => MediaRecorder.isTypeSupported(t)) ?? 'video/webm';
  return { mode: 'native-webm', mimeType: webm };
}

/** Trigger a browser download for a Blob and revoke its temporary object URL. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Render the current frame of a video element into a PNG Blob. */
function videoFrameToBlob(video: HTMLVideoElement): Promise<Blob | null> {
  if (!video.videoWidth || !video.videoHeight) return Promise.resolve(null);
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

/** Capture the current frame of a video element as a PNG download. */
export async function captureVideoFrame(video: HTMLVideoElement, filename: string): Promise<void> {
  const blob = await videoFrameToBlob(video);
  if (blob) downloadBlob(blob, `${sanitizeFilename(filename)}_frame.png`);
}

/** Copy the current frame of a video element directly to the system clipboard as PNG. */
export async function copyVideoFrameToClipboard(video: HTMLVideoElement): Promise<boolean> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return false;
  const blob = await videoFrameToBlob(video);
  if (!blob) return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}
