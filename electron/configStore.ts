import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import {
  AppearanceConfig,
  DEFAULT_APPEARANCE,
  DEFAULT_SETTINGS,
  HistoryRecord,
  HistoryStoreData,
  SettingsConfig,
  sanitizeAppearance,
  sanitizeSettings
} from './sharedTypes';

const MAX_UPGRADE_BACKUPS = 3;

export interface AppVersionMeta {
  lastAppVersion: string;
  previousVersion?: string | null;
  updatedAt: string;
}

export interface UpgradePrepResult {
  upgraded: boolean;
  previousVersion: string | null;
  backupDir: string | null;
}

export class ConfigStore extends EventEmitter {
  public readonly dataDir: string;
  public readonly appearancePath: string;
  public readonly settingsPath: string;
  public readonly historyPath: string;
  public readonly metaPath: string;
  public readonly backupsDir: string;

  private appearance: AppearanceConfig;
  private settings: SettingsConfig;
  private history: HistoryStoreData;
  private readonly hadExistingFilesOnInit: boolean;
  private watcher: fs.FSWatcher | null = null;
  private watchDebounce: NodeJS.Timeout | null = null;
  private suppressWatchUntil = 0;

  constructor(dataDir: string) {
    super();
    this.dataDir = dataDir;
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.appearancePath = path.join(this.dataDir, 'appearance.json');
    this.settingsPath = path.join(this.dataDir, 'settings.json');
    this.historyPath = path.join(this.dataDir, 'history.json');
    this.metaPath = path.join(this.dataDir, 'meta.json');
    this.backupsDir = path.join(this.dataDir, 'backups');
    this.hadExistingFilesOnInit =
      fs.existsSync(this.settingsPath) || fs.existsSync(this.appearancePath) || fs.existsSync(this.historyPath);

    this.appearance = this.loadOrInitAppearance();
    this.settings = this.loadOrInitSettings();
    this.history = this.loadOrInitHistory();
  }

  /**
   * Runs once on startup to detect an upgrade from an earlier MoveBit version:
   * - Creates a rolling safety snapshot of settings/appearance/history under data/backups/ (keeps last 3)
   * - Persists schema-sanitized settings & appearance so newly added defaults are cleanly saved
   * - Updates data/meta.json with the current app version
   */
  public prepareForAppVersion(currentVersion: string): UpgradePrepResult {
    const cleanVer = String(currentVersion || '').trim().replace(/^[vV]/, '') || '0.0.0';
    let previousVersion: string | null = null;
    if (fs.existsSync(this.metaPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.metaPath, 'utf8')) as Partial<AppVersionMeta>;
        if (typeof parsed?.lastAppVersion === 'string' && parsed.lastAppVersion.trim()) {
          previousVersion = parsed.lastAppVersion.trim().replace(/^[vV]/, '');
        }
      } catch {
        previousVersion = null;
      }
    }

    if (previousVersion === cleanVer) {
      return { upgraded: false, previousVersion, backupDir: null };
    }

    const isUpgradeFromLegacy = previousVersion === null && this.hadExistingFilesOnInit;
    const isUpgradeFromTracked = previousVersion !== null && previousVersion !== cleanVer;
    let backupDir: string | null = null;

    if (isUpgradeFromLegacy || isUpgradeFromTracked) {
      const fromTag = previousVersion ? `v${previousVersion}` : 'legacy';
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const safeFolder = `pre-${cleanVer}-from-${fromTag}-${stamp}`.replace(/[^a-zA-Z0-9._-]/g, '_');
      const targetDir = path.join(this.backupsDir, safeFolder);
      try {
        fs.mkdirSync(targetDir, { recursive: true });
        for (const file of ['settings.json', 'appearance.json', 'history.json', 'meta.json']) {
          const src = path.join(this.dataDir, file);
          if (fs.existsSync(src)) {
            fs.copyFileSync(src, path.join(targetDir, file));
          }
        }
        backupDir = targetDir;
        this.pruneOldBackups();
      } catch (err) {
        console.warn('[ConfigStore] Upgrade backup skipped:', (err as Error).message);
      }

      // Persist migrated/sanitized configs with any new default fields cleanly populated
      this.suppressWatchUntil = Date.now() + 450;
      this.atomicWriteJson(this.settingsPath, this.settings);
      this.atomicWriteJson(this.appearancePath, this.appearance);
    }

    const nextMeta: AppVersionMeta = {
      lastAppVersion: cleanVer,
      previousVersion: isUpgradeFromLegacy ? 'legacy' : previousVersion,
      updatedAt: new Date().toISOString()
    };
    this.atomicWriteJson(this.metaPath, nextMeta);

    return {
      upgraded: isUpgradeFromLegacy || isUpgradeFromTracked,
      previousVersion: isUpgradeFromLegacy ? 'legacy' : previousVersion,
      backupDir
    };
  }

  private pruneOldBackups(): void {
    try {
      if (!fs.existsSync(this.backupsDir)) return;
      const entries = fs
        .readdirSync(this.backupsDir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => {
          const full = path.join(this.backupsDir, e.name);
          return { full, mtimeMs: fs.statSync(full).mtimeMs };
        })
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (const stale of entries.slice(MAX_UPGRADE_BACKUPS)) {
        fs.rmSync(stale.full, { recursive: true, force: true });
      }
    } catch {
      // Best-effort cleanup
    }
  }

  private atomicWriteJson(filePath: string, payload: unknown): void {
    const content = JSON.stringify(payload, null, 2) + '\n';
    const tmp = `${filePath}.tmp`;
    try {
      fs.writeFileSync(tmp, content, 'utf8');
      fs.renameSync(tmp, filePath);
    } catch {
      // OneDrive / antivirus sync locks can briefly block renameSync on Windows; fall back cleanly.
      fs.writeFileSync(filePath, content, 'utf8');
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        // Ignore cleanup lock
      }
    }
  }

  private loadOrInitAppearance(): AppearanceConfig {
    if (!fs.existsSync(this.appearancePath)) {
      this.atomicWriteJson(this.appearancePath, DEFAULT_APPEARANCE);
      return structuredClone(DEFAULT_APPEARANCE);
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.appearancePath, 'utf8'));
      const sanitized = sanitizeAppearance(parsed);
      return sanitized;
    } catch {
      return structuredClone(DEFAULT_APPEARANCE);
    }
  }

  private loadOrInitSettings(): SettingsConfig {
    if (!fs.existsSync(this.settingsPath)) {
      this.atomicWriteJson(this.settingsPath, DEFAULT_SETTINGS);
      return structuredClone(DEFAULT_SETTINGS);
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.settingsPath, 'utf8'));
      return sanitizeSettings(parsed);
    } catch {
      return structuredClone(DEFAULT_SETTINGS);
    }
  }

  private loadOrInitHistory(): HistoryStoreData {
    if (!fs.existsSync(this.historyPath)) {
      const init: HistoryStoreData = { records: [] };
      this.atomicWriteJson(this.historyPath, init);
      return init;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.historyPath, 'utf8')) as HistoryStoreData;
      if (Array.isArray(parsed?.records)) return { records: parsed.records };
    } catch {
      // Fallback cleanly
    }
    return { records: [] };
  }

  public startWatchingAppearance(): void {
    if (this.watcher) return;
    try {
      this.watcher = fs.watch(this.dataDir, (_eventType, filename) => {
        if (!filename || filename.toLowerCase() !== 'appearance.json') return;
        if (Date.now() < this.suppressWatchUntil) return;
        if (this.watchDebounce) clearTimeout(this.watchDebounce);
        this.watchDebounce = setTimeout(() => {
          this.reloadAppearanceFromDisk();
        }, 180);
      });
    } catch (err) {
      console.warn('[ConfigStore] Failed to watch appearance.json:', (err as Error).message);
    }
  }

  public stopWatching(): void {
    if (this.watchDebounce) clearTimeout(this.watchDebounce);
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }

  public reloadAppearanceFromDisk(): AppearanceConfig {
    try {
      const rawText = fs.readFileSync(this.appearancePath, 'utf8');
      const parsed = JSON.parse(rawText);
      const next = sanitizeAppearance(parsed);
      this.appearance = next;
      this.emit('appearance-changed', next);
      return next;
    } catch (err) {
      console.warn('[ConfigStore] Ignored invalid appearance.json edit:', (err as Error).message);
      return this.appearance;
    }
  }

  public getAppearance(): AppearanceConfig {
    return this.appearance;
  }

  public saveAppearance(nextRaw: unknown): AppearanceConfig {
    const next = sanitizeAppearance(nextRaw);
    this.appearance = next;
    this.suppressWatchUntil = Date.now() + 450;
    this.atomicWriteJson(this.appearancePath, next);
    this.emit('appearance-changed', next);
    return next;
  }

  public saveAppearanceFromText(jsonText: string): { ok: true; config: AppearanceConfig } | { ok: false; error: string } {
    try {
      const parsed = JSON.parse(jsonText);
      const config = this.saveAppearance(parsed);
      return { ok: true, config };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }

  public resetAppearance(): AppearanceConfig {
    return this.saveAppearance(DEFAULT_APPEARANCE);
  }

  public getSettings(): SettingsConfig {
    return this.settings;
  }

  public updateSettings(patch: Partial<SettingsConfig>): SettingsConfig {
    const merged = sanitizeSettings({ ...this.settings, ...patch });
    this.settings = merged;
    this.atomicWriteJson(this.settingsPath, merged);
    this.emit('settings-changed', merged);
    return merged;
  }

  public getHistory(): HistoryRecord[] {
    return this.history.records;
  }

  public appendHistory(record: HistoryRecord): HistoryRecord[] {
    this.history.records = [record, ...this.history.records].slice(0, 5000);
    this.atomicWriteJson(this.historyPath, this.history);
    this.emit('history-changed', this.history.records);
    return this.history.records;
  }

  public clearHistory(): HistoryRecord[] {
    this.history.records = [];
    this.atomicWriteJson(this.historyPath, this.history);
    this.emit('history-changed', this.history.records);
    return this.history.records;
  }
}
