import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { audioStreamArgs, fileEndpoints, probeArgs, videoStreamArgs } from '../../src/core/ffmpeg-args';

const file = fileEndpoints('/videos/a.mp4');
const virtual = { input: 'input', output: 'output' };

describe('audioStreamArgs', () => {
  it('writes an MP3 stream of the first sound track to stdout', () => {
    const args = audioStreamArgs(file, 0, 44100);
    assert.deepEqual(args.slice(-3), ['-f', 'mp3', 'pipe:1']);
    assert.ok(args.join(' ').includes('-map 0:a:0'));
    assert.ok(args.includes('libmp3lame'));
    assert.ok(!args.includes('-ss'));
    assert.ok(!args.includes('-ar'));
  });

  it('seeks before the input so the start is fast', () => {
    const args = audioStreamArgs(file, 615.5, 48000);
    assert.ok(args.indexOf('-ss') < args.indexOf('-i'));
    assert.equal(args[args.indexOf('-ss') + 1], '615.500');
  });

  it('resamples rates MP3 cannot carry', () => {
    const args = audioStreamArgs(file, 0, 96000);
    assert.equal(args[args.indexOf('-ar') + 1], '48000');
    assert.ok(audioStreamArgs(file, 0, 0).includes('-ar'));
  });

  it('uses the names it is given for the bundled converter', () => {
    const args = audioStreamArgs(virtual, 0, 44100);
    assert.equal(args[args.indexOf('-i') + 1], 'input');
    assert.equal(args.at(-1), 'output');
  });
});

describe('videoStreamArgs', () => {
  it('re-encodes to fragmented H.264 MP4 without sound', () => {
    const args = videoStreamArgs(file, 12, 'transcode-h264');
    assert.deepEqual(args.slice(-3), ['-f', 'mp4', 'pipe:1']);
    assert.ok(args.includes('libx264'));
    assert.ok(args.includes('-an'));
    assert.ok(args[args.indexOf('-movflags') + 1].includes('empty_moov'));
  });

  it('re-encodes to VP8 WebM for the bundled converter', () => {
    const args = videoStreamArgs(virtual, 0, 'transcode-vp8');
    assert.deepEqual(args.slice(-3), ['-f', 'webm', 'output']);
    assert.ok(args.includes('libvpx'));
  });

  it('only repackages when asked to copy', () => {
    for (const method of ['copy-h264', 'copy-vp8'] as const) {
      const args = videoStreamArgs(virtual, 0, method);
      assert.equal(args[args.indexOf('-c:v') + 1], 'copy');
    }
    assert.ok(videoStreamArgs(virtual, 0, 'copy-h264').includes('mp4'));
    assert.ok(videoStreamArgs(virtual, 0, 'copy-vp8').includes('webm'));
  });
});

describe('file names', () => {
  it('are passed as plain files, whatever they look like', () => {
    const name = '/videos/concat:a|b -y.mp4';
    const endpoints = fileEndpoints(name);
    for (const args of [
      audioStreamArgs(endpoints, 0, 44100),
      videoStreamArgs(endpoints, 0, 'transcode-h264'),
      probeArgs(name),
    ]) {
      assert.ok(args.includes(`file:${name}`));
      assert.ok(!args.includes(name));
    }
  });
});
