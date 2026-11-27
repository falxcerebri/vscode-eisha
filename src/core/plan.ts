import type { MediaInfo } from './media-info';

/** What does the converting: the ffmpeg installed on the machine, or the smaller converter that ships with Eisha. */
export type Engine = 'ffmpeg' | 'bundled';

/**
 * How the picture reaches the player.
 *
 * - `direct`: the editor's own decoder plays it from the file.
 * - `stream`: converted while it plays. `copy-*` only repackages the track, `transcode-*` re-encodes it.
 * - `unsupported`: the engine cannot convert this format.
 */
export type VideoPlan =
  { mode: 'direct' } | { mode: 'stream'; method: VideoMethod } | { mode: 'none' } | { mode: 'unsupported' };

export type VideoMethod = 'transcode-h264' | 'transcode-vp8' | 'copy-h264' | 'copy-vp8';

export type AudioPlan = { mode: 'direct' } | { mode: 'stream' } | { mode: 'none' } | { mode: 'unsupported' };

export interface PlaybackPlan {
  video: VideoPlan;
  audio: AudioPlan;
}

/** MIME types the converted tracks are sent as. All are playable through Media Source Extensions in VS Code. */
export const STREAM_AUDIO_MIME = 'audio/mpeg';
const STREAM_VIDEO_MIME: Record<VideoMethod, string> = {
  'transcode-h264': 'video/mp4; codecs="avc1.640028"',
  'copy-h264': 'video/mp4; codecs="avc1.640028"',
  'transcode-vp8': 'video/webm; codecs="vp8"',
  'copy-vp8': 'video/webm; codecs="vp8"',
};

export function streamVideoMime(method: VideoMethod): string {
  return STREAM_VIDEO_MIME[method];
}

// VS Code's bundled decoders: H.264 video, and MP3 or FLAC sound, inside an MP4 or MOV file.
// AAC and Opus sound, VP9, HEVC and AV1 video, and WebM or Matroska files are not among them.
const DIRECT_CONTAINERS = new Set(['mp4', 'mov', 'm4a', '3gp']);
const DIRECT_PIXEL_FORMATS = new Set(['yuv420p', 'yuvj420p']);
const DIRECT_AUDIO_CODECS = new Set(['mp3', 'flac']);

/** Sound formats the bundled converter can decode. */
const BUNDLED_AUDIO_CODECS = new Set([
  'aac',
  'opus',
  'vorbis',
  'mp3',
  'ac3',
  'flac',
  'alac',
  'pcm_s16le',
  'pcm_s24le',
  'pcm_f32le',
]);

function planVideo(info: MediaInfo, engine: Engine): VideoPlan {
  const video = info.video;
  if (!video) {
    return { mode: 'none' };
  }
  const plainH264 = video.codec === 'h264' && DIRECT_PIXEL_FORMATS.has(video.pixelFormat);
  if (plainH264 && info.container.some((name) => DIRECT_CONTAINERS.has(name))) {
    return { mode: 'direct' };
  }
  if (engine === 'ffmpeg') {
    return { mode: 'stream', method: 'transcode-h264' };
  }
  // The bundled converter has no H.264 encoder and decodes only VP8 and VP9.
  if (plainH264) {
    return { mode: 'stream', method: 'copy-h264' };
  }
  if (video.codec === 'vp8') {
    return { mode: 'stream', method: 'copy-vp8' };
  }
  if (video.codec === 'vp9') {
    return { mode: 'stream', method: 'transcode-vp8' };
  }
  return { mode: 'unsupported' };
}

export function planPlayback(info: MediaInfo, engine: Engine): PlaybackPlan {
  const video = planVideo(info, engine);
  if (!info.audio) {
    return { video, audio: { mode: 'none' } };
  }
  // A converted picture has no sound track of its own, so the sound is always converted with it.
  if (video.mode === 'direct' && DIRECT_AUDIO_CODECS.has(info.audio.codec)) {
    return { video, audio: { mode: 'direct' } };
  }
  if (engine === 'bundled' && !BUNDLED_AUDIO_CODECS.has(info.audio.codec)) {
    return { video, audio: { mode: 'unsupported' } };
  }
  return { video, audio: { mode: 'stream' } };
}
