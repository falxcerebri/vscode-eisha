import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';
import { FIXTURES, assertInSync, canClick, open, startByClicking, useEngine, waitFor } from './support';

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
