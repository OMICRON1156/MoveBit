import type { ExerciseDefinition, SettingsConfig } from '../types/models';

export const EXERCISE_CATALOG: ExerciseDefinition[] = [
  // ---- 8 Light Relaxation Exercises (Seated, Neck / Shoulder / Upper Body, Refined Stretch & Rep Pacing) ----
  {
    id: 'neck_turn',
    tier: 'micro',
    part: '颈部',
    name: '颈部左右慢转头',
    mode: 'reps',
    defaultTarget: 12,
    defaultCountdownSec: 40,
    unit: '次',
    met: 1.6,
    estimatedSecPerSet: 48,
    cue: '双肩下沉，缓慢向左右两侧转头',
    requiresStanding: false
  },
  {
    id: 'neck_tilt',
    tier: 'micro',
    part: '颈部',
    name: '颈部左右侧屈',
    mode: 'hold',
    defaultTarget: 30,
    defaultCountdownSec: 30,
    unit: '秒',
    met: 1.6,
    estimatedSecPerSet: 36,
    cue: '耳朵轻靠肩侧，左右两侧各保持拉伸',
    requiresStanding: false,
    splitStages: {
      firstLabel: '左侧拉伸',
      secondLabel: '右侧拉伸',
      switchPrompt: '前半程完成，请换另一侧轻柔侧屈',
      switchVoice: '请换另一侧',
      transitionSec: 3,
      phaseSync: true
    }
  },
  {
    id: 'neck_up',
    tier: 'micro',
    part: '颈部',
    name: '轻柔仰头舒颈',
    mode: 'hold',
    defaultTarget: 20,
    defaultCountdownSec: 20,
    unit: '秒',
    met: 1.5,
    estimatedSecPerSet: 26,
    cue: '下巴微抬看斜上方，放松颈前侧',
    requiresStanding: false
  },
  {
    id: 'shoulder_shrug',
    tier: 'micro',
    part: '肩背',
    name: '放松耸肩沉肩',
    mode: 'reps',
    defaultTarget: 14,
    defaultCountdownSec: 35,
    unit: '次',
    met: 1.9,
    estimatedSecPerSet: 42,
    cue: '吸气双肩上提略停，呼气彻底下沉',
    requiresStanding: false
  },
  {
    id: 'shoulder_roll',
    tier: 'micro',
    part: '肩背',
    name: '双肩柔和绕环',
    mode: 'reps',
    defaultTarget: 16,
    defaultCountdownSec: 40,
    unit: '圈',
    met: 2.0,
    estimatedSecPerSet: 48,
    cue: '双肩先向前柔和绕环，半程换向后绕环',
    requiresStanding: false,
    splitStages: {
      firstLabel: '向前绕环',
      secondLabel: '向后绕环',
      switchPrompt: '前绕完成，请改为向后画圆绕环',
      switchVoice: '请换向后绕环',
      transitionSec: 2,
      phaseSync: true
    }
  },
  {
    id: 'chest_open',
    tier: 'micro',
    part: '肩背',
    name: '坐姿扩胸开背',
    mode: 'hold',
    defaultTarget: 25,
    defaultCountdownSec: 25,
    unit: '秒',
    met: 1.8,
    estimatedSecPerSet: 32,
    cue: '双肘向外展开，轻夹肩胛骨保持拉伸',
    requiresStanding: false
  },
  {
    id: 'overhead_stretch',
    tier: 'micro',
    part: '上肢',
    name: '双手上举伸懒腰',
    mode: 'hold',
    defaultTarget: 25,
    defaultCountdownSec: 25,
    unit: '秒',
    met: 1.8,
    estimatedSecPerSet: 32,
    cue: '双手举过头顶向上拉长脊柱并深呼吸',
    requiresStanding: false
  },
  {
    id: 'seated_side',
    tier: 'micro',
    part: '上肢',
    name: '坐姿左右侧拉',
    mode: 'hold',
    defaultTarget: 30,
    defaultCountdownSec: 30,
    unit: '秒',
    met: 1.9,
    estimatedSecPerSet: 38,
    cue: '单臂上举带动上身向对侧轻弯，左右各半',
    requiresStanding: false,
    splitStages: {
      firstLabel: '左侧拉伸',
      secondLabel: '右侧拉伸',
      switchPrompt: '前半程完成，请换另一侧伸展',
      switchVoice: '请换另一侧',
      transitionSec: 3,
      phaseSync: true
    }
  },

  // ---- 6 New Seated Upper-Body & Shoulder-Back Stretches (Merged Bilateral with Auto Side-Switch) ----
  {
    id: 'arm_cross_stretch',
    tier: 'micro',
    part: '上肢',
    name: '手臂交叉拉伸',
    mode: 'hold',
    defaultTarget: 30,
    defaultCountdownSec: 30,
    unit: '秒',
    met: 1.7,
    estimatedSecPerSet: 38,
    cue: '单臂水平横跨胸前，另一侧小臂轻勾肘部向内拉伸',
    requiresStanding: false,
    splitStages: {
      firstLabel: '左侧手臂',
      secondLabel: '右侧手臂',
      switchPrompt: '前半程完成，请换另一侧手臂拉伸',
      switchVoice: '请换另一侧手臂',
      transitionSec: 3,
      phaseSync: true
    }
  },
  {
    id: 'triceps_stretch',
    tier: 'micro',
    part: '上肢',
    name: '过头肱三拉伸',
    mode: 'hold',
    defaultTarget: 30,
    defaultCountdownSec: 30,
    unit: '秒',
    met: 1.7,
    estimatedSecPerSet: 38,
    cue: '单臂举过头顶屈肘摸背，另一手轻扶肘部向下轻拉',
    requiresStanding: false,
    splitStages: {
      firstLabel: '左侧手臂',
      secondLabel: '右侧手臂',
      switchPrompt: '前半程完成，请换另一侧手臂拉伸',
      switchVoice: '请换另一侧手臂',
      transitionSec: 3,
      phaseSync: true
    }
  },
  {
    id: 'forearm_stretch',
    tier: 'micro',
    part: '上肢',
    name: '小臂屈伸拉伸',
    mode: 'hold',
    defaultTarget: 30,
    defaultCountdownSec: 30,
    unit: '秒',
    met: 1.6,
    estimatedSecPerSet: 38,
    cue: '单臂前伸掌心朝外，另一手轻拉手指舒展前臂肌群',
    requiresStanding: false,
    splitStages: {
      firstLabel: '左手小臂',
      secondLabel: '右手小臂',
      switchPrompt: '前半程完成，请换另一只手拉伸小臂',
      switchVoice: '请换另一只手',
      transitionSec: 3,
      phaseSync: true
    }
  },
  {
    id: 'upper_back_stretch',
    tier: 'micro',
    part: '肩背',
    name: '上背部推掌拉伸',
    mode: 'hold',
    defaultTarget: 25,
    defaultCountdownSec: 25,
    unit: '秒',
    met: 1.7,
    estimatedSecPerSet: 32,
    cue: '双手十指相扣向前推掌，微含胸拉开肩胛与上背',
    requiresStanding: false
  },
  {
    id: 'anterior_shoulder_stretch',
    tier: 'micro',
    part: '肩背',
    name: '肩前侧展胸拉伸',
    mode: 'hold',
    defaultTarget: 25,
    defaultCountdownSec: 25,
    unit: '秒',
    met: 1.7,
    estimatedSecPerSet: 32,
    cue: '坐姿双手在背后轻扣后伸，挺胸沉肩打开肩前侧',
    requiresStanding: false,
    occludedFriendly: true
  },
  {
    id: 'shoulder_touch_twist',
    tier: 'micro',
    part: '肩背',
    name: '摸肩侧扭拉伸',
    mode: 'hold',
    defaultTarget: 30,
    defaultCountdownSec: 30,
    unit: '秒',
    met: 1.8,
    estimatedSecPerSet: 38,
    cue: '一手过头摸对侧肩胛、一手胸前搭肩，轻向侧方扭转',
    requiresStanding: false,
    splitStages: {
      firstLabel: '左侧扭转',
      secondLabel: '右侧扭转',
      switchPrompt: '前半程完成，请换另一侧摸肩扭转',
      switchVoice: '请换另一侧扭转',
      transitionSec: 3,
      phaseSync: true
    }
  },

  // ---- 7 New Seated Wrist & Hand-Gesture Care Exercises (6th Body Part: 手部, Aligned to Reference Guide) ----
  {
    id: 'wrist_side_bend',
    tier: 'micro',
    part: '手部',
    name: '手腕左右偏摆',
    mode: 'reps',
    defaultTarget: 9,
    defaultCountdownSec: 35,
    unit: '次',
    met: 1.5,
    estimatedSecPerSet: 45,
    cue: '握拳保持小臂平稳，缓慢向左再向右极限偏摆算 1 次',
    requiresStanding: false,
    trackingMode: 'hand'
  },
  {
    id: 'wrist_up_down',
    tier: 'micro',
    part: '手部',
    name: '手腕上下屈伸',
    mode: 'reps',
    defaultTarget: 9,
    defaultCountdownSec: 35,
    unit: '次',
    met: 1.5,
    estimatedSecPerSet: 45,
    cue: '小臂放平固定，握拳缓慢向上再向下极限屈伸算 1 次',
    requiresStanding: false,
    trackingMode: 'hand'
  },
  {
    id: 'palm_arch_find',
    tier: 'micro',
    part: '手部',
    name: '空掌找掌弓',
    mode: 'hold',
    defaultTarget: 30,
    defaultCountdownSec: 30,
    unit: '秒',
    met: 1.4,
    estimatedSecPerSet: 36,
    cue: '五指平直打开贴桌面，掌心与指节轻提上拱保持 30 秒',
    requiresStanding: false,
    trackingMode: 'hand',
    occludedFriendly: true
  },
  {
    id: 'palm_arch_cup',
    tier: 'micro',
    part: '手部',
    name: '收伞聚掌弓',
    mode: 'reps',
    defaultTarget: 9,
    defaultCountdownSec: 30,
    unit: '次',
    met: 1.5,
    estimatedSecPerSet: 40,
    cue: '五指打开掌心向上，以劳宫穴为中心如收伞般聚拢舒展',
    requiresStanding: false,
    trackingMode: 'hand'
  },
  {
    id: 'gesture_six_spiral',
    tier: 'micro',
    part: '手部',
    name: '六字手势螺旋',
    mode: 'reps',
    defaultTarget: 9,
    defaultCountdownSec: 40,
    unit: '次',
    met: 1.6,
    estimatedSecPerSet: 52,
    cue: '比出 6 字手势，依次绕大拇指与小拇指中轴完整旋腕 1 轮',
    requiresStanding: false,
    trackingMode: 'hand'
  },
  {
    id: 'gesture_eight_resist',
    tier: 'micro',
    part: '手部',
    name: '八字手势对抗',
    mode: 'hold',
    defaultTarget: 30,
    defaultCountdownSec: 30,
    unit: '秒',
    met: 1.5,
    estimatedSecPerSet: 38,
    cue: '比出 8 字撑满虎口，另一手平推拇指根部温和对抗各 15 秒',
    requiresStanding: false,
    trackingMode: 'hand',
    splitStages: {
      firstLabel: '左手对抗',
      secondLabel: '右手对抗',
      switchPrompt: '左手对抗完成，请换右手继续 15 秒',
      switchVoice: '请换另一只手对抗',
      transitionSec: 3,
      phaseSync: false
    }
  },
  {
    id: 'gesture_eight_circle',
    tier: 'micro',
    part: '手部',
    name: '八字拇指环绕',
    mode: 'reps',
    defaultTarget: 18,
    defaultCountdownSec: 40,
    unit: '圈',
    met: 1.5,
    estimatedSecPerSet: 56,
    cue: '保持 8 字食指稳固不动，大拇指顺时针、逆时针各匀速画圆 9 圈',
    requiresStanding: false,
    trackingMode: 'hand',
    splitStages: {
      firstLabel: '顺时针环绕',
      secondLabel: '逆时针环绕',
      switchPrompt: '顺时针完成，请换逆时针方向画圆',
      switchVoice: '请换逆时针方向',
      transitionSec: 2,
      phaseSync: true
    }
  },

  // ---- 10 Standing Active Workout Exercises (Zero Floor Contact, 3x-3.5x Substantial Sets) ----
  {
    id: 'squat',
    tier: 'macro',
    part: '下肢',
    name: '徒手深蹲',
    mode: 'reps',
    defaultTarget: 36,
    defaultCountdownSec: 60,
    unit: '次',
    met: 5.5,
    estimatedSecPerSet: 110,
    cue: '双脚与肩同宽，屈膝下蹲后稳步起身',
    requiresStanding: true
  },
  {
    id: 'jumping_jack',
    tier: 'macro',
    part: '有氧',
    name: '开合跳 / 开合步',
    mode: 'reps',
    defaultTarget: 56,
    defaultCountdownSec: 60,
    unit: '次',
    met: 6.2,
    estimatedSecPerSet: 112,
    cue: '双臂上举开合，静音版以迈步替代跳跃',
    requiresStanding: true
  },
  {
    id: 'high_knees',
    tier: 'macro',
    part: '有氧',
    name: '站姿高抬腿',
    mode: 'reps',
    defaultTarget: 70,
    defaultCountdownSec: 60,
    unit: '次',
    met: 6.0,
    estimatedSecPerSet: 120,
    cue: '原地交替高抬膝盖，双臂自然摆动',
    requiresStanding: true
  },
  {
    id: 'arm_windmill',
    tier: 'macro',
    part: '上肢',
    name: '站姿手臂大风车',
    mode: 'reps',
    defaultTarget: 40,
    defaultCountdownSec: 60,
    unit: '圈',
    met: 3.4,
    estimatedSecPerSet: 100,
    cue: '双臂伸展做大范围圆弧绕环',
    requiresStanding: true
  },
  {
    id: 'standing_lunge',
    tier: 'macro',
    part: '下肢',
    name: '站姿前后弓步',
    mode: 'reps',
    defaultTarget: 32,
    defaultCountdownSec: 60,
    unit: '次',
    met: 5.0,
    estimatedSecPerSet: 115,
    cue: '单脚前迈屈膝微蹲，躯干挺直交替',
    requiresStanding: true
  },
  {
    id: 'standing_side',
    tier: 'macro',
    part: '上肢',
    name: '站姿侧向伸展',
    mode: 'hold',
    defaultTarget: 60,
    defaultCountdownSec: 60,
    unit: '秒',
    met: 2.6,
    estimatedSecPerSet: 74,
    cue: '双脚稳站，单臂过头向对侧拉伸侧腰，左右各半',
    requiresStanding: true,
    splitStages: {
      firstLabel: '左侧伸展',
      secondLabel: '右侧伸展',
      switchPrompt: '前半程完成，请换另一侧伸展侧腰',
      switchVoice: '请换另一侧',
      transitionSec: 3,
      phaseSync: true
    }
  },
  {
    id: 'torso_twist',
    tier: 'macro',
    part: '肩背',
    name: '站姿腰背转体',
    mode: 'reps',
    defaultTarget: 42,
    defaultCountdownSec: 60,
    unit: '次',
    met: 3.0,
    estimatedSecPerSet: 102,
    cue: '双臂屈于胸前，柔和向左右转体',
    requiresStanding: true
  },
  {
    id: 'calf_raise',
    tier: 'macro',
    part: '下肢',
    name: '站姿连续提踵',
    mode: 'reps',
    defaultTarget: 56,
    defaultCountdownSec: 60,
    unit: '次',
    met: 3.5,
    estimatedSecPerSet: 108,
    cue: '双脚跟连续踮起再缓慢回落',
    requiresStanding: true
  },
  {
    id: 'w_back_pull',
    tier: 'macro',
    part: '肩背',
    name: '站姿 W 字背部激活',
    mode: 'reps',
    defaultTarget: 40,
    defaultCountdownSec: 60,
    unit: '次',
    met: 3.2,
    estimatedSecPerSet: 105,
    cue: '双臂高举后屈肘下拉呈 W 字夹背',
    requiresStanding: true
  },
  {
    id: 'cross_knee',
    tier: 'macro',
    part: '有氧',
    name: '站姿交叉肘触膝',
    mode: 'reps',
    defaultTarget: 48,
    defaultCountdownSec: 60,
    unit: '次',
    met: 4.8,
    estimatedSecPerSet: 115,
    cue: '对侧手肘与抬起的膝盖斜向靠近',
    requiresStanding: true
  }
];

export interface ResolvedExercise extends ExerciseDefinition {
  enabled: boolean;
  target: number;
  countdownSec: number;
}

export function resolveExercises(settings: SettingsConfig): ResolvedExercise[] {
  return EXERCISE_CATALOG.map((ex) => {
    const ov = settings.exerciseOverrides?.[ex.id];
    const target = ov?.target !== undefined ? ov.target : ex.defaultTarget;
    const countdownSec =
      ex.mode === 'hold'
        ? target
        : ov?.countdownSec !== undefined
          ? ov.countdownSec
          : ex.defaultCountdownSec;
    return {
      ...ex,
      enabled: ov?.enabled !== undefined ? ov.enabled : true,
      target,
      countdownSec
    };
  });
}

export function getExerciseById(id: string, settings?: SettingsConfig): ResolvedExercise | undefined {
  const base = EXERCISE_CATALOG.find((e) => e.id === id);
  if (!base) return undefined;
  const ov = settings?.exerciseOverrides?.[id];
  const target = ov?.target !== undefined ? ov.target : base.defaultTarget;
  const countdownSec =
    base.mode === 'hold'
      ? target
      : ov?.countdownSec !== undefined
        ? ov.countdownSec
        : base.defaultCountdownSec;
  return {
    ...base,
    enabled: ov?.enabled !== undefined ? ov.enabled : true,
    target,
    countdownSec
  };
}
