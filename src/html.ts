import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';

const ICONS = {
  play: '<path d="M8 5v14l11-7z"/>',
  pause: '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>',
  volume:
    '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/>',
  muted:
    '<path d="M3 9v6h4l5 5V4L7 9H3zm18.6 0L20.2 7.6 18 9.8l-2.2-2.2L14.4 9l2.2 2.2-2.2 2.2 1.4 1.4 2.2-2.2 2.2 2.2 1.4-1.4-2.2-2.2z"/>',
  settings:
    '<path transform="translate(-1 0)" d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.3 7.3 0 0 0-1.7-1L15 3.2h-4l-.4 2.7a7.3 7.3 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1l.4 2.7h4l.4-2.7c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5L19.4 13zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/>',
  newWindow: '<path d="M5 5h6v2H7v10h10v-4h2v6H5V5zm8 0h6v6h-2V8.4l-5.3 5.3-1.4-1.4L15.6 7H13V5z"/>',
  mainWindow: '<path d="M5 5h6v2H7v10h10v-4h2v6H5V5zm6 8h6v-2h-2.6l5.3-5.3-1.4-1.4L13 9.6V7h-2v6z"/>',
  fullscreen: '<path d="M5 5h6v2H7v4H5V5zm8 0h6v6h-2V7h-4V5zM5 13h2v4h4v2H5v-6zm12 0h2v6h-6v-2h4v-4z"/>',
  exitFullscreen: '<path d="M9 5h2v6H5V9h4V5zm4 0h2v4h4v2h-6V5zM5 13h6v6H9v-4H5v-2zm8 0h6v2h-4v4h-2v-6z"/>',
};

function icon(name: keyof typeof ICONS, cls: string): string {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
}

/** The player page. Its text is filled in by the script from the strings the host sends. */
export function playerHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  const nonce = randomBytes(16).toString('base64');
  const script = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'dist', 'player.js')).toString();
  const style = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'player.css')).toString();
  // Converted tracks are played from blob: URLs created by Media Source Extensions.
  const csp = [
    "default-src 'none'",
    `media-src ${webview.cspSource} blob:`,
    `style-src ${webview.cspSource}`,
    `script-src 'nonce-${nonce}'`,
  ].join('; ');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${style}">
</head>
<body>
<div id="stage" class="idle">
  <video id="video" playsinline></video>
  <audio id="audio"></audio>
  <div id="spinner" hidden></div>
  <button id="big-play" class="icon-button" tabindex="-1" hidden>${icon('play', 'icon')}</button>
  <div id="toast" hidden></div>
  <div id="notice" hidden>
    <span id="notice-text"></span>
    <span id="notice-actions"></span>
  </div>
  <div id="message" hidden>
    <p id="message-text"></p>
    <p id="message-detail"></p>
    <p id="message-actions"></p>
  </div>
  <div id="controls">
    <div id="timeline" role="slider" aria-valuemin="0">
      <div id="timeline-track">
        <div id="timeline-buffered"></div>
        <div id="timeline-played"></div>
      </div>
      <div id="timeline-thumb"></div>
      <div id="timeline-hover" hidden></div>
    </div>
    <div id="bar">
      <button id="play" class="icon-button" tabindex="-1">${icon('play', 'icon when-paused')}${icon('pause', 'icon when-playing')}</button>
      <span id="time">0:00 / 0:00</span>
      <span class="spacer"></span>
      <button id="mute" class="icon-button" tabindex="-1">${icon('volume', 'icon when-sound')}${icon('muted', 'icon when-muted')}</button>
      <input id="volume" type="range" min="0" max="1" step="0.01" value="1" tabindex="-1">
      <div id="speed-wrap">
        <button id="speed" class="text-button" tabindex="-1">1×</button>
        <div id="speed-menu" role="menu" hidden></div>
      </div>
      <button id="settings" class="icon-button" tabindex="-1">${icon('settings', 'icon')}</button>
      <button id="window" class="icon-button" tabindex="-1">${icon('newWindow', 'icon when-docked')}${icon('mainWindow', 'icon when-floating')}</button>
      <button id="fullscreen" class="icon-button" tabindex="-1">${icon('fullscreen', 'icon when-windowed')}${icon('exitFullscreen', 'icon when-fullscreen')}</button>
    </div>
  </div>
</div>
<script nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
}
