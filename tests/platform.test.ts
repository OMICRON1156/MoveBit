import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveAppDataDir } from '../electron/platform';

describe('Cross-platform data directory resolution', () => {
  it('keeps workspace/data in unpackaged development mode', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'movebit-plat-dev-'));
    try {
      const wsDir = path.join(tmp, 'workspace');
      const userDir = path.join(tmp, 'userdata');
      fs.mkdirSync(wsDir, { recursive: true });
      const resolved = resolveAppDataDir({
        platform: 'win32',
        isPackaged: false,
        execDir: wsDir,
        workspaceDir: wsDir,
        userDataDir: userDir
      });
      expect(resolved).toBe(path.join(wsDir, 'data'));
      expect(fs.existsSync(resolved)).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('always uses per-user userData/data for packaged macOS apps', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'movebit-plat-mac-'));
    try {
      const execDir = path.join(tmp, 'MoveBit.app', 'Contents', 'MacOS');
      const userDir = path.join(tmp, 'Library', 'Application Support', 'MoveBit');
      fs.mkdirSync(path.join(execDir, 'data'), { recursive: true });
      const resolved = resolveAppDataDir({
        platform: 'darwin',
        isPackaged: true,
        execDir,
        workspaceDir: tmp,
        userDataDir: userDir
      });
      expect(resolved).toBe(path.join(userDir, 'data'));
      expect(fs.existsSync(resolved)).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('preserves portable data/ beside MoveBit.exe when pre-existing, else uses userData/data on Windows', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'movebit-plat-win-'));
    try {
      const portableExec = path.join(tmp, 'portable');
      const nsisExec = path.join(tmp, 'installed');
      const userDir = path.join(tmp, 'AppData', 'MoveBit');
      fs.mkdirSync(path.join(portableExec, 'data'), { recursive: true });
      fs.mkdirSync(nsisExec, { recursive: true });

      const portableResolved = resolveAppDataDir({
        platform: 'win32',
        isPackaged: true,
        execDir: portableExec,
        workspaceDir: tmp,
        userDataDir: userDir
      });
      expect(portableResolved).toBe(path.join(portableExec, 'data'));

      const installedResolved = resolveAppDataDir({
        platform: 'win32',
        isPackaged: true,
        execDir: nsisExec,
        workspaceDir: tmp,
        userDataDir: userDir
      });
      expect(installedResolved).toBe(path.join(userDir, 'data'));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
