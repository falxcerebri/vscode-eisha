/** What ffprobe reports about a file, reduced to what the player needs. */
export interface MediaInfo {
  /** Container names as ffprobe lists them, for example `['mov', 'mp4', 'm4a']`. */
  container: string[];
  /** Seconds. */
  duration: number | null;
  video: VideoInfo | null;
  audio: AudioInfo | null;
}

export interface VideoInfo {
  codec: string;
  width: number;
  height: number;
  fps: number;
  pixelFormat: string;
}

export interface AudioInfo {
  codec: string;
  sampleRate: number;
  channels: number;
}

interface ProbeStream {
  codec_type?: unknown;
  codec_name?: unknown;
  width?: unknown;
  height?: unknown;
  pix_fmt?: unknown;
  avg_frame_rate?: unknown;
  r_frame_rate?: unknown;
  sample_rate?: unknown;
  channels?: unknown;
  duration?: unknown;
  disposition?: { attached_pic?: unknown };
}

interface ProbeOutput {
  streams?: ProbeStream[];
  format?: { format_name?: unknown; duration?: unknown };
}

const DEFAULT_FPS = 30;

function positiveNumber(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Parses a rate such as `30000/1001`. */
export function parseFrameRate(value: unknown): number | null {
  if (typeof value !== 'string') {
    return null;
  }
  const [num, den = '1'] = value.split('/');
  const rate = Number(num) / Number(den);
  return Number.isFinite(rate) && rate > 0 && rate <= 1000 ? rate : null;
}

/** Reads the JSON printed by `ffprobe -print_format json -show_format -show_streams`. */
export function parseProbeOutput(json: string): MediaInfo {
  const parsed = JSON.parse(json) as ProbeOutput;
  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
  // Cover art is stored as a video stream with one picture; it is not the video.
  const video = streams.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1);
  const audio = streams.find((s) => s.codec_type === 'audio');
  const formatName = parsed.format?.format_name;

  return {
    container: typeof formatName === 'string' ? formatName.split(',') : [],
    duration: positiveNumber(parsed.format?.duration) ?? positiveNumber(video?.duration) ?? null,
    video: video
      ? {
          codec: typeof video.codec_name === 'string' ? video.codec_name : 'unknown',
          width: positiveNumber(video.width) ?? 0,
          height: positiveNumber(video.height) ?? 0,
          fps: parseFrameRate(video.avg_frame_rate) ?? parseFrameRate(video.r_frame_rate) ?? DEFAULT_FPS,
          pixelFormat: typeof video.pix_fmt === 'string' ? video.pix_fmt : '',
        }
      : null,
    audio: audio
      ? {
          codec: typeof audio.codec_name === 'string' ? audio.codec_name : 'unknown',
          sampleRate: positiveNumber(audio.sample_rate) ?? 0,
          channels: positiveNumber(audio.channels) ?? 0,
        }
      : null,
  };
}
