import React from 'react';
import { FluentSelect } from '../../components/FluentSelect';
import type { ReminderDeliveryMode } from '../../types/models';
import {
  G2NumberBox,
  G2TimeBox,
  SettingRow,
  pickFirstError,
  type FieldErrorMap,
  type ScheduleDraft
} from './SettingsControls';

const SCHEDULE_PRESETS = [
  ['09:00', '18:30', '朝九晚六半'],
  ['08:30', '20:00', '标准全天'],
  ['09:00', '22:00', '晚间延展']
] as const;

interface ScheduleTabProps {
  draft: ScheduleDraft;
  editing: boolean;
  error: string | null;
  fieldErrors: FieldErrorMap;
  shaking: boolean;
  animClass: string;
  onDraftChange: React.Dispatch<React.SetStateAction<ScheduleDraft>>;
  onFieldBlur: (fieldKey: string) => void;
  onTestNativeNotification: () => Promise<void>;
  onOpenSystemNotificationSettings: () => void;
}

export const ScheduleTab: React.FC<ScheduleTabProps> = ({
  draft,
  editing,
  error,
  fieldErrors,
  shaking,
  animClass,
  onDraftChange,
  onFieldBlur,
  onTestNativeNotification,
  onOpenSystemNotificationSettings
}) => (
  <div key="pane-schedule" className={`set-pane ${animClass}`}>
    {error && (
      <div className="form-error-banner" data-g2="11" role="alert">
        {error}
      </div>
    )}

    <div className="set-section-sep">提醒时间与启动缓冲</div>

    <SettingRow
      title="每日提醒时间"
      desc="仅在设定起止时间内计时和提醒"
      errorText={pickFirstError(fieldErrors, ['startMonitorTime', 'endMonitorTime'])}
      wrap
    >
      {editing && (
        <div className="s-seg" data-g2="12">
          {SCHEDULE_PRESETS.map(([sVal, eVal, lbl]) => {
            const active = draft.startMonitorTime === sVal && draft.endMonitorTime === eVal;
            return (
              <button
                key={lbl}
                type="button"
                data-g2="9"
                style={active ? { background: 'var(--accent)', color: 'var(--accent-fg)' } : undefined}
                className={active ? 'active' : ''}
                onClick={() => onDraftChange((d) => ({ ...d, startMonitorTime: sVal, endMonitorTime: eVal }))}
              >
                {lbl}
              </button>
            );
          })}
        </div>
      )}
      <G2TimeBox
        prefix="开始"
        ariaLabel="开始提醒时间"
        fieldKey="startMonitorTime"
        value={draft.startMonitorTime}
        frozen={!editing}
        invalid={Boolean(fieldErrors.startMonitorTime)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, startMonitorTime: v }))}
        onBlur={() => onFieldBlur('startMonitorTime')}
      />
      <span className="s-unit">至</span>
      <G2TimeBox
        prefix="结束"
        ariaLabel="结束提醒时间"
        fieldKey="endMonitorTime"
        value={draft.endMonitorTime}
        frozen={!editing}
        invalid={Boolean(fieldErrors.endMonitorTime)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, endMonitorTime: v }))}
        onBlur={() => onFieldBlur('endMonitorTime')}
      />
    </SettingRow>

    <SettingRow
      title="启动延迟缓冲"
      desc="开机或启动程序后先等待指定分钟再进入首轮周期（填 0 立即开始）"
      errorText={fieldErrors.startupDelayMin || null}
    >
      <G2NumberBox
        prefix="等待"
        suffix="分钟"
        ariaLabel="启动延迟分钟"
        fieldKey="startupDelayMin"
        value={draft.startupDelayMin}
        frozen={!editing}
        invalid={Boolean(fieldErrors.startupDelayMin)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, startupDelayMin: v }))}
        onBlur={() => onFieldBlur('startupDelayMin')}
      />
    </SettingRow>

    <div className="set-section-sep">离开暂停与午休免打扰</div>

    <SettingRow
      title="仅操作电脑时推进计时"
      desc={
        draft.activeTrackingOnly
          ? '超过 1 分钟无键鼠操作自动冻结，长时间离开后重置本轮'
          : '已关闭，提醒时间内将按固定时间持续计时（锁屏仍暂停）'
      }
      errorText={fieldErrors.idleResetMin || null}
      wrap
    >
      <G2NumberBox
        prefix="离开超过"
        suffix="分钟重置"
        ariaLabel="离开重置分钟"
        fieldKey="idleResetMin"
        value={draft.idleResetMin}
        frozen={!editing}
        disabled={!draft.activeTrackingOnly}
        invalid={Boolean(fieldErrors.idleResetMin)}
        shaking={shaking}
        width={36}
        onChange={(v) => onDraftChange((d) => ({ ...d, idleResetMin: v }))}
        onBlur={() => onFieldBlur('idleResetMin')}
      />
      <button
        type="button"
        disabled={!editing}
        className={`f-toggle ${draft.activeTrackingOnly ? 'on' : ''}`}
        aria-label="仅操作电脑时推进计时开关"
        onClick={() => onDraftChange((d) => ({ ...d, activeTrackingOnly: !d.activeTrackingOnly }))}
      />
    </SettingRow>

    <SettingRow
      title="午休免打扰"
      desc="设定午休期间暂停计时与提醒"
      errorText={pickFirstError(fieldErrors, ['lunchStart', 'lunchEnd'])}
      wrap
    >
      <G2TimeBox
        ariaLabel="午休开始时间"
        fieldKey="lunchStart"
        value={draft.lunchStart}
        frozen={!editing}
        disabled={!draft.lunchDndEnabled}
        invalid={Boolean(fieldErrors.lunchStart)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, lunchStart: v }))}
        onBlur={() => onFieldBlur('lunchStart')}
      />
      <span className="s-unit">至</span>
      <G2TimeBox
        ariaLabel="午休结束时间"
        fieldKey="lunchEnd"
        value={draft.lunchEnd}
        frozen={!editing}
        disabled={!draft.lunchDndEnabled}
        invalid={Boolean(fieldErrors.lunchEnd)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, lunchEnd: v }))}
        onBlur={() => onFieldBlur('lunchEnd')}
      />
      <button
        type="button"
        disabled={!editing}
        className={`f-toggle ${draft.lunchDndEnabled ? 'on' : ''}`}
        aria-label="午休免打扰开关"
        onClick={() => onDraftChange((d) => ({ ...d, lunchDndEnabled: !d.lunchDndEnabled }))}
      />
    </SettingRow>

    <div className="set-section-sep">系统通知与会议避让</div>

    <SettingRow
      title={window.movebit?.platform === 'darwin' ? 'macOS 原生通知' : 'Windows 原生通知'}
      desc="通过系统通知中心提醒，支持快捷开始与推迟"
      wrap
    >
      <FluentSelect<ReminderDeliveryMode>
        value={draft.reminderDelivery}
        disabled={!editing || !draft.nativeNotificationsEnabled}
        options={[
          { value: 'native-then-overlay', label: '通知后自动进入引导' },
          { value: 'native-only', label: '仅系统通知' },
          { value: 'card-then-overlay', label: '仅避让时使用' }
        ]}
        onChange={(v) => onDraftChange((d) => ({ ...d, reminderDelivery: v }))}
        minWidth={158}
      />
      <button
        type="button"
        className="s-btn sm"
        data-g2="10"
        onClick={() => void onTestNativeNotification()}
      >
        测试通知
      </button>
      <button
        type="button"
        className="s-btn sm subtle"
        data-g2="10"
        onClick={onOpenSystemNotificationSettings}
      >
        系统设置
      </button>
      <button
        type="button"
        disabled={!editing}
        className={`f-toggle ${draft.nativeNotificationsEnabled ? 'on' : ''}`}
        aria-label="原生通知开关"
        onClick={() => onDraftChange((d) => ({ ...d, nativeNotificationsEnabled: !d.nativeNotificationsEnabled }))}
      />
    </SettingRow>

    <SettingRow
      title="会议与全屏视频避让"
      desc="摄像头占用或全屏播放时不打断当前演示，改发系统通知并顺延"
      errorText={fieldErrors.postMeetingBufferMin || null}
      wrap
    >
      <G2NumberBox
        prefix="结束后缓冲"
        suffix="分钟"
        ariaLabel="避让后缓冲分钟"
        fieldKey="postMeetingBufferMin"
        value={draft.postMeetingBufferMin}
        frozen={!editing}
        disabled={!draft.smartDndNativeToast}
        invalid={Boolean(fieldErrors.postMeetingBufferMin)}
        shaking={shaking}
        width={36}
        onChange={(v) => onDraftChange((d) => ({ ...d, postMeetingBufferMin: v }))}
        onBlur={() => onFieldBlur('postMeetingBufferMin')}
      />
      <button
        type="button"
        disabled={!editing}
        className={`f-toggle ${draft.smartDndNativeToast ? 'on' : ''}`}
        aria-label="会议与全屏视频避让开关"
        onClick={() => onDraftChange((d) => ({ ...d, smartDndNativeToast: !d.smartDndNativeToast }))}
      />
    </SettingRow>
  </div>
);
