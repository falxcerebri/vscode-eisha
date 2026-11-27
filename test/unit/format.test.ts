import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatSpeed, formatTime } from '../../src/core/format';

describe('formatTime', () => {
  it('shows minutes and seconds', () => {
    assert.equal(formatTime(0, false), '0:00');
    assert.equal(formatTime(65.9, false), '1:05');
  });

  it('shows hours when asked or needed', () => {
    assert.equal(formatTime(65, true), '0:01:05');
    assert.equal(formatTime(3725, false), '1:02:05');
  });

  it('treats values that are not a time as zero', () => {
    assert.equal(formatTime(NaN, false), '0:00');
    assert.equal(formatTime(-3, false), '0:00');
  });
});

describe('formatSpeed', () => {
  it('drops trailing zeros', () => {
    assert.equal(formatSpeed(1), '1×');
    assert.equal(formatSpeed(1.5), '1.5×');
    assert.equal(formatSpeed(1.25), '1.25×');
  });
});
