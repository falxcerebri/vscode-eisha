import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { restoredVideos, stillRestored } from '../../src/core/restored';

describe('restoredVideos', () => {
  it('is what is open now and was open last time', () => {
    assert.deepEqual([...restoredVideos(['a', 'b'], ['b', 'c'])], ['b']);
  });

  it('is empty when nothing was open last time', () => {
    assert.deepEqual([...restoredVideos([], ['a'])], []);
  });

  it('is empty when nothing is open now', () => {
    assert.deepEqual([...restoredVideos(['a'], [])], []);
  });
});

describe('stillRestored', () => {
  it('forgets a video once it is closed', () => {
    const restored = new Set(['a', 'b']);
    assert.deepEqual([...stillRestored(restored, ['a', 'c'])], ['a']);
  });

  it('does not take in a video opened later', () => {
    assert.deepEqual([...stillRestored(new Set<string>(), ['a'])], []);
  });
});
