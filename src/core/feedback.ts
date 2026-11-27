export const REPOSITORY_URL = 'https://github.com/moriyama-dev/vscode-eisha';

export type FeedbackKind = 'issue' | 'feature';

/** Only versions, platform names and format names: nothing that identifies the user or their files. */
export interface FeedbackEnvironment {
  extensionVersion: string;
  editor: string;
  os: string;
  /** Kind of remote window (`ssh-remote`, `wsl`, ...), when there is one. */
  remote?: string;
  language: string;
  /** The converter in use: the first line of `ffmpeg -version`, or the built-in converter's version. */
  ffmpeg?: string;
  /** Formats of the last opened video (`mp4: h264 + aac`), without its name or path. */
  lastVideo?: string;
}

/** Section headings of the issue body, in the user's UI language. */
export interface FeedbackHeadings {
  first: string;
  second: string;
}

/** Local time in Toronto, where the issues are read. */
export function torontoTimestamp(now: Date): string {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  return `${parts} (America/Toronto)`;
}

export function buildIssueBody(headings: FeedbackHeadings, env: FeedbackEnvironment, now: Date): string {
  return [
    `## ${headings.first}`,
    '',
    '',
    `## ${headings.second}`,
    '',
    '',
    '## Environment',
    '',
    `- Eisha: ${env.extensionVersion}`,
    `- Converter: ${env.ffmpeg ?? 'none'}`,
    `- Last video: ${env.lastVideo ?? 'none'}`,
    `- Editor: ${env.editor}`,
    `- OS: ${env.os}`,
    `- Remote: ${env.remote ?? 'none'}`,
    `- UI language: ${env.language}`,
    `- Date: ${torontoTimestamp(now)}`,
  ].join('\n');
}

/**
 * The URL of a pre-filled "new issue" page on GitHub. Nothing is sent until
 * the user submits the issue there.
 */
export function buildIssueUrl(
  kind: FeedbackKind,
  headings: FeedbackHeadings,
  env: FeedbackEnvironment,
  now: Date,
): string {
  const body = encodeURIComponent(buildIssueBody(headings, env, now));
  const label = kind === 'feature' ? '&labels=enhancement' : '';
  return `${REPOSITORY_URL}/issues/new?body=${body}${label}`;
}
