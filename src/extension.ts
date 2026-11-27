import * as vscode from 'vscode';
import { installCommand } from './core/install-help';
import type { PlayerCommand } from './core/protocol';
import { openIssue, openRepository } from './feedback';
import { PlayerProvider, VIEW_TYPE } from './provider';
import { Services } from './services';

const PLAYER_COMMANDS: PlayerCommand[] = [
  'togglePlay',
  'seekBackward',
  'seekForward',
  'seekBackwardLarge',
  'seekForwardLarge',
  'frameBackward',
  'frameForward',
  'jumpToStart',
  'jumpToPercent',
  'speedUp',
  'speedDown',
  'resetSpeed',
  'volumeUp',
  'volumeDown',
  'toggleMute',
  'toggleFullscreen',
];

/** Explains how to install ffmpeg on the machine the videos are on, and offers to copy the command. */
async function showInstallHelp(services: Services, provider: PlayerProvider): Promise<void> {
  const command = installCommand(process.platform);
  const where = vscode.env.remoteName
    ? vscode.l10n.t('Install ffmpeg on the remote machine, where the videos are.')
    : vscode.l10n.t('Install ffmpeg on this machine.');
  const how = command
    ? vscode.l10n.t('Run this command in a terminal, then choose "Look Again":')
    : vscode.l10n.t('Install it with your package manager, then choose "Look Again".');
  const copy = vscode.l10n.t('Copy Command');
  const lookAgain = vscode.l10n.t('Look Again');
  const website = vscode.l10n.t('Open ffmpeg.org');

  const choice = await vscode.window.showInformationMessage(
    vscode.l10n.t('Eisha uses ffmpeg to play sound and video formats that VS Code cannot play by itself.'),
    { modal: true, detail: [where, how, command].filter(Boolean).join('\n\n') },
    ...(command ? [copy] : []),
    lookAgain,
    website,
  );
  if (choice === copy && command) {
    await vscode.env.clipboard.writeText(command);
    void vscode.window.showInformationMessage(vscode.l10n.t('Copied: {0}', command));
  } else if (choice === lookAgain) {
    await checkFfmpeg(services, provider);
  } else if (choice === website) {
    await vscode.env.openExternal(vscode.Uri.parse('https://ffmpeg.org/download.html'));
  }
}

async function checkFfmpeg(services: Services, provider: PlayerProvider): Promise<void> {
  services.forgetFfmpeg();
  const tools = await services.ffmpeg();
  provider.reloadAll();
  if (tools) {
    void vscode.window.showInformationMessage(vscode.l10n.t('ffmpeg found: {0}', tools.ffmpeg));
  } else {
    const help = vscode.l10n.t('How to Install ffmpeg');
    const choice = await vscode.window.showWarningMessage(vscode.l10n.t('ffmpeg was not found.'), help);
    if (choice === help) {
      await showInstallHelp(services, provider);
    }
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const services = new Services(context);
  const provider = new PlayerProvider(services);
  const version = (context.extension.packageJSON as { version: string }).version;

  const feedbackContext = async (): Promise<{ ffmpegVersion?: string; lastVideo?: string }> => ({
    ffmpegVersion: (await services.ffmpeg())?.version,
    lastVideo: services.lastVideo,
  });

  context.subscriptions.push(
    provider,
    vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, {
      // Keeps a video playing, and its position, while another tab is in front.
      webviewOptions: { retainContextWhenHidden: true },
      supportsMultipleEditorsPerDocument: false,
    }),
    ...PLAYER_COMMANDS.map((name) =>
      vscode.commands.registerCommand(`eisha.${name}`, (arg?: unknown) =>
        provider.command(name, typeof arg === 'number' ? arg : undefined),
      ),
    ),
    vscode.commands.registerCommand('eisha.installFfmpeg', () => showInstallHelp(services, provider)),
    vscode.commands.registerCommand('eisha.checkFfmpeg', () => checkFfmpeg(services, provider)),
    vscode.commands.registerCommand('eisha.openSettings', () =>
      vscode.commands.executeCommand('workbench.action.openSettings', '@ext:moriyama-dev.vscode-eisha'),
    ),
    vscode.commands.registerCommand('eisha.reportIssue', async () =>
      openIssue('issue', version, await feedbackContext()),
    ),
    vscode.commands.registerCommand('eisha.requestFeature', async () =>
      openIssue('feature', version, await feedbackContext()),
    ),
    vscode.commands.registerCommand('eisha.openRepository', () => openRepository()),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('eisha.ffmpegPath')) {
        services.forgetFfmpeg();
        provider.reloadAll();
      } else if (event.affectsConfiguration('eisha')) {
        provider.pushSettings();
      }
    }),
  );
}

export function deactivate(): void {
  // Players and their ffmpeg processes are disposed through the extension's subscriptions.
}
