import * as THREE from 'three';
import {
  createStudioEnv,
  disposeStudioTemplates,
  getLoadedTemplatesSync,
  preloadStudioTemplates,
  setupStudioLights,
  type HandColorMode,
  type LoadedGltfTemplates,
  type StudioSceneHandle,
  type StudioThemeMode,
} from './mascotMaterials';
import { createMascotBodyExerciseScene } from './mascotBodyChoreography';
import { createWebXRHandExerciseScene, isWebXRHandExercise } from './webxrHandChoreography';

export interface MascotViewportOptions {
  interactive?: boolean;
  showGuides?: boolean;
  enableShadows?: boolean;
  phaseRange?: [number, number];
}

interface RegisteredViewport {
  canvas: HTMLCanvasElement;
  ctx2d: CanvasRenderingContext2D | null;
  exerciseId: string;
  options: Required<MascotViewportOptions>;
  handle: StudioSceneHandle | null;
  visible: boolean;
  dirty: boolean;
  cleanupEvents?: () => void;
}

const DEFAULT_PHASE_RANGE: [number, number] = [0, 1];
const BASE_BUF = 256;

/**
 * Ultra-Lean Single-WebGL-Context Offscreen Studio Renderer Pool for MoveBit's
 * Quaternius Platformer Mascot (CC0) + W3C WebXR Minimalist Matte Hand (MIT).
 * - Shares ONE WebGLRenderer, ONE PMREM studio environment, and ONE cached GLB geometry set
 * - Lazy-instantiates scenes via IntersectionObserver and immediately evicts off-screen thumbnails
 * - Auto-shrinks offscreen framebuffer after large workout overlays close
 * - Tears down WebGL context, PMREM env, and GLB templates when window hides to tray or sits idle
 */
export class MascotStudioPool {
  private renderer: THREE.WebGLRenderer | null = null;
  private envTexture: THREE.Texture | null = null;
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
  private currentMode: StudioThemeMode = 'dark';
  private currentHandColor: HandColorMode = 'apricot';
  private templatesLoading = false;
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
            this.ensureTemplatesLoaded();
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
          this.ensureTemplatesLoaded();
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

  private ensureTemplatesLoaded(): void {
    if (getLoadedTemplatesSync() || this.templatesLoading) return;
    this.templatesLoading = true;
    void preloadStudioTemplates()
      .then(() => {
        this.templatesLoading = false;
        for (const vp of this.viewports.values()) {
          if (vp.visible) vp.dirty = true;
        }
        if (this.viewports.size > 0 && !document.hidden) {
          this.ensureLoop();
        }
      })
      .catch((err) => {
        this.templatesLoading = false;
        console.error('[MascotStudioPool] Failed to load 3D GLB assets:', err);
      });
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
      renderer.toneMappingExposure = 1.06;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.autoClear = false;
      this.renderer = renderer;
      this.bufW = BASE_BUF;
      this.bufH = BASE_BUF;
      this.envTexture = createStudioEnv(renderer);
    }
  }

  private createSceneForExercise(
    exerciseId: string,
    templates: LoadedGltfTemplates,
    enableShadows: boolean,
  ): StudioSceneHandle {
    const env = this.envTexture!;
    if (isWebXRHandExercise(exerciseId)) {
      return createWebXRHandExerciseScene(
        exerciseId,
        templates,
        env,
        this.currentAccentHex,
        this.currentMode,
        this.currentHandColor,
        enableShadows,
        setupStudioLights,
      );
    }
    return createMascotBodyExerciseScene(
      exerciseId,
      templates.mascot,
      env,
      this.currentAccentHex,
      this.currentMode,
      enableShadows,
      setupStudioLights,
    );
  }

  private ensureViewportHandle(vp: RegisteredViewport): void {
    if (vp.handle) return;
    const templates = getLoadedTemplatesSync();
    if (!templates) {
      this.ensureTemplatesLoaded();
      return;
    }
    this.ensureGpuResources();
    if (!this.envTexture) return;
    vp.handle = this.createSceneForExercise(vp.exerciseId, templates, vp.options.enableShadows);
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
    if (this.envTexture) {
      this.envTexture.dispose();
      this.envTexture = null;
    }
    disposeStudioTemplates();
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
        disposeSharedMascotPool();
      }
    }, 1500);
  }

  private clearIdleDispose(): void {
    if (this.idleDisposeTimer !== null) {
      window.clearTimeout(this.idleDisposeTimer);
      this.idleDisposeTimer = null;
    }
  }

  private readDomTheme(): { accentHex: string; mode: StudioThemeMode; handColor: HandColorMode } {
    const rootEl = document.querySelector<HTMLElement>('.movebit-root') || document.documentElement;
    const rawTheme = rootEl.getAttribute('data-theme');
    const mode: StudioThemeMode = rawTheme === 'dark' ? 'dark' : 'light';
    const cs = getComputedStyle(rootEl);
    const rawFigAccent = cs.getPropertyValue('--figure-accent').trim();
    const rawAccent = cs.getPropertyValue('--accent').trim();
    const hexCandidate = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(rawFigAccent)
      ? rawFigAccent
      : rawAccent;
    const accentHex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hexCandidate)
      ? hexCandidate
      : '#F26D7D';
    const rawHandMode = cs.getPropertyValue('--figure-hand-mode').trim();
    const handColor: HandColorMode = rawHandMode === 'theme' ? 'theme' : 'apricot';
    return { accentHex, mode, handColor };
  }

  public syncThemeFromDom(force = false): void {
    const { accentHex, mode, handColor } = this.readDomTheme();
    if (!force && mode === this.currentMode && accentHex === this.currentAccentHex && handColor === this.currentHandColor) {
      return;
    }
    this.currentAccentHex = accentHex;
    this.currentMode = mode;
    this.currentHandColor = handColor;

    for (const vp of this.viewports.values()) {
      if (vp.handle) {
        vp.handle.applyTheme(accentHex, mode, handColor);
        vp.dirty = true;
      }
    }
  }

  public register(
    canvas: HTMLCanvasElement,
    exerciseId: string,
    options: MascotViewportOptions = {},
  ): void {
    this.clearIdleDispose();
    this.clearHiddenSuspend();
    this.unregister(canvas, false);
    this.syncThemeFromDom();
    this.ensureTemplatesLoaded();

    const normalized: Required<MascotViewportOptions> = {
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

    if (!getLoadedTemplatesSync()) {
      this.ensureTemplatesLoaded();
      return;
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

let sharedPool: MascotStudioPool | null = null;

export function getSharedMascotPool(): MascotStudioPool {
  if (!sharedPool) {
    sharedPool = new MascotStudioPool();
  }
  return sharedPool;
}

export function disposeSharedMascotPool(): void {
  if (sharedPool) {
    sharedPool.dispose();
    sharedPool = null;
  }
}
