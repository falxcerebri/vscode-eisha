import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildIssueBody, buildIssueUrl, torontoTimestamp, type FeedbackEnvironment } from '../../src/core/feedback';

const env: FeedbackEnvironment = {
  extensionVersion: '0.1.0',
  editor: 'Visual Studio Code 1.144.0',
  os: 'Linux 6.8.0 (x64)',
  remote: 'ssh-remote',
  language: 'ja',
  ffmpeg: 'ffmpeg version 6.1.1',
  lastVideo: 'mp4: h264 + aac',
};
const headings = { first: 'What happened', second: 'What I expected' };
// 2026-01-15 17:30 UTC is 12:30 in Toronto.
const now = new Date(Date.UTC(2026, 0, 15, 17, 30));

describe('torontoTimestamp', () => {
  it('gives the local time in Toronto', () => {
    assert.equal(torontoTimestamp(now), '2026-01-15 12:30 (America/Toronto)');
  });
});

describe('buildIssueBody', () => {
  it('lists the versions, the platform and the formats', () => {
    const body = buildIssueBody(headings, env, now);
    assert.ok(body.startsWith('## What happened\n'));
    assert.ok(body.includes('- Eisha: 0.1.0'));
    assert.ok(body.includes('- Converter: ffmpeg version 6.1.1'));
    assert.ok(body.includes('- Last video: mp4: h264 + aac'));
    assert.ok(body.includes('- Remote: ssh-remote'));
    assert.ok(body.includes('- UI language: ja'));
  });

  it('says so when a converter or a video is missing', () => {
    const body = buildIssueBody(headings, { ...env, ffmpeg: undefined, lastVideo: undefined, remote: undefined }, now);
    assert.ok(body.includes('- Converter: none'));
    assert.ok(body.includes('- Last video: none'));
    assert.ok(body.includes('- Remote: none'));
  });
});

describe('buildIssueUrl', () => {
  it('opens a new issue with the body filled in', () => {
    const url = buildIssueUrl('issue', headings, env, now);
    assert.ok(url.startsWith('https://github.com/moriyama-dev/vscode-eisha/issues/new?body='));
    assert.ok(!url.includes('labels='));
    assert.ok(decodeURIComponent(url).includes('## What I expected'));
  });

  it('labels a feature request', () => {
    assert.ok(buildIssueUrl('feature', headings, env, now).endsWith('&labels=enhancement'));
  });
});
