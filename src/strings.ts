import * as vscode from 'vscode';

/** Text shown inside the player. The webview has no access to `vscode.l10n`, so it is sent along. */
export function playerStrings(): Record<string, string> {
  return {
    play: vscode.l10n.t('Play'),
    pause: vscode.l10n.t('Pause'),
    mute: vscode.l10n.t('Mute'),
    unmute: vscode.l10n.t('Unmute'),
    volume: vscode.l10n.t('Volume'),
    speed: vscode.l10n.t('Speed'),
    fullscreen: vscode.l10n.t('Full Screen'),
    exitFullscreen: vscode.l10n.t('Exit Full Screen'),
    moveToNewWindow: vscode.l10n.t('Move to New Window'),
    moveToMainWindow: vscode.l10n.t('Move Back to Main Window'),
    seek: vscode.l10n.t('Position'),
    settings: vscode.l10n.t('Settings'),
    reportIssue: vscode.l10n.t('Report an Issue'),
    installFfmpeg: vscode.l10n.t('How to Install ffmpeg'),
    checkFfmpeg: vscode.l10n.t('Look Again'),
    noSound: vscode.l10n.t(
      'No sound? VS Code cannot play some sound formats, such as AAC, by itself, and no converter was found.',
    ),
    needsFfmpeg: vscode.l10n.t('Eisha needs ffmpeg to play this video, and ffmpeg was not found on this machine.'),
    soundNeedsFfmpeg: vscode.l10n.t(
      'Eisha needs ffmpeg to play the sound of this video, and ffmpeg was not found on this machine.',
    ),
    slowVideo: vscode.l10n.t(
      'Without ffmpeg, Eisha converts this video with its built-in converter, which may not keep up. Install ffmpeg for smooth playback.',
    ),
    noVideo: vscode.l10n.t('This file has no video track.'),
    unreadable: vscode.l10n.t('This file could not be read as a video.'),
    soundFailed: vscode.l10n.t('The sound could not be converted.'),
    videoFailed: vscode.l10n.t('The video could not be converted.'),
    playbackFailed: vscode.l10n.t('The video could not be played.'),
    volumeValue: vscode.l10n.t('Volume {0}%'),
    muted: vscode.l10n.t('Muted'),
  };
}
