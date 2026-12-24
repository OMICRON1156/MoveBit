import React, { useLayoutEffect, useRef, useState } from 'react';
import { applyG2Element } from '../utils/g2Curve';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  dotColor?: string;
}

interface SlidingSegmentProps<T extends string> {
  value: T;
  options: SegmentOption<T>[];
  onChange: (val: T) => void;
  disabled?: boolean;
  className?: string;
  outerG2?: string;
  pillG2?: string;
  ariaLabel?: string;
  role?: 'tablist' | 'radiogroup' | 'group';
}

/**
 * Spring-animated G2 sliding-pill segmented control.
 * Measures the active button's exact offsetLeft/offsetWidth and smoothly glides
 * a single true-G2 accent (or soft-wash) indicator pill behind the text.
 */
export function SlidingSegment<T extends string>({
  value,
  options,
  onChange,
  disabled = false,
  className = 's-seg',
  outerG2 = '12',
  pillG2 = '9',
  ariaLabel,
  role = 'group'
}: SlidingSegmentProps<T>): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number; top: number; height: number; ready: boolean }>({
    left: 0,
    width: 0,
    top: 0,
    height: 0,
    ready: false
  });
  const hasAnimatedRef = useRef(false);

  const measure = () => {
    const activeBtn = btnRefs.current[value];
    if (!activeBtn) return;
    const next = {
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      top: activeBtn.offsetTop,
      height: activeBtn.offsetHeight,
      ready: true
    };
    setPill((prev) =>
      prev.ready &&
      Math.abs(prev.left - next.left) < 0.5 &&
      Math.abs(prev.width - next.width) < 0.5 &&
      Math.abs(prev.top - next.top) < 0.5 &&
      Math.abs(prev.height - next.height) < 0.5
        ? prev
        : next
    );
    if (pillRef.current) {
      requestAnimationFrame(() => applyG2Element(pillRef.current));
    }
  };

  useLayoutEffect(() => {
    measure();
    if (!hasAnimatedRef.current) {
      requestAnimationFrame(() => {
        hasAnimatedRef.current = true;
      });
    }
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, options.length]);

  useLayoutEffect(() => {
    if (pill.ready && pillRef.current) {
      applyG2Element(pillRef.current);
    }
  }, [pill.width, pill.height, pill.ready]);

  return (
    <div
      ref={containerRef}
      className={`${className} sliding-host ${disabled ? 'disabled' : ''}`}
      data-g2={outerG2 || undefined}
      role={role}
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
    >
      <span
        ref={pillRef}
        className={`sliding-pill ${hasAnimatedRef.current ? 'animated' : ''}`}
        data-g2={pillG2}
        aria-hidden="true"
        style={{
          width: pill.width,
          height: pill.height,
          transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
          opacity: pill.ready ? 1 : 0
        }}
      />
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[opt.value] = el;
            }}
            type="button"
            disabled={disabled}
            role={role === 'tablist' ? 'tab' : undefined}
            aria-selected={role === 'tablist' ? active : undefined}
            className={`sliding-btn ${active ? 'active' : ''}`}
            onClick={() => {
              if (!disabled) onChange(opt.value);
            }}
          >
            {opt.dotColor && <span className="sw-dot" style={{ background: opt.dotColor }} />}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
