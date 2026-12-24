import { describe, expect, it } from 'vitest';
import {
  UpdateChecker,
  compareSemver,
  isAllowedExternalUrl,
  parseTagFromReleaseBody,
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

  it('extracts tags from HTML canonical link and Atom feed when Electron net.fetch returns empty res.url', async () => {
    expect(
      parseTagFromReleaseBody(
        '<html><head><link rel="canonical" href="https://github.com/OMICRON1156/MoveBit/releases/tag/v0.4.5" /></head></html>'
      )
    ).toBe('v0.4.5');
    expect(
      parseTagFromReleaseBody(
        '<feed><entry><link rel="alternate" type="text/html" href="https://github.com/OMICRON1156/MoveBit/releases/tag/v0.4.6"/></entry></feed>'
      )
    ).toBe('v0.4.6');

    const htmlFallbackChecker = new UpdateChecker({
      currentVersion: '0.3.2',
      platform: 'win32',
      arch: 'x64',
      fetcher: async (url) => {
        if (url.includes('api.github.com')) return new Response('rate limited', { status: 403 });
        // Simulate Electron 35 net.fetch returning status 200 with empty res.url
        const r = new Response(
          '<link rel="canonical" href="https://github.com/OMICRON1156/MoveBit/releases/tag/v0.4.5" />',
          { status: 200 }
        );
        Object.defineProperty(r, 'url', { value: '' });
        return r;
      }
    });
    const htmlRes = await htmlFallbackChecker.check(true);
    expect(htmlRes.status).toBe('update-available');
    expect(htmlRes.latestVersion).toBe('0.4.5');
    expect(htmlRes.releaseUrl).toBe('https://github.com/OMICRON1156/MoveBit/releases/tag/v0.4.5');

    const atomFallbackChecker = new UpdateChecker({
      currentVersion: '0.3.2',
      platform: 'win32',
      arch: 'x64',
      fetcher: async (url) => {
        if (url.includes('api.github.com')) return new Response('rate limited', { status: 403 });
        if (url.endsWith('/latest')) {
          const empty = new Response('<html>no tag here</html>', { status: 200 });
          Object.defineProperty(empty, 'url', { value: '' });
          return empty;
        }
        return new Response(
          '<feed><entry><link href="https://github.com/OMICRON1156/MoveBit/releases/tag/v0.4.8"/></entry></feed>',
          { status: 200 }
        );
      }
    });
    const atomRes = await atomFallbackChecker.check(true);
    expect(atomRes.status).toBe('update-available');
    expect(atomRes.latestVersion).toBe('0.4.8');
    expect(atomRes.recommendedAssetName).toBe('MoveBit-0.4.8-win-x64-Setup.exe');
  });
});
