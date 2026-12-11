import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Camera,
  Check,
  Laptop,
  Loader2,
  RefreshCw,
  Send,
  Smartphone,
  Unplug,
  Wifi,
  X,
} from 'lucide-react';
import {
  LanDirectAdapter,
  flushOfflineQueue,
  type ConflictResolutionStrategy,
  type HandoffStatePayload,
  type StudyCapture,
  type SyncConflictItem,
  type SyncDeviceInfo,
  type SyncEnvelope,
} from '@core/index.js';
import { useI18n } from '../../i18n/index.js';
import {
  getDesktopLanSyncStatus,
  isTauriRuntime,
  publishDesktopLanEnvelope,
  startDesktopLanSync,
  stopDesktopLanSync,
  type LanSyncStatus,
} from '../../platform/desktop.js';
import type { StudySession } from '../../store/db.js';
import { QrCodeSvg } from './QrCodeSvg.js';

interface SyncRelayModalProps {
  open: boolean;
  currentHandoff: HandoffStatePayload;
  latestCapture: StudyCapture | null;
  activeSession: StudySession | null;
  offlineQueue: SyncEnvelope[];
  conflicts: SyncConflictItem[];
  onClose: () => void;
  onReceiveEnvelope: (envelope: SyncEnvelope) => Promise<string>;
  onQueueEnvelope: (envelope: SyncEnvelope) => void;
  onSetOfflineQueue: (queue: SyncEnvelope[]) => void;
  onResolveConflict: (conflictId: string, strategy: ConflictResolutionStrategy) => Promise<void>;
}

const LAST_PEER_KEY = 'gf_last_lan_peer';

function loadLastPeer(): { host: string; port: string; pin: string } {
  if (typeof window === 'undefined') return { host: '', port: '17890', pin: '' };
  try {
    const params = new URLSearchParams(window.location.search);
    const qHost = params.get('syncHost');
    const qPin = params.get('syncPin');
    const qPort = params.get('syncPort');
    if (qHost && qPin) {
      return { host: qHost, port: qPort || '17890', pin: qPin };
    }
    const raw = window.localStorage.getItem(LAST_PEER_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<{ host: string; port: string; pin: string }>) : {};
    return {
      host: parsed.host ?? '',
      port: parsed.port ?? '17890',
      pin: parsed.pin ?? '',
    };
  } catch {
    return { host: '', port: '17890', pin: '' };
  }
}

export function SyncRelayModal({
  open,
  currentHandoff,
  latestCapture,
  activeSession,
  offlineQueue,
  conflicts,
  onClose,
  onReceiveEnvelope,
  onQueueEnvelope,
  onSetOfflineQueue,
  onResolveConflict,
}: SyncRelayModalProps) {
  const { lang, t } = useI18n();
  const isDesktop = isTauriRuntime();
  const lanAdapterRef = useRef<LanDirectAdapter>(new LanDirectAdapter());

  const [hostStatus, setHostStatus] = useState<LanSyncStatus | null>(null);
  const [hostBusy, setHostBusy] = useState(false);

  const initialPeer = useMemo(() => loadLastPeer(), []);
  const [peerHost, setPeerHost] = useState(initialPeer.host);
  const [peerPort, setPeerPort] = useState(initialPeer.port);
  const [peerPin, setPeerPin] = useState(initialPeer.pin);
  const [connectedPeer, setConnectedPeer] = useState<SyncDeviceInfo | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrMsg(null);
    if (isDesktop) {
      void getDesktopLanSyncStatus().then((st) => {
        if (st) setHostStatus(st);
      });
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isDesktop, onClose]);

  if (!open) return null;

  const qrPayload =
    hostStatus?.running
      ? JSON.stringify({
          app: 'ge-fera',
          host: hostStatus.ip,
          port: hostStatus.port,
          pin: hostStatus.pin,
        })
      : '';

  const handleToggleHost = async () => {
    setHostBusy(true);
    setErrMsg(null);
    try {
      if (hostStatus?.running) {
        await stopDesktopLanSync();
        const st = await getDesktopLanSyncStatus();
        setHostStatus(st);
        setStatusMsg(null);
      } else {
        const st = await startDesktopLanSync();
        setHostStatus(st);
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setHostBusy(false);
    }
  };

  const handleConnectPeer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!peerHost.trim() || !peerPin.trim()) return;
    setConnecting(true);
    setErrMsg(null);
    setStatusMsg(null);
    try {
      const portNum = Number.parseInt(peerPort, 10) || 17890;
      const peer = await lanAdapterRef.current.connect({
        host: peerHost.trim(),
        port: portNum,
        pin: peerPin.trim(),
      });
      setConnectedPeer(peer);
      try {
        window.localStorage.setItem(
          LAST_PEER_KEY,
          JSON.stringify({ host: peerHost.trim(), port: String(portNum), pin: peerPin.trim() })
        );
      } catch {
        // ignore
      }
      // Auto-flush any offline queued payloads upon reconnect
      if (offlineQueue.length > 0) {
        const res = await flushOfflineQueue(offlineQueue, lanAdapterRef.current);
        onSetOfflineQueue(res.remaining);
        if (res.sentIds.length > 0) {
          setStatusMsg(
            lang === 'en'
              ? `Connected & flushed ${res.sentIds.length} queued item(s)`
              : `已连接，并自动续传 ${res.sentIds.length} 条离线队列`
          );
        }
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await lanAdapterRef.current.disconnect();
    setConnectedPeer(null);
  };

  const sendOrPublishEnvelope = async (envelope: SyncEnvelope) => {
    setBusyAction(true);
    setErrMsg(null);
    setStatusMsg(null);
    try {
      if (isDesktop && hostStatus?.running && !connectedPeer) {
        const count = await publishDesktopLanEnvelope(JSON.stringify(envelope));
        setHostStatus((prev) => (prev ? { ...prev, queuedOutgoing: count } : prev));
        setStatusMsg(
          lang === 'en'
            ? 'Ready for mobile pull'
            : '已发布接力包，手机端点击「拉取接力」即可续学'
        );
        return;
      }
      const res = await lanAdapterRef.current.sendEnvelope(envelope);
      if (res.ok) {
        setStatusMsg(lang === 'en' ? 'Sent directly over LAN' : '已通过局域网直连发送');
      } else {
        onQueueEnvelope(envelope);
        setErrMsg(
          lang === 'en'
            ? 'Peer offline — saved to offline retry queue'
            : '对端离线或未连接，已自动存入断网续传队列'
        );
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handlePullFromPeer = async () => {
    setBusyAction(true);
    setErrMsg(null);
    setStatusMsg(null);
    try {
      const envelopes = await lanAdapterRef.current.pullEnvelopes();
      if (envelopes.length === 0) {
        setStatusMsg(lang === 'en' ? 'No pending relay items' : '暂无新的跨端接力');
        return;
      }
      let lastToast = '';
      for (const env of envelopes) {
        lastToast = await onReceiveEnvelope(env);
      }
      setStatusMsg(lastToast);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleFlushQueue = async () => {
    if (offlineQueue.length === 0) return;
    setBusyAction(true);
    setErrMsg(null);
    try {
      const res = await flushOfflineQueue(offlineQueue, lanAdapterRef.current);
      onSetOfflineQueue(res.remaining);
      setStatusMsg(
        res.sentIds.length > 0
          ? lang === 'en'
            ? `Flushed ${res.sentIds.length} queued item(s)`
            : `成功续传 ${res.sentIds.length} 条记录`
          : lang === 'en'
            ? 'Still offline — kept in queue'
            : '对端仍未连接，已保留在队列中'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const makeEnvelope = (kind: SyncEnvelope['kind']): SyncEnvelope | null => {
    const sourceDevice = isDesktop ? hostStatus?.deviceName || 'Windows PC' : 'Android / Mobile';
    const base = {
      id: `env_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      sourceDevice,
      createdAt: Date.now(),
    };
    if (kind === 'handoff_state') {
      return { ...base, handoff: currentHandoff };
    }
    if (kind === 'capture_push') {
      if (!latestCapture) return null;
      return { ...base, capture: latestCapture };
    }
    if (kind === 'session_snapshot') {
      if (!activeSession) return null;
      return {
        ...base,
        sessionSnapshot: {
          id: activeSession.id,
          courseId: activeSession.courseId,
          title: activeSession.title,
          presetId: activeSession.presetId,
          brain: activeSession.brain,
          questions: activeSession.questions,
          updatedAt: activeSession.updatedAt,
        },
      };
    }
    return null;
  };

  return (
    <div
      onClick={onClose}
      className="animate-ea-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#1c1917]/35 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-ea-modal flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#e7e0d9] bg-[#faf6f2] shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#e7e0d9] bg-white px-5 py-4">
          <div className="flex items-center gap-2">
            <Wifi className="h-4 w-4 text-teal-700" />
            <h3 className="text-sm font-semibold text-[#1c1917]">{t.syncTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#78716c] hover:bg-[#f3eeea] hover:text-[#1c1917] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4">
          {/* Status / Error banners */}
          {statusMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
              {errMsg}
            </div>
          )}

          {/* Conflict Resolution Diff Cards */}
          {conflicts.length > 0 && (
            <div className="space-y-3">
              {conflicts.map((conflict) => (
                <div
                  key={conflict.id}
                  className="rounded-2xl border border-amber-300 bg-amber-50/80 p-4 space-y-3"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
                    <AlertTriangle className="h-4 w-4 text-amber-700" />
                    <span>
                      {t.syncConflictTitle} · {conflict.title}
                    </span>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#e7e0d9] bg-white p-2.5">
                      <div className="mb-1 text-[10.5px] font-semibold text-[#78716c]">
                        {t.syncKeepLocal}
                      </div>
                      <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] text-[#1c1917]">
                        {conflict.localMarkdown}
                      </pre>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-white p-2.5">
                      <div className="mb-1 text-[10.5px] font-semibold text-amber-800">
                        {t.syncUseRemote}
                      </div>
                      <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] text-[#1c1917]">
                        {conflict.remoteMarkdown}
                      </pre>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {(
                      [
                        { id: 'keep_local', label: t.syncKeepLocal },
                        { id: 'use_remote', label: t.syncUseRemote },
                        { id: 'merge_both', label: t.syncMergeBoth },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void onResolveConflict(conflict.id, opt.id as ConflictResolutionStrategy)}
                        className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          opt.id === 'merge_both'
                            ? 'bg-[#1c1917] text-white hover:bg-[#332e2b]'
                            : 'border border-[#e7e0d9] bg-white text-[#1c1917] hover:border-[#1c1917]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Windows Desktop Host Card */}
          {isDesktop && (
            <div className="rounded-2xl border border-[#e7e0d9] bg-white p-4 copilot-card-shadow space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1c1917]">
                  <Laptop className="h-4 w-4 text-[#44403c]" />
                  <span>{hostStatus?.running ? t.syncHostOnline : hostStatus?.deviceName || 'Windows PC'}</span>
                </div>
                <button
                  type="button"
                  disabled={hostBusy}
                  onClick={() => void handleToggleHost()}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    hostStatus?.running
                      ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'bg-[#1c1917] text-white hover:bg-[#332e2b]'
                  }`}
                >
                  {hostBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {hostStatus?.running ? t.syncStopHost : t.syncStartHost}
                </button>
              </div>

              {hostStatus?.running && (
                <div className="flex flex-col items-center gap-4 pt-1 sm:flex-row">
                  <QrCodeSvg value={qrPayload} size={136} />
                  <div className="flex-1 space-y-2 text-xs">
                    <div className="rounded-xl bg-[#faf6f2] px-3 py-2 font-mono text-[#1c1917]">
                      {hostStatus.ip}:{hostStatus.port}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[#78716c]">PIN</span>
                      <span className="rounded-lg bg-[#1c1917] px-2.5 py-1 font-mono text-sm font-bold tracking-widest text-white">
                        {hostStatus.pin}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Client Pair / Connect Card (Android / Web / Secondary PC) */}
          {!isDesktop && (
            <div className="rounded-2xl border border-[#e7e0d9] bg-white p-4 copilot-card-shadow space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1c1917]">
                  <Smartphone className="h-4 w-4 text-[#44403c]" />
                  <span>{connectedPeer ? connectedPeer.name : t.syncPairBtn}</span>
                </div>
                {connectedPeer && (
                  <button
                    type="button"
                    onClick={() => void handleDisconnect()}
                    className="inline-flex items-center gap-1 rounded-full border border-[#e7e0d9] px-2.5 py-1 text-[11px] text-[#57534e] hover:border-rose-400 hover:text-rose-700 cursor-pointer"
                  >
                    <Unplug className="h-3 w-3" />
                    {t.syncDisconnectBtn}
                  </button>
                )}
              </div>

              {!connectedPeer && (
                <form onSubmit={(e) => void handleConnectPeer(e)} className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={peerHost}
                      onChange={(e) => setPeerHost(e.target.value)}
                      placeholder={t.syncHostIpPlaceholder}
                      className="col-span-2 rounded-xl border border-[#e7e0d9] bg-[#faf6f2] px-3 py-2 font-mono text-xs text-[#1c1917] focus:border-[#1c1917] focus:bg-white focus:outline-none"
                    />
                    <input
                      type="text"
                      value={peerPort}
                      onChange={(e) => setPeerPort(e.target.value)}
                      placeholder="17890"
                      className="rounded-xl border border-[#e7e0d9] bg-[#faf6f2] px-3 py-2 font-mono text-xs text-[#1c1917] focus:border-[#1c1917] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={peerPin}
                      onChange={(e) => setPeerPin(e.target.value)}
                      placeholder={t.syncPinPlaceholder}
                      className="flex-1 rounded-xl border border-[#e7e0d9] bg-[#faf6f2] px-3 py-2 font-mono text-xs tracking-widest text-[#1c1917] focus:border-[#1c1917] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={connecting}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1c1917] px-4 py-2 text-xs font-medium text-white hover:bg-[#332e2b] disabled:opacity-50 cursor-pointer"
                    >
                      {connecting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {t.syncPairBtn}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* 3 Relay Scenarios Action Bar */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => {
                const env = makeEnvelope('handoff_state');
                if (env) void sendOrPublishEnvelope(env);
              }}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#e7e0d9] bg-white px-3 py-3 text-xs font-medium text-[#1c1917] copilot-card-shadow hover:border-[#1c1917] disabled:opacity-45 transition-colors cursor-pointer"
            >
              <Send className="h-3.5 w-3.5 text-teal-700" />
              {t.syncPushHandoff}
            </button>

            <button
              type="button"
              disabled={busyAction || !latestCapture}
              onClick={() => {
                const env = makeEnvelope('capture_push');
                if (env) void sendOrPublishEnvelope(env);
              }}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#e7e0d9] bg-white px-3 py-3 text-xs font-medium text-[#1c1917] copilot-card-shadow hover:border-[#1c1917] disabled:opacity-45 transition-colors cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5 text-sky-700" />
              {t.syncPushBoard}
            </button>

            <button
              type="button"
              disabled={busyAction || !activeSession}
              onClick={() => {
                const env = makeEnvelope('session_snapshot');
                if (env) void sendOrPublishEnvelope(env);
              }}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#e7e0d9] bg-white px-3 py-3 text-xs font-medium text-[#1c1917] copilot-card-shadow hover:border-[#1c1917] disabled:opacity-45 transition-colors cursor-pointer"
            >
              <Brain className="h-3.5 w-3.5 text-amber-700" />
              {t.syncPushBrain}
            </button>

            {connectedPeer && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handlePullFromPeer()}
                className="col-span-2 sm:col-span-3 flex items-center justify-center gap-1.5 rounded-2xl bg-[#1c1917] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#332e2b] disabled:opacity-45 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busyAction ? 'animate-spin' : ''}`} />
                {t.syncPullNow}
              </button>
            )}
          </div>

          {/* Offline Retry Queue Strip */}
          {offlineQueue.length > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/75 px-4 py-2.5 text-xs text-amber-950">
              <span>{t.syncOfflineQueue(offlineQueue.length)}</span>
              <button
                type="button"
                disabled={busyAction || !connectedPeer}
                onClick={() => void handleFlushQueue()}
                className="rounded-full bg-[#1c1917] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#332e2b] disabled:opacity-45 cursor-pointer"
              >
                {t.syncFlushQueue}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
