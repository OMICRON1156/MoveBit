import React, { useEffect, useState } from 'react';
import { FluentSelect } from '../../components/FluentSelect';
import { GITHUB_RELEASES_URL, type SettingsConfig, type UpdateCheckResult } from '../../types/models';
import { SettingRow } from './SettingsControls';

const WEIGHT_OPTIONS = [45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100].map((w) => ({
  value: w,
  label: `${w} kg`
}));

interface SystemTabProps {
  settings: SettingsConfig;
  appVersion: string;
  repoUrl: string;
  animClass: string;
  onUpdateSettings: (patch: Partial<SettingsConfig>) => void;
  onOpenOnboarding: () => void;
  onOpenDataFolder: () => void;
  onClearHistory: () => void;
  onToast: (msg: string) => void;
}

export const SystemTab: React.FC<SystemTabProps> = ({
  settings,
  appVersion,
  repoUrl,
  animClass,
  onUpdateSettings,
  onOpenOnboarding,
  onOpenDataFolder,
  onClearHistory,
  onToast
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [checking, setChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);

  const isMac = window.movebit?.platform === 'darwin';

  const runUpdateCheck = async (force: boolean) => {
    if (!window.movebit?.checkUpdate) return;
    setChecking(true);
    try {
      const res = await window.movebit.checkUpdate(force);
      setUpdateInfo(res);
      if (force) {
        if (res.status === 'update-available' && res.latestVersion) {
          onToast(`发现新版本 v${res.latestVersion}，可前往 GitHub 下载更新`);
        } else if (res.status === 'up-to-date') {
          onToast(`当前已是最新版本 v${res.currentVersion}`);
        } else {
          onToast('暂未连接 GitHub，可稍后再试或直接访问项目主页');
        }
      }
    } catch {
      setUpdateInfo({
        status: 'error',
        currentVersion: appVersion,
        latestVersion: null,
        releaseUrl: GITHUB_RELEASES_URL,
        recommendedAssetName: null,
        publishedAt: null,
        checkedAt: Date.now(),
        fromCache: false,
        errorReason: 'network-unavailable'
      });
      if (force) {
        onToast('暂未连接 GitHub，可稍后再试或直接访问项目主页');
      }
    } finally {
      setChecking(false);
    }
  };

  // Quietly check once when entering General Settings (reuses 6-hour in-memory cache; never nags elsewhere)
  useEffect(() => {
    let active = true;
    if (!window.movebit?.checkUpdate) return;
    setChecking(true);
    window.movebit
      .checkUpdate(false)
      .then((res) => {
        if (active) setUpdateInfo(res);
      })
      .catch(() => {
        if (active) {
          setUpdateInfo({
            status: 'error',
            currentVersion: appVersion,
            latestVersion: null,
            releaseUrl: GITHUB_RELEASES_URL,
            recommendedAssetName: null,
            publishedAt: null,
            checkedAt: Date.now(),
            fromCache: false,
            errorReason: 'network-unavailable'
          });
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [appVersion]);

  const handleOpenExternal = (url: string) => {
    void window.movebit?.openExternalUrl(url);
  };

  const handleCopyRepo = async () => {
    try {
      await navigator.clipboard.writeText(repoUrl);
      onToast('已复制 GitHub 仓库地址');
    } catch {
      onToast('复制失败，请直接点击右侧访问按钮');
    }
  };

  const displayVersion = updateInfo?.currentVersion || appVersion;
  const hasUpdate = updateInfo?.status === 'update-available' && Boolean(updateInfo.latestVersion);

  const versionDesc = (() => {
    if (checking && !updateInfo) return '正在检查 GitHub 最新版本...';
    if (hasUpdate && updateInfo?.latestVersion) {
      const asset = updateInfo.recommendedAssetName;
      if (isMac) {
        return asset
          ? `已发布 v${updateInfo.latestVersion}，请先退出顶部菜单栏旧版，再前往 GitHub 下载 ${asset} 拖入应用程序替换，本地记录自动保留`
          : `已发布 v${updateInfo.latestVersion}，请先退出顶部菜单栏旧版，再前往 GitHub 下载新版拖入应用程序替换，本地记录自动保留`;
      }
      return asset
        ? `已发布 v${updateInfo.latestVersion}，前往 GitHub 下载 ${asset} 覆盖安装即可，本地记录和设置会自动保留`
        : `已发布 v${updateInfo.latestVersion}，前往 GitHub 下载新版安装包覆盖安装即可，本地记录和设置会自动保留`;
    }
    if (updateInfo?.status === 'up-to-date') {
      return `当前已是最新版本（v${displayVersion}），覆盖升级时本地运动记录与个人设置均会自动保留`;
    }
    if (updateInfo?.status === 'error') {
      return '暂未连接 GitHub，可稍后再试或直接访问项目主页查看最新动态';
    }
    return `当前版本 v${displayVersion}，联网时可在此静默检查 GitHub 新版本`;
  })();

  return (
    <div key="pane-system" className={`set-pane ${animClass}`}>
      <SettingRow title="开机自动启动" desc="登录后静默挂载至系统托盘运行">
        <button
          type="button"
          className={`f-toggle ${settings.autoStart ? 'on' : ''}`}
          aria-label="开机自动启动开关"
          onClick={() => onUpdateSettings({ autoStart: !settings.autoStart })}
        />
      </SettingRow>

      <SettingRow title="关闭窗口缩至托盘" desc="后台休眠并自动释放界面与图形内存">
        <button
          type="button"
          className={`f-toggle ${settings.closeToTray ? 'on' : ''}`}
          aria-label="关闭窗口缩至托盘开关"
          onClick={() => onUpdateSettings({ closeToTray: !settings.closeToTray })}
        />
      </SettingRow>

      <SettingRow title="参考体重" desc="用于估算每次活动的热量消耗与食物换算">
        <FluentSelect
          value={settings.weightKg}
          options={WEIGHT_OPTIONS}
          onChange={(v) => onUpdateSettings({ weightKg: v })}
          minWidth={108}
        />
      </SettingRow>

      <SettingRow title="新手引导" desc="重新查看应用快速上手引导">
        <button type="button" className="s-btn sm primary" data-g2="10" onClick={onOpenOnboarding}>
          重新引导
        </button>
      </SettingRow>

      <SettingRow title="本地数据目录" desc="配置文件与本地历史运动记录">
        <button type="button" className="s-btn sm" data-g2="10" onClick={onOpenDataFolder}>
          打开目录
        </button>
        {!confirmClear ? (
          <button type="button" className="s-btn sm" data-g2="10" onClick={() => setConfirmClear(true)}>
            清空记录
          </button>
        ) : (
          <button
            type="button"
            className="s-btn sm primary"
            data-g2="10"
            onClick={() => {
              onClearHistory();
              setConfirmClear(false);
              onToast('已清空本地运动记录');
            }}
          >
            确认清空
          </button>
        )}
      </SettingRow>

      <div className="set-section-sep">关于与更新</div>

      <SettingRow title="开源项目主页" desc={repoUrl}>
        <button type="button" className="s-btn sm subtle" data-g2="10" onClick={() => void handleCopyRepo()}>
          复制地址
        </button>
        <button type="button" className="s-btn sm" data-g2="10" onClick={() => handleOpenExternal(repoUrl)}>
          访问 GitHub
        </button>
      </SettingRow>

      <SettingRow
        title={
          <span className="set-ver-title">
            <span>软件版本</span>
            <span className="set-ver-pill num-tab" data-g2="8">
              v{displayVersion}
            </span>
            {hasUpdate && updateInfo?.latestVersion && (
              <span className="set-ver-badge num-tab" data-g2="8">
                发现新版本 v{updateInfo.latestVersion}
              </span>
            )}
          </span>
        }
        desc={versionDesc}
      >
        {hasUpdate && updateInfo ? (
          <>
            <button
              type="button"
              className="s-btn sm subtle"
              data-g2="10"
              disabled={checking}
              onClick={() => void runUpdateCheck(true)}
            >
              {checking ? '检查中...' : '重新检查'}
            </button>
            <button
              type="button"
              className="s-btn sm primary"
              data-g2="10"
              onClick={() => handleOpenExternal(updateInfo.releaseUrl || GITHUB_RELEASES_URL)}
            >
              前往 GitHub 下载
            </button>
          </>
        ) : (
          <button
            type="button"
            className="s-btn sm"
            data-g2="10"
            disabled={checking}
            onClick={() => void runUpdateCheck(true)}
          >
            {checking ? '检查中...' : '检查更新'}
          </button>
        )}
      </SettingRow>
    </div>
  );
};
