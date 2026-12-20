import * as THREE from 'three';
import {
  createOrbitSceneHandle,
  enableAcrylicShadows,
  lerp,
  pulse,
  smoothstep,
  type A1AcrylicMaterials,
  type AcrylicLightsController,
  type AcrylicOrbit,
  type AcrylicPartConc,
  type AcrylicSceneHandle,
  type AcrylicThemeMode,
} from './acrylicMaterials';
import { createA1AcrylicHandRig, type A1AcrylicHandRig } from './acrylicHandRig';

export interface HandChoreographySpec {
  cycleSec: number;
  defaultOrbit: AcrylicOrbit;
  setupExtras?: (
    hand: A1AcrylicHandRig,
    scene: THREE.Scene,
    accentHex: string,
    mode: AcrylicThemeMode,
    conc: AcrylicPartConc,
    disposables: Array<{ dispose: () => void }>,
  ) => {
    update: (t: number, showGuides: boolean) => void;
    applyTheme?: (accentHex: string, mode: AcrylicThemeMode, conc: AcrylicPartConc) => void;
    dispose?: () => void;
  };
  update: (hand: A1AcrylicHandRig, t: number) => void;
}

function setFist(h: A1AcrylicHandRig) {
  h.setFingerPose(h.index, 1.54, 1.46, 0.90, -0.02);
  h.setFingerPose(h.middle, 1.56, 1.48, 0.92, 0.0);
  h.setFingerPose(h.ring, 1.54, 1.46, 0.90, 0.02);
  h.setFingerPose(h.pinky, 1.50, 1.42, 0.86, 0.04);
  h.setThumbPose(1.04, -0.66, -0.22, 0.80);
}

function setEightGesture(h: A1AcrylicHandRig, thumbX = 0.05, thumbY = 0, thumbZ = -1.24) {
  h.setFingerPose(h.index, 0.02, 0.02, 0.02, 0.0);
  h.setFingerPose(h.middle, 1.40, 1.36, 0.80, 0.02);
  h.setFingerPose(h.ring, 1.38, 1.34, 0.78, 0.05);
  h.setFingerPose(h.pinky, 1.34, 1.28, 0.74, 0.10);
  h.setThumbPose(thumbX, thumbY, thumbZ, 0.04);
}

export const HAND_CHOREOGRAPHIES: Record<string, HandChoreographySpec> = {
  wrist_side_bend: {
    cycleSec: 3.6,
    defaultOrbit: { yaw: 0.16, pitch: 0.48, dist: 4.10, targetX: 0, targetY: 0.06, targetZ: 0 },
    update(h, t) {
      h.root.position.set(0, -0.10, 0);
      h.root.rotation.set(0, 0, 0);
      h.forearmGroup.rotation.set(-0.56, Math.PI, 0);
      h.wristGroup.position.set(0, 0, 0);
      setFist(h);
      const dev = Math.sin(t * Math.PI * 2) * 0.48;
      h.wristGroup.rotation.set(0.04, 0, dev);
    },
  },

  wrist_up_down: {
    cycleSec: 3.6,
    defaultOrbit: { yaw: 0.20, pitch: 0.10, dist: 4.45, targetX: -0.05, targetY: 0.08, targetZ: 0 },
    update(h, t) {
      h.root.position.set(0.28, 0.14, 0);
      h.forearmGroup.rotation.set(0, 0, Math.PI / 2);
      h.forearmGroup.rotateY(-Math.PI / 2);
      h.wristGroup.position.set(0, 0, 0);
      setFist(h);
      const flex = Math.sin(t * Math.PI * 2) * 0.76;
      h.wristGroup.rotation.set(flex, 0, 0);
      h.floor.position.set(-0.28, -0.96, 0);
    },
  },

  palm_arch_find: {
    cycleSec: 4.4,
    defaultOrbit: { yaw: 0.56, pitch: 0.34, dist: 4.15, targetX: 0.02, targetY: 0.08, targetZ: 0.08 },
    setupExtras(h, scene, _hex, _mode, _conc, disposables) {
      // Sleek frosted acrylic desk slab replacing old wooden desk
      const deskGeo = new THREE.BoxGeometry(2.9, 0.10, 2.3);
      disposables.push(deskGeo);
      const desk = new THREE.Mesh(deskGeo, h.mats.props);
      desk.position.set(0, -0.22, 0.12);
      desk.renderOrder = 1;
      desk.receiveShadow = true;
      scene.add(desk);
      h.floor.visible = false;
      return { update() {} };
    },
    update(h, t) {
      const arch = pulse(t, 0.12, 0.36, 0.68, 0.90);
      h.root.position.set(0, 0.02, -0.40);
      h.forearmGroup.rotation.set(Math.PI / 2, 0, 0);
      h.wristGroup.position.set(0, 0, -arch * 0.10);
      h.wristGroup.rotation.set(-0.24 * arch, 0, 0);
      h.palmGroup.position.set(0, 0, -arch * 0.06);

      const fingerCounterPitch = 0.28 * arch;
      h.setFingerPose(h.index, fingerCounterPitch, 0.04, 0.02, -0.22);
      h.setFingerPose(h.middle, fingerCounterPitch, 0.04, 0.02, -0.02);
      h.setFingerPose(h.ring, fingerCounterPitch, 0.04, 0.02, 0.18);
      h.setFingerPose(h.pinky, fingerCounterPitch, 0.04, 0.02, 0.42);
      h.setThumbPose(0.10 + fingerCounterPitch * 0.85, -0.10, -0.82, 0.04);
    },
  },

  palm_arch_cup: {
    cycleSec: 4.0,
    defaultOrbit: { yaw: 0.26, pitch: 0.20, dist: 4.25, targetX: 0, targetY: 0.12, targetZ: 0 },
    update(h, t) {
      const cup = pulse(t, 0.10, 0.38, 0.60, 0.88);
      h.root.position.set(0, -0.14, 0);
      h.forearmGroup.rotation.set(-0.24, 0, 0);
      h.wristGroup.position.set(0, 0, 0);
      h.wristGroup.rotation.set(0.06 + cup * 0.10, 0, 0);
      h.palmGroup.position.set(0, 0, 0);

      h.setFingerPose(h.index, lerp(0.04, 0.82, cup), lerp(0.04, 0.56, cup), lerp(0.02, 0.42, cup), lerp(-0.22, 0.08, cup));
      h.setFingerPose(h.middle, lerp(0.04, 0.86, cup), lerp(0.04, 0.58, cup), lerp(0.02, 0.44, cup), 0.0);
      h.setFingerPose(h.ring, lerp(0.04, 0.84, cup), lerp(0.04, 0.56, cup), lerp(0.02, 0.42, cup), lerp(0.20, -0.06, cup));
      h.setFingerPose(h.pinky, lerp(0.04, 0.80, cup), lerp(0.04, 0.52, cup), lerp(0.02, 0.38, cup), lerp(0.38, -0.10, cup));
      h.setThumbPose(lerp(0.08, 0.88, cup), lerp(-0.08, -0.62, cup), lerp(-0.84, -0.30, cup), lerp(0.04, 0.42, cup));
    },
  },

  gesture_six_spiral: {
    cycleSec: 7.4,
    defaultOrbit: { yaw: 0.20, pitch: 0.11, dist: 5.05, targetX: 0, targetY: 0.12, targetZ: 0 },
    setupExtras(h, _scene, _hex, _mode, _conc, disposables) {
      const guideGroup = new THREE.Group();
      h.root.add(guideGroup);

      const dashGeo = new THREE.CapsuleGeometry(0.011, 0.055, 8, 12);
      disposables.push(dashGeo);
      for (let i = 0; i < 3; i++) {
        const dash = new THREE.Mesh(dashGeo, h.mats.guideLine);
        dash.position.set(0, 1.32 + i * 0.11, 0);
        guideGroup.add(dash);
      }

      const buildArc = (cw: boolean) => {
        const g = new THREE.Group();
        const pts: THREE.Vector3[] = [];
        const rad = 0.40;
        const aStart = cw ? -Math.PI * 0.40 : Math.PI * 0.40;
        const aEnd = cw ? Math.PI * 0.40 : -Math.PI * 0.40;
        for (let i = 0; i <= 24; i++) {
          const a = lerp(aStart, aEnd, i / 24);
          pts.push(new THREE.Vector3(Math.sin(a) * rad, -0.45, Math.cos(a) * rad));
        }
        const arcGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 8, false);
        const coneGeo = new THREE.ConeGeometry(0.036, 0.09, 12);
        disposables.push(arcGeo, coneGeo);
        g.add(new THREE.Mesh(arcGeo, h.mats.guideLine));
        const last = pts[pts.length - 1];
        const prev = pts[pts.length - 2];
        const dir = new THREE.Vector3().subVectors(last, prev).normalize();
        const cone = new THREE.Mesh(coneGeo, h.mats.guideLine);
        cone.position.copy(last);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        g.add(cone);
        g.visible = false;
        return g;
      };
      const spinInCue = buildArc(true);
      const spinOutCue = buildArc(false);
      guideGroup.add(spinInCue, spinOutCue);

      return {
        update(t, visible) {
          const spinningIn = pulse(t, 0.10, 0.16, 0.34, 0.40);
          const spinningOut = pulse(t, 0.54, 0.60, 0.78, 0.84);
          guideGroup.visible = visible;
          spinInCue.visible = visible && spinningIn > 0.2;
          spinOutCue.visible = visible && spinningOut > 0.2;
        },
      };
    },
    update(h, t) {
      h.root.position.set(0, -0.14, 0);
      h.palmGroup.position.set(0, 0, 0);
      h.setThumbPose(0.04, 0, -0.82, 0.03);
      h.setFingerPose(h.index, 1.38, 1.32, 0.72, -0.04);
      h.setFingerPose(h.middle, 1.38, 1.32, 0.72, 0.0);
      h.setFingerPose(h.ring, 1.38, 1.32, 0.72, 0.04);
      h.setFingerPose(h.pinky, 0.02, 0.02, 0.02, 0.68);

      const spinIn = smoothstep(0.12, 0.38, t);
      const spinOut = smoothstep(0.56, 0.82, t);
      h.forearmGroup.rotation.set(0, (spinIn - spinOut) * Math.PI, 0);

      const toPinky = smoothstep(0.40, 0.54, t);
      const backThumb = smoothstep(0.84, 0.97, t);
      const u = toPinky - backThumb;
      h.wristGroup.rotation.set(0.02, 0, lerp(0.82, -0.68, u));
      h.wristGroup.position.set(lerp(0.0, -0.06, u), 0, 0);
    },
  },

  gesture_eight_resist: {
    cycleSec: 4.4,
    defaultOrbit: { yaw: 0.14, pitch: 0.14, dist: 5.15, targetX: 0.22, targetY: 0.12, targetZ: 0 },
    setupExtras(h, scene, accentHex, mode, conc, disposables) {
      const assist = createA1AcrylicHandRig(accentHex, mode, conc, {
        includeForearm: false,
        includeFloor: false,
        handedness: -1,
        sharedMats: h.mats,
      });
      assist.root.scale.setScalar(0.84);
      assist.setFingerPose(assist.index, 0.04, 0.04, 0.02, -0.02);
      assist.setFingerPose(assist.middle, 0.04, 0.04, 0.02, 0.0);
      assist.setFingerPose(assist.ring, 0.04, 0.04, 0.02, 0.02);
      assist.setFingerPose(assist.pinky, 0.06, 0.05, 0.02, 0.05);
      assist.setThumbPose(0.28, -0.22, -0.32, 0.06);
      assist.forearmGroup.rotation.set(0, Math.PI - 0.18, -(Math.PI / 2 + 0.08));
      scene.add(assist.root);

      const arrowGroup = new THREE.Group();
      const coneGeo = new THREE.ConeGeometry(0.040, 0.095, 12);
      disposables.push(coneGeo);
      const aPush = new THREE.Mesh(coneGeo, h.mats.guideLine);
      aPush.rotation.z = Math.PI / 2;
      aPush.position.set(0.68, 0.34, 0.28);
      const aResist = new THREE.Mesh(coneGeo, h.mats.guideLine);
      aResist.rotation.z = -Math.PI / 2;
      aResist.position.set(0.46, 0.34, 0.28);
      arrowGroup.add(aPush, aResist);
      scene.add(arrowGroup);

      enableAcrylicShadows(assist.root);

      return {
        update(t, visible) {
          const push = pulse(t, 0.10, 0.30, 0.70, 0.90);
          const microPulse = Math.sin(t * Math.PI * 6) * 0.014 * push;
          assist.root.position.set(lerp(1.80, 1.56, push) - microPulse, 0.10, 0.08);
          arrowGroup.visible = visible && push > 0.35;
        },
        applyTheme(hex, m, c) {
          assist.applyTheme(hex, m, c);
        },
        dispose() {
          assist.dispose();
        },
      };
    },
    update(h, t) {
      const push = pulse(t, 0.10, 0.30, 0.70, 0.90);
      h.root.position.set(-0.22, -0.14, 0);
      h.forearmGroup.rotation.set(0, 0.18, 0);
      h.wristGroup.position.set(0, 0, 0);
      h.wristGroup.rotation.set(0.03, 0, 0.08);
      setEightGesture(h, 0.04, 0, -1.24 + push * 0.06);
    },
  },

  gesture_eight_circle: {
    cycleSec: 5.2,
    defaultOrbit: { yaw: 0.26, pitch: 0.16, dist: 4.85, targetX: 0.08, targetY: 0.12, targetZ: 0 },
    setupExtras(h, _scene, _hex, _mode, _conc, disposables) {
      const ringGeo = new THREE.TorusGeometry(0.26, 0.011, 10, 36);
      disposables.push(ringGeo);
      const ring = new THREE.Mesh(ringGeo, h.mats.guideLine);
      ring.position.set(0.72, 0.24, 0.14);
      ring.rotation.y = Math.PI / 2 - 0.25;
      h.palmGroup.add(ring);
      return {
        update(_t, visible) {
          ring.visible = visible;
        },
      };
    },
    update(h, t) {
      h.root.position.set(-0.08, -0.14, 0);
      h.forearmGroup.rotation.set(0, 0.14, 0);
      h.wristGroup.position.set(0, 0, 0);
      h.wristGroup.rotation.set(0.04, 0, 0.08);

      const ang = t < 0.5 ? (t / 0.5) * Math.PI * 2 : ((1 - (t - 0.5) / 0.5) * Math.PI * 2);
      const cmcX = 0.14 + Math.sin(ang) * 0.42;
      const cmcZ = -1.16 + Math.cos(ang) * 0.34;
      const cmcY = -0.10 + Math.sin(ang) * 0.20;
      setEightGesture(h, cmcX, cmcY, cmcZ);
    },
  },
};

export function createAcrylicHandExerciseScene(
  exerciseId: string,
  envTexture: THREE.Texture,
  accentHex: string,
  mode: AcrylicThemeMode,
  conc: AcrylicPartConc,
  setupLightsFn: (scene: THREE.Scene, m: AcrylicThemeMode) => AcrylicLightsController,
  sharedMats?: A1AcrylicMaterials,
): AcrylicSceneHandle {
  const spec = HAND_CHOREOGRAPHIES[exerciseId] || HAND_CHOREOGRAPHIES.gesture_six_spiral;
  const scene = new THREE.Scene();
  scene.environment = envTexture;
  const lights = setupLightsFn(scene, mode);

  const hand = createA1AcrylicHandRig(accentHex, mode, conc, { sharedMats });
  scene.add(hand.root);

  const extraDisposables: Array<{ dispose: () => void }> = [];
  const extras = spec.setupExtras
    ? spec.setupExtras(hand, scene, accentHex, mode, conc, extraDisposables)
    : null;

  return createOrbitSceneHandle({
    scene,
    fov: 30,
    defaultOrbit: spec.defaultOrbit,
    cycleSec: spec.cycleSec,
    initialPhase: 0.22,
    onPhase(t, showGuides) {
      spec.update(hand, t);
      extras?.update(t, showGuides);
    },
    onApplyTheme(hex, m, c) {
      hand.applyTheme(hex, m, c);
      extras?.applyTheme?.(hex, m, c);
      lights.update(m);
    },
    onDispose() {
      extras?.dispose?.();
      extraDisposables.forEach((d) => d.dispose());
      hand.dispose();
      lights.dispose();
    },
  });
}
