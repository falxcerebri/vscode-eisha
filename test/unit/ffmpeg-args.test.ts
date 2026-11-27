import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { audioStreamArgs, probeArgs, videoStreamArgs } from '../../src/core/ffmpeg-args';

describe('audioStreamArgs', () => {
  it('writes an MP3 stream of the first sound track to stdout', () => {
    const args = audioStreamArgs('/videos/a.mp4', 0, 44100);
    assert.deepEqual(args.slice(-3), ['-f', 'mp3', 'pipe:1']);
    assert.ok(args.join(' ').includes('-map 0:a:0'));
    assert.ok(args.includes('libmp3lame'));
    assert.ok(!args.includes('-ss'));
    assert.ok(!args.includes('-ar'));
  });

  it('seeks before the input so the start is fast', () => {
    const args = audioStreamArgs('/videos/a.mp4', 615.5, 48000);
    assert.ok(args.indexOf('-ss') < args.indexOf('-i'));
    assert.equal(args[args.indexOf('-ss') + 1], '615.500');
  });

  it('resamples rates MP3 cannot carry', () => {
    const args = audioStreamArgs('/videos/a.mp4', 0, 96000);
    assert.equal(args[args.indexOf('-ar') + 1], '48000');
    assert.ok(audioStreamArgs('/videos/a.mp4', 0, 0).includes('-ar'));
  });
});

describe('videoStreamArgs', () => {
  it('writes fragmented H.264 MP4 without sound to stdout', () => {
    const args = videoStreamArgs('/videos/a.webm', 12);
    assert.deepEqual(args.slice(-3), ['-f', 'mp4', 'pipe:1']);
    assert.ok(args.includes('libx264'));
    assert.ok(args.includes('-an'));
    assert.ok(args[args.indexOf('-movflags') + 1].includes('empty_moov'));
  });
});

describe('file names', () => {
  it('are passed as plain files, whatever they look like', () => {
    const name = '/videos/concat:a|b -y.mp4';
    for (const args of [audioStreamArgs(name, 0, 44100), videoStreamArgs(name, 0), probeArgs(name)]) {
      assert.ok(args.includes(`file:${name}`));
      assert.ok(!args.includes(name));
    }
  });
});
