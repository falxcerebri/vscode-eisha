import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_SPEEDS, clampSpeed, sanitizeSettings, sanitizeSpeeds, stepSpeed } from '../../src/core/settings';

describe('sanitizeSpeeds', () => {
  it('sorts, removes duplicates and drops values outside 0.1 to 4', () => {
    assert.deepEqual(sanitizeSpeeds([2, 1, 1, 0.05, 8, 'fast', 1.5]), [1, 1.5, 2]);
  });

  it('falls back to the defaults when nothing usable is left', () => {
    assert.deepEqual(sanitizeSpeeds([]), DEFAULT_SPEEDS);
    assert.deepEqual(sanitizeSpeeds('1,2'), DEFAULT_SPEEDS);
  });
});

describe('sanitizeSettings', () => {
  it('uses the defaults for missing or wrong values', () => {
    assert.deepEqual(sanitizeSettings({ seekStep: 'x', largeSeekStep: undefined }), {
      seekStep: 5,
      largeSeekStep: 10,
      speeds: DEFAULT_SPEEDS,
      autoplay: true,
    });
  });

  it('keeps valid values and clamps the rest', () => {
    const settings = sanitizeSettings({ seekStep: 2.5, largeSeekStep: 99999, speeds: [1, 3], autoplay: false });
    assert.equal(settings.seekStep, 2.5);
    assert.equal(settings.largeSeekStep, 3600);
    assert.deepEqual(settings.speeds, [1, 3]);
    assert.equal(settings.autoplay, false);
  });
});

describe('stepSpeed', () => {
  const speeds = [0.5, 1, 1.5, 2];

  it('moves to the next speed in the list', () => {
    assert.equal(stepSpeed(speeds, 1, 1), 1.5);
    assert.equal(stepSpeed(speeds, 1, -1), 0.5);
  });

  it('stays at the ends', () => {
    assert.equal(stepSpeed(speeds, 2, 1), 2);
    assert.equal(stepSpeed(speeds, 0.5, -1), 0.5);
  });

  it('starts from a speed that is not in the list', () => {
    assert.equal(stepSpeed(speeds, 1.25, 1), 1.5);
    assert.equal(stepSpeed(speeds, 1.25, -1), 1);
  });
});

describe('clampSpeed', () => {
  it('keeps speeds inside the range the player supports', () => {
    assert.equal(clampSpeed(10), 4);
    assert.equal(clampSpeed(0), 0.1);
    assert.equal(clampSpeed('2'), 1);
    assert.equal(clampSpeed(undefined, 1.5), 1.5);
  });
});
