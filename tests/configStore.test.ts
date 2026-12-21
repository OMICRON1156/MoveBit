import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigStore } from '../electron/configStore';

describe('ConfigStore & Appearance JSON Safety', () => {
  it('initializes appearance.json, clamps invalid acrylic opacity, and rejects malformed JSON safely', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'movebit-test-'));
    try {
      const store = new ConfigStore(tmpDir);
      expect(fs.existsSync(store.appearancePath)).toBe(true);
      expect(fs.existsSync(store.settingsPath)).toBe(true);

      // Verify default appearance: Pink (rose) + Dark mode + 10% deck / 30% sheet / 80% overlay / pure native acrylic
      const defApp = store.getAppearance();
      expect(defApp.themeMode).toBe('dark');
      expect(defApp.accentPreset).toBe('rose');
      expect(defApp.acrylic.dark.mainWindow.tintOpacity).toBe(0.10);
      expect(defApp.acrylic.dark.mainWindow.cardOpacity).toBe(0.30);
      expect(defApp.acrylic.dark.mainWindow.noiseOpacity).toBe(0);
      expect(defApp.acrylic.dark.fullscreenOverlay.tintOpacity).toBe(0.80);
      expect(defApp.figureAcrylic.colorMode).toBe('theme');
      expect(defApp.figureAcrylic.headOpacity).toBe(0.35);
      expect(defApp.figureAcrylic.torsoOpacity).toBe(0.72);
      expect(defApp.figureAcrylic.limbsOpacity).toBe(0.48);
      expect(defApp.figureAcrylic.propsOpacity).toBe(0.28);

      const bad = store.saveAppearanceFromText('{ broken json');
      expect(bad.ok).toBe(false);

      const clamped = store.saveAppearance({
        themeMode: 'dark',
        accentPreset: 'apricot',
        figureAcrylic: {
          colorMode: 'custom',
          customColor: '#33AAFF',
          headOpacity: 2.0,
          torsoOpacity: -0.5,
          limbsOpacity: 0.62,
          propsOpacity: 0.99
        },
        acrylic: {
          dark: {
            mainWindow: { tintColor: '#111111', tintOpacity: 5.0, luminosityOpacity: -1, noiseOpacity: 0.03, cardOpacity: 1.5 },
            fullscreenOverlay: { tintColor: '#111111', tintOpacity: 0.99, luminosityOpacity: 0.5, noiseOpacity: 0.01, cardOpacity: 0.2 }
          }
        }
      });
      expect(clamped.themeMode).toBe('dark');
      expect(clamped.accentPreset).toBe('rose'); // legacy 'apricot' migrated cleanly
      expect(clamped.figureAcrylic.colorMode).toBe('custom');
      expect(clamped.figureAcrylic.customColor).toBe('#33AAFF');
      expect(clamped.figureAcrylic.headOpacity).toBe(0.95);
      expect(clamped.figureAcrylic.torsoOpacity).toBe(0.15);
      expect(clamped.figureAcrylic.limbsOpacity).toBe(0.62);
      expect(clamped.figureAcrylic.propsOpacity).toBe(0.85);
      expect(clamped.acrylic.dark.mainWindow.tintOpacity).toBe(0.80);
      expect(clamped.acrylic.dark.mainWindow.cardOpacity).toBe(1.00);
      expect(clamped.acrylic.dark.mainWindow.noiseOpacity).toBe(0);
      expect(clamped.acrylic.dark.fullscreenOverlay.tintOpacity).toBe(0.90);
      expect(clamped.acrylic.dark.mainWindow.luminosityOpacity).toBe(0.0);

      // Verify native notification, acoustic sound profile & workout display mode defaults + sanitization
      expect(store.getSettings().nativeNotificationsEnabled).toBe(true);
      expect(store.getSettings().reminderDelivery).toBe('native-then-overlay');
      expect(store.getSettings().soundProfile).toBe('marimba');
      expect(store.getSettings().workoutDisplayMode).toBe('fullscreen');

      const sanitized = store.updateSettings({
        reminderDelivery: 'invalid-mode' as never,
        soundProfile: 'crystal',
        workoutDisplayMode: 'hud-only'
      });
      expect(sanitized.reminderDelivery).toBe('native-then-overlay');
      expect(sanitized.soundProfile).toBe('crystal');
      expect(sanitized.workoutDisplayMode).toBe('hud-only');

      const badMode = store.updateSettings({ workoutDisplayMode: 'invalid' as never });
      expect(badMode.workoutDisplayMode).toBe('fullscreen');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('backs up existing user data on app version upgrades and prunes old snapshots to the latest 3', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'movebit-upgrade-'));
    try {
      // Fresh install writes meta.json without creating unnecessary backup directory
      const fresh = new ConfigStore(tmpDir);
      const firstRun = fresh.prepareForAppVersion('0.3.0');
      expect(firstRun.upgraded).toBe(false);
      expect(fs.existsSync(fresh.metaPath)).toBe(true);
      expect(fs.existsSync(fresh.backupsDir)).toBe(false);

      // Persist a custom setting that must survive across upgrades
      fresh.updateSettings({ dailyGoalMin: 35 });

      // Simulate 5 sequential version upgrades; backup folder must retain at most 3 snapshots
      const versions = ['0.3.1', '0.3.2', '0.3.3', '0.4.0', '0.5.0'];
      for (const ver of versions) {
        const nextStore = new ConfigStore(tmpDir);
        const prep = nextStore.prepareForAppVersion(ver);
        expect(prep.upgraded).toBe(true);
        expect(prep.backupDir && fs.existsSync(prep.backupDir)).toBe(true);
        expect(nextStore.getSettings().dailyGoalMin).toBe(35);
      }

      const backupFolders = fs.readdirSync(fresh.backupsDir);
      expect(backupFolders.length).toBeLessThanOrEqual(3);
      expect(backupFolders.length).toBeGreaterThanOrEqual(1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
