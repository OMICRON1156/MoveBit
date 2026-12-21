import { describe, expect, it } from 'vitest';
import {
  UpdateChecker,
  compareSemver,
  isAllowedExternalUrl,
  parseTagFromReleaseUrl,
  pickRecommendedAssetName
} from '../electron/updateChecker';

describe('UpdateChecker & GitHub Release Helpers', () => {
  it('compares semantic versions accurately including multi-digit patch numbers and pre-releases', () => {
    expect(compareSemver('0.3.10', '0.3.2')).toBeGreaterThan(0);
    expect(compareSemver('v1.0.0', '0.9.9')).toBeGreaterThan(0);
    expect(compareSemver('v0.3.1', '0.3.1')).toBe(0);
    expect(compareSemver('0.3.0', '0.3.1')).toBeLessThan(0);
    expect(compareSemver('0.4.0', '0.4.0-beta.1')).toBeGreaterThan(0);
  });

  it('picks matching installer asset names across Windows and macOS architectures', () => {
    const assets = [
      'MoveBit-0.4.0-win-x64-Setup.exe',
      'MoveBit-0.4.0-win-arm64-Setup.exe',
      'MoveBit-0.4.0-mac-arm64.dmg',
      'MoveBit-0.4.0-mac-x64.dmg',
      'SHA256SUMS.txt'
    ];
    expect(pickRecommendedAssetName('0.4.0', 'win32', 'x64', assets)).toBe('MoveBit-0.4.0-win-x64-Setup.exe');
    expect(pickRecommendedAssetName('0.4.0', 'win32', 'arm64', assets)).toBe('MoveBit-0.4.0-win-arm64-Setup.exe');
    expect(pickRecommendedAssetName('0.4.0', 'darwin', 'arm64', assets)).toBe('MoveBit-0.4.0-mac-arm64.dmg');
    expect(pickRecommendedAssetName('0.4.0', 'darwin', 'x64', assets)).toBe('MoveBit-0.4.0-mac-x64.dmg');
  });

  it('parses release tags from redirect URLs and restricts external URLs to the official GitHub repo', () => {
    expect(parseTagFromReleaseUrl('https://github.com/OMICRON1156/MoveBit/releases/tag/v0.4.0')).toBe('v0.4.0');
    expect(parseTagFromReleaseUrl('https://github.com/OMICRON1156/MoveBit/releases')).toBeNull();

    expect(isAllowedExternalUrl('https://github.com/OMICRON1156/MoveBit')).toBe(true);
    expect(isAllowedExternalUrl('https://github.com/OMICRON1156/MoveBit/releases/tag/v0.4.0')).toBe(true);
    expect(isAllowedExternalUrl('https://github.com/OMICRON1156/MoveBitEvil')).toBe(false);
    expect(isAllowedExternalUrl('https://example.com')).toBe(false);
    expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false);
  });

  it('detects newer releases via API, reuses cache, and bypasses cache on forced refresh', async () => {
    let calls = 0;
    const checker = new UpdateChecker({
      currentVersion: '0.3.1',
      platform: 'win32',
      arch: 'x64',
      fetcher: async () => {
        calls += 1;
        return new Response(
          JSON.stringify({
            tag_name: 'v0.4.0',
            html_url: 'https://github.com/OMICRON1156/MoveBit/releases/tag/v0.4.0',
            published_at: '2026-12-25T10:00:00Z',
            draft: false,
            prerelease: false,
            assets: [{ name: 'MoveBit-0.4.0-win-x64-Setup.exe' }]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    });

    const first = await checker.check(false);
    expect(first.status).toBe('update-available');
    expect(first.latestVersion).toBe('0.4.0');
    expect(first.recommendedAssetName).toBe('MoveBit-0.4.0-win-x64-Setup.exe');
    expect(first.fromCache).toBe(false);
    expect(calls).toBe(1);

    const cached = await checker.check(false);
    expect(cached.fromCache).toBe(true);
    expect(calls).toBe(1);

    const forced = await checker.check(true);
    expect(forced.fromCache).toBe(false);
    expect(calls).toBe(2);
  });

  it('falls back to web redirect when GitHub API is rate-limited and returns gentle error offline', async () => {
    const fallbackChecker = new UpdateChecker({
      currentVersion: '0.3.1',
      platform: 'darwin',
      arch: 'arm64',
      fetcher: async (url) => {
        if (url.includes('api.github.com')) {
          return new Response('rate limited', { status: 403 });
        }
        const fakeResp = new Response('', { status: 200 });
        Object.defineProperty(fakeResp, 'url', {
          value: 'https://github.com/OMICRON1156/MoveBit/releases/tag/v0.4.2'
        });
        return fakeResp;
      }
    });

    const res = await fallbackChecker.check(true);
    expect(res.status).toBe('update-available');
    expect(res.latestVersion).toBe('0.4.2');
    expect(res.recommendedAssetName).toBe('MoveBit-0.4.2-mac-arm64.dmg');

    const offlineChecker = new UpdateChecker({
      currentVersion: '0.3.1',
      fetcher: async () => {
        throw new Error('offline');
      }
    });
    const offlineRes = await offlineChecker.check(true);
    expect(offlineRes.status).toBe('error');
    expect(offlineRes.latestVersion).toBeNull();
  });
});
