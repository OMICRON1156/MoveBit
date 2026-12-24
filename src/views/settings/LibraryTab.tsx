import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExerciseFigureSvg } from '../../components/ExerciseFigureSvg';
import { SlidingSegment, type SegmentOption } from '../../components/SlidingSegment';
import { EXERCISE_CATALOG, resolveExercises, type ResolvedExercise } from '../../data/exerciseCatalog';
import type { SettingsConfig } from '../../types/models';
import { G2NumberBox, type FieldErrorMap, type LibraryDraft } from './SettingsControls';

const MICRO_COUNT = EXERCISE_CATALOG.filter((e) => e.tier === 'micro').length;
const HAND_COUNT = EXERCISE_CATALOG.filter((e) => e.part === '手部').length;
const MACRO_COUNT = EXERCISE_CATALOG.filter((e) => e.tier === 'macro').length;

const LIB_FILTER_OPTIONS: SegmentOption<'all' | 'micro' | 'hand' | 'macro'>[] = [
  { value: 'all', label: `全部 (${EXERCISE_CATALOG.length})` },
  { value: 'micro', label: `轻放松 (${MICRO_COUNT})` },
  { value: 'hand', label: `手部操 (${HAND_COUNT})` },
  { value: 'macro', label: `大锻炼 (${MACRO_COUNT})` }
];

interface LibraryTabProps {
  settings: SettingsConfig;
  draft: LibraryDraft;
  editing: boolean;
  error: string | null;
  fieldErrors: FieldErrorMap;
  shaking: boolean;
  revealFilterAllSeq: number;
  animClass: string;
  onDraftChange: React.Dispatch<React.SetStateAction<LibraryDraft>>;
  onFieldBlur: (fieldKey: string) => void;
}

export const LibraryTab: React.FC<LibraryTabProps> = ({
  settings,
  draft,
  editing,
  error,
  fieldErrors,
  shaking,
  revealFilterAllSeq,
  animClass,
  onDraftChange,
  onFieldBlur
}) => {
  const [libFilter, setLibFilter] = useState<'all' | 'micro' | 'hand' | 'macro'>('all');
  const [previewEx, setPreviewEx] = useState<ResolvedExercise | null>(null);
  const isCountdownMode = settings.cameraEnabled === false;

  React.useEffect(() => {
    if (revealFilterAllSeq > 0) setLibFilter('all');
  }, [revealFilterAllSeq]);

  const filteredExercises = useMemo(() => {
    const resolved = resolveExercises(settings);
    return resolved.filter((e) => {
      if (libFilter === 'all') return true;
      if (libFilter === 'hand') return e.part === '手部';
      return e.tier === libFilter;
    });
  }, [settings, libFilter]);

  return (
    <div key="pane-library" className={`set-pane ${animClass}`}>
      <div className="lib-toolbar">
        <SlidingSegment
          value={libFilter}
          options={LIB_FILTER_OPTIONS}
          className="s-seg"
          outerG2="12"
          pillG2="9"
          ariaLabel="动作分组筛选"
          onChange={setLibFilter}
        />

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 9,
            fontSize: 12.5,
            fontWeight: 600,
            color: 'var(--text-secondary)'
          }}
        >
          开合跳静音版
          <button
            type="button"
            disabled={!editing}
            className={`f-toggle ${draft.silentJumpMode ? 'on' : ''}`}
            aria-label="开合跳静音版开关"
            onClick={() => onDraftChange((d) => ({ ...d, silentJumpMode: !d.silentJumpMode }))}
          />
        </span>
      </div>

      {error && (
        <div className="form-error-banner" data-g2="11" role="alert">
          {error}
        </div>
      )}

      <div className="lib-grid">
        {filteredExercises.map((ex, idx) => {
          const fallbackVal = isCountdownMode ? ex.countdownSec : ex.target;
          const draftItem = draft.items[ex.id] || { enabled: ex.enabled, target: String(fallbackVal) };
          const itemErr = fieldErrors[ex.id];
          return (
            <div
              key={`${libFilter}-${ex.id}`}
              className={`lib-item ${itemErr ? 'has-error' : ''}`}
              data-g2="16"
              style={{ animationDelay: `${Math.min(idx, 8) * 24}ms` }}
            >
              <div className="lib-item-main" style={{ opacity: draftItem.enabled ? 1 : 0.48 }}>
                <div className="lib-left">
                  <button
                    type="button"
                    className="lib-fig-mist"
                    data-g2="14"
                    title="点击放大旋转查看 3D 动作"
                    onClick={() => setPreviewEx(ex)}
                  >
                    <ExerciseFigureSvg exerciseId={ex.id} height={58} frameless />
                  </button>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
                      <strong style={{ fontSize: 13.5, fontWeight: 700 }}>{ex.name}</strong>
                      <span
                        style={{
                          fontSize: 11,
                          color: ex.tier === 'micro' ? 'var(--accent)' : 'var(--accent-2)',
                          fontWeight: 700
                        }}
                      >
                        {ex.part}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--text-tertiary)',
                        marginTop: 2,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {ex.cue}
                    </div>
                  </div>
                </div>

                <div className="set-row-ctrl" style={{ flexWrap: 'nowrap' }}>
                  <G2NumberBox
                    suffix={isCountdownMode ? '秒' : ex.unit}
                    ariaLabel={isCountdownMode ? `${ex.name}倒计时秒数` : `${ex.name}单组数量`}
                    fieldKey={ex.id}
                    value={draftItem.target}
                    frozen={!editing}
                    disabled={!draftItem.enabled}
                    invalid={Boolean(itemErr)}
                    shaking={shaking}
                    width={36}
                    onChange={(v) =>
                      onDraftChange((d) => ({
                        ...d,
                        items: { ...d.items, [ex.id]: { ...draftItem, target: v } }
                      }))
                    }
                    onBlur={() => onFieldBlur(ex.id)}
                  />
                  <button
                    type="button"
                    disabled={!editing}
                    className={`f-toggle ${draftItem.enabled ? 'on' : ''}`}
                    aria-label={`${ex.name}开关`}
                    onClick={() =>
                      onDraftChange((d) => ({
                        ...d,
                        items: { ...d.items, [ex.id]: { ...draftItem, enabled: !draftItem.enabled } }
                      }))
                    }
                  />
                </div>
              </div>
              {itemErr && (
                <div className="field-inline-hint" role="alert">
                  <span className="field-inline-dot" aria-hidden="true" />
                  <span>{itemErr}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {previewEx &&
        createPortal(
          <div
            className="lib-preview-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`${previewEx.name} 3D 示范`}
            onClick={() => setPreviewEx(null)}
          >
            <div
              className="lib-preview-modal"
              data-g2="22"
              data-g2-stroke="var(--stroke-strong)"
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{previewEx.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {previewEx.part} /{' '}
                    {isCountdownMode
                      ? previewEx.splitStages
                        ? `左右各 ${Math.round(previewEx.defaultCountdownSec / 2)} 秒`
                        : `默认 ${previewEx.defaultCountdownSec} 秒`
                      : previewEx.splitStages
                        ? `${previewEx.mode === 'hold' ? '左右各 ' : '两段共 '}${previewEx.mode === 'hold' ? Math.round(previewEx.defaultTarget / 2) : previewEx.defaultTarget} ${previewEx.unit}`
                        : `默认 ${previewEx.defaultTarget} ${previewEx.unit}`}{' '}
                    / 按住可 360 度旋转
                  </div>
                </div>
                <button type="button" className="s-btn sm" data-g2="10" onClick={() => setPreviewEx(null)}>
                  关闭
                </button>
              </div>
              <div className="lib-preview-stage" data-g2="16">
                <ExerciseFigureSvg exerciseId={previewEx.id} height="100%" frameless interactive showGuides />
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {previewEx.cue}
              </div>
            </div>
          </div>,
          document.querySelector('.movebit-root') || document.body
        )}
    </div>
  );
};
