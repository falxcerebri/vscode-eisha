import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { MediaInfo } from '../../src/core/media-info';
import { planPlayback, planWithoutFfmpeg } from '../../src/core/plan';

function info(container: string, video: string | null, audio: string | null, pixelFormat = 'yuv420p'): MediaInfo {
  return {
    container: container.split(','),
    duration: 60,
    video: video ? { codec: video, width: 1280, height: 720, fps: 30, pixelFormat } : null,
    audio: audio ? { codec: audio, sampleRate: 48000, channels: 2 } : null,
  };
}

describe('planPlayback', () => {
  it('plays H.264 in MP4 directly and converts AAC sound', () => {
    assert.deepEqual(planPlayback(info('mov,mp4,m4a', 'h264', 'aac')), { video: 'direct', audio: 'stream' });
  });

  it('plays MP3 and FLAC sound directly beside a direct picture', () => {
    assert.deepEqual(planPlayback(info('mov,mp4,m4a', 'h264', 'mp3')), { video: 'direct', audio: 'direct' });
    assert.deepEqual(planPlayback(info('mov,mp4,m4a', 'h264', 'flac')), { video: 'direct', audio: 'direct' });
  });

  it('converts both tracks of a VP9 and Opus WebM', () => {
    assert.deepEqual(planPlayback(info('matroska,webm', 'vp9', 'opus')), { video: 'stream', audio: 'stream' });
  });

  it('converts H.264 outside MP4, with its sound', () => {
    assert.deepEqual(planPlayback(info('matroska,webm', 'h264', 'mp3')), { video: 'stream', audio: 'stream' });
  });

  it('converts HEVC and 10-bit H.264 even inside MP4', () => {
    assert.equal(planPlayback(info('mov,mp4,m4a', 'hevc', 'aac')).video, 'stream');
    assert.equal(planPlayback(info('mov,mp4,m4a', 'h264', 'aac', 'yuv420p10le')).video, 'stream');
  });

  it('handles files without sound or without a picture', () => {
    assert.deepEqual(planPlayback(info('mov,mp4,m4a', 'h264', null)), { video: 'direct', audio: 'none' });
    assert.deepEqual(planPlayback(info('matroska,webm', 'vp9', null)), { video: 'stream', audio: 'none' });
    assert.deepEqual(planPlayback(info('mov,mp4,m4a', null, 'aac')), { video: 'none', audio: 'stream' });
  });
});

describe('planWithoutFfmpeg', () => {
  it('opens only the containers the editor can read', () => {
    assert.deepEqual(planWithoutFfmpeg('.MP4'), { video: 'direct', audio: 'direct' });
    assert.deepEqual(planWithoutFfmpeg('.mov'), { video: 'direct', audio: 'direct' });
    assert.equal(planWithoutFfmpeg('.webm'), null);
    assert.equal(planWithoutFfmpeg('.mkv'), null);
  });
});
