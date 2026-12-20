import React, { useState } from 'react';
import { ExerciseFigureSvg } from '../components/ExerciseFigureSvg';
import { FluentSelect } from '../components/FluentSelect';
import type { SettingsConfig } from '../types/models';

interface OnboardingModalProps {
  settings: SettingsConfig;
  onUpdateSettings: (patch: Partial<SettingsConfig>) => void;
  onClose: () => void;
  onPreviewPreAlert: () => void;
  onStartMicro: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  settings,
  onUpdateSettings,
  onClose,
  onPreviewPreAlert,
  onStartMicro
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const startupOpts = [0, 10, 15, 20, 30, 45].map((v) => ({ value: v, label: v === 0 ? '立即开始' : `${v} 分钟` }));
  const endTimeOpts = ['18:30', '19:30', '20:00', '21:00', '22:00'].map((t) => ({ value: t, label: t }));

  const finish = () => {
    if (!settings.onboardingDone) onUpdateSettings({ onboardingDone: true });
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="使用引导">
      <div className="modal-card" data-g2="20" data-g2-stroke="var(--stroke-strong)">
        {step === 1 && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <span className="chip chip-accent" data-g2="10">第 1 / 3 步</span>
              <button type="button" className="f-btn f-btn-sm f-btn-subtle" data-g2="10" onClick={finish}>
                跳过
              </button>
            </div>
            <h2 style={{ margin: '0 0 6px', fontSize: 20 }}>欢迎使用「动弹动弹」</h2>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-secondary)' }}>
              操作电脑时自动计时，定时提醒轻放松与站立锻炼。
            </p>
            <div className="setting-row" data-g2="14">
              <div>
                <div className="setting-title">开机延迟启动</div>
              </div>
              <FluentSelect
                value={settings.startupDelayMin}
                options={startupOpts}
                onChange={(v) => onUpdateSettings({ startupDelayMin: v })}
                minWidth={112}
              />
            </div>
            <div className="setting-row" data-g2="14">
              <div>
                <div className="setting-title">每日结束监控</div>
              </div>
              <FluentSelect
                value={settings.endMonitorTime}
                options={endTimeOpts}
                onChange={(v) => onUpdateSettings({ endMonitorTime: v })}
                minWidth={112}
              />
            </div>
            <div className="setting-row" data-g2="14">
              <div>
                <div className="setting-title">开机自动启动</div>
              </div>
              <button
                type="button"
                className={`f-toggle ${settings.autoStart ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ autoStart: !settings.autoStart })}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 18 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                {[1, 2, 3].map((i) => (
                  <span
                    key={i}
                    style={{
                      width: i === step ? 22 : 8,
                      height: 8,
                      borderRadius: 99,
                      background: i === step ? 'var(--accent)' : 'var(--surface-subtle-hover)'
                    }}
                  />
                ))}
              </div>
              <button type="button" className="f-btn f-btn-primary" data-g2="11" onClick={() => setStep(2)}>
                下一步
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <span className="chip chip-accent" data-g2="10">第 2 / 3 步</span>
              <button type="button" className="f-btn f-btn-sm f-btn-subtle" data-g2="10" onClick={finish}>
                跳过
              </button>
            </div>
            <h2 style={{ margin: '0 0 6px', fontSize: 20 }}>本地识别与隐私保护</h2>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-secondary)' }}>
              全程离线识别，运动结束后立即关闭摄像头，支持隐私虚化与火柴人模式。
            </p>
            <div style={{ marginBottom: 16 }}>
              <ExerciseFigureSvg exerciseId="overhead_stretch" height={124} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: 6 }}>
                {[1, 2, 3].map((i) => (
                  <span
                    key={i}
                    style={{
                      width: i === step ? 22 : 8,
                      height: 8,
                      borderRadius: 99,
                      background: i === step ? 'var(--accent)' : 'var(--surface-subtle-hover)'
                    }}
                  />
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="f-btn"
                  data-g2="11"
                  data-g2-stroke="var(--stroke-control)"
                  onClick={() => setStep(1)}
                >
                  上一步
                </button>
                <button type="button" className="f-btn f-btn-primary" data-g2="11" onClick={() => setStep(3)}>
                  下一步
                </button>
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <span className="chip chip-ok" data-g2="10">第 3 / 3 步</span>
            </div>
            <h2 style={{ margin: '0 0 6px', fontSize: 20 }}>准备就绪</h2>
            <p style={{ margin: '0 0 18px', fontSize: 13, color: 'var(--text-secondary)' }}>
              可先预览提醒流程，之后随时可在设置中重新打开引导。
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 18 }}>
              <button
                type="button"
                className="f-btn"
                data-g2="11"
                data-g2-stroke="var(--stroke-control)"
                onClick={() => {
                  finish();
                  onPreviewPreAlert();
                }}
              >
                预览 10s 提醒
              </button>
              <button
                type="button"
                className="f-btn f-btn-primary"
                data-g2="11"
                onClick={() => {
                  finish();
                  onStartMicro();
                }}
              >
                体验轻放松
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: 6 }}>
                {[1, 2, 3].map((i) => (
                  <span
                    key={i}
                    style={{
                      width: i === step ? 22 : 8,
                      height: 8,
                      borderRadius: 99,
                      background: i === step ? 'var(--accent)' : 'var(--surface-subtle-hover)'
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                className="f-btn"
                data-g2="11"
                data-g2-stroke="var(--stroke-control)"
                onClick={finish}
              >
                进入看板
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
