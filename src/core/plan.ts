import type { MediaInfo } from './media-info';

/**
 * How each track reaches the player.
 *
 * - `direct`: the editor's own decoder plays it from the file.
 * - `stream`: ffmpeg converts it while it plays.
 * - `none`: the file has no such track.
 */
export interface PlaybackPlan {
  video: 'direct' | 'stream' | 'none';
  audio: 'direct' | 'stream' | 'none';
}

/** MIME types the converted tracks are sent as. Both are playable through Media Source Extensions in VS Code. */
export const STREAM_VIDEO_MIME = 'video/mp4; codecs="avc1.640028"';
export const STREAM_AUDIO_MIME = 'audio/mpeg';

// VS Code's bundled decoders: H.264 video, and MP3 or FLAC sound, inside an MP4 or MOV file.
// AAC and Opus sound, VP9, HEVC and AV1 video, and WebM or Matroska files are not among them.
const DIRECT_CONTAINERS = new Set(['mp4', 'mov', 'm4a', '3gp']);
const DIRECT_VIDEO_CODECS = new Set(['h264']);
const DIRECT_PIXEL_FORMATS = new Set(['yuv420p', 'yuvj420p']);
const DIRECT_AUDIO_CODECS = new Set(['mp3', 'flac']);

export function planPlayback(info: MediaInfo): PlaybackPlan {
  if (!info.video) {
    return { video: 'none', audio: info.audio ? 'stream' : 'none' };
  }
  const directContainer = info.container.some((name) => DIRECT_CONTAINERS.has(name));
  const directVideo =
    directContainer && DIRECT_VIDEO_CODECS.has(info.video.codec) && DIRECT_PIXEL_FORMATS.has(info.video.pixelFormat);

  if (!info.audio) {
    return { video: directVideo ? 'direct' : 'stream', audio: 'none' };
  }
  // A converted picture has no sound track of its own, so the sound is always converted with it.
  const directAudio = directVideo && DIRECT_AUDIO_CODECS.has(info.audio.codec);
  return { video: directVideo ? 'direct' : 'stream', audio: directAudio ? 'direct' : 'stream' };
}

/** The plan when ffmpeg is missing: only what the editor can open by itself, judged by the file extension. */
export function planWithoutFfmpeg(extension: string): PlaybackPlan | null {
  return ['.mp4', '.m4v', '.mov'].includes(extension.toLowerCase()) ? { video: 'direct', audio: 'direct' } : null;
}
