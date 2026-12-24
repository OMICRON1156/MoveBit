import type { ExerciseTier } from './sharedTypes';

export interface ToastActionItem {
  label: string;
  protocolUrl: string;
}

export interface WindowsToastXmlOptions {
  title: string;
  body: string;
  iconFileUri?: string;
  launchUrl?: string;
  actions?: ToastActionItem[];
  silent?: boolean;
}

export interface ParsedProtocolAction {
  cmd: 'start' | 'snooze' | 'open';
  tier: ExerciseTier;
  minutes?: number;
  rid?: string;
}

export function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildActionProtocolUrl(
  cmd: 'start' | 'snooze' | 'open',
  params?: { tier?: ExerciseTier; min?: number; rid?: string }
): string {
  const sp = new URLSearchParams();
  sp.set('cmd', cmd);
  if (params?.tier) sp.set('tier', params.tier);
  if (typeof params?.min === 'number' && Number.isFinite(params.min) && params.min > 0) {
    sp.set('min', String(Math.round(params.min)));
  }
  if (params?.rid) sp.set('rid', params.rid);
  return `movebit://action?${sp.toString()}`;
}

export function buildWindowsToastXml(opts: WindowsToastXmlOptions): string {
  const logoNode = opts.iconFileUri
    ? `<image placement="appLogoOverride" hint-crop="circle" src="${escapeXml(opts.iconFileUri)}" />`
    : '';
  const actionsXml =
    opts.actions && opts.actions.length > 0
      ? `<actions>${opts.actions
          .map(
            (a) =>
              `<action content="${escapeXml(a.label)}" arguments="${escapeXml(a.protocolUrl)}" activationType="protocol" />`
          )
          .join('')}</actions>`
      : '';
  const audioXml = opts.silent ? '<audio silent="true" />' : '';
  const launchAttr = opts.launchUrl
    ? ` launch="${escapeXml(opts.launchUrl)}" activationType="protocol"`
    : '';
  return (
    `<toast${launchAttr}>` +
    `<visual><binding template="ToastGeneric">${logoNode}` +
    `<text>${escapeXml(opts.title)}</text>` +
    `<text>${escapeXml(opts.body)}</text>` +
    `</binding></visual>` +
    `${actionsXml}${audioXml}</toast>`
  );
}

export function parseProtocolAction(argv: string[]): ParsedProtocolAction | null {
  const rawArg = argv.find((a) => typeof a === 'string' && a.trim().replace(/^["']|["']$/g, '').toLowerCase().startsWith('movebit://'));
  if (!rawArg) return null;
  const cleaned = rawArg.trim().replace(/^["']|["']$/g, '');
  try {
    const parsed = new URL(cleaned);
    const cmd = parsed.searchParams.get('cmd') || '';
    if (cmd !== 'start' && cmd !== 'snooze' && cmd !== 'open') return null;
    const tier: ExerciseTier = parsed.searchParams.get('tier') === 'macro' ? 'macro' : 'micro';
    const minRaw = parsed.searchParams.get('min');
    const minNum = minRaw !== null ? Number(minRaw) : NaN;
    const minutes = Number.isFinite(minNum) && minNum > 0 ? Math.min(200, Math.round(minNum)) : undefined;
    const ridRaw = (parsed.searchParams.get('rid') || '').trim();
    return {
      cmd,
      tier,
      minutes,
      rid: ridRaw || undefined
    };
  } catch {
    return null;
  }
}

/**
 * Prevents duplicate Windows protocol activations (e.g., double-clicking an Action Center toast
 * or clicking an obsolete reminder from hours ago) from double-logging snoozes or closing a newer workout.
 */
export class ProtocolActionDeduplicator {
  private readonly handledRids = new Set<string>();
  private readonly handledOrder: string[] = [];
  private activeReminderId: string | null = null;
  private readonly maxHistory: number;

  constructor(maxHistory = 64) {
    this.maxHistory = maxHistory;
  }

  public markReminderIssued(rid: string): void {
    this.activeReminderId = rid;
  }

  public clearActiveReminder(): void {
    this.activeReminderId = null;
  }

  public claim(rid?: string): boolean {
    if (!rid) return true;
    if (this.handledRids.has(rid)) return false;
    if (this.activeReminderId && rid !== this.activeReminderId) {
      // Stale notification from an earlier superseded reminder cycle
      return false;
    }
    this.handledRids.add(rid);
    this.handledOrder.push(rid);
    if (this.handledOrder.length > this.maxHistory) {
      const oldest = this.handledOrder.shift();
      if (oldest) this.handledRids.delete(oldest);
    }
    if (this.activeReminderId === rid) {
      this.activeReminderId = null;
    }
    return true;
  }
}
