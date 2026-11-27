import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_POSITIONS, recallPosition, rememberPosition, type StoredPosition } from '../../src/core/positions';

describe('positions', () => {
  it('remembers and recalls a position', () => {
    const list = rememberPosition([], 'file:///a.mp4', 120, 600);
    assert.equal(recallPosition(list, 'file:///a.mp4'), 120);
    assert.equal(recallPosition(list, 'file:///b.mp4'), 0);
  });

  it('replaces the earlier position of the same file', () => {
    let list = rememberPosition([], 'file:///a.mp4', 120, 600);
    list = rememberPosition(list, 'file:///a.mp4', 300, 600);
    assert.deepEqual(list, [{ key: 'file:///a.mp4', time: 300 }]);
  });

  it('forgets a file that was stopped near the start or the end', () => {
    const list = rememberPosition([], 'file:///a.mp4', 120, 600);
    assert.deepEqual(rememberPosition(list, 'file:///a.mp4', 2, 600), []);
    assert.deepEqual(rememberPosition(list, 'file:///a.mp4', 598, 600), []);
  });

  it('keeps a position when the duration is unknown', () => {
    assert.equal(recallPosition(rememberPosition([], 'file:///a.mp4', 50, 0), 'file:///a.mp4'), 50);
  });

  it('drops the oldest entries beyond the limit', () => {
    let list: StoredPosition[] = [];
    for (let i = 0; i < MAX_POSITIONS + 5; i++) {
      list = rememberPosition(list, `file:///${i}.mp4`, 100, 600);
    }
    assert.equal(list.length, MAX_POSITIONS);
    assert.equal(recallPosition(list, 'file:///0.mp4'), 0);
    assert.equal(recallPosition(list, `file:///${MAX_POSITIONS + 4}.mp4`), 100);
  });
});
