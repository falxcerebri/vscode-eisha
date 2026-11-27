import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { MediaInfo } from '../../src/core/media-info';
import { planPlayback, streamVideoMime } from '../../src/core/plan';

function info(container: string, video: string | null, audio: string | null, pixelFormat = 'yuv420p'): MediaInfo {
  return {
    container: container.split(','),
    duration: 60,
    video: video ? { codec: video, width: 1280, height: 720, fps: 30, pixelFormat } : null,
    audio: audio ? { codec: audio, sampleRate: 48000, channels: 2 } : null,
  };
}

const MP4 = 'mov,mp4,m4a';
const WEBM = 'matroska,webm';
const direct = { mode: 'direct' };
const stream = { mode: 'stream' };

describe('planPlayback with ffmpeg', () => {
  it('plays H.264 in MP4 directly and converts AAC sound', () => {
    assert.deepEqual(planPlayback(info(MP4, 'h264', 'aac'), 'ffmpeg'), { video: direct, audio: stream });
  });

  it('plays MP3 and FLAC sound directly beside a direct picture', () => {
    assert.deepEqual(planPlayback(info(MP4, 'h264', 'mp3'), 'ffmpeg'), { video: direct, audio: direct });
    assert.deepEqual(planPlayback(info(MP4, 'h264', 'flac'), 'ffmpeg'), { video: direct, audio: direct });
  });

  it('converts both tracks of a VP9 and Opus WebM', () => {
    assert.deepEqual(planPlayback(info(WEBM, 'vp9', 'opus'), 'ffmpeg'), {
      video: { mode: 'stream', method: 'transcode-h264' },
      audio: stream,
    });
  });

  it('converts the sound beside a converted picture even when the editor could play it', () => {
    assert.deepEqual(planPlayback(info(WEBM, 'h264', 'mp3'), 'ffmpeg').audio, stream);
  });

  it('converts HEVC and 10-bit H.264 even inside MP4', () => {
    assert.equal(planPlayback(info(MP4, 'hevc', 'aac'), 'ffmpeg').video.mode, 'stream');
    assert.equal(planPlayback(info(MP4, 'h264', 'aac', 'yuv420p10le'), 'ffmpeg').video.mode, 'stream');
  });

  it('handles files without sound or without a picture', () => {
    assert.deepEqual(planPlayback(info(MP4, 'h264', null), 'ffmpeg'), { video: direct, audio: { mode: 'none' } });
    assert.deepEqual(planPlayback(info(MP4, null, 'aac'), 'ffmpeg'), { video: { mode: 'none' }, audio: stream });
  });
});

describe('planPlayback with the bundled converter', () => {
  it('plays H.264 in MP4 directly and converts AAC sound', () => {
    assert.deepEqual(planPlayback(info(MP4, 'h264', 'aac'), 'bundled'), { video: direct, audio: stream });
  });

  it('re-encodes VP9 as VP8 and only repackages VP8 and H.264', () => {
    assert.deepEqual(planPlayback(info(WEBM, 'vp9', 'opus'), 'bundled').video, {
      mode: 'stream',
      method: 'transcode-vp8',
    });
    assert.deepEqual(planPlayback(info(WEBM, 'vp8', 'vorbis'), 'bundled').video, {
      mode: 'stream',
      method: 'copy-vp8',
    });
    assert.deepEqual(planPlayback(info(WEBM, 'h264', 'aac'), 'bundled').video, { mode: 'stream', method: 'copy-h264' });
  });

  it('cannot convert pictures it has no decoder for', () => {
    assert.equal(planPlayback(info(MP4, 'hevc', 'aac'), 'bundled').video.mode, 'unsupported');
    assert.equal(planPlayback(info(WEBM, 'av1', 'opus'), 'bundled').video.mode, 'unsupported');
    assert.equal(planPlayback(info(WEBM, 'h264', 'aac', 'yuv420p10le'), 'bundled').video.mode, 'unsupported');
  });

  it('cannot convert sound it has no decoder for', () => {
    assert.deepEqual(planPlayback(info(MP4, 'h264', 'eac3'), 'bundled'), {
      video: direct,
      audio: { mode: 'unsupported' },
    });
  });
});

describe('streamVideoMime', () => {
  it('is MP4 for H.264 and WebM for VP8', () => {
    assert.ok(streamVideoMime('transcode-h264').startsWith('video/mp4'));
    assert.ok(streamVideoMime('copy-h264').startsWith('video/mp4'));
    assert.ok(streamVideoMime('transcode-vp8').startsWith('video/webm'));
    assert.ok(streamVideoMime('copy-vp8').startsWith('video/webm'));
  });
});
