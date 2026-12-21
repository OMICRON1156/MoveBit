import React, { useEffect, useRef, useState } from 'react';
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
  compact?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

export function FluentSelect<T extends string | number>({
  value,
  options,
  onChange,
  minWidth = 114,
  compact = false,
  disabled = false,
  ariaLabel
}: FluentSelectProps<T>): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [flipUp, setFlipUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => String(o.value) === String(value)) || options[0];

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  const handleToggle = () => {
    if (disabled) return;
    if (!open && wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      setFlipUp(window.innerHeight - rect.bottom < 230);
    }
    setOpen((prev) => !prev);
  };

  return (
    <div
      ref={wrapRef}
      className={`f-combo ${compact ? 'f-combo-sm' : ''} ${open ? 'open' : ''} ${flipUp ? 'flip-up' : ''} ${disabled ? 'disabled' : ''}`}
      style={{ minWidth }}
    >
      <button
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
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selected?.label ?? ''}
        </span>
        <IconChevronDown className="f-combo-chevron" />
      </button>

      {open && (
        <div className="f-combo-menu-wrap">
          <div className="f-combo-ambient" aria-hidden="true" />
          <div className="f-combo-menu-shell" data-g2="14" data-g2-stroke="var(--input-border)">
            <div className="f-combo-menu" role="listbox">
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
        </div>
      )}
    </div>
  );
}
