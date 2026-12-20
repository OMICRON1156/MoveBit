import * as THREE from 'three';
import {
  createA1AcrylicMaterials,
  createAcrylicStudioEnv,
  DEFAULT_ACRYLIC_CONC,
  disposeAcrylicTextureCaches,
  type A1AcrylicMaterials,
  type AcrylicPartConc,
  type AcrylicSceneHandle,
  type AcrylicThemeMode,
} from './acrylicMaterials';
import { disposeSharedBodyGeometries } from './acrylicBodyRig';
import { disposeSharedFootGeometries } from './acrylicFootRig';
import { disposeSharedHandGeometries } from './acrylicHandRig';
import { createAcrylicExerciseScene } from './acrylicSceneFactory';

export interface AcrylicViewportOptions {
  interactive?: boolean;
  showGuides?: boolean;
  enableShadows?: boolean;
  phaseRange?: [number, number];
}

interface RegisteredViewport {
  canvas: HTMLCanvasElement;
  ctx2d: CanvasRenderingContext2D | null;
  exerciseId: string;
  options: Required<AcrylicViewportOptions>;
  handle: AcrylicSceneHandle | null;
  visible: boolean;
  dirty: boolean;
  cleanupEvents?: () => void;
}

const DEFAULT_PHASE_RANGE: [number, number] = [0, 1];
const BASE_BUF = 256;

function parseConcVar(raw: string, fallback: number, min: number, max: number): number {
  const n = Number.parseFloat(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function concEqual(a: AcrylicPartConc, b: AcrylicPartConc): boolean {
  return (
    Math.abs(a.head - b.head) < 0.004 &&
    Math.abs(a.torso - b.torso) < 0.004 &&
    Math.abs(a.limbs - b.limbs) < 0.004 &&
    Math.abs(a.props - b.props) < 0.004
  );
}

/**
 * Ultra-Lean Single-WebGL-Context Shared Offscreen A1 Frosted Acrylic Renderer Pool.
 * - Shares ONE single A1AcrylicMaterials bundle (5 materials total) and ONE geometry set per rig family
 * - Lazy-creates scenes ONLY when thumbnails scroll into view via IntersectionObserver, and evicts
 *   off-screen thumbnail scenes + 2D backing stores immediately to keep GPU/RAM minimal
 * - Shrinks offscreen framebuffer back to 256x256 after large modals/HUD close
 * - Automatically tears down WebGL context, PMREM env & shared geometries when idle or hidden
 */
export class AcrylicStudioPool {
  private renderer: THREE.WebGLRenderer | null = null;
  private envTexture: THREE.Texture | null = null;
  private sharedMats: A1AcrylicMaterials | null = null;
  private envMode: AcrylicThemeMode = 'dark';
  private bufW = 0;
  private bufH = 0;
  private viewports = new Map<HTMLCanvasElement, RegisteredViewport>();
  private observer: IntersectionObserver | null = null;
  private rafId: number | null = null;
  private idleDisposeTimer: number | null = null;
  private hiddenSuspendTimer: number | null = null;
  private startTimeMs = performance.now();
  private lastRenderMs = 0;
  private lastThemeCheckMs = 0;
  private currentAccentHex = '#F26D7D';
  private currentMode: AcrylicThemeMode = 'dark';
  private currentConc: AcrylicPartConc = { ...DEFAULT_ACRYLIC_CONC };
  private onVisibilityChange: () => void;
  private onPageHide: () => void;

  constructor() {
    this.syncThemeFromDom(true);

    if (typeof IntersectionObserver !== 'undefined') {
      this.observer = new IntersectionObserver(
        (entries) => {
          let wokeAny = false;
          for (const entry of entries) {
            const vp = this.viewports.get(entry.target as HTMLCanvasElement);
            if (!vp) continue;
            const nowVisible = entry.isIntersecting;
            if (vp.visible === nowVisible) continue;
            vp.visible = nowVisible;
            if (nowVisible) {
              vp.dirty = true;
              wokeAny = true;
            } else if (!vp.options.interactive && !vp.options.enableShadows) {
              // Evict offscreen library thumbnails immediately to release scene & 2D Skia surface RAM
              if (vp.handle) {
                vp.handle.dispose();
                vp.handle = null;
              }
              if (vp.canvas.width !== 0 || vp.canvas.height !== 0) {
                vp.canvas.width = 0;
                vp.canvas.height = 0;
              }
            }
          }
          if (wokeAny && !document.hidden) {
            this.ensureLoop();
          }
        },
        { rootMargin: '40px' },
      );
    }

    this.onVisibilityChange = () => {
      if (document.hidden) {
        if (this.rafId !== null) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
        this.scheduleHiddenSuspend();
      } else {
        this.clearHiddenSuspend();
        if (this.viewports.size > 0) {
          this.ensureLoop();
        }
      }
    };

    this.onPageHide = () => {
      this.suspendGpuResources();
    };

    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('pagehide', this.onPageHide);
  }

  private ensureGpuResources(): void {
    if (!this.renderer) {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(1);
      renderer.setSize(BASE_BUF, BASE_BUF, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.autoClear = false;
      this.renderer = renderer;
      this.bufW = BASE_BUF;
      this.bufH = BASE_BUF;
      this.envMode = this.currentMode;
      this.envTexture = createAcrylicStudioEnv(renderer, this.currentMode);
    }

    if (!this.sharedMats) {
      this.sharedMats = createA1AcrylicMaterials(this.currentAccentHex, this.currentMode, this.currentConc);
    }

    if (!this.envTexture || this.envMode !== this.currentMode) {
      this.envTexture?.dispose();
      this.envMode = this.currentMode;
      this.envTexture = createAcrylicStudioEnv(this.renderer, this.currentMode);
      for (const vp of this.viewports.values()) {
        if (vp.handle) {
          vp.handle.scene.environment = this.envTexture;
          vp.dirty = true;
        }
      }
    }
  }

  private ensureViewportHandle(vp: RegisteredViewport): void {
    if (vp.handle) return;
    this.ensureGpuResources();
    if (!this.envTexture || !this.sharedMats) return;
    vp.handle = createAcrylicExerciseScene(
      vp.exerciseId,
      this.envTexture,
      this.currentAccentHex,
      this.currentMode,
      this.currentConc,
      vp.options.enableShadows,
      this.sharedMats,
    );
    vp.handle.setShowGuides(vp.options.showGuides);
    vp.dirty = true;
  }

  private suspendGpuResources(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const vp of this.viewports.values()) {
      if (vp.handle) {
        vp.handle.dispose();
        vp.handle = null;
      }
    }
    if (this.sharedMats) {
      this.sharedMats.dispose();
      this.sharedMats = null;
    }
    disposeSharedBodyGeometries();
    disposeSharedHandGeometries();
    disposeSharedFootGeometries();
    if (this.envTexture) {
      this.envTexture.dispose();
      this.envTexture = null;
    }
    disposeAcrylicTextureCaches();
    if (this.renderer) {
      try {
        this.renderer.renderLists.dispose();
        this.renderer.dispose();
        this.renderer.forceContextLoss();
      } catch {
        // Ignore teardown errors when context was already lost
      }
      this.renderer = null;
    }
    this.bufW = 0;
    this.bufH = 0;
  }

  private maybeShrinkFramebuffer(): void {
    if (!this.renderer || (this.bufW <= BASE_BUF && this.bufH <= BASE_BUF)) return;
    let maxNeedW = BASE_BUF;
    let maxNeedH = BASE_BUF;
    for (const vp of this.viewports.values()) {
      if (vp.visible && vp.canvas.width > 0) {
        maxNeedW = Math.max(maxNeedW, vp.canvas.width);
        maxNeedH = Math.max(maxNeedH, vp.canvas.height);
      }
    }
    const targetW = Math.ceil(maxNeedW / 64) * 64;
    const targetH = Math.ceil(maxNeedH / 64) * 64;
    if (targetW < this.bufW || targetH < this.bufH) {
      this.renderer.setSize(targetW, targetH, false);
      this.bufW = targetW;
      this.bufH = targetH;
    }
  }

  private scheduleHiddenSuspend(): void {
    this.clearHiddenSuspend();
    this.hiddenSuspendTimer = window.setTimeout(() => {
      this.hiddenSuspendTimer = null;
      if (document.hidden) {
        this.suspendGpuResources();
      }
    }, 2000);
  }

  private clearHiddenSuspend(): void {
    if (this.hiddenSuspendTimer !== null) {
      window.clearTimeout(this.hiddenSuspendTimer);
      this.hiddenSuspendTimer = null;
    }
  }

  private scheduleIdleDispose(): void {
    this.clearIdleDispose();
    this.idleDisposeTimer = window.setTimeout(() => {
      this.idleDisposeTimer = null;
      if (this.viewports.size === 0) {
        disposeSharedAcrylicPool();
      }
    }, 1500);
  }

  private clearIdleDispose(): void {
    if (this.idleDisposeTimer !== null) {
      window.clearTimeout(this.idleDisposeTimer);
      this.idleDisposeTimer = null;
    }
  }

  private readDomTheme(): { accentHex: string; mode: AcrylicThemeMode; conc: AcrylicPartConc } {
    const rootEl = document.querySelector<HTMLElement>('.movebit-root') || document.documentElement;
    const rawTheme = rootEl.getAttribute('data-theme');
    const mode: AcrylicThemeMode = rawTheme === 'dark' ? 'dark' : 'light';
    const cs = getComputedStyle(rootEl);
    const rawFigAccent = cs.getPropertyValue('--figure-accent').trim();
    const rawAccent = cs.getPropertyValue('--accent').trim();
    const hexCandidate = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(rawFigAccent)
      ? rawFigAccent
      : rawAccent;
    const accentHex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hexCandidate)
      ? hexCandidate
      : '#F26D7D';

    const conc: AcrylicPartConc = {
      head: parseConcVar(cs.getPropertyValue('--figure-head-opacity').trim(), DEFAULT_ACRYLIC_CONC.head, 0.15, 0.95),
      torso: parseConcVar(cs.getPropertyValue('--figure-torso-opacity').trim(), DEFAULT_ACRYLIC_CONC.torso, 0.15, 0.95),
      limbs: parseConcVar(cs.getPropertyValue('--figure-limbs-opacity').trim(), DEFAULT_ACRYLIC_CONC.limbs, 0.15, 0.95),
      props: parseConcVar(cs.getPropertyValue('--figure-props-opacity').trim(), DEFAULT_ACRYLIC_CONC.props, 0.10, 0.85),
    };
    return { accentHex, mode, conc };
  }

  public syncThemeFromDom(force = false): void {
    const { accentHex, mode, conc } = this.readDomTheme();
    const modeChanged = mode !== this.currentMode;
    if (!force && !modeChanged && accentHex === this.currentAccentHex && concEqual(conc, this.currentConc)) {
      return;
    }
    this.currentAccentHex = accentHex;
    this.currentMode = mode;
    this.currentConc = conc;

    if (modeChanged && this.renderer) {
      this.envTexture?.dispose();
      this.envMode = mode;
      this.envTexture = createAcrylicStudioEnv(this.renderer, mode);
    }

    // Update ONE shared material bundle in O(1) for all scenes!
    this.sharedMats?.applyTheme(accentHex, mode, conc);

    for (const vp of this.viewports.values()) {
      if (vp.handle) {
        if (this.envTexture && vp.handle.scene.environment !== this.envTexture) {
          vp.handle.scene.environment = this.envTexture;
        }
        vp.handle.applyTheme(accentHex, mode, conc);
        vp.dirty = true;
      }
    }
  }

  public register(
    canvas: HTMLCanvasElement,
    exerciseId: string,
    options: AcrylicViewportOptions = {},
  ): void {
    this.clearIdleDispose();
    this.clearHiddenSuspend();
    this.unregister(canvas, false);
    this.syncThemeFromDom();

    const normalized: Required<AcrylicViewportOptions> = {
      interactive: Boolean(options.interactive),
      showGuides: options.showGuides !== false,
      enableShadows: options.enableShadows !== undefined ? options.enableShadows : Boolean(options.interactive),
      phaseRange: options.phaseRange || DEFAULT_PHASE_RANGE,
    };

    const eagerVisible = normalized.interactive || normalized.enableShadows || !this.observer;
    const vp: RegisteredViewport = {
      canvas,
      ctx2d: null,
      exerciseId,
      options: normalized,
      handle: null,
      visible: eagerVisible,
      dirty: true,
    };

    if (eagerVisible && !document.hidden) {
      this.ensureViewportHandle(vp);
    }

    if (normalized.interactive) {
      vp.cleanupEvents = this.attachOrbitInteraction(canvas, vp);
    }

    this.viewports.set(canvas, vp);
    this.observer?.observe(canvas);
    if (!document.hidden) {
      this.ensureLoop();
    }
  }

  public setPhaseRange(canvas: HTMLCanvasElement, phaseRange: [number, number]): void {
    const vp = this.viewports.get(canvas);
    if (!vp) return;
    vp.options.phaseRange = phaseRange;
    vp.dirty = true;
  }

  public unregister(canvas: HTMLCanvasElement, allowIdleSchedule = true): void {
    const vp = this.viewports.get(canvas);
    if (!vp) return;
    this.observer?.unobserve(canvas);
    vp.cleanupEvents?.();
    vp.handle?.dispose();
    vp.handle = null;
    canvas.width = 0;
    canvas.height = 0;
    this.viewports.delete(canvas);
    if (this.viewports.size === 0) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (allowIdleSchedule) {
        this.scheduleIdleDispose();
      }
    } else {
      this.maybeShrinkFramebuffer();
    }
  }

  private attachOrbitInteraction(canvas: HTMLCanvasElement, vp: RegisteredViewport): () => void {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'none';

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.style.cursor = 'grabbing';
      canvas.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging || !vp.handle) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      vp.handle.orbit.yaw -= dx * 0.011;
      vp.handle.orbit.pitch = Math.max(-0.75, Math.min(1.15, vp.handle.orbit.pitch + dy * 0.009));
      vp.dirty = true;
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      canvas.style.cursor = 'grab';
      canvas.releasePointerCapture?.(e.pointerId);
    };
    const onDbl = () => {
      vp.handle?.resetOrbit();
      vp.dirty = true;
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('dblclick', onDbl);

    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('dblclick', onDbl);
    };
  }

  private renderFrame(now: number): void {
    if (document.hidden || this.viewports.size === 0) return;

    let anyVisible = false;
    let hasHeroViewport = false;
    let hasDirtyOrbit = false;
    for (const vp of this.viewports.values()) {
      if (!vp.visible) continue;
      anyVisible = true;
      if (vp.options.interactive || vp.options.enableShadows) hasHeroViewport = true;
      if (vp.dirty) hasDirtyOrbit = true;
    }
    if (!anyVisible) return;

    const frameIntervalMs = hasHeroViewport ? 28 : 42;
    if (!hasDirtyOrbit && now - this.lastRenderMs < frameIntervalMs) return;
    this.lastRenderMs = now;

    if (now - this.lastThemeCheckMs > 180) {
      this.lastThemeCheckMs = now;
      this.syncThemeFromDom();
    }

    this.ensureGpuResources();
    const renderer = this.renderer;
    if (!renderer) return;

    const baseDpr = Math.min(window.devicePixelRatio || 1, 2);

    for (const vp of this.viewports.values()) {
      if (!vp.visible) continue;
      const rect = vp.canvas.getBoundingClientRect();
      const cssW = Math.round(rect.width);
      const cssH = Math.round(rect.height);
      if (cssW < 12 || cssH < 12) continue;

      this.ensureViewportHandle(vp);
      if (!vp.handle) continue;

      const dpr = vp.options.interactive || cssW > 96 ? baseDpr : Math.min(baseDpr, 1.25);
      const targetW = Math.max(16, Math.min(768, Math.round(cssW * dpr)));
      const targetH = Math.max(16, Math.min(768, Math.round(cssH * dpr)));

      if (vp.canvas.width !== targetW || vp.canvas.height !== targetH) {
        vp.canvas.width = targetW;
        vp.canvas.height = targetH;
      }

      if (targetW > this.bufW || targetH > this.bufH) {
        const nextW = Math.ceil(Math.max(this.bufW, targetW) / 64) * 64;
        const nextH = Math.ceil(Math.max(this.bufH, targetH) / 64) * 64;
        renderer.setSize(nextW, nextH, false);
        this.bufW = nextW;
        this.bufH = nextH;
      }

      const [rStart, rEnd] = vp.options.phaseRange;
      const span = Math.max(0.05, rEnd - rStart);
      const durMs = Math.max(800, vp.handle.cycleSec * span * 1000);
      const localPhase = ((now - this.startTimeMs) % durMs) / durMs;
      const phase = rStart + localPhase * span;
      vp.handle.setPhase(phase);
      vp.dirty = false;

      vp.handle.updateCamera(cssW / cssH);
      renderer.setScissorTest(true);
      renderer.setViewport(0, 0, targetW, targetH);
      renderer.setScissor(0, 0, targetW, targetH);
      renderer.clear(true, true, true);
      renderer.render(vp.handle.scene, vp.handle.camera);
      renderer.setScissorTest(false);

      if (!vp.ctx2d) {
        vp.ctx2d = vp.canvas.getContext('2d');
      }
      if (vp.ctx2d) {
        vp.ctx2d.clearRect(0, 0, targetW, targetH);
        vp.ctx2d.drawImage(
          renderer.domElement,
          0,
          this.bufH - targetH,
          targetW,
          targetH,
          0,
          0,
          targetW,
          targetH,
        );
      }
    }
  }

  private ensureLoop(): void {
    if (this.rafId !== null) return;
    const tick = (now: number) => {
      if (this.viewports.size === 0 || document.hidden) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
      this.renderFrame(now);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.clearIdleDispose();
    this.clearHiddenSuspend();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pagehide', this.onPageHide);
    this.observer?.disconnect();
    for (const vp of this.viewports.values()) {
      vp.cleanupEvents?.();
      vp.handle?.dispose();
    }
    this.viewports.clear();
    this.suspendGpuResources();
  }
}

let sharedPool: AcrylicStudioPool | null = null;

export function getSharedAcrylicPool(): AcrylicStudioPool {
  if (!sharedPool) {
    sharedPool = new AcrylicStudioPool();
  }
  return sharedPool;
}

export function disposeSharedAcrylicPool(): void {
  if (sharedPool) {
    sharedPool.dispose();
    sharedPool = null;
  }
}
