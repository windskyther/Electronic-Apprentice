import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pencil,
  Pin,
  Search,
  Settings,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n/index.js';
import type { HomeConversation } from '../../store/db.js';

interface MobileDrawerProps {
  open: boolean;
  conversations: HomeConversation[];
  activeConversationId: string | null;
  routingByConv?: Record<string, boolean>;
  onClose: () => void;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onTogglePinConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => Promise<void>;
  onDeleteConversation: (id: string) => void;
  onOpenSettings: () => void;
}

const LONG_PRESS_MS = 420;
const MOVE_CANCEL_PX = 8;

function buildMatchSnippet(conv: HomeConversation, queryLower: string): string | null {
  if (!queryLower) return null;
  for (const msg of conv.messages) {
    const idx = msg.content.toLowerCase().indexOf(queryLower);
    if (idx >= 0) {
      const start = Math.max(0, idx - 18);
      const end = Math.min(msg.content.length, idx + queryLower.length + 42);
      const raw = msg.content.slice(start, end).replace(/\s+/g, ' ').trim();
      return `${start > 0 ? '…' : ''}${raw}${end < msg.content.length ? '…' : ''}`;
    }
  }
  return null;
}

/**
 * Android / Mobile full-height slide-out chat history drawer dedicated to the Home chat view:
 * - Focused exclusively on Pinned & Chats conversation lists
 * - In-place search across conversation titles and message contents
 * - Long-press on any chat row opens a clean, non-blurred floating 3-action menu (Pin / Rename / Delete)
 */
export function MobileDrawer({
  open,
  conversations,
  activeConversationId,
  routingByConv = {},
  onClose,
  onSelectConversation,
  onNewConversation,
  onTogglePinConversation,
  onRenameConversation,
  onDeleteConversation,
  onOpenSettings,
}: MobileDrawerProps) {
  const { t } = useI18n();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [contextMenu, setContextMenu] = useState<{
    conv: HomeConversation;
    top: number;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<HomeConversation | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef(false);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  useEffect(() => {
    if (!open) {
      clearLongPressTimer();
      setSearchOpen(false);
      setQuery('');
      setContextMenu(null);
      setRenameTarget(null);
    }
  }, [open]);

  useEffect(() => {
    return () => clearLongPressTimer();
  }, []);

  useEffect(() => {
    if (searchOpen && open) {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [searchOpen, open]);

  const queryLower = query.trim().toLowerCase();

  const filteredConversations = useMemo(() => {
    if (!queryLower) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(queryLower) ||
        c.messages.some((m) => m.content.toLowerCase().includes(queryLower))
    );
  }, [conversations, queryLower]);

  const pinnedChats = useMemo(
    () => filteredConversations.filter((c) => Boolean(c.pinned)),
    [filteredConversations]
  );
  const regularChats = useMemo(
    () => filteredConversations.filter((c) => !c.pinned),
    [filteredConversations]
  );

  const openActionMenuFor = (conv: HomeConversation, anchorTop: number) => {
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 760;
    const clampedTop = Math.max(64, Math.min(anchorTop + 36, viewportH - 180));
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // ignore vibration unsupported
      }
    }
    setContextMenu({ conv, top: clampedTop });
  };

  const renderChatRow = (conv: HomeConversation) => {
    const active = conv.id === activeConversationId;
    const snippet = queryLower ? buildMatchSnippet(conv, queryLower) : null;
    return (
      <div
        key={conv.id}
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          const rect = e.currentTarget.getBoundingClientRect();
          pressOriginRef.current = { x: e.clientX, y: e.clientY };
          suppressNextClickRef.current = false;
          clearLongPressTimer();
          pressOriginRef.current = { x: e.clientX, y: e.clientY };
          longPressTimerRef.current = window.setTimeout(() => {
            longPressTimerRef.current = null;
            suppressNextClickRef.current = true;
            openActionMenuFor(conv, rect.top);
          }, LONG_PRESS_MS);
        }}
        onPointerMove={(e) => {
          if (!pressOriginRef.current || longPressTimerRef.current === null) return;
          const dx = Math.abs(e.clientX - pressOriginRef.current.x);
          const dy = Math.abs(e.clientY - pressOriginRef.current.y);
          if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) {
            clearLongPressTimer();
          }
        }}
        onPointerUp={clearLongPressTimer}
        onPointerCancel={clearLongPressTimer}
        onContextMenu={(e) => {
          e.preventDefault();
          clearLongPressTimer();
          const rect = e.currentTarget.getBoundingClientRect();
          openActionMenuFor(conv, rect.top);
        }}
        onClick={() => {
          if (suppressNextClickRef.current) {
            suppressNextClickRef.current = false;
            return;
          }
          onSelectConversation(conv.id);
          onClose();
        }}
        className={`select-none [-webkit-touch-callout:none] flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 transition-colors cursor-pointer ${
          active
            ? 'bg-white text-[#1c1917] copilot-card-shadow'
            : 'text-[#3f3a36] active:bg-[#efeae4]'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {routingByConv[conv.id] && (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600 animate-pulse" />
            )}
            <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{conv.title}</span>
          </div>
          {snippet && (
            <div className="mt-0.5 truncate text-[11.5px] text-[#78716c]">{snippet}</div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {open && (
        <div
          onClick={onClose}
          className="animate-ea-fade-in fixed inset-0 z-40 bg-[#1c1917]/28 md:hidden"
        />
      )}
      <aside
        aria-hidden={!open}
        className={`fixed inset-y-0 left-0 z-50 flex w-[84vw] max-w-[320px] flex-col border-r border-[#e7e0d9] bg-[#faf6f2] shadow-2xl transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] md:hidden ${
          open ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        {/* In-drawer Chat Search Bar */}
        {searchOpen && (
          <div className="pt-safe shrink-0 px-4 pb-2">
            <div className="mt-1 flex items-center gap-2 rounded-full border border-[#1c1917] bg-white px-3.5 py-2 copilot-card-shadow">
              <Search className="h-3.5 w-3.5 shrink-0 text-[#78716c]" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.mobileSearchChatsPlaceholder}
                className="min-w-0 flex-1 bg-transparent text-xs text-[#1c1917] placeholder:text-[#9b938b] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (query) {
                    setQuery('');
                    searchInputRef.current?.focus();
                  } else {
                    setSearchOpen(false);
                  }
                }}
                aria-label="Close search"
                className="rounded-full p-0.5 text-[#78716c] hover:bg-[#f3eeea] hover:text-[#1c1917] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <div
          className={`${searchOpen ? '' : 'pt-safe'} min-h-0 flex-1 overflow-y-auto px-4 pb-24 space-y-5`}
        >
          {/* Pinned Conversations */}
          {pinnedChats.length > 0 && (
            <section className="pt-2 space-y-1">
              <div className="px-3 pb-1 text-xs font-semibold text-[#9b938b]">
                {t.mobilePinnedTitle}
              </div>
              {pinnedChats.map(renderChatRow)}
            </section>
          )}

          {/* Regular Chats */}
          <section className={`${pinnedChats.length === 0 ? 'pt-2' : ''} space-y-1`}>
            <div className="px-3 pb-1 text-xs font-semibold text-[#9b938b]">
              {t.homeChatsTitle}
            </div>
            {regularChats.length === 0 && pinnedChats.length === 0 ? (
              <div className="px-3 py-6 text-xs text-[#a8a29e]">
                {queryLower ? t.readerEmptyLinks : t.homeChatsEmpty}
              </div>
            ) : (
              regularChats.map(renderChatRow)
            )}
          </section>
        </div>

        {/* Bottom Floating Pill Controls */}
        <div className="pb-safe pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-[#faf6f2] via-[#faf6f2]/95 to-transparent px-4 pt-6 pb-4">
          <button
            type="button"
            onClick={() => {
              onNewConversation();
              onClose();
            }}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[#1c1917] px-5 py-2.5 text-sm font-medium text-white shadow-lg transition-transform active:scale-95 cursor-pointer"
          >
            <SquarePen className="h-4 w-4" />
            <span>{t.homeNewChat}</span>
          </button>

          <div className="pointer-events-auto flex items-center rounded-full border border-[#e7e0d9] bg-white p-1 shadow-md">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => {
                  const next = !prev;
                  if (!next) setQuery('');
                  return next;
                });
              }}
              aria-label="Search"
              className={`flex h-9 w-10 items-center justify-center rounded-full transition-colors cursor-pointer ${
                searchOpen
                  ? 'bg-[#1c1917] text-white'
                  : 'text-[#44403c] active:bg-[#f3eeea]'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onClose();
              }}
              aria-label={t.settingsTitle}
              className="flex h-9 w-10 items-center justify-center rounded-full text-[#44403c] transition-colors active:bg-[#f3eeea] cursor-pointer"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Long-Press Floating 3-Action Menu (Strictly NO backdrop blur) */}
      {contextMenu && (
        <div
          onClick={() => setContextMenu(null)}
          className="animate-ea-fade-in fixed inset-0 z-[60] bg-[#1c1917]/28 md:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ top: contextMenu.top }}
            className="animate-ea-modal fixed left-4 w-[72vw] max-w-[264px]"
          >
            {/* 3-Action Menu Card: Pin / Rename / Delete */}
            <div className="overflow-hidden rounded-2xl border border-[#e7e0d9] bg-white shadow-xl divide-y divide-[#f0eae4]">
              <button
                type="button"
                onClick={() => {
                  onTogglePinConversation(contextMenu.conv.id);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[14px] font-medium text-[#1c1917] transition-colors active:bg-[#f5f0eb] cursor-pointer"
              >
                <Pin className="h-4 w-4 text-[#57534e]" />
                <span>{contextMenu.conv.pinned ? t.mobileUnpinChat : t.mobilePinChat}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = contextMenu.conv;
                  setContextMenu(null);
                  setRenameTarget(target);
                  setRenameDraft(target.title);
                }}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[14px] font-medium text-[#1c1917] transition-colors active:bg-[#f5f0eb] cursor-pointer"
              >
                <Pencil className="h-4 w-4 text-[#57534e]" />
                <span>{t.mobileRenameChat}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onDeleteConversation(contextMenu.conv.id);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[14px] font-medium text-rose-600 transition-colors active:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>{t.homeDeleteChat}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Rename Dialog (No backdrop blur) */}
      {renameTarget && (
        <div
          onClick={() => setRenameTarget(null)}
          className="animate-ea-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-[#1c1917]/32 p-5 md:hidden"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!renameDraft.trim()) return;
              await onRenameConversation(renameTarget.id, renameDraft.trim());
              setRenameTarget(null);
            }}
            className="animate-ea-modal w-full max-w-[320px] overflow-hidden rounded-3xl border border-[#e7e0d9] bg-[#faf6f2] shadow-2xl"
          >
            <div className="border-b border-[#e7e0d9] bg-white px-5 py-3.5 text-sm font-semibold text-[#1c1917]">
              {t.mobileRenameChat}
            </div>
            <div className="p-4">
              <input
                type="text"
                autoFocus
                required
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                placeholder={t.mobileRenamePlaceholder}
                className="w-full rounded-xl border border-[#e7e0d9] bg-white px-3.5 py-2.5 text-sm text-[#1c1917] focus:border-[#1c1917] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-[#e7e0d9] bg-white px-4 py-3">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="rounded-full px-4 py-1.5 text-xs font-medium text-[#6e6760] active:bg-[#f3eeea] cursor-pointer"
              >
                {t.settingsCancel}
              </button>
              <button
                type="submit"
                disabled={!renameDraft.trim()}
                className="rounded-full bg-[#1c1917] px-4 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
              >
                {t.courseSaveBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
