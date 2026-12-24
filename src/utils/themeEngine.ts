import type React from 'react';
import { ACCENT_PRESETS, DEFAULT_FIGURE_ACRYLIC, type AccentPresetKey, type AppearanceConfig } from '../types/models';

export interface FullThemeScheme {
  accent: string;
  hover: string;
  accentFg: string;
  accent2: string;
  accent2Fg: string;
  tones: [string, string, string, string, string, string];
}

/**
 * 5 zero-overlap curated full-app color systems with 6 harmonized part tones
 * (肩背 / 下肢 / 颈部 / 上肢 / 有氧 / 手部), synchronized across Dashboard, Records,
 * Settings, HUD, and A1 minimalist frosted acrylic 3D figures.
 */
const FULL_SCHEMES: Record<Exclude<AccentPresetKey, 'system'>, Record<'light' | 'dark', FullThemeScheme>> = {
  sapphire: {
    light: {
      accent: '#1B6FE0',
      hover: '#155EC2',
      accentFg: '#FFFFFF',
      accent2: '#4B66CC',
      accent2Fg: '#FFFFFF',
      tones: ['#3E96EE', '#1B6FE0', '#4662CC', '#6F82D6', '#9BA7E3', '#1E9EB5']
    },
    dark: {
      accent: '#4E9DFF',
      hover: '#3A8DF5',
      accentFg: '#071426',
      accent2: '#8CA6FF',
      accent2Fg: '#0B1228',
      tones: ['#72BDFF', '#4292F6', '#5B78E8', '#8A9BF0', '#B0BFFA', '#4EC8DC']
    }
  },
  glacier: {
    light: {
      accent: '#148C68',
      hover: '#0F7456',
      accentFg: '#FFFFFF',
      accent2: '#3A9C80',
      accent2Fg: '#FFFFFF',
      tones: ['#28B489', '#148C68', '#1B7A72', '#4EA18D', '#84C2B2', '#358CB5']
    },
    dark: {
      accent: '#38C99B',
      hover: '#2AB88B',
      accentFg: '#061A14',
      accent2: '#7BD4B4',
      accent2Fg: '#071C15',
      tones: ['#6BE0B8', '#32BD92', '#229B86', '#62B89E', '#98D4C2', '#5AB6DF']
    }
  },
  iris: {
    light: {
      accent: '#6E46C8',
      hover: '#5C38B0',
      accentFg: '#FFFFFF',
      accent2: '#A652B8',
      accent2Fg: '#FFFFFF',
      tones: ['#8D68E0', '#6E46C8', '#994EB5', '#BA6BB8', '#D296CE', '#536CD4']
    },
    dark: {
      accent: '#A986F7',
      hover: '#9772EE',
      accentFg: '#140D26',
      accent2: '#D894E6',
      accent2Fg: '#210B26',
      tones: ['#C4A6FF', '#9B74EE', '#BC7AD8', '#D892D4', '#E6B4DF', '#869EFF']
    }
  },
  rose: {
    light: {
      accent: '#CF4058',
      hover: '#B63249',
      accentFg: '#FFFFFF',
      accent2: '#D46C34',
      accent2Fg: '#FFFFFF',
      tones: ['#E46276', '#CF4058', '#D8723C', '#CE973E', '#DEBA72', '#B54E88']
    },
    dark: {
      accent: '#F26D7D',
      hover: '#E65A6C',
      accentFg: '#240A0E',
      accent2: '#F09C67',
      accent2Fg: '#261206',
      tones: ['#F78896', '#E65C70', '#EE8C58', '#E6B164', '#F0CC88', '#D978AD']
    }
  },
  titanium: {
    light: {
      accent: '#2C2F36',
      hover: '#1F2228',
      accentFg: '#FFFFFF',
      accent2: '#585D68',
      accent2Fg: '#FFFFFF',
      tones: ['#2C2F36', '#4D525C', '#707582', '#9499A6', '#B5BAC4', '#5F6C7B']
    },
    dark: {
      accent: '#D8DBE0',
      hover: '#C2C6CE',
      accentFg: '#121316',
      accent2: '#A6ABB5',
      accent2Fg: '#111317',
      tones: ['#E4E6EA', '#BFC3CB', '#9A9FA9', '#797E88', '#5E636D', '#8C9BB0']
    }
  }
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = (hex || '').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  else if (max === gn) h = ((bn - rn) / d + 2) * 60;
  else h = ((rn - gn) / d + 4) * 60;
  return [h, s * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hn < 60) [r1, g1, b1] = [c, x, 0];
  else if (hn < 120) [r1, g1, b1] = [x, c, 0];
  else if (hn < 180) [r1, g1, b1] = [0, c, x];
  else if (hn < 240) [r1, g1, b1] = [0, x, c];
  else if (hn < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  const toHex = (ch: number) =>
    Math.round(clamp((ch + m) * 255, 0, 255))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r1)}${toHex(g1)}${toHex(b1)}`.toUpperCase();
}

function deriveSystemScheme(systemAccentHex: string, theme: 'light' | 'dark'): FullThemeScheme {
  const rgb = parseHexRgb(systemAccentHex);
  if (!rgb) return FULL_SCHEMES.sapphire[theme];
  const [h, s] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  const sat = clamp(s, 36, 78);
  const compH = (h + 26) % 360;

  if (theme === 'dark') {
    const accent = hslToHex(h, sat, 63);
    return {
      accent,
      hover: hslToHex(h, sat, 56),
      accentFg: '#08121E',
      accent2: hslToHex(compH, clamp(sat - 4, 30, 74), 70),
      accent2Fg: '#0B1222',
      tones: [
        hslToHex((h - 12 + 360) % 360, sat, 72),
        accent,
        hslToHex(compH, clamp(sat - 4, 30, 72), 66),
        hslToHex((h + 44) % 360, clamp(sat - 8, 26, 68), 70),
        hslToHex((h + 60) % 360, clamp(sat - 12, 22, 62), 78),
        hslToHex((h - 32 + 360) % 360, clamp(sat - 4, 28, 70), 68)
      ]
    };
  }
  const accent = hslToHex(h, sat, 45);
  return {
    accent,
    hover: hslToHex(h, sat, 38),
    accentFg: '#FFFFFF',
    accent2: hslToHex(compH, clamp(sat - 4, 30, 72), 52),
    accent2Fg: '#FFFFFF',
    tones: [
      hslToHex((h - 12 + 360) % 360, sat, 53),
      accent,
      hslToHex(compH, clamp(sat - 4, 30, 72), 52),
      hslToHex((h + 44) % 360, clamp(sat - 8, 26, 66), 60),
      hslToHex((h + 60) % 360, clamp(sat - 12, 22, 60), 70),
      hslToHex((h - 32 + 360) % 360, clamp(sat - 4, 28, 68), 46)
    ]
  };
}

export function resolveFullThemeScheme(
  appearance: AppearanceConfig,
  effectiveTheme: 'light' | 'dark',
  systemAccentHex: string | null
): FullThemeScheme {
  if (appearance.accentPreset === 'system' && systemAccentHex) {
    return deriveSystemScheme(systemAccentHex, effectiveTheme);
  }
  const key = appearance.accentPreset === 'system' ? 'sapphire' : appearance.accentPreset;
  return (FULL_SCHEMES[key] || FULL_SCHEMES.sapphire)[effectiveTheme];
}

export function hexToRgbTuple(hex: string): string {
  const rgb = parseHexRgb(hex);
  return rgb ? `${rgb[0]}, ${rgb[1]}, ${rgb[2]}` : '240, 237, 230';
}

export function resolveEffectiveTheme(appearance: AppearanceConfig, systemDark: boolean): 'light' | 'dark' {
  if (appearance.themeMode === 'dark') return 'dark';
  if (appearance.themeMode === 'light') return 'light';
  return systemDark ? 'dark' : 'light';
}

export function resolveAccentColors(
  appearance: AppearanceConfig,
  effectiveTheme: 'light' | 'dark',
  systemAccentHex: string | null
): { accent: string; hover: string } {
  if (appearance.accentPreset === 'system' && systemAccentHex) {
    const sys = deriveSystemScheme(systemAccentHex, effectiveTheme);
    return { accent: sys.accent, hover: sys.hover };
  }
  const key = appearance.accentPreset === 'system' ? 'sapphire' : appearance.accentPreset;
  const preset = ACCENT_PRESETS[key] || ACCENT_PRESETS.sapphire;
  return {
    accent: effectiveTheme === 'dark' ? preset.dark : preset.light,
    hover: effectiveTheme === 'dark' ? preset.hoverDark : preset.hoverLight
  };
}

export function buildThemeStyleVars(
  appearance: AppearanceConfig,
  effectiveTheme: 'light' | 'dark',
  systemAccentHex: string | null
): React.CSSProperties {
  const scheme = resolveFullThemeScheme(appearance, effectiveTheme, systemAccentHex);
  const acRgb = hexToRgbTuple(scheme.accent);
  const ac2Rgb = hexToRgbTuple(scheme.accent2);
  const layer = appearance.acrylic[effectiveTheme];

  const isDark = effectiveTheme === 'dark';
  const isTitanium = appearance.accentPreset === 'titanium';

  // Two-Tone Split Stage Material Concentration:
  // Upper deck spans 10%..80% (default 10%) over native Win11 DWM Acrylic;
  // Lower rising sheet spans 30%..100% (default 30%), composited accurately over deckAlpha.
  const deckRgb = hexToRgbTuple(layer.mainWindow.tintColor);
  const deckAlpha = clamp(layer.mainWindow.tintOpacity, 0.10, 0.80);
  const sheetTargetAlpha = clamp(layer.mainWindow.cardOpacity, 0.30, 1.00);
  const sheetOverlayAlpha =
    sheetTargetAlpha > deckAlpha
      ? clamp((sheetTargetAlpha - deckAlpha) / Math.max(0.05, 1 - deckAlpha), 0.08, 1.0)
      : clamp(sheetTargetAlpha * 0.24, 0.07, 0.22);
  const darkSheetAcrylic = `rgba(30, 33, 44, ${sheetOverlayAlpha.toFixed(3)})`;
  const darkSheetSolid = 'rgba(28, 31, 41, 0.96)';
  const lightSheetAcrylic =
    sheetTargetAlpha >= 0.985
      ? 'rgb(248, 246, 241)'
      : `rgba(248, 246, 241, ${sheetOverlayAlpha.toFixed(3)})`;
  const lightSheetSolid = 'rgb(248, 246, 241)';
  const overlayAlpha = clamp(layer.fullscreenOverlay.tintOpacity, 0.30, 0.90);

  const wash1Alpha = isDark ? (isTitanium ? 0.12 : 0.155) : isTitanium ? 0.085 : 0.105;
  const wash1HiAlpha = isDark ? (isTitanium ? 0.19 : 0.225) : isTitanium ? 0.145 : 0.165;
  const wash2Alpha = isDark ? (isTitanium ? 0.11 : 0.145) : isTitanium ? 0.085 : 0.105;
  const wash2HiAlpha = isDark ? (isTitanium ? 0.18 : 0.215) : isTitanium ? 0.145 : 0.165;

  const figAcrylic = appearance.figureAcrylic || DEFAULT_FIGURE_ACRYLIC;
  const figAccentHex =
    figAcrylic.colorMode === 'custom' &&
    typeof figAcrylic.customColor === 'string' &&
    /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(figAcrylic.customColor.trim())
      ? figAcrylic.customColor.trim()
      : scheme.accent;
  const figHeadOpacity = clamp(figAcrylic.headOpacity ?? DEFAULT_FIGURE_ACRYLIC.headOpacity, 0.15, 0.95);
  const figTorsoOpacity = clamp(figAcrylic.torsoOpacity ?? DEFAULT_FIGURE_ACRYLIC.torsoOpacity, 0.15, 0.95);
  const figLimbsOpacity = clamp(figAcrylic.limbsOpacity ?? DEFAULT_FIGURE_ACRYLIC.limbsOpacity, 0.15, 0.95);
  const figPropsOpacity = clamp(figAcrylic.propsOpacity ?? DEFAULT_FIGURE_ACRYLIC.propsOpacity, 0.10, 0.85);

  return {
    '--accent': scheme.accent,
    '--figure-accent': figAccentHex,
    '--figure-hand-mode': figAcrylic.handColorMode === 'theme' ? 'theme' : 'apricot',
    '--figure-head-opacity': figHeadOpacity.toFixed(2),
    '--figure-torso-opacity': figTorsoOpacity.toFixed(2),
    '--figure-limbs-opacity': figLimbsOpacity.toFixed(2),
    '--figure-props-opacity': figPropsOpacity.toFixed(2),
    '--accent-hover': scheme.hover,
    '--accent-fg': scheme.accentFg,
    '--accent-soft': `rgba(${acRgb}, ${wash1Alpha})`,
    '--accent-soft-2': `rgba(${acRgb}, ${wash1HiAlpha})`,
    '--accent-2': scheme.accent2,
    '--accent-2-fg': scheme.accent2Fg,
    '--accent-2-soft': `rgba(${ac2Rgb}, ${wash2Alpha})`,
    '--wash-1': `rgba(${acRgb}, ${wash1Alpha})`,
    '--wash-1-hi': `rgba(${acRgb}, ${wash1HiAlpha})`,
    '--wash-2': `rgba(${ac2Rgb}, ${wash2Alpha})`,
    '--wash-2-hi': `rgba(${ac2Rgb}, ${wash2HiAlpha})`,
    '--tone-1': scheme.tones[0],
    '--tone-2': scheme.tones[1],
    '--tone-3': scheme.tones[2],
    '--tone-4': scheme.tones[3],
    '--tone-5': scheme.tones[4],
    '--tone-6': scheme.tones[5],
    '--heat-1': `rgba(${acRgb}, ${isDark ? '0.18' : '0.14'})`,
    '--heat-2': `rgba(${acRgb}, ${isDark ? '0.44' : '0.38'})`,
    '--heat-3': `rgba(${acRgb}, ${isDark ? '0.72' : '0.68'})`,
    '--heat-4': scheme.accent,
    '--acrylic-tint-rgb': deckRgb,
    '--acrylic-tint-alpha': deckAlpha.toFixed(3),
    '--acrylic-lum-alpha': String(layer.mainWindow.luminosityOpacity),
    '--acrylic-card-alpha': sheetTargetAlpha.toFixed(3),
    '--deck-acrylic': `rgba(${deckRgb}, ${deckAlpha.toFixed(3)})`,
    '--sheet-acrylic': isDark ? darkSheetAcrylic : lightSheetAcrylic,
    '--sheet-acrylic-solid': isDark ? darkSheetSolid : lightSheetSolid,
    '--overlay-tint-rgb': hexToRgbTuple(layer.fullscreenOverlay.tintColor),
    '--overlay-tint-alpha': overlayAlpha.toFixed(3)
  } as React.CSSProperties;
}
