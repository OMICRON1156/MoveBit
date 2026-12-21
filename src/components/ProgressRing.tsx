import React, { useRef } from 'react';

interface ProgressRingProps {
  percent: number;
  size: number;
  stroke: number;
  label: string;
  sublabel?: string;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({ percent, size, stroke, label, sublabel }) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, percent));
  const offset = c * (1 - clamped / 100);

  const prevLabelRef = useRef<string>(label);
  const popSeqRef = useRef<number>(0);
  if (prevLabelRef.current !== label) {
    prevLabelRef.current = label;
    popSeqRef.current += 1;
  }

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      }}
    >
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-subtle-hover)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c.toFixed(1)}
          strokeDashoffset={offset.toFixed(1)}
          style={{ transition: 'stroke-dashoffset 0.35s var(--ease-fluent)' }}
        />
      </svg>
      <div style={{ position: 'absolute', textAlign: 'center' }}>
        <div
          key={popSeqRef.current}
          className={popSeqRef.current > 0 ? 'ring-label-pop' : undefined}
          style={{
            fontSize: size > 110 ? 26 : 16,
            fontWeight: 700,
            fontFamily: 'var(--font-display)',
            fontVariantNumeric: 'tabular-nums',
            lineHeight: 1.1
          }}
        >
          {label}
        </div>
        {sublabel && (
          <div
            style={{
              fontSize: sublabel.length > 2 ? 10.5 : 11.5,
              color: 'var(--text-secondary)',
              marginTop: 2,
              whiteSpace: 'nowrap'
            }}
          >
            {sublabel}
          </div>
        )}
      </div>
    </div>
  );
};
