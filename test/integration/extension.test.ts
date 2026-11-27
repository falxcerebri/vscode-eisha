import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';

const EXTENSION_ID = 'moriyama-dev.vscode-eisha';

describe('Eisha', () => {
  it('activates and registers its commands', async () => {
    const extension = vscode.extensions.getExtension(EXTENSION_ID);
    assert.ok(extension, 'the extension is installed');
    await extension.activate();

    const commands = await vscode.commands.getCommands(true);
    const manifest = extension.packageJSON as { contributes: { commands: { command: string }[] } };
    for (const { command } of manifest.contributes.commands) {
      assert.ok(commands.includes(command), `${command} is registered`);
    }
  });

  it('binds its single-key shortcuts only while a player has the keyboard', () => {
    const extension = vscode.extensions.getExtension(EXTENSION_ID);
    const manifest = extension?.packageJSON as { contributes: { keybindings: { key: string; when?: string }[] } };
    assert.ok(manifest.contributes.keybindings.length > 0);
    for (const binding of manifest.contributes.keybindings) {
      assert.equal(binding.when, 'eisha.playerFocused', `${binding.key} is limited to the player`);
    }
  });
});
