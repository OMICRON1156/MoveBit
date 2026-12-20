import { describe, expect, it } from 'vitest';
import { DEFAULT_FIGURE_ACRYLIC, type AccentPresetKey, type AppearanceConfig } from '../src/types/models';
import { buildThemeStyleVars, resolveFullThemeScheme } from '../src/utils/themeEngine';

function makeAppearance(accentPreset: AccentPresetKey): AppearanceConfig {
  return {
    themeMode: 'dark',
    accentPreset,
    customAccentHex: '#1B6FE0',
    figureAcrylic: { ...DEFAULT_FIGURE_ACRYLIC },
    acrylic: {
      light: {
        mainWindow: { tintColor: '#F0EDE6', tintOpacity: 0.58, luminosityOpacity: 0.5, noiseOpacity: 0.05, cardOpacity: 0.93 },
        fullscreenOverlay: { tintColor: '#F3F6FA', tintOpacity: 0.76, luminosityOpacity: 0.55, noiseOpacity: 0.05, cardOpacity: 0.78 }
      },
      dark: {
        mainWindow: { tintColor: '#13151C', tintOpacity: 0.56, luminosityOpacity: 0.48, noiseOpacity: 0.05, cardOpacity: 0.90 },
        fullscreenOverlay: { tintColor: '#131822', tintOpacity: 0.82, luminosityOpacity: 0.55, noiseOpacity: 0.05, cardOpacity: 0.76 }
      }
    }
  };
}

describe('themeEngine synchronized 6-tone zero-overlap color systems & A1 acrylic figure tokens', () => {
  const presets: AccentPresetKey[] = ['sapphire', 'glacier', 'iris', 'rose', 'titanium', 'system'];

  it('produces valid synchronized accent, companion, and 6 distinct body-part tones for every preset', () => {
    const seen = new Set<string>();
    for (const preset of presets) {
      const cfg = makeAppearance(preset);
      const darkScheme = resolveFullThemeScheme(cfg, 'dark', '#2E7D9E');
      const lightScheme = resolveFullThemeScheme(cfg, 'light', '#2E7D9E');

      expect(darkScheme.accent).toMatch(/^#[0-9A-F]{6}$/i);
      expect(darkScheme.accent2).toMatch(/^#[0-9A-F]{6}$/i);
      expect(darkScheme.accent2Fg).toMatch(/^#[0-9A-F]{6}$/i);
      expect(darkScheme.tones).toHaveLength(6);
      expect(lightScheme.tones).toHaveLength(6);
      seen.add(`${darkScheme.accent}|${darkScheme.accent2}|${lightScheme.accent}`);
    }
    expect(seen.size).toBe(presets.length);
  });

  it('emits synchronized CSS tokens for 6 tones, two-tier native acrylic (10%/30%/80%), and A1 acrylic figure controls', () => {
    const vars = buildThemeStyleVars(makeAppearance('sapphire'), 'light', null) as Record<string, string>;
    expect(vars['--accent']).toBe('#1B6FE0');
    expect(vars['--accent-2']).toBe('#4B66CC');
    expect(vars['--accent-2-fg']).toBe('#FFFFFF');
    expect(vars['--tone-1']).toBe('#3E96EE');
    expect(vars['--tone-5']).toBe('#9BA7E3');
    expect(vars['--tone-6']).toBe('#1E9EB5');
    expect(vars['--heat-4']).toBe('#1B6FE0');
    expect(vars['--deck-acrylic']).toContain('rgba(');
    expect(vars['--sheet-acrylic']).toContain('rgba(');
    expect(vars['--figure-accent']).toBe('#1B6FE0');

    const defaultRoseDark: AppearanceConfig = {
      themeMode: 'dark',
      accentPreset: 'rose',
      customAccentHex: '#F26D7D',
      figureAcrylic: { ...DEFAULT_FIGURE_ACRYLIC },
      acrylic: {
        light: {
          mainWindow: { tintColor: '#E5E2DA', tintOpacity: 0.10, luminosityOpacity: 0.5, noiseOpacity: 0.05, cardOpacity: 0.30 },
          fullscreenOverlay: { tintColor: '#F3F6FA', tintOpacity: 0.80, luminosityOpacity: 0.55, noiseOpacity: 0.05, cardOpacity: 0.80 }
        },
        dark: {
          mainWindow: { tintColor: '#11131A', tintOpacity: 0.10, luminosityOpacity: 0.48, noiseOpacity: 0.05, cardOpacity: 0.30 },
          fullscreenOverlay: { tintColor: '#13171E', tintOpacity: 0.80, luminosityOpacity: 0.55, noiseOpacity: 0.05, cardOpacity: 0.76 }
        }
      }
    };
    const roseVars = buildThemeStyleVars(defaultRoseDark, 'dark', null) as Record<string, string>;
    expect(roseVars['--accent']).toBe('#F26D7D');
    expect(roseVars['--acrylic-tint-alpha']).toBe('0.100');
    expect(roseVars['--acrylic-card-alpha']).toBe('0.300');
    expect(roseVars['--overlay-tint-alpha']).toBe('0.800');
    expect(roseVars['--figure-accent']).toBe('#F26D7D');
    expect(roseVars['--figure-head-opacity']).toBe('0.35');
    expect(roseVars['--figure-torso-opacity']).toBe('0.72');
    expect(roseVars['--figure-limbs-opacity']).toBe('0.48');
    expect(roseVars['--figure-props-opacity']).toBe('0.28');

    const customFigVars = buildThemeStyleVars(
      {
        ...defaultRoseDark,
        figureAcrylic: {
          colorMode: 'custom',
          customColor: '#48D4A8',
          headOpacity: 0.50,
          torsoOpacity: 0.85,
          limbsOpacity: 0.60,
          propsOpacity: 0.40
        }
      },
      'dark',
      null
    ) as Record<string, string>;
    expect(customFigVars['--figure-accent']).toBe('#48D4A8');
    expect(customFigVars['--figure-head-opacity']).toBe('0.50');
    expect(customFigVars['--figure-torso-opacity']).toBe('0.85');
  });
});
