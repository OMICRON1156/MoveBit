import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { IconLogo } from '../components/Icons';
import { applyG2Element } from '../utils/g2Curve';
import type {
  AppearanceConfig,
  ExerciseTier,
  HistoryRecord,
  SchedulerSnapshot,
  SettingsConfig
} from '../types/models';
import { DashboardView } from './DashboardView';

const RecordsView = lazy(() => import('./RecordsView').then((m) => ({ default: m.RecordsView })));
const SettingsView = lazy(() => import('./SettingsView').then((m) => ({ default: m.SettingsView })));
const OnboardingModal = lazy(() => import('./OnboardingModal').then((m) => ({ default: m.OnboardingModal })));

export type MainPageId = 'dashboard' | 'history' | 'settings';

const DOCK_TABS: Array<{ id: MainPageId; label: string }> = [
  { id: 'dashboard', label: '今日看板' },
  { id: 'history', label: '运动记录' },
  { id: 'settings', label: '设置' }
];

interface MainShellProps {
  settings: SettingsConfig;
  appearance: AppearanceConfig;
  history: HistoryRecord[];
  scheduler: SchedulerSnapshot;
  effectiveTheme: 'light' | 'dark';
  systemAccentHex: string | null;
  appVersion: string;
  repoUrl: string;
  onUpdateSettings: (patch: Partial<SettingsConfig>) => void;
  onSaveAppearance: (cfg: AppearanceConfig) => void;
  onResetAppearance: () => void;
  onClearHistory: () => void;
}

export const MainShell: React.FC<MainShellProps> = ({
  settings,
  appearance,
  history,
  scheduler,
  effectiveTheme,
  systemAccentHex,
  appVersion,
  repoUrl,
  onUpdateSettings,
  onSaveAppearance,
  onResetAppearance,
  onClearHistory
}) => {
  const [page, setPage] = useState<MainPageId>('dashboard');
  const [onboardingOpen, setOnboardingOpen] = useState(!settings.onboardingDone);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number>(0);

  // Smooth sliding theme-accent G2 pill inside the bottom floating island dock
  const dockRef = useRef<HTMLElement>(null);
  const dockPillRef = useRef<HTMLSpanElement>(null);
  const dockBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const dockAnimatedRef = useRef(false);
  const [dockPill, setDockPill] = useState({ left: 0, width: 0, top: 0, height: 0, ready: false });

  useLayoutEffect(() => {
    const syncDockPill = () => {
      const btn = dockBtnRefs.current[page];
      if (!btn) return;
      setDockPill({
        left: btn.offsetLeft,
        width: btn.offsetWidth,
        top: btn.offsetTop,
        height: btn.offsetHeight,
        ready: true
      });
      if (dockPillRef.current) {
        requestAnimationFrame(() => applyG2Element(dockPillRef.current));
      }
    };
    syncDockPill();
    if (!dockAnimatedRef.current) {
      requestAnimationFrame(() => {
        dockAnimatedRef.current = true;
      });
    }
    const nav = dockRef.current;
    if (!nav) return;
    const ro = new ResizeObserver(syncDockPill);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [page]);

  useLayoutEffect(() => {
    if (dockPill.ready && dockPillRef.current) {
      applyG2Element(dockPillRef.current);
    }
  }, [dockPill.width, dockPill.height, dockPill.ready]);

  useEffect(() => {
    return window.movebit?.onNavGoto((target) => {
      if (target === 'dashboard' || target === 'practice') {
        setPage('dashboard');
      } else if (target === 'history' || target === 'records') {
        setPage('history');
      } else if (target === 'settings') {
        setPage('settings');
      }
    });
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2400);
  };

  const startWorkout = (tier: ExerciseTier, customExerciseIds?: string[]) => {
    void window.movebit?.startWorkout(tier, customExerciseIds);
  };

  const statusText = (() => {
    switch (scheduler.phase) {
      case 'startup-delay':
        return '开机等待中';
      case 'idle-paused':
        return '离开暂停中';
      case 'lunch-dnd':
        return '午休免打扰';
      case 'after-hours':
        return '休息时间';
      case 'paused-manual':
        return '提醒已暂停';
      case 'dnd-manual':
        return '免打扰模式';
      case 'meeting-defer':
        return '会议避让中';
      case 'in-session':
        return '运动进行中';
      case 'all-disabled':
        return '定时提醒已关闭';
      default:
        return `计时中，${settings.endMonitorTime} 结束`;
    }
  })();

  const isPausedDot =
    scheduler.phase === 'idle-paused' ||
    scheduler.phase === 'lunch-dnd' ||
    scheduler.phase === 'after-hours' ||
    scheduler.phase === 'paused-manual' ||
    scheduler.phase === 'dnd-manual' ||
    scheduler.phase === 'all-disabled';

  return (
    <div className="acrylic-shell">
      <header className="win-titlebar">
        <span className="app-logo-mark" data-g2="6">
          <IconLogo size={22} />
        </span>
        <span className="win-brand">
          动弹动弹 <em>MoveBit</em>
        </span>
        <span className="win-status-pill" data-g2="12">
          <span className={`pulse-dot ${isPausedDot ? 'paused' : ''}`} />
          <span>{statusText}</span>
        </span>
      </header>

      <div className="app-viewport">
        <div className="app-content">
          {page === 'dashboard' && (
            <DashboardView
              key="page-dashboard"
              history={history}
              settings={settings}
              scheduler={scheduler}
              onStartWorkout={startWorkout}
            />
          )}
          <Suspense fallback={null}>
            {page === 'history' && <RecordsView key="page-history" history={history} settings={settings} />}
            {page === 'settings' && (
              <SettingsView
                key="page-settings"
                settings={settings}
                appearance={appearance}
                effectiveTheme={effectiveTheme}
                systemAccentHex={systemAccentHex}
                appVersion={appVersion}
                repoUrl={repoUrl}
                onUpdateSettings={onUpdateSettings}
                onSaveAppearance={onSaveAppearance}
                onResetAppearance={() => {
                  onResetAppearance();
                  showToast('已恢复默认外观');
                }}
                onOpenAppearanceFile={() => void window.movebit?.openAppearanceFile()}
                onOpenDataFolder={() => void window.movebit?.openDataFolder()}
                onClearHistory={onClearHistory}
                onOpenOnboarding={() => setOnboardingOpen(true)}
                onTestFullOverlay={() => startWorkout('macro')}
                onTestNativeNotification={async () => {
                  const res = await window.movebit?.testNativeNotification();
                  if (res?.ok) {
                    const osLabel = window.movebit?.platform === 'darwin' ? 'macOS' : 'Windows';
                    showToast(`已发送 ${osLabel} 原生通知，若未显示请点右侧系统设置检查免打扰`);
                  } else {
                    showToast('当前系统不支持或已禁用原生通知');
                  }
                }}
                onOpenSystemNotificationSettings={() => void window.movebit?.openSystemNotificationSettings()}
                onToast={showToast}
              />
            )}
          </Suspense>
        </div>

        <div className="floating-dock-wrap">
          <div className="floating-dock-shadow">
            <div className="floating-dock-ambient" aria-hidden="true" />
            <nav
              ref={dockRef}
              className="floating-dock sliding-host"
              aria-label="主导航"
              data-g2="22"
              data-g2-stroke="var(--dock-rim)"
            >
              <span
                ref={dockPillRef}
                className={`sliding-pill ${dockAnimatedRef.current ? 'animated' : ''}`}
                data-g2="16"
                aria-hidden="true"
                style={{
                  width: dockPill.width,
                  height: dockPill.height,
                  transform: `translate3d(${dockPill.left}px, ${dockPill.top}px, 0)`,
                  opacity: dockPill.ready ? 1 : 0
                }}
              />
              {DOCK_TABS.map((t) => (
                <button
                  key={t.id}
                  ref={(el) => {
                    dockBtnRefs.current[t.id] = el;
                  }}
                  type="button"
                  className={`dock-item sliding-btn ${page === t.id ? 'active' : ''}`}
                  onClick={() => setPage(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </nav>
          </div>
        </div>
      </div>

      {onboardingOpen && (
        <Suspense fallback={null}>
          <OnboardingModal
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            onClose={() => setOnboardingOpen(false)}
            onPreviewPreAlert={() => void window.movebit?.previewPreAlert('micro')}
            onStartMicro={() => startWorkout('micro')}
          />
        </Suspense>
      )}

      {toastMsg && (
        <div className="toast-banner" data-g2="16">
          {toastMsg}
        </div>
      )}
    </div>
  );
};
