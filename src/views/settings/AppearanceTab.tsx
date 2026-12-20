import React from 'react';
import { ExerciseFigureSvg } from '../../components/ExerciseFigureSvg';
import { SlidingSegment, type SegmentOption } from '../../components/SlidingSegment';
import {
  ACCENT_PRESETS,
  DEFAULT_FIGURE_ACRYLIC,
  type AccentPresetKey,
  type AppearanceConfig,
  type FigureAcrylicConfig,
  type ThemeMode
} from '../../types/models';
import { SettingRow } from './SettingsControls';

const THEME_OPTIONS: SegmentOption<ThemeMode>[] = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' }
];

const FIGURE_COLOR_OPTIONS: SegmentOption<'theme' | 'custom'>[] = [
  { value: 'theme', label: '跟随主题色' },
  { value: 'custom', label: '自定义色' }
];

const SliderRow: React.FC<{
  label: string;
  min: number;
  max: number;
  pctValue: number;
  onChangePct: (pct: number) => void;
}> = ({ label, min, max, pctValue, onChangePct }) => {
  const ratio = max > min ? Math.max(0, Math.min(1, (pctValue - min) / (max - min))) : 0;
  return (
    <div className="f-slider-row">
      <div className="f-slider-meta">
        <span className="f-slider-label">{label}</span>
        <span className="f-slider-range">
          {min}% 至 {max}%
        </span>
      </div>
      <div className="f-slider-ctrl">
        <div
          className="f-slider-wrap"
          style={{ '--slider-ratio': ratio } as React.CSSProperties}
        >
          <div className="f-slider-track" aria-hidden="true">
            <div className="f-slider-fill" />
          </div>
          <div className="f-slider-thumb" aria-hidden="true">
            <span className="f-slider-thumb-dot" />
          </div>
          <input
            type="range"
            min={min}
            max={max}
            value={pctValue}
            aria-label={`${label}（${min}% 至 ${max}%）`}
            className="f-slider-input"
            onChange={(e) => onChangePct(Number(e.target.value))}
          />
        </div>
        <strong className="f-slider-val num-tab">{pctValue}%</strong>
      </div>
    </div>
  );
};

interface AppearanceTabProps {
  appearance: AppearanceConfig;
  effectiveTheme: 'light' | 'dark';
  systemAccentHex: string | null;
  animClass: string;
  onSaveAppearance: (cfg: AppearanceConfig) => void;
  onResetAppearance: () => void;
  onOpenAppearanceFile: () => void;
}

export const AppearanceTab: React.FC<AppearanceTabProps> = ({
  appearance,
  effectiveTheme,
  systemAccentHex,
  animClass,
  onSaveAppearance,
  onResetAppearance,
  onOpenAppearanceFile
}) => {
  const ac = appearance.acrylic[effectiveTheme];
  const figAc: FigureAcrylicConfig = appearance.figureAcrylic || DEFAULT_FIGURE_ACRYLIC;

  const paletteOptions: SegmentOption<AccentPresetKey>[] = [
    ...(
      Object.entries(ACCENT_PRESETS) as Array<
        [Exclude<AccentPresetKey, 'system'>, (typeof ACCENT_PRESETS)['sapphire']]
      >
    ).map(([key, preset]) => ({
      value: key as AccentPresetKey,
      label: preset.name,
      dotColor: effectiveTheme === 'dark' ? preset.dark : preset.light
    })),
    ...(systemAccentHex ? [{ value: 'system' as AccentPresetKey, label: '跟随系统', dotColor: systemAccentHex }] : [])
  ];

  const updateAcrylicField = (
    target: 'mainWindow' | 'fullscreenOverlay',
    field: 'tintOpacity' | 'cardOpacity',
    pct: number
  ) => {
    const next: AppearanceConfig = structuredClone(appearance);
    next.acrylic[effectiveTheme][target][field] = Number((pct / 100).toFixed(3));
    onSaveAppearance(next);
  };

  const updateFigureAcrylic = (patch: Partial<FigureAcrylicConfig>) => {
    const next: AppearanceConfig = structuredClone(appearance);
    next.figureAcrylic = { ...(next.figureAcrylic || DEFAULT_FIGURE_ACRYLIC), ...patch };
    onSaveAppearance(next);
  };

  return (
    <div key="pane-appearance" className={`set-pane ${animClass}`}>
      <SettingRow
        title="明暗主题模式"
        desc={
          window.movebit?.platform === 'darwin'
            ? '支持跟随 macOS 系统或手动锁定深浅两套磨砂配色'
            : '支持跟随 Windows 系统或手动锁定深浅两套亚克力配色'
        }
      >
        <SlidingSegment
          value={appearance.themeMode}
          options={THEME_OPTIONS}
          className="s-seg"
          outerG2="12"
          pillG2="9"
          ariaLabel="明暗主题模式"
          onChange={(mode) => onSaveAppearance({ ...appearance, themeMode: mode })}
        />
      </SettingRow>

      <SettingRow title="全局同步主色调" desc="5 套互不重合色系，联动看板、图表、热力图与磨砂亚克力示范人物" wrap>
        <SlidingSegment
          value={appearance.accentPreset}
          options={paletteOptions}
          className="s-seg pal-seg"
          outerG2="12"
          pillG2="9"
          ariaLabel="全局同步主色调"
          onChange={(preset) => onSaveAppearance({ ...appearance, accentPreset: preset })}
        />
      </SettingRow>

      <div className="set-acrylic-panel" data-g2="16">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            marginBottom: 16
          }}
        >
          <div>
            <strong style={{ fontSize: 13.5, display: 'block' }}>
              双阶亚克力浓度（{effectiveTheme === 'light' ? '浅色' : '深色'}）
            </strong>
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
              {window.movebit?.platform === 'darwin'
                ? '基于 macOS 原生毛玻璃材质，独立调节主界面双层浓度与运动遮罩浓度'
                : '基于 Windows 原生亚克力材质，独立调节主界面双层浓度与运动遮罩浓度'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button type="button" className="s-btn sm" data-g2="10" onClick={onOpenAppearanceFile}>
              打开配置文件
            </button>
            <button type="button" className="s-btn sm" data-g2="10" onClick={onResetAppearance}>
              恢复默认
            </button>
          </div>
        </div>
        <div className="f-slider-list">
          <SliderRow
            label="上层总览台浓度"
            min={10}
            max={80}
            pctValue={Math.round(ac.mainWindow.tintOpacity * 100)}
            onChangePct={(p) => updateAcrylicField('mainWindow', 'tintOpacity', p)}
          />
          <SliderRow
            label="下层操作台浓度"
            min={30}
            max={100}
            pctValue={Math.round(ac.mainWindow.cardOpacity * 100)}
            onChangePct={(p) => updateAcrylicField('mainWindow', 'cardOpacity', p)}
          />
          <SliderRow
            label="运动遮罩背景浓度"
            min={30}
            max={90}
            pctValue={Math.round(ac.fullscreenOverlay.tintOpacity * 100)}
            onChangePct={(p) => updateAcrylicField('fullscreenOverlay', 'tintOpacity', p)}
          />
        </div>
      </div>

      <div className="set-acrylic-panel" data-g2="16">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 14
          }}
        >
          <div>
            <strong style={{ fontSize: 13.5, display: 'block' }}>示范小人亚克力材质</strong>
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
              独立调节各部位磨砂通透浓度，支持跟随主题或自选小人配色
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <SlidingSegment
              value={figAc.colorMode}
              options={FIGURE_COLOR_OPTIONS}
              className="s-seg"
              outerG2="12"
              pillG2="9"
              ariaLabel="示范小人配色方式"
              onChange={(mode) => updateFigureAcrylic({ colorMode: mode })}
            />
            {figAc.colorMode === 'custom' && (
              <label className="set-color-btn" data-g2="10" title="选择自定义小人配色">
                <span className="set-color-dot" style={{ background: figAc.customColor }} />
                <span>自选颜色</span>
                <input
                  type="color"
                  value={figAc.customColor}
                  onChange={(e) => updateFigureAcrylic({ customColor: e.target.value })}
                />
              </label>
            )}
          </div>
        </div>

        <div className="set-fig-grid">
          <div className="set-fig-stage" data-g2="14">
            <ExerciseFigureSvg exerciseId="arm_cross_stretch" height={160} frameless interactive />
          </div>
          <div className="set-fig-sliders">
            <SliderRow
              label="头部乳白浓度"
              min={15}
              max={95}
              pctValue={Math.round(figAc.headOpacity * 100)}
              onChangePct={(p) => updateFigureAcrylic({ headOpacity: p / 100 })}
            />
            <SliderRow
              label="躯干与手掌浓度"
              min={15}
              max={95}
              pctValue={Math.round(figAc.torsoOpacity * 100)}
              onChangePct={(p) => updateFigureAcrylic({ torsoOpacity: p / 100 })}
            />
            <SliderRow
              label="四肢与指节浓度"
              min={15}
              max={95}
              pctValue={Math.round(figAc.limbsOpacity * 100)}
              onChangePct={(p) => updateFigureAcrylic({ limbsOpacity: p / 100 })}
            />
            <SliderRow
              label="凳面与底盘浓度"
              min={10}
              max={85}
              pctValue={Math.round(figAc.propsOpacity * 100)}
              onChangePct={(p) => updateFigureAcrylic({ propsOpacity: p / 100 })}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
