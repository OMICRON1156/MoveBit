import { describe, expect, it } from 'vitest';
import {
  ProtocolActionDeduplicator,
  buildActionProtocolUrl,
  buildWindowsToastXml,
  parseProtocolAction
} from '../electron/notificationProtocol';

describe('Windows Notification Protocol & Deduplication', () => {
  it('builds escaped Windows toastXml with protocol launch and snooze/start action buttons', () => {
    const startUrl = buildActionProtocolUrl('start', { tier: 'macro', rid: 'r1' });
    const snoozeUrl = buildActionProtocolUrl('snooze', { tier: 'macro', min: 10, rid: 'r1' });
    const xml = buildWindowsToastXml({
      title: '该站立锻炼了（10 分钟）',
      body: '点击开始或推迟 & 放松',
      iconFileUri: 'file:///C:/MoveBit/app.png',
      launchUrl: startUrl,
      actions: [
        { label: '立刻开始', protocolUrl: startUrl },
        { label: '稍后 10 分钟', protocolUrl: snoozeUrl }
      ],
      silent: true
    });

    expect(xml).toContain('launch="movebit://action?cmd=start&amp;tier=macro&amp;rid=r1"');
    expect(xml).toContain('activationType="protocol"');
    expect(xml).toContain('content="稍后 10 分钟"');
    expect(xml).toContain('arguments="movebit://action?cmd=snooze&amp;tier=macro&amp;min=10&amp;rid=r1"');
    expect(xml).toContain('点击开始或推迟 &amp; 放松');
    expect(xml).toContain('<audio silent="true" />');
  });

  it('parses movebit:// snooze, start, and open actions from Windows argv including quoted/trailing-slash forms', () => {
    const snooze = parseProtocolAction([
      'MoveBit.exe',
      '--hidden',
      '"movebit://action/?cmd=snooze&tier=macro&min=10&rid=abc-1"'
    ]);
    expect(snooze).toEqual({
      cmd: 'snooze',
      tier: 'macro',
      minutes: 10,
      rid: 'abc-1'
    });

    const start = parseProtocolAction(['MoveBit.exe', 'movebit://action?cmd=start&tier=micro&rid=abc-2']);
    expect(start).toEqual({
      cmd: 'start',
      tier: 'micro',
      minutes: undefined,
      rid: 'abc-2'
    });

    const open = parseProtocolAction(['MoveBit.exe', 'movebit://action?cmd=open']);
    expect(open).toEqual({
      cmd: 'open',
      tier: 'micro',
      minutes: undefined,
      rid: undefined
    });

    expect(parseProtocolAction(['MoveBit.exe', '--hidden'])).toBeNull();
    expect(parseProtocolAction(['MoveBit.exe', 'movebit://action?cmd=unknown'])).toBeNull();
  });

  it('deduplicates repeated protocol activations and ignores superseded Action Center reminders', () => {
    const deduper = new ProtocolActionDeduplicator();
    deduper.markReminderIssued('rem-1');

    // First click on rem-1 succeeds
    expect(deduper.claim('rem-1')).toBe(true);
    // Duplicate activation (double-click or race) is ignored
    expect(deduper.claim('rem-1')).toBe(false);

    // Issue rem-2 then rem-3: stale rem-2 clicked later in Action Center must not hijack rem-3
    deduper.markReminderIssued('rem-2');
    deduper.markReminderIssued('rem-3');
    expect(deduper.claim('rem-2')).toBe(false);
    expect(deduper.claim('rem-3')).toBe(true);
    expect(deduper.claim('rem-3')).toBe(false);
  });
});
