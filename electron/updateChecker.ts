import { GITHUB_RELEASES_URL, GITHUB_REPO_URL, type UpdateCheckResult } from './sharedTypes';

const GITHUB_LATEST_API_URL = 'https://api.github.com/repos/OMICRON1156/MoveBit/releases/latest';
const GITHUB_LATEST_WEB_URL = `${GITHUB_RELEASES_URL}/latest`;
const GITHUB_RELEASES_ATOM_URL = `${GITHUB_RELEASES_URL}.atom`;
const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

export function normalizeVersion(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^[vV]/, '');
}

export function parseSemver(raw: string): [number, number, number] | null {
  const cleaned = normalizeVersion(raw).split('-')[0].split('+')[0];
  const m = /^(\d+)\.(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3] || 0)];
}

/**
 * Returns > 0 when a > b, < 0 when a < b, and 0 when equal.
 * Stable release (e.g. 0.4.0) ranks higher than pre-release of the same core version (e.g. 0.4.0-beta.1).
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  const aPre = normalizeVersion(a).includes('-');
  const bPre = normalizeVersion(b).includes('-');
  if (aPre !== bPre) return aPre ? -1 : 1;
  return 0;
}

export function parseTagFromReleaseUrl(finalUrl: string): string | null {
  try {
    const u = new URL(finalUrl);
    const m = /\/releases\/tag\/([^/?#]+)/i.exec(u.pathname);
    return m ? decodeURIComponent(m[1]) : null;
  } catch {
    return null;
  }
}

/**
 * Extracts the latest release tag from GitHub's /releases/latest HTML page or releases.atom feed.
 * Needed because Electron 35's net.fetch() returns status 200 with an empty res.url after redirects.
 */
export function parseTagFromReleaseBody(body: string): string | null {
  if (!body || typeof body !== 'string') return null;
  const canonical = /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*\/releases\/tag\/[^"'?#]+)["']/i.exec(body);
  if (canonical?.[1]) {
    const t = parseTagFromReleaseUrl(canonical[1]);
    if (t) return t;
  }
  const atomLink = /<entry>[\s\S]*?<link[^>]+href=["']([^"']*\/releases\/tag\/[^"'?#]+)["']/i.exec(body);
  if (atomLink?.[1]) {
    const t = parseTagFromReleaseUrl(atomLink[1]);
    if (t) return t;
  }
  const tagPath = /\/OMICRON1156\/MoveBit\/releases\/tag\/(v?\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?)/i.exec(body);
  return tagPath?.[1] ? decodeURIComponent(tagPath[1]) : null;
}

export function pickRecommendedAssetName(
  version: string,
  platform: NodeJS.Platform,
  arch: string,
  assetNames: string[] = []
): string {
  const cleanVer = normalizeVersion(version);
  const isArm = arch === 'arm64';
  const expected =
    platform === 'darwin'
      ? `MoveBit-${cleanVer}-mac-${isArm ? 'arm64' : 'x64'}.dmg`
      : `MoveBit-${cleanVer}-win-${isArm ? 'arm64' : 'x64'}-Setup.exe`;

  if (assetNames.length > 0) {
    const exact = assetNames.find((n) => n.toLowerCase() === expected.toLowerCase());
    if (exact) return exact;
    const suffix =
      platform === 'darwin'
        ? isArm
          ? 'mac-arm64.dmg'
          : 'mac-x64.dmg'
        : isArm
          ? 'win-arm64-Setup.exe'
          : 'win-x64-Setup.exe';
    const fuzzy = assetNames.find((n) => n.toLowerCase().endsWith(suffix.toLowerCase()));
    if (fuzzy) return fuzzy;
  }
  return expected;
}

export function isAllowedExternalUrl(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return trimmed === GITHUB_REPO_URL || trimmed.startsWith(`${GITHUB_REPO_URL}/`);
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

interface UpdateCheckerOptions {
  currentVersion: string;
  platform?: NodeJS.Platform;
  arch?: string;
  ttlMs?: number;
  fetcher?: FetchLike;
}

export class UpdateChecker {
  private readonly currentVersion: string;
  private readonly platform: NodeJS.Platform;
  private readonly arch: string;
  private readonly ttlMs: number;
  private readonly fetcher: FetchLike;
  private cache: UpdateCheckResult | null = null;
  private inFlight: Promise<UpdateCheckResult> | null = null;

  constructor(opts: UpdateCheckerOptions) {
    this.currentVersion = normalizeVersion(opts.currentVersion) || '0.0.0';
    this.platform = opts.platform ?? process.platform;
    this.arch = opts.arch ?? process.arch;
    this.ttlMs = opts.ttlMs ?? DEFAULT_CACHE_TTL_MS;
    this.fetcher = opts.fetcher ?? ((url, init) => fetch(url, init));
  }

  public async check(force = false): Promise<UpdateCheckResult> {
    const now = Date.now();
    if (!force && this.cache && this.cache.status !== 'error' && now - this.cache.checkedAt < this.ttlMs) {
      return { ...this.cache, fromCache: true };
    }
    if (this.inFlight) {
      return this.inFlight;
    }
    this.inFlight = this.runCheck().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async runCheck(): Promise<UpdateCheckResult> {
    const checkedAt = Date.now();
    try {
      const apiRes = await this.fetchViaApi(checkedAt);
      if (apiRes) {
        this.cache = apiRes;
        return apiRes;
      }
    } catch {
      // Fall through to zero-rate-limit redirect fallback
    }

    try {
      const webRes = await this.fetchViaLatestRedirect(checkedAt);
      if (webRes) {
        this.cache = webRes;
        return webRes;
      }
    } catch {
      // Fall through to gentle offline error result
    }

    return {
      status: 'error',
      currentVersion: this.currentVersion,
      latestVersion: null,
      releaseUrl: GITHUB_RELEASES_URL,
      recommendedAssetName: null,
      publishedAt: null,
      checkedAt,
      fromCache: false,
      errorReason: 'network-unavailable'
    };
  }

  private async fetchViaApi(checkedAt: number): Promise<UpdateCheckResult | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await this.fetcher(GITHUB_LATEST_API_URL, {
        method: 'GET',
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `MoveBit/${this.currentVersion}`
        },
        signal: controller.signal
      });
      if (!res.ok) return null;
      const body = (await res.json()) as {
        tag_name?: string;
        html_url?: string;
        published_at?: string;
        draft?: boolean;
        prerelease?: boolean;
        assets?: Array<{ name?: string }>;
      };
      if (!body || body.draft || body.prerelease || !body.tag_name) return null;
      const latestVersion = normalizeVersion(body.tag_name);
      if (!parseSemver(latestVersion)) return null;

      const assetNames = Array.isArray(body.assets)
        ? body.assets.map((a) => (typeof a?.name === 'string' ? a.name : '')).filter(Boolean)
        : [];
      const hasUpdate = compareSemver(latestVersion, this.currentVersion) > 0;
      const releaseUrl =
        typeof body.html_url === 'string' && isAllowedExternalUrl(body.html_url)
          ? body.html_url
          : `${GITHUB_RELEASES_URL}/tag/${encodeURIComponent(body.tag_name)}`;

      return {
        status: hasUpdate ? 'update-available' : 'up-to-date',
        currentVersion: this.currentVersion,
        latestVersion,
        releaseUrl,
        recommendedAssetName: hasUpdate
          ? pickRecommendedAssetName(latestVersion, this.platform, this.arch, assetNames)
          : null,
        publishedAt: typeof body.published_at === 'string' ? body.published_at : null,
        checkedAt,
        fromCache: false
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchViaLatestRedirect(checkedAt: number): Promise<UpdateCheckResult | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await this.fetcher(GITHUB_LATEST_WEB_URL, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': `MoveBit/${this.currentVersion}`
        },
        signal: controller.signal
      });
      let tag: string | null = null;
      let finalUrl = res.url || '';
      if (res.ok) {
        tag = finalUrl ? parseTagFromReleaseUrl(finalUrl) : null;
        if (!tag) {
          const html = await res.text().catch(() => '');
          tag = parseTagFromReleaseBody(html);
        }
      }
      if (!tag) {
        const atomRes = await this.fetcher(GITHUB_RELEASES_ATOM_URL, {
          method: 'GET',
          headers: {
            Accept: 'application/atom+xml, application/xml, text/xml',
            'User-Agent': `MoveBit/${this.currentVersion}`
          },
          signal: controller.signal
        });
        if (atomRes.ok) {
          const xml = await atomRes.text().catch(() => '');
          tag = parseTagFromReleaseBody(xml);
          finalUrl = '';
        }
      }
      if (!tag) return null;
      const latestVersion = normalizeVersion(tag);
      if (!parseSemver(latestVersion)) return null;
      const hasUpdate = compareSemver(latestVersion, this.currentVersion) > 0;
      const releaseUrl =
        finalUrl && isAllowedExternalUrl(finalUrl)
          ? finalUrl
          : `${GITHUB_RELEASES_URL}/tag/${encodeURIComponent(tag)}`;

      return {
        status: hasUpdate ? 'update-available' : 'up-to-date',
        currentVersion: this.currentVersion,
        latestVersion,
        releaseUrl,
        recommendedAssetName: hasUpdate ? pickRecommendedAssetName(latestVersion, this.platform, this.arch) : null,
        publishedAt: null,
        checkedAt,
        fromCache: false
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
