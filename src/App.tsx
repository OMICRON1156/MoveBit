import React, { Suspense, lazy, useEffect, useState } from 'react';
import type {
  AppearanceConfig,
  BootstrapPayload,
  HistoryRecord,
  SchedulerSnapshot,
  SettingsConfig
} from './types/models';
import { buildThemeStyleVars, resolveAccentColors, resolveEffectiveTheme } from './utils/themeEngine';

// Split MainShell, OverlayWorkoutView, and PreAlertView into independent route chunks so
// opening the dashboard never parses MediaPipe / evaluators and PreAlert stays featherweight.
const MainShell = lazy(() => import('./views/MainShell').then((m) => ({ default: m.MainShell })));
const OverlayWorkoutView = lazy(() =>
  import('./views/OverlayWorkoutView').then((m) => ({ default: m.OverlayWorkoutView }))
);
const PreAlertView = lazy(() => import('./views/PreAlertView').then((m) => ({ default: m.PreAlertView })));

function resolveRoute(): 'main' | 'prealert' | 'overlay' {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'prealert') return 'prealert';
  if (hash === 'overlay') return 'overlay';
  return 'main';
}

export const App: React.FC = () => {
  const [route] = useState<'main' | 'prealert' | 'overlay'>(resolveRoute);
  const [boot, setBoot] = useState<BootstrapPayload | null>(null);
  const [appearance, setAppearance] = useState<AppearanceConfig | null>(null);
  const [settings, setSettings] = useState<SettingsConfig | null>(null);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [scheduler, setScheduler] = useState<SchedulerSnapshot | null>(null);
  const [systemDark, setSystemDark] = useState<boolean>(false);
  const [systemAccentHex, setSystemAccentHex] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    window.movebit?.getBootstrap().then((data) => {
      if (!active || !data) return;
      setBoot(data);
      setAppearance(data.appearance);
      setSettings(data.settings);
      setHistory(data.history);
      setScheduler(data.scheduler);
      setSystemDark(data.shouldUseDarkColors);
      setSystemAccentHex(data.systemAccentHex);
    });

    const unsubs = [
      window.movebit?.onAppearanceChanged((cfg) => setAppearance(cfg)),
      window.movebit?.onSettingsChanged((cfg) => setSettings(cfg)),
      window.movebit?.onHistoryChanged((recs) => setHistory(recs)),
      window.movebit?.onSchedulerSnapshot((snap) => setScheduler(snap)),
      window.movebit?.onThemeSystemChanged((info) => {
        setSystemDark(info.shouldUseDarkColors);
        setSystemAccentHex(info.systemAccentHex);
      })
    ];

    return () => {
      active = false;
      unsubs.forEach((u) => u?.());
    };
  }, []);

  if (!boot || !appearance || !settings || !scheduler) {
    return null;
  }

  const effectiveTheme = resolveEffectiveTheme(appearance, systemDark);
  const styleVars = buildThemeStyleVars(appearance, effectiveTheme, systemAccentHex);
  const { accent } = resolveAccentColors(appearance, effectiveTheme, systemAccentHex);

  const handleUpdateSettings = (patch: Partial<SettingsConfig>) => {
    setSettings((prev) => (prev ? { ...prev, ...patch } : prev));
    void window.movebit?.updateSettings(patch);
  };

  const handleSaveAppearance = (cfg: AppearanceConfig) => {
    setAppearance(cfg);
    void window.movebit?.saveAppearance(cfg);
  };

  const handleResetAppearance = () => {
    void window.movebit?.resetAppearance().then((cfg) => setAppearance(cfg));
  };

  const handleClearHistory = () => {
    void window.movebit?.clearHistory().then((recs) => setHistory(recs));
  };

  const currentPlatform = boot.platform || window.movebit?.platform || 'win32';

  return (
    <div className="movebit-root" data-theme={effectiveTheme} data-platform={currentPlatform} style={styleVars}>
      <Suspense fallback={null}>
        {route === 'prealert' && <PreAlertView settings={settings} history={history} />}
        {route === 'overlay' && (
          <OverlayWorkoutView settings={settings} history={history} accentColor={accent} />
        )}
        {route === 'main' && (
          <MainShell
            settings={settings}
            appearance={appearance}
            history={history}
            scheduler={scheduler}
            effectiveTheme={effectiveTheme}
            systemAccentHex={systemAccentHex}
            appVersion={boot.appVersion || '0.3.2'}
            repoUrl={boot.repoUrl || 'https://github.com/OMICRON1156/MoveBit'}
            onUpdateSettings={handleUpdateSettings}
            onSaveAppearance={handleSaveAppearance}
            onResetAppearance={handleResetAppearance}
            onClearHistory={handleClearHistory}
          />
        )}
      </Suspense>
    </div>
  );
};
