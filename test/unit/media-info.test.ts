import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseFrameRate, parseProbeOutput } from '../../src/core/media-info';

const MP4 = JSON.stringify({
  streams: [
    {
      codec_type: 'video',
      codec_name: 'h264',
      width: 854,
      height: 480,
      pix_fmt: 'yuv420p',
      avg_frame_rate: '30000/1001',
      disposition: { attached_pic: 0 },
    },
    { codec_type: 'audio', codec_name: 'aac', sample_rate: '44100', channels: 2 },
  ],
  format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: '1991.459410' },
});

describe('parseFrameRate', () => {
  it('reads fractions and whole numbers', () => {
    assert.equal(parseFrameRate('30000/1001')?.toFixed(3), '29.970');
    assert.equal(parseFrameRate('25'), 25);
  });

  it('rejects what is not a usable rate', () => {
    assert.equal(parseFrameRate('0/0'), null);
    assert.equal(parseFrameRate('90000/1'), null);
    assert.equal(parseFrameRate(undefined), null);
  });
});

describe('parseProbeOutput', () => {
  it('reads the container, duration and the first video and sound tracks', () => {
    const info = parseProbeOutput(MP4);
    assert.deepEqual(info.container, ['mov', 'mp4', 'm4a', '3gp', '3g2', 'mj2']);
    assert.equal(info.duration, 1991.45941);
    assert.equal(info.video?.codec, 'h264');
    assert.equal(info.video?.width, 854);
    assert.equal(info.video?.pixelFormat, 'yuv420p');
    assert.equal(info.video?.fps.toFixed(2), '29.97');
    assert.deepEqual(info.audio, { codec: 'aac', sampleRate: 44100, channels: 2 });
  });

  it('does not take cover art for the video', () => {
    const info = parseProbeOutput(
      JSON.stringify({
        streams: [
          { codec_type: 'video', codec_name: 'mjpeg', disposition: { attached_pic: 1 } },
          { codec_type: 'audio', codec_name: 'aac', sample_rate: '48000', channels: 2 },
        ],
        format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2' },
      }),
    );
    assert.equal(info.video, null);
    assert.equal(info.audio?.codec, 'aac');
    assert.equal(info.duration, null);
  });

  it('falls back to 30 frames a second and tolerates missing fields', () => {
    const info = parseProbeOutput(JSON.stringify({ streams: [{ codec_type: 'video' }] }));
    assert.equal(info.video?.fps, 30);
    assert.equal(info.video?.codec, 'unknown');
    assert.deepEqual(info.container, []);
  });

  it('throws on output that is not JSON', () => {
    assert.throws(() => parseProbeOutput('not json'));
  });
});
