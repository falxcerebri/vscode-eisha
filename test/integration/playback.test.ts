import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { PlayerInspection } from '../../src/core/protocol';
import type { EishaApi } from '../../src/extension';

const EXTENSION_ID = 'moriyama-dev.vscode-eisha';
const VIEW_TYPE = 'eisha.player';
/** A path with no ffmpeg behind it, which leaves the converter that ships with the extension. */
const NO_FFMPEG = path.join(__dirname, 'no-ffmpeg-here');
/** How far the sound may be from the picture, in seconds. The player corrects beyond 0.15. */
const MAX_DRIFT = 0.25;

type Engine = 'ffmpeg' | 'bundled';

interface Fixture {
  file: string;
  video: 'direct' | 'stream';
  audio: 'direct' | 'stream';
}

// Each file is eight seconds of a counting test card with a tone. See tools/make-fixtures.sh.
const FIXTURES: Fixture[] = [
  { file: 'h264-aac.mp4', video: 'direct', audio: 'stream' },
  { file: 'h264-aac.mkv', video: 'stream', audio: 'stream' },
  { file: 'vp9-opus.webm', video: 'stream', audio: 'stream' },
];

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function api(): Promise<EishaApi> {
  const extension = vscode.extensions.getExtension<EishaApi>(EXTENSION_ID);
  assert.ok(extension, 'the extension is installed');
  return extension.activate();
}

/** Polls the player until `done` accepts its state, and fails with the last state seen otherwise. */
async function waitFor(
  what: string,
  done: (state: PlayerInspection) => boolean,
  timeout = 20000,
): Promise<PlayerInspection> {
  const eisha = await api();
  const deadline = Date.now() + timeout;
  let last: PlayerInspection | undefined;
  while (Date.now() < deadline) {
    last = await Promise.race([eisha.inspect(), sleep(2000).then(() => undefined)]);
    if (last && done(last)) {
      return last;
    }
    await sleep(150);
  }
  assert.fail(`timed out waiting for ${what}; last state: ${JSON.stringify(last)}`);
}

/** Selects the converter through the ffmpeg path setting. Returns false when that converter is not available. */
async function useEngine(engine: Engine): Promise<boolean> {
  const config = vscode.workspace.getConfiguration('eisha');
  await config.update('ffmpegPath', engine === 'bundled' ? NO_FFMPEG : undefined, vscode.ConfigurationTarget.Global);
  const eisha = await api();
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if ((await eisha.engine()) === engine) {
      return true;
    }
    await sleep(200);
  }
  return false;
}

function loaded(fixture: Fixture): (state: PlayerInspection) => boolean {
  return (state) =>
    state.phase !== 'loading' &&
    (state.phase === 'unplayable' ||
      (state.videoMode === fixture.video &&
        state.videoReadyState >= 2 &&
        (state.audioMode !== 'stream' || (state.soundBufferedSeconds ?? 0) > 1)));
}

function assertInSync(state: PlayerInspection, when: string): void {
  assert.notEqual(state.soundTime, null, `there is a converted sound track ${when}`);
  const drift = Math.abs((state.soundTime ?? 0) - state.time);
  assert.ok(drift < MAX_DRIFT, `sound is ${drift.toFixed(3)}s from the picture ${when}`);
}

function xdotool(...args: string[]): string {
  return execFileSync('xdotool', args, { encoding: 'utf8', timeout: 5000 }).trim();
}

/**
 * The editor refuses to start sound until the page has had a real click, and
 * an extension cannot make one. Under X11 `xdotool` can; elsewhere the tests
 * that need sound to run are skipped.
 */
function canClick(): boolean {
  if (process.platform !== 'linux' || !process.env.DISPLAY) {
    return false;
  }
  try {
    xdotool('version');
    return true;
  } catch {
    return false;
  }
}

/** Clicks the middle of the editor window, which is inside the player once the side bars are closed. */
function clickPlayer(): void {
  const window = xdotool('search', '--onlyvisible', '--class', 'code').split('\n').pop() ?? '';
  const geometry = xdotool('getwindowgeometry', '--shell', window);
  const size = (name: string): number => Number(new RegExp(`^${name}=(\\d+)$`, 'm').exec(geometry)?.[1] ?? 0);
  const x = Math.round(size('WIDTH') / 2);
  const y = Math.round(size('HEIGHT') / 2);
  xdotool('windowfocus', window);
  xdotool('mousemove', '--window', window, String(x), String(y), 'click', '1');
}

/** Starts playback the way a user does. A click sent while the editor is still settling can get lost, so it is repeated. */
async function startByClicking(): Promise<void> {
  const eisha = await api();
  for (let attempt = 1; attempt <= 3; attempt++) {
    clickPlayer();
    const deadline = Date.now() + 2500;
    while (Date.now() < deadline) {
      const state = await eisha.inspect();
      if (state && !state.paused) {
        return;
      }
      await sleep(100);
    }
  }
  assert.fail('the player did not start after three clicks');
}

async function open(fixture: Fixture): Promise<PlayerInspection> {
  const extension = vscode.extensions.getExtension(EXTENSION_ID);
  assert.ok(extension);
  const uri = vscode.Uri.file(path.join(extension.extensionPath, 'test', 'fixtures', fixture.file));
  await vscode.commands.executeCommand('vscode.openWith', uri, VIEW_TYPE);
  const ready = await waitFor(`${fixture.file} to load`, loaded(fixture));
  assert.equal(ready.phase, 'init', `the video is playable (${ready.message ?? 'no message'})`);
  return ready;
}

describe('Playback', function () {
  this.timeout(60000);

  before(async () => {
    for (const command of ['closeSidebar', 'closeAuxiliaryBar', 'closePanel']) {
      await vscode.commands.executeCommand(`workbench.action.${command}`);
    }
  });

  after(async () => {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    await vscode.workspace.getConfiguration('eisha').update('ffmpegPath', undefined, vscode.ConfigurationTarget.Global);
  });

  for (const engine of ['bundled', 'ffmpeg'] as const) {
    describe(`with the ${engine === 'bundled' ? 'built-in converter' : 'installed ffmpeg'}`, () => {
      let available = false;

      before(async () => {
        available = await useEngine(engine);
        // The built-in converter is always there; ffmpeg may not be installed.
        assert.ok(available || engine === 'ffmpeg', 'the built-in converter loads');
      });

      afterEach(async () => {
        await vscode.commands.executeCommand('workbench.action.closeAllEditors');
      });

      for (const fixture of FIXTURES) {
        it(`loads ${fixture.file} and moves to a new position`, async function () {
          if (!available) {
            this.skip();
          }
          const ready = await open(fixture);
          assert.equal(ready.audioMode, fixture.audio);
          assert.ok(Math.abs(ready.duration - 8) < 0.3, `duration is about 8s, got ${ready.duration}`);
          assert.ok(ready.videoWidth > 0, 'the picture has been decoded');
          assert.ok(ready.paused, 'nothing plays before the user asks');

          await vscode.commands.executeCommand('eisha.jumpToPercent', 50);
          const moved = await waitFor(
            'the picture at the middle of the video',
            (state) => Math.abs(state.time - state.duration / 2) < 0.2 && state.videoReadyState >= 2,
          );
          assert.ok(moved.paused, 'a seek does not start playback');
        });

        it(`plays ${fixture.file} in step with its sound`, async function () {
          if (!available || !canClick()) {
            this.skip();
          }
          await open(fixture);

          await startByClicking();
          const playing = await waitFor(
            'the video to play past the first second',
            (state) => !state.paused && state.soundPaused === false && state.time > 1,
          );
          assertInSync(playing, 'while playing');

          await vscode.commands.executeCommand('eisha.jumpToPercent', 50);
          const resumed = await waitFor(
            'the video to play on from the middle',
            (state) => !state.paused && state.soundPaused === false && state.time > 4.5 && state.time < 7,
          );
          assertInSync(resumed, 'after a seek');
        });
      }
    });
  }
});
