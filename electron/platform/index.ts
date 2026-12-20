import fs from 'node:fs';
import path from 'node:path';
import type { PlatformAdapter } from './types';
import { WindowsPlatformAdapter } from './windowsAdapter';
import { MacPlatformAdapter } from './macAdapter';

export function createPlatformAdapter(platform: NodeJS.Platform = process.platform): PlatformAdapter {
  if (platform === 'darwin') {
    return new MacPlatformAdapter();
  }
  return new WindowsPlatformAdapter();
}

export interface DataDirContext {
  platform: NodeJS.Platform;
  isPackaged: boolean;
  execDir: string;
  workspaceDir: string;
  userDataDir: string;
}

/**
 * Resolves a writable MoveBit data/ directory cleanly across platforms & install modes:
 * - Unpackaged dev mode: `<workspace>/data`
 * - macOS packaged app (`/Applications/MoveBit.app`): ALWAYS `<userData>/data`
 * - Windows packaged portable mode (pre-existing writable `data/` beside MoveBit.exe): keep `<execDir>/data`
 * - Windows packaged NSIS installer (`Program Files` or fresh install): `<userData>/data` so upgrades preserve user history
 */
export function resolveAppDataDir(ctx: DataDirContext): string {
  const userFallback = path.join(ctx.userDataDir, 'data');

  if (!ctx.isPackaged) {
    const devDir = path.join(ctx.workspaceDir, 'data');
    try {
      fs.mkdirSync(devDir, { recursive: true });
      return devDir;
    } catch {
      fs.mkdirSync(userFallback, { recursive: true });
      return userFallback;
    }
  }

  if (ctx.platform === 'win32') {
    const portableDir = path.join(ctx.execDir, 'data');
    if (fs.existsSync(portableDir)) {
      try {
        fs.accessSync(portableDir, fs.constants.W_OK);
        return portableDir;
      } catch {
        // Fall through to per-user AppData when installed under read-only Program Files
      }
    }
  }

  fs.mkdirSync(userFallback, { recursive: true });
  return userFallback;
}
