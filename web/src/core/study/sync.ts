import type { ApprenticeBrain, ExamQuestion } from '../brain/schema.js';
import type { StudyAnnotation, StudyCapture } from './types.js';

export type SyncTransportKind = 'lan_direct';

export type SyncPayloadKind =
  | 'capture_push'
  | 'handoff_state'
  | 'session_snapshot'
  | 'annotation_push';

export interface SyncDeviceInfo {
  id: string;
  name: string;
  platform: 'windows' | 'android' | 'web';
  address?: string;
  port?: number;
  transport: SyncTransportKind;
}

export interface HandoffStatePayload {
  activeView: 'today' | 'courses' | 'reader' | 'apprentice';
  courseId?: string | null;
  courseName?: string;
  documentId?: string | null;
  documentName?: string;
  location?: string | null;
  sessionId?: string | null;
  sessionTitle?: string;
  updatedAt: number;
}

export interface SessionSnapshotPayload {
  id: string;
  courseId?: string;
  title: string;
  presetId: string | null;
  brain: ApprenticeBrain;
  questions: ExamQuestion[];
  updatedAt: number;
}

export interface SyncEnvelope {
  id: string;
  kind: SyncPayloadKind;
  sourceDevice: string;
  createdAt: number;
  capture?: StudyCapture;
  annotation?: StudyAnnotation;
  handoff?: HandoffStatePayload;
  sessionSnapshot?: SessionSnapshotPayload;
}

export interface SyncConflictItem {
  id: string;
  entityType: 'capture';
  entityId: string;
  title: string;
  localMarkdown: string;
  remoteMarkdown: string;
  localUpdatedAt: number;
  remoteUpdatedAt: number;
  remoteCapture: StudyCapture;
}

export type ConflictResolutionStrategy = 'keep_local' | 'use_remote' | 'merge_both';

/**
 * Detects whether an incoming capture conflicts with a locally modified copy of the same capture.
 */
export function detectCaptureConflict(
  local: StudyCapture | undefined,
  remote: StudyCapture
): SyncConflictItem | null {
  if (!local) return null;
  const localBody = local.extractedMarkdown.trim();
  const remoteBody = remote.extractedMarkdown.trim();
  if (localBody === remoteBody && local.title.trim() === remote.title.trim()) {
    return null;
  }
  // If both sides changed content independently, surface a visual Diff conflict instead of silently overwriting
  return {
    id: `conflict_${remote.id}_${Date.now()}`,
    entityType: 'capture',
    entityId: remote.id,
    title: remote.title || local.title,
    localMarkdown: local.extractedMarkdown,
    remoteMarkdown: remote.extractedMarkdown,
    localUpdatedAt: local.updatedAt,
    remoteUpdatedAt: remote.updatedAt,
    remoteCapture: remote,
  };
}

/**
 * Resolves a capture sync conflict according to the student's chosen strategy.
 */
export function resolveCaptureConflict(
  local: StudyCapture,
  remote: StudyCapture,
  strategy: ConflictResolutionStrategy
): StudyCapture {
  const now = Date.now();
  if (strategy === 'keep_local') {
    return { ...local, updatedAt: now };
  }
  if (strategy === 'use_remote') {
    return { ...remote, updatedAt: now };
  }
  // Merge both versions clearly with separator so zero notes are lost
  const mergedMarkdown =
    local.extractedMarkdown.trim() === remote.extractedMarkdown.trim()
      ? local.extractedMarkdown
      : `${local.extractedMarkdown.trim()}\n\n---\n\n${remote.extractedMarkdown.trim()}`;
  return {
    ...local,
    title: remote.title || local.title,
    extractedMarkdown: mergedMarkdown,
    mediaDataUrl: local.mediaDataUrl ?? remote.mediaDataUrl,
    verified: local.verified && remote.verified,
    updatedAt: now,
  };
}

/**
 * Cross-device interconnect abstraction.
 * - LanDirectAdapter: zero-cloud local Wi-Fi HTTP relay (works on any Android + Windows PC)
 */
export interface InterconnectTransport {
  readonly kind: SyncTransportKind;
  isAvailable(): boolean;
  discoverDevices(): Promise<SyncDeviceInfo[]>;
  connect(target: { host: string; port: number; pin: string }): Promise<SyncDeviceInfo>;
  sendEnvelope(envelope: SyncEnvelope): Promise<{ ok: boolean; queued?: boolean; error?: string }>;
  pullEnvelopes(): Promise<SyncEnvelope[]>;
  disconnect(): Promise<void>;
}

export class LanDirectAdapter implements InterconnectTransport {
  readonly kind: SyncTransportKind = 'lan_direct';
  private endpoint: { baseUrl: string; pin: string } | null = null;
  private readonly fetchImpl: typeof fetch;

  constructor(fetchImpl?: typeof fetch) {
    this.fetchImpl = fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  isAvailable(): boolean {
    return true;
  }

  async discoverDevices(): Promise<SyncDeviceInfo[]> {
    // Browser/WebView LAN discovery relies on QR / manual IP:port pairing
    return [];
  }

  async connect(target: { host: string; port: number; pin: string }): Promise<SyncDeviceInfo> {
    const cleanHost = target.host.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const baseUrl = `http://${cleanHost}:${target.port}`;
    const res = await this.fetchImpl(`${baseUrl}/api/sync/info`, {
      method: 'GET',
      headers: { 'X-GeFera-Pin': target.pin.trim() },
    });
    if (!res.ok) {
      throw new Error(`配对失败 (${res.status})`);
    }
    const info = (await res.json()) as {
      deviceName?: string;
      ip?: string;
      port?: number;
      authOk?: boolean;
    };
    if (info.authOk === false) {
      throw new Error('配对码不正确');
    }
    this.endpoint = { baseUrl, pin: target.pin.trim() };
    return {
      id: `lan_${cleanHost}_${target.port}`,
      name: info.deviceName || 'Windows PC',
      platform: 'windows',
      address: info.ip || cleanHost,
      port: info.port || target.port,
      transport: 'lan_direct',
    };
  }

  async sendEnvelope(
    envelope: SyncEnvelope
  ): Promise<{ ok: boolean; queued?: boolean; error?: string }> {
    if (!this.endpoint) {
      return { ok: false, queued: true, error: '尚未连接目标设备' };
    }
    try {
      const res = await this.fetchImpl(`${this.endpoint.baseUrl}/api/sync/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-GeFera-Pin': this.endpoint.pin,
        },
        body: JSON.stringify(envelope),
      });
      if (!res.ok) {
        return { ok: false, queued: true, error: `发送失败 (${res.status})` };
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        queued: true,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async pullEnvelopes(): Promise<SyncEnvelope[]> {
    if (!this.endpoint) return [];
    const res = await this.fetchImpl(`${this.endpoint.baseUrl}/api/sync/pull`, {
      method: 'GET',
      headers: { 'X-GeFera-Pin': this.endpoint.pin },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { envelopes?: SyncEnvelope[] };
    return Array.isArray(data.envelopes) ? data.envelopes : [];
  }

  async disconnect(): Promise<void> {
    this.endpoint = null;
  }
}

/**
 * Pure offline queue manager (supports weak-network caching & automatic replay on reconnect).
 */
export function enqueueSyncEnvelope(queue: SyncEnvelope[], item: SyncEnvelope): SyncEnvelope[] {
  const deduped = queue.filter((q) => q.id !== item.id);
  return [...deduped, item].slice(-50);
}

export async function flushOfflineQueue(
  queue: SyncEnvelope[],
  transport: InterconnectTransport
): Promise<{ sentIds: string[]; remaining: SyncEnvelope[] }> {
  const sentIds: string[] = [];
  const remaining: SyncEnvelope[] = [];
  for (const item of queue) {
    const res = await transport.sendEnvelope(item);
    if (res.ok) {
      sentIds.push(item.id);
    } else {
      remaining.push(item);
    }
  }
  return { sentIds, remaining };
}
