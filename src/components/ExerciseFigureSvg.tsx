import React, { useEffect, useRef } from 'react';
import type { AcrylicStudioPool } from './three3d/acrylicFigure/acrylicStudioPool';

export interface ExerciseFigureSvgProps {
  exerciseId: string;
  height?: number | string;
  className?: string;
  frameless?: boolean;
  interactive?: boolean;
  showGuides?: boolean;
  phaseRange?: [number, number];
  g2Radius?: string;
  g2Stroke?: string;
}

/**
 * Unified A1 Minimalist Frosted Acrylic 3D Exercise Demonstrator for ALL 31 MoveBit exercises.
 * Dynamically imports the Three.js studio pool on first mount so non-3D views (Dashboard,
 * Records, PreAlert, text-only Settings tabs) never parse or allocate Three.js in V8.
 */
export const ExerciseFigureSvg: React.FC<ExerciseFigureSvgProps> = ({
  exerciseId,
  height = 104,
  className,
  frameless = false,
  interactive,
  showGuides,
  phaseRange,
  g2Radius = '14',
  g2Stroke = 'var(--stroke-card)',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const poolRef = useRef<AcrylicStudioPool | null>(null);
  const enableOrbit = interactive !== undefined ? interactive : !frameless;
  const enableGuides = showGuides !== undefined ? showGuides : !frameless;
  const enableShadows = !frameless || enableOrbit;
  const rangeStart = phaseRange ? phaseRange[0] : 0;
  const rangeEnd = phaseRange ? phaseRange[1] : 1;
  const latestRangeRef = useRef<[number, number]>([rangeStart, rangeEnd]);
  latestRangeRef.current = [rangeStart, rangeEnd];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    void import('./three3d/acrylicFigure/acrylicStudioPool').then(({ getSharedAcrylicPool }) => {
      if (cancelled) return;
      const pool = getSharedAcrylicPool();
      poolRef.current = pool;
      pool.register(canvas, exerciseId, {
        interactive: enableOrbit,
        showGuides: enableGuides,
        enableShadows,
        phaseRange: latestRangeRef.current,
      });
    });

    return () => {
      cancelled = true;
      poolRef.current?.unregister(canvas);
      poolRef.current = null;
    };
  }, [exerciseId, enableOrbit, enableGuides, enableShadows]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !poolRef.current) return;
    poolRef.current.setPhaseRange(canvas, [rangeStart, rangeEnd]);
  }, [rangeStart, rangeEnd]);

  if (frameless) {
    const cssWidth = typeof height === 'number' ? Math.round(height * 1.08) : '100%';
    return (
      <canvas
        ref={canvasRef}
        className={className ? `ex-acrylic-canvas ${className}` : 'ex-acrylic-canvas'}
        style={{ width: cssWidth, height, display: 'block' }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      className={className ? `demo-stage ${className}` : 'demo-stage'}
      data-g2={g2Radius}
      data-g2-stroke={g2Stroke}
      style={{ height, position: 'relative', overflow: 'hidden' }}
    >
      <canvas
        ref={canvasRef}
        className="ex-acrylic-canvas"
        style={{ width: '100%', height: '100%', display: 'block' }}
        aria-hidden="true"
      />
    </div>
  );
};
