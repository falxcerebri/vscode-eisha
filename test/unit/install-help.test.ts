import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { commonFfmpegFolders, installCommand } from '../../src/core/install-help';

describe('installCommand', () => {
  it('names the usual package manager of each platform', () => {
    assert.equal(installCommand('linux'), 'sudo apt install ffmpeg');
    assert.equal(installCommand('darwin'), 'brew install ffmpeg');
    assert.equal(installCommand('win32'), 'winget install Gyan.FFmpeg');
    assert.equal(installCommand('freebsd'), null);
  });
});

describe('commonFfmpegFolders', () => {
  it('includes both Homebrew prefixes on macOS', () => {
    const folders = commonFfmpegFolders('darwin', {});
    assert.ok(folders.includes('/opt/homebrew/bin'));
    assert.ok(folders.includes('/usr/local/bin'));
  });

  it('builds the Windows folders from the environment and skips what is not set', () => {
    const folders = commonFfmpegFolders('win32', { LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local' });
    assert.ok(folders.includes('C:\\Users\\me\\AppData\\Local\\Microsoft\\WinGet\\Links'));
    assert.ok(folders.every((folder) => !folder.includes('undefined')));
  });
});
