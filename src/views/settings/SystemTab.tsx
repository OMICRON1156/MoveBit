import React, { useState } from 'react';
import { FluentSelect } from '../../components/FluentSelect';
import type { SettingsConfig } from '../../types/models';
import { SettingRow } from './SettingsControls';

const WEIGHT_OPTIONS = [45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100].map((w) => ({
  value: w,
  label: `${w} kg`
}));

interface SystemTabProps {
  settings: SettingsConfig;
  animClass: string;
  onUpdateSettings: (patch: Partial<SettingsConfig>) => void;
  onOpenOnboarding: () => void;
  onOpenDataFolder: () => void;
  onClearHistory: () => void;
  onToast: (msg: string) => void;
}

export const SystemTab: React.FC<SystemTabProps> = ({
  settings,
  animClass,
  onUpdateSettings,
  onOpenOnboarding,
  onOpenDataFolder,
  onClearHistory,
  onToast
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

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
    </div>
  );
};
