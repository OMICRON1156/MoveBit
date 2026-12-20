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

export class ConfigStore extends EventEmitter {
  public readonly dataDir: string;
  public readonly appearancePath: string;
  public readonly settingsPath: string;
  public readonly historyPath: string;

  private appearance: AppearanceConfig;
  private settings: SettingsConfig;
  private history: HistoryStoreData;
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

    this.appearance = this.loadOrInitAppearance();
    this.settings = this.loadOrInitSettings();
    this.history = this.loadOrInitHistory();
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
