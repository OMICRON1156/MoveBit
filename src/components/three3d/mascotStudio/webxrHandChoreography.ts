import * as THREE from 'three';
import {
  createOrbitSceneHandle,
  lerp,
  pulse,
  smoothstep,
  type HandColorMode,
  type LoadedGltfTemplates,
  type StudioLightsController,
  type StudioOrbit,
  type StudioSceneHandle,
  type StudioThemeMode,
} from './mascotMaterials';
import { createWebXRHandRig, type WebXRHandRig } from './webxrHandRig';

export interface WebXRHandChoreographySpec {
  cycleSec: number;
  defaultOrbit: StudioOrbit;
  setupExtras?: (
    hand: WebXRHandRig,
    templates: LoadedGltfTemplates,
    scene: THREE.Scene,
    accentHex: string,
    mode: StudioThemeMode,
    handColorMode: HandColorMode,
    enableShadows: boolean,
    disposables: Array<{ dispose: () => void }>,
  ) => {
    update: (t: number, showGuides: boolean) => void;
    applyTheme?: (accentHex: string, mode: StudioThemeMode, handColorMode: HandColorMode) => void;
    dispose?: () => void;
  };
  update: (hand: WebXRHandRig, t: number) => void;
}

function buildArcArrow(
  pts: THREE.Vector3[],
  mat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  radius = 0.022,
  coneRadius = 0.062,
  coneHeight = 0.15,
): THREE.Group {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(pts);
  const tubeGeo = new THREE.TubeGeometry(curve, 24, radius, 10, false);
  const coneGeo = new THREE.ConeGeometry(coneRadius, coneHeight, 14);
  disposables.push(tubeGeo, coneGeo);
  g.add(new THREE.Mesh(tubeGeo, mat));
  const endPt = curve.getPoint(1);
  const dir = curve.getTangent(1).normalize();
  const cone = new THREE.Mesh(coneGeo, mat);
  cone.position.copy(endPt);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  g.add(cone);
  g.visible = false;
  return g;
}

export const WEBXR_HAND_CHOREOGRAPHIES: Record<string, WebXRHandChoreographySpec> = {
  wrist_side_bend: {
    cycleSec: 3.6,
    defaultOrbit: { yaw: 0.16, pitch: 0.50, dist: 4.90, targetX: 0, targetY: 0.42, targetZ: 0.05 },
    setupExtras(h, _tpl, _scene, _hex, _mode, _hMode, _sh, disposables) {
      const makeSwingArc = (dirSign: -1 | 1) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 16; i++) {
          const a = lerp(-0.18 * dirSign, 0.56 * dirSign, i / 16);
          pts.push(new THREE.Vector3(Math.sin(a) * 1.15, 0.55 + Math.cos(a) * 0.72, 0.52));
        }
        const g = buildArcArrow(pts, h.guideMat, disposables, 0.020, 0.056, 0.13);
        h.root.add(g);
        return g;
      };
      const arcL = makeSwingArc(-1);
      const arcR = makeSwingArc(1);
      return {
        update(t, visible) {
          const s = Math.sin(t * Math.PI * 2);
          arcL.visible = visible && s > 0.25;
          arcR.visible = visible && s < -0.25;
        },
      };
    },
    update(h, t) {
      h.root.position.set(0, -0.05, 0);
      h.root.rotation.set(0, 0, 0);
      h.spinGroup.rotation.set(-0.56, Math.PI, 0);
      h.wristPivot.position.set(0, 0, 0);
      h.setFist();
      const dev = Math.sin(t * Math.PI * 2) * 0.52;
      h.wristPivot.rotation.set(0.04, 0, dev);
    },
  },

  wrist_up_down: {
    cycleSec: 3.6,
    defaultOrbit: { yaw: 0.22, pitch: 0.10, dist: 5.05, targetX: -0.04, targetY: 0.22, targetZ: 0 },
    setupExtras(h, _tpl, _scene, _hex, _mode, _hMode, _sh, disposables) {
      const makeFlexArc = (up: boolean) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 16; i++) {
          const a = up ? lerp(-0.12, 0.68, i / 16) : lerp(0.12, -0.68, i / 16);
          pts.push(new THREE.Vector3(-0.72 - Math.cos(a) * 0.42, 0.22 + Math.sin(a) * 0.85, 0.24));
        }
        const g = buildArcArrow(pts, h.guideMat, disposables, 0.020, 0.056, 0.13);
        h.root.add(g);
        return g;
      };
      const arcUp = makeFlexArc(true);
      const arcDown = makeFlexArc(false);
      return {
        update(t, visible) {
          const s = Math.sin(t * Math.PI * 2);
          arcUp.visible = visible && s > 0.25;
          arcDown.visible = visible && s < -0.25;
        },
      };
    },
    update(h, t) {
      h.root.position.set(0.32, 0.18, 0);
      // Forearm horizontal entering from +X, palm down, fist extending toward -X
      h.spinGroup.rotation.set(0, 0, Math.PI / 2);
      h.spinGroup.rotateY(-Math.PI / 2);
      h.wristPivot.position.set(0, 0, 0);
      h.setFist();
      const flex = Math.sin(t * Math.PI * 2) * 0.72;
      h.wristPivot.rotation.set(flex, 0, 0);
      h.floorDisc.position.set(-0.32, -1.06, 0);
    },
  },

  palm_arch_find: {
    cycleSec: 4.4,
    defaultOrbit: { yaw: 0.62, pitch: 0.34, dist: 5.15, targetX: 0.04, targetY: 0.16, targetZ: 0.24 },
    setupExtras(h, _tpl, scene, _hex, _mode, _hMode, enableShadows, disposables) {
      // Sleek rounded minimalist desk slab
      const deskGeo = new THREE.BoxGeometry(3.4, 0.14, 2.8);
      disposables.push(deskGeo);
      const desk = new THREE.Mesh(deskGeo, h.propsMat);
      desk.position.set(0, -0.34, 0.35);
      desk.receiveShadow = enableShadows;
      scene.add(desk);
      h.floorDisc.visible = false;

      // Subtle upward palm-lift cue arrow under the arch
      const stemGeo = new THREE.CapsuleGeometry(0.020, 0.24, 6, 10);
      const coneGeo = new THREE.ConeGeometry(0.056, 0.13, 12);
      disposables.push(stemGeo, coneGeo);
      const liftCue = new THREE.Group();
      const stem = new THREE.Mesh(stemGeo, h.guideMat);
      stem.position.set(0.72, 0.12, 0.28);
      const cone = new THREE.Mesh(coneGeo, h.guideMat);
      cone.position.set(0.72, 0.28, 0.28);
      liftCue.add(stem, cone);
      liftCue.visible = false;
      scene.add(liftCue);

      return {
        update(t, visible) {
          const arch = pulse(t, 0.12, 0.36, 0.68, 0.90);
          liftCue.visible = visible && arch > 0.2;
          liftCue.position.y = arch * 0.14;
        },
      };
    },
    update(h, t) {
      const arch = pulse(t, 0.12, 0.36, 0.68, 0.90);
      h.root.position.set(0, 0.08, -0.52);
      // Hand lying flat horizontally palm-down over the desk (+Z toward fingertips)
      h.spinGroup.rotation.set(Math.PI / 2, 0, 0);
      h.wristPivot.position.set(0, 0, -arch * 0.14);
      // Lift palm upward (dorsal extension) while fingertips press gently down onto desk
      h.wristPivot.rotation.set(-0.28 * arch, 0, 0);

      h.setFlatOpen(1.15, 0.36 * arch);
      // Slight IP micro-flex so fingertips rest softly against the desk slab
      h.setJointDelta('index-finger-phalanx-intermediate', 0.14 * arch, 0, 0);
      h.setJointDelta('middle-finger-phalanx-intermediate', 0.16 * arch, 0, 0);
      h.setJointDelta('ring-finger-phalanx-intermediate', 0.14 * arch, 0, 0);
      h.setJointDelta('pinky-finger-phalanx-intermediate', 0.12 * arch, 0, 0);
    },
  },

  palm_arch_cup: {
    cycleSec: 4.0,
    defaultOrbit: { yaw: 0.28, pitch: 0.22, dist: 5.05, targetX: 0, targetY: 0.56, targetZ: 0.05 },
    update(h, t) {
      const cup = pulse(t, 0.10, 0.38, 0.60, 0.88);
      h.root.position.set(0, -0.06, 0);
      h.spinGroup.rotation.set(-0.24, 0, 0);
      h.wristPivot.position.set(0, 0, 0);
      h.wristPivot.rotation.set(0.06 + cup * 0.12, 0, 0);

      h.resetJoints();
      // Open wide -> gather all 5 fingertips smoothly toward center of palm (劳宫穴) like closing an umbrella
      h.setJointDelta('index-finger-phalanx-proximal', lerp(-0.04, 0.88, cup), lerp(-0.18, 0.10, cup), 0);
      h.setJointDelta('index-finger-phalanx-intermediate', lerp(0.02, 0.68, cup), 0, 0);
      h.setJointDelta('index-finger-phalanx-distal', lerp(0.01, 0.48, cup), 0, 0);

      h.setJointDelta('middle-finger-phalanx-proximal', lerp(-0.04, 0.92, cup), 0, 0);
      h.setJointDelta('middle-finger-phalanx-intermediate', lerp(0.02, 0.72, cup), 0, 0);
      h.setJointDelta('middle-finger-phalanx-distal', lerp(0.01, 0.52, cup), 0, 0);

      h.setJointDelta('ring-finger-phalanx-proximal', lerp(-0.04, 0.88, cup), lerp(0.14, -0.08, cup), 0);
      h.setJointDelta('ring-finger-phalanx-intermediate', lerp(0.02, 0.68, cup), 0, 0);
      h.setJointDelta('ring-finger-phalanx-distal', lerp(0.01, 0.48, cup), 0, 0);

      h.setJointDelta('pinky-finger-phalanx-proximal', lerp(-0.04, 0.82, cup), lerp(0.26, -0.14, cup), 0);
      h.setJointDelta('pinky-finger-phalanx-intermediate', lerp(0.02, 0.64, cup), 0, 0);
      h.setJointDelta('pinky-finger-phalanx-distal', lerp(0.01, 0.44, cup), 0, 0);

      h.setJointDelta('thumb-metacarpal', lerp(-0.10, 0.56, cup), lerp(-0.22, 0.36, cup), lerp(0.08, -0.22, cup));
      h.setJointDelta('thumb-phalanx-proximal', lerp(-0.06, 0.48, cup), 0, 0);
      h.setJointDelta('thumb-phalanx-distal', lerp(-0.02, 0.36, cup), 0, 0);
    },
  },

  gesture_six_spiral: {
    cycleSec: 5.2,
    defaultOrbit: { yaw: 0.14, pitch: 0.08, dist: 5.25, targetX: 0, targetY: 0.68, targetZ: 0 },
    setupExtras(h, _tpl, _scene, _hex, _mode, _hMode, _sh, disposables) {
      const guideGroup = new THREE.Group();
      const dashGeo = new THREE.CapsuleGeometry(0.018, 0.11, 6, 10);
      disposables.push(dashGeo);
      for (let i = 0; i < 4; i++) {
        const dash = new THREE.Mesh(dashGeo, h.guideMat);
        dash.position.set(0, 1.72 + i * 0.21, 0);
        guideGroup.add(dash);
      }

      const makeSpinArc = (cw: boolean) => {
        const pts: THREE.Vector3[] = [];
        const rad = 0.68;
        const aStart = cw ? -Math.PI * 0.42 : Math.PI * 0.42;
        const aEnd = cw ? Math.PI * 0.42 : -Math.PI * 0.42;
        for (let i = 0; i <= 24; i++) {
          const a = lerp(aStart, aEnd, i / 24);
          pts.push(new THREE.Vector3(Math.sin(a) * rad, -0.48, Math.cos(a) * rad));
        }
        return buildArcArrow(pts, h.guideMat, disposables, 0.022, 0.062, 0.15);
      };
      const spinInCue = makeSpinArc(true);
      const spinOutCue = makeSpinArc(false);
      guideGroup.add(spinInCue, spinOutCue);
      h.root.add(guideGroup);

      return {
        update(t, visible) {
          const spinningIn = pulse(t, 0.08, 0.15, 0.34, 0.40);
          const spinningOut = pulse(t, 0.54, 0.61, 0.80, 0.86);
          guideGroup.visible = visible;
          spinInCue.visible = visible && spinningIn > 0.2;
          spinOutCue.visible = visible && spinningOut > 0.2;
        },
      };
    },
    update(h, t) {
      const breathMicro = Math.sin(t * Math.PI * 4) * 0.5 + 0.5;
      h.setSixGesture(breathMicro);

      const spinIn = smoothstep(0.10, 0.38, t);
      const spinOut = smoothstep(0.56, 0.84, t);
      h.spinGroup.rotation.set(0, (spinIn - spinOut) * Math.PI, 0);

      const toPinky = smoothstep(0.40, 0.54, t);
      const backThumb = smoothstep(0.86, 0.98, t);
      const u = toPinky - backThumb;
      h.wristPivot.rotation.set(0.03, 0, lerp(0.76, -0.44, u));
      h.wristPivot.position.set(lerp(-0.16, 0.07, u), 0.04, 0);
    },
  },

  gesture_eight_resist: {
    cycleSec: 4.4,
    defaultOrbit: { yaw: 0.14, pitch: 0.12, dist: 5.75, targetX: 0.36, targetY: 0.62, targetZ: 0 },
    setupExtras(h, templates, scene, accentHex, mode, handColorMode, enableShadows, disposables) {
      // Second sleek W3C left hand entering from the right (+X) to gently push thumb base
      const assist = createWebXRHandRig(templates.handLeft, accentHex, mode, handColorMode, {
        handedness: 'left',
        includeForearm: false,
        includeFloor: false,
        enableShadows,
      });
      assist.root.scale.setScalar(0.88);
      assist.setFlatOpen(0.25, 0.04);
      // Rotate flat left palm horizontally with fingertips pointing toward -X (gently pressing right thumb base!)
      assist.spinGroup.rotation.set(0, Math.PI - 0.14, -(Math.PI / 2 + 0.08));
      scene.add(assist.root);

      // Opposing subtle push & resist arrows floating cleanly above contact point
      const arrowGroup = new THREE.Group();
      const coneGeo = new THREE.ConeGeometry(0.056, 0.14, 14);
      disposables.push(coneGeo);
      const aPush = new THREE.Mesh(coneGeo, h.guideMat);
      aPush.rotation.z = Math.PI / 2;
      aPush.position.set(0.88, 0.88, 0.36);
      const aResist = new THREE.Mesh(coneGeo, h.guideMat);
      aResist.rotation.z = -Math.PI / 2;
      aResist.position.set(0.56, 0.88, 0.36);
      arrowGroup.add(aPush, aResist);
      scene.add(arrowGroup);

      return {
        update(t, visible) {
          const push = pulse(t, 0.10, 0.30, 0.70, 0.90);
          const microPulse = Math.sin(t * Math.PI * 6) * 0.022 * push;
          assist.root.position.set(lerp(2.22, 1.82, push) - microPulse, 0.42, 0.10);
          arrowGroup.visible = visible && push > 0.35;
        },
        applyTheme(hex, m, hm) {
          assist.applyTheme(hex, m, hm);
        },
        dispose() {
          scene.remove(assist.root, arrowGroup);
          assist.dispose();
        },
      };
    },
    update(h, t) {
      const push = pulse(t, 0.10, 0.30, 0.70, 0.90);
      h.root.position.set(-0.34, -0.05, 0);
      h.spinGroup.rotation.set(0, 0.14, 0);
      h.wristPivot.position.set(0, 0, 0);
      h.wristPivot.rotation.set(0.02, 0, 0.08);
      h.setEightGesture(-0.16 + push * 0.08, -0.36 + push * 0.06, 0.08);
    },
  },

  gesture_eight_circle: {
    cycleSec: 5.2,
    defaultOrbit: { yaw: 0.24, pitch: 0.14, dist: 5.35, targetX: 0.14, targetY: 0.66, targetZ: 0 },
    setupExtras(h, _tpl, _scene, _hex, _mode, _hMode, _sh, disposables) {
      const ringGeo = new THREE.TorusGeometry(0.32, 0.018, 12, 40);
      disposables.push(ringGeo);
      const ring = new THREE.Mesh(ringGeo, h.guideMat);
      ring.position.set(0.96, 0.72, 0.22);
      ring.rotation.y = Math.PI / 2 - 0.28;
      h.wristPivot.add(ring);
      return {
        update(_t, visible) {
          ring.visible = visible;
        },
      };
    },
    update(h, t) {
      h.root.position.set(-0.14, -0.05, 0);
      h.spinGroup.rotation.set(0, 0.12, 0);
      h.wristPivot.position.set(0, 0, 0);
      h.wristPivot.rotation.set(0.03, 0, 0.06);

      // First half clockwise circle, second half counter-clockwise circle on thumb while index stays rock-steady!
      const ang = t < 0.5 ? (t / 0.5) * Math.PI * 2 : ((1 - (t - 0.5) / 0.5) * Math.PI * 2);
      const thumbCurl = -0.08 + Math.sin(ang) * 0.34;
      const thumbSplay = -0.32 + Math.cos(ang) * 0.26;
      const thumbRoll = 0.06 + Math.sin(ang) * 0.16;
      h.setEightGesture(thumbCurl, thumbSplay, thumbRoll);
    },
  },
};

export function isWebXRHandExercise(exerciseId: string): boolean {
  return exerciseId in WEBXR_HAND_CHOREOGRAPHIES;
}

export function createWebXRHandExerciseScene(
  exerciseId: string,
  templates: LoadedGltfTemplates,
  envTexture: THREE.Texture,
  accentHex: string,
  mode: StudioThemeMode,
  handColorMode: HandColorMode,
  enableShadows: boolean,
  setupLightsFn: (scene: THREE.Scene, m: StudioThemeMode, s: boolean) => StudioLightsController,
): StudioSceneHandle {
  const spec = WEBXR_HAND_CHOREOGRAPHIES[exerciseId] || WEBXR_HAND_CHOREOGRAPHIES.gesture_six_spiral;
  const scene = new THREE.Scene();
  scene.environment = envTexture;
  const lights = setupLightsFn(scene, mode, enableShadows);

  const hand = createWebXRHandRig(templates.handRight, accentHex, mode, handColorMode, {
    handedness: 'right',
    includeForearm: true,
    includeFloor: true,
    enableShadows,
  });
  scene.add(hand.root);

  const extraDisposables: Array<{ dispose: () => void }> = [];
  const extras = spec.setupExtras
    ? spec.setupExtras(hand, templates, scene, accentHex, mode, handColorMode, enableShadows, extraDisposables)
    : null;

  return createOrbitSceneHandle({
    scene,
    fov: 32,
    defaultOrbit: spec.defaultOrbit,
    cycleSec: spec.cycleSec,
    initialPhase: 0.22,
    onPhase(t, showGuides) {
      spec.update(hand, t);
      extras?.update(t, showGuides);
    },
    onApplyTheme(hex, m, hm) {
      hand.applyTheme(hex, m, hm);
      extras?.applyTheme?.(hex, m, hm);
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
