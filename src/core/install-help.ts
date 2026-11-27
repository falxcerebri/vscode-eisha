/** The command that installs ffmpeg with the platform's usual package manager. */
export function installCommand(platform: NodeJS.Platform): string | null {
  switch (platform) {
    case 'linux':
      return 'sudo apt install ffmpeg';
    case 'darwin':
      return 'brew install ffmpeg';
    case 'win32':
      return 'winget install Gyan.FFmpeg';
    default:
      return null;
  }
}

/** Folders where ffmpeg is commonly installed but which may be missing from the editor's PATH. */
export function commonFfmpegFolders(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): string[] {
  if (platform === 'win32') {
    const folders: string[] = [];
    if (env.LOCALAPPDATA) {
      folders.push(`${env.LOCALAPPDATA}\\Microsoft\\WinGet\\Links`);
    }
    if (env.USERPROFILE) {
      folders.push(`${env.USERPROFILE}\\scoop\\shims`);
    }
    if (env.ProgramData) {
      folders.push(`${env.ProgramData}\\chocolatey\\bin`);
    }
    if (env.ProgramFiles) {
      folders.push(`${env.ProgramFiles}\\ffmpeg\\bin`);
    }
    folders.push('C:\\ffmpeg\\bin');
    return folders;
  }
  if (platform === 'darwin') {
    return ['/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin', '/usr/bin'];
  }
  return ['/usr/bin', '/usr/local/bin', '/snap/bin'];
}
