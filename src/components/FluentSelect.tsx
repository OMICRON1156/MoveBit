import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { applyG2Element } from '../utils/g2Curve';
import { IconCheck, IconChevronDown } from './Icons';

export interface SelectOption<T extends string | number> {
  value: T;
  label: string;
}

interface FluentSelectProps<T extends string | number> {
  value: T;
  options: SelectOption<T>[];
  onChange: (val: T) => void;
  minWidth?: number;
  maxWidth?: number;
  compact?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

interface MenuPlacement {
  flipUp: boolean;
  top?: number;
  bottom?: number;
  right: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
}

export function FluentSelect<T extends string | number>({
  value,
  options,
  onChange,
  minWidth = 114,
  maxWidth,
  compact = false,
  disabled = false,
  ariaLabel
}: FluentSelectProps<T>): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<MenuPlacement | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuPortalRef = useRef<HTMLDivElement>(null);
  const menuShellRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => String(o.value) === String(value)) || options[0];

  const computePlacement = useCallback((): MenuPlacement | null => {
    const trg = triggerRef.current;
    if (!trg) return null;
    const rect = trg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const pad = 10;
    const gap = 6;
    const estHeight = Math.min(224, options.length * 36 + 14);
    const spaceBelow = window.innerHeight - rect.bottom - pad;
    const spaceAbove = rect.top - pad;
    const flipUp = spaceBelow < estHeight && spaceAbove > spaceBelow;
    const availV = Math.max(96, (flipUp ? spaceAbove : spaceBelow) - gap);
    const maxHeight = Math.min(224, Math.floor(availV));

    const right = Math.max(pad, Math.round(window.innerWidth - rect.right));
    const computedMinW = Math.max(minWidth, Math.round(rect.width));
    const computedMaxW = Math.max(computedMinW, Math.round(window.innerWidth - right - pad));

    return {
      flipUp,
      top: flipUp ? undefined : Math.round(rect.bottom + gap),
      bottom: flipUp ? Math.round(window.innerHeight - rect.top + gap) : undefined,
      right,
      minWidth: computedMinW,
      maxWidth: computedMaxW,
      maxHeight
    };
  }, [minWidth, options.length]);

  useEffect(() => {
    if (!open) return;

    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (wrapRef.current?.contains(target)) return;
      if (menuPortalRef.current?.contains(target)) return;
      setOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const syncOrClose = (e?: Event) => {
      // Allow scrolling inside the dropdown list itself without moving or closing it
      if (e?.type === 'scroll' && e.target instanceof Node && menuPortalRef.current?.contains(e.target)) {
        return;
      }
      const trg = triggerRef.current;
      if (!trg) {
        setOpen(false);
        return;
      }
      const rect = trg.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight || rect.width <= 0) {
        setOpen(false);
        return;
      }
      const next = computePlacement();
      if (next) setPlacement(next);
    };

    document.addEventListener('mousedown', onDocMouseDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', syncOrClose);
    window.addEventListener('scroll', syncOrClose, true);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', syncOrClose);
      window.removeEventListener('scroll', syncOrClose, true);
    };
  }, [open, computePlacement]);

  useLayoutEffect(() => {
    if (!open || !placement) return;
    if (menuShellRef.current) {
      applyG2Element(menuShellRef.current);
    }
  }, [open, placement]);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  const handleToggle = () => {
    if (disabled) return;
    if (!open) {
      const next = computePlacement();
      if (next) setPlacement(next);
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  const portalHost =
    typeof document !== 'undefined' ? document.querySelector('.movebit-root') || document.body : null;

  return (
    <div
      ref={wrapRef}
      className={`f-combo ${compact ? 'f-combo-sm' : ''} ${open ? 'open' : ''} ${placement?.flipUp ? 'flip-up' : ''} ${disabled ? 'disabled' : ''}`}
      style={{ minWidth, maxWidth }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="f-combo-trigger"
        data-g2="11"
        data-g2-stroke={disabled ? undefined : open ? 'var(--accent)' : 'var(--input-border)'}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={handleToggle}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
          {selected?.label ?? ''}
        </span>
        <IconChevronDown className="f-combo-chevron" />
      </button>

      {open &&
        placement &&
        portalHost &&
        createPortal(
          <div
            ref={menuPortalRef}
            className={`f-combo-menu-wrap f-combo-portal ${placement.flipUp ? 'flip-up' : ''}`}
            style={{
              top: placement.top !== undefined ? `${placement.top}px` : 'auto',
              bottom: placement.bottom !== undefined ? `${placement.bottom}px` : 'auto',
              right: `${placement.right}px`,
              minWidth: `${placement.minWidth}px`,
              maxWidth: `${placement.maxWidth}px`
            }}
          >
            <div className="f-combo-ambient" aria-hidden="true" />
            <div
              ref={menuShellRef}
              className="f-combo-menu-shell"
              data-g2="14"
              data-g2-stroke="var(--input-border)"
            >
              <div
                className="f-combo-menu"
                role="listbox"
                style={{ maxHeight: `${placement.maxHeight}px` }}
              >
                {options.map((opt) => {
                  const isSel = String(opt.value) === String(value);
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      className={`f-combo-opt ${isSel ? 'selected' : ''}`}
                      data-g2="9"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                    >
                      <span>{opt.label}</span>
                      {isSel && <IconCheck size={13} />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          portalHost
        )}
    </div>
  );
}
