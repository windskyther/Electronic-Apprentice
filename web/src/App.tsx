import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Brain,
  ClipboardCheck,
  Download,
  FileText,
  FolderKanban,
  Loader2,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Minimize2,
  Network,
  PanelLeft,
  Pin,
  RotateCcw,
  ScanText,
  Settings,
  SquarePen,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { isCardDue } from '@core/index.js';
import {
  ApprenticeAvatar,
  ApprenticeMark,
  getKnowledgeStage,
} from './components/ApprenticeAvatar/ApprenticeAvatar.js';
import { BrainGraph } from './components/BrainGraph/BrainGraph.js';
import { GeFeraMonogram, GeFeraWordmark } from './components/Brand/GeFeraWordmark.js';
import { CaptureReviewDrawer } from './components/Capture/CaptureReviewDrawer.js';
import { ChatPanel } from './components/ChatPanel/ChatPanel.js';
import { CourseWorkspace } from './components/CourseWorkspace/CourseWorkspace.js';
import { ExamPanel } from './components/ExamPanel/ExamPanel.js';
import { HomeChat } from './components/HomeChat/HomeChat.js';
import { NewSessionModal } from './components/Modals/NewSessionModal.js';
import { ResetBrainModal } from './components/Modals/ResetBrainModal.js';
import { SettingsModal } from './components/Modals/SettingsModal.js';
import { ReaderWorkspace } from './components/ReaderWorkspace/ReaderWorkspace.js';
import {
  isTauriRuntime,
  setDesktopAlwaysOnTop,
  subscribeCrossWindowSync,
  subscribeMiniWindowClosed,
  toggleDesktopMiniWindow,
} from './platform/desktop.js';
import { useI18n } from './i18n/index.js';
import { PRESET_SCENARIOS } from './presets/index.js';
import { useAppStore, type AppView } from './store/useAppStore.js';

const DEFAULT_BRAIN_WIDTH = 420;
const MIN_BRAIN_WIDTH = 280;
const MIN_CENTER_WIDTH = 360;
const BRAIN_WIDTH_STORAGE_KEY = 'ea_brain_panel_width';

const VIEW_ORDER: Record<AppView, number> = {
  today: 0,
  courses: 1,
  reader: 2,
  apprentice: 3,
};
const VIEW_SLIDE_DURATION_MS = 430;

function loadInitialBrainWidth(): number {
  if (typeof window === 'undefined') return DEFAULT_BRAIN_WIDTH;
  try {
    const raw = window.localStorage.getItem(BRAIN_WIDTH_STORAGE_KEY);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed >= MIN_BRAIN_WIDTH) {
      return Math.round(parsed);
    }
  } catch {
    // ignore storage access errors
  }
  return DEFAULT_BRAIN_WIDTH;
}

export default function App() {
  const {
    initialized,
    courses,
    sessions,
    documents,
    annotations,
    captures,
    connections,
    dismissedConnectionKeys,
    reviewCards,
    dismissedReviewIds,
    homeConversations,
    activeHomeConversationId,
    homeMessages,
    activeView,
    activeCourseId,
    activeDocumentId,
    readerTargetLocation,
    activeSessionId,
    activeCaptureId,
    settings,
    activeTab,
    isTeaching,
    isExamining,
    isGeneratingQuestions,
    isExtractingOutline,
    isAssistingReader,
    isRoutingHome,
    isAnalyzingCapture,
    streamingHomeReply,
    streamingTeachingReply,
    errorBanner,
    highlightedMessageId,
    highlightedNodeId,
    activeBlamedRuleIds,
    activeBlamedConceptIds,
    selectedQuestionId,
    draftTeachingText,
    init,
    syncFromStorage,
    setActiveView,
    setActiveTab,
    setDraftTeachingText,
    clearError,
    sendHomeMessage,
    selectHomeConversation,
    startNewHomeConversation,
    deleteHomeConversation,
    clearHomeMessages,
    selectCourse,
    createCourse,
    deleteCourse,
    openDocumentInReader,
    addDocumentsToCourse,
    getDocumentBlob,
    assistReaderSelection,
    addAnnotation,
    updateAnnotation,
    deleteAnnotation,
    addConnection,
    deleteConnection,
    dismissAutoConnection,
    addQuickNoteCapture,
    openCaptureInspector,
    captureBoardImage,
    updateCapture,
    checkHandwritingSketch,
    launchApprenticeFromCapture,
    deleteCapture,
    gradeReviewCard,
    dismissReviewCard,
    launchApprenticeFromDocument,
    selectSession,
    createSessionFromPreset,
    createFreeTalkSession,
    createCustomSession,
    attachDocumentsToSession,
    extractOutlinesForSession,
    removeDocument,
    deleteSession,
    resetSessionsByIds,
    sendTeaching,
    runExam,
    generateExamQuestionFromBrain,
    addCustomQuestion,
    selectQuestion,
    focusMessage,
    clearHighlightedMessage,
    focusGraphNode,
    updateSettings,
    testConnection,
    exportActiveSessionJson,
    importSessionJson,
  } = useAppStore();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [chatHistoryOpen, setChatHistoryOpen] = useState(false);
  const chatHoverTimerRef = useRef<number | null>(null);
  const [brainPanelOpen, setBrainPanelOpen] = useState(false);
  const [userToggledBrain, setUserToggledBrain] = useState(false);
  const [brainWidth, setBrainWidth] = useState<number>(loadInitialBrainWidth);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [isResizingBrain, setIsResizingBrain] = useState(false);
  const [brainResizeTick, setBrainResizeTick] = useState(0);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [landingDraft, setLandingDraft] = useState('');
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [miniMode, setMiniMode] = useState(false);
  const [displayedView, setDisplayedView] = useState<AppView>(activeView);
  const [viewTransition, setViewTransition] = useState<{
    id: number;
    from: AppView;
    direction: 'up' | 'down';
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDesktop = isTauriRuntime();
  const isMobileViewport = viewportWidth < 768;
  const { lang, t } = useI18n();

  if (activeView !== displayedView) {
    setDisplayedView(activeView);
    if (initialized) {
      const direction = VIEW_ORDER[activeView] >= VIEW_ORDER[displayedView] ? 'up' : 'down';
      setViewTransition((prev) => ({
        id: (prev?.id ?? 0) + 1,
        from: displayedView,
        direction,
      }));
    }
  }

  useEffect(() => {
    if (!viewTransition) return;
    const timer = window.setTimeout(() => {
      setViewTransition(null);
    }, VIEW_SLIDE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [viewTransition?.id]);

  useEffect(() => {
    return () => {
      if (chatHoverTimerRef.current !== null) {
        window.clearTimeout(chatHoverTimerRef.current);
      }
    };
  }, []);

  const openChatHistory = () => {
    if (chatHoverTimerRef.current !== null) {
      window.clearTimeout(chatHoverTimerRef.current);
      chatHoverTimerRef.current = null;
    }
    setChatHistoryOpen(true);
  };

  const scheduleCloseChatHistory = () => {
    if (chatHoverTimerRef.current !== null) {
      window.clearTimeout(chatHoverTimerRef.current);
    }
    chatHoverTimerRef.current = window.setTimeout(() => {
      chatHoverTimerRef.current = null;
      setChatHistoryOpen(false);
    }, 170);
  };

  const closeChatHistoryNow = () => {
    if (chatHoverTimerRef.current !== null) {
      window.clearTimeout(chatHoverTimerRef.current);
      chatHoverTimerRef.current = null;
    }
    setChatHistoryOpen(false);
  };

  useEffect(() => {
    if (activeView !== 'today') {
      closeChatHistoryNow();
    }
  }, [activeView]);

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.title = t.appTitle;
  }, [lang, t.appTitle]);

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    const unsubSync = subscribeCrossWindowSync(() => {
      void syncFromStorage();
    });
    const unsubMini = subscribeMiniWindowClosed(() => {
      setMiniMode(false);
    });
    return () => {
      unsubSync();
      unsubMini();
    };
  }, [syncFromStorage]);

  useEffect(() => {
    const handleWindowResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, []);

  const maxBrainWidth = Math.max(
    MIN_BRAIN_WIDTH,
    Math.min(
      Math.floor(viewportWidth * 0.68),
      viewportWidth - 62 - (sidebarOpen ? 244 : 0) - MIN_CENTER_WIDTH
    )
  );
  const clampedBrainWidth = Math.min(maxBrainWidth, Math.max(MIN_BRAIN_WIDTH, brainWidth));

  const handleBrainResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = clampedBrainWidth;
    let latestWidth = startWidth;

    setIsResizingBrain(true);
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onPointerMove = (moveEvent: PointerEvent) => {
      const delta = startX - moveEvent.clientX;
      const limit = Math.max(
        MIN_BRAIN_WIDTH,
        Math.min(
          Math.floor(window.innerWidth * 0.68),
          window.innerWidth - 62 - (sidebarOpen ? 244 : 0) - MIN_CENTER_WIDTH
        )
      );
      latestWidth = Math.round(Math.min(limit, Math.max(MIN_BRAIN_WIDTH, startWidth + delta)));
      setBrainWidth(latestWidth);
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      setIsResizingBrain(false);
      setBrainResizeTick((tick) => tick + 1);
      try {
        window.localStorage.setItem(BRAIN_WIDTH_STORAGE_KEY, String(latestWidth));
      } catch {
        // ignore storage errors
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const handleBrainResizeReset = () => {
    setBrainWidth(DEFAULT_BRAIN_WIDTH);
    setBrainResizeTick((tick) => tick + 1);
    try {
      window.localStorage.setItem(BRAIN_WIDTH_STORAGE_KEY, String(DEFAULT_BRAIN_WIDTH));
    } catch {
      // ignore storage errors
    }
  };

  const activeCapture = activeCaptureId
    ? captures.find((c) => c.id === activeCaptureId) ?? null
    : null;
  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;
  const activeSessionDocuments = activeSession
    ? documents.filter((d) => d.sessionId === activeSession.id)
    : [];
  const activePreset = activeSession?.presetId
    ? PRESET_SCENARIOS.find((p) => p.id === activeSession.presetId) ?? null
    : null;

  const hasBrainContent = Boolean(
    activeSession &&
      (activeSession.brain.concepts.length > 0 || activeSession.brain.rules.length > 0)
  );

  const isFreeTalkActive = (activeSession?.brain.sessionMode ?? activeSession?.mode) === 'freetalk';
  const dueReviewCount = useMemo(() => {
    const dismissedSet = new Set(dismissedReviewIds);
    return reviewCards.filter((c) => isCardDue(c) && !dismissedSet.has(c.id)).length;
  }, [reviewCards, dismissedReviewIds]);

  // Auto-open Brain Inspector smoothly on wide screens when in Apprentice structured mode
  useEffect(() => {
    if (
      !isMobileViewport &&
      activeView === 'apprentice' &&
      !userToggledBrain &&
      hasBrainContent &&
      !isFreeTalkActive
    ) {
      setBrainPanelOpen(true);
    }
  }, [hasBrainContent, userToggledBrain, isFreeTalkActive, activeView, isMobileViewport]);

  const toggleBrainPanel = () => {
    setUserToggledBrain(true);
    setBrainPanelOpen((v) => !v);
  };

  const handleTogglePin = async () => {
    const next = !pinned;
    try {
      await setDesktopAlwaysOnTop(next);
      setPinned(next);
    } catch {
      // ignore outside desktop runtime
    }
  };

  const handleToggleMiniMode = async () => {
    try {
      const opened = await toggleDesktopMiniWindow(activeSession?.id);
      setMiniMode(opened);
    } catch (err) {
      setImportStatus(t.miniToggleFailedToast(err instanceof Error ? err.message : String(err)));
      setTimeout(() => setImportStatus(null), 4000);
    }
  };

  const handleExport = () => {
    const json = exportActiveSessionJson();
    if (!json || !activeSession) return;
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gefera-student-${activeSession.brain.apprenticeName}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setImportStatus(t.exportedToast);
    setTimeout(() => setImportStatus(null), 2600);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = await importSessionJson(text);
      setImportStatus(t.importedToast(imported.title));
      setTimeout(() => setImportStatus(null), 3500);
    } catch (err) {
      setImportStatus(t.importFailedToast(err instanceof Error ? err.message : 'Invalid JSON'));
      setTimeout(() => setImportStatus(null), 4500);
    }
  };

  if (!initialized) {
    return (
      <div className="flex h-full items-center justify-center bg-[#faf6f2]">
        <GeFeraWordmark size="md" />
      </div>
    );
  }

  const knowledgeStage = activeSession ? getKnowledgeStage(activeSession.brain) : 'blank';
  const apprenticeMounted =
    displayedView === 'apprentice' || viewTransition?.from === 'apprentice';
  const effectiveBrainOpen = Boolean(apprenticeMounted && activeSession && brainPanelOpen);
  const isSlidingViews = Boolean(viewTransition && viewTransition.from !== displayedView);
  const stageViews: AppView[] =
    isSlidingViews && viewTransition ? [viewTransition.from, displayedView] : [displayedView];

  const primaryNavItems: Array<{
    id: AppView;
    label: string;
    icon: typeof MessageCircle;
    badge?: number | boolean;
  }> = [
    {
      id: 'today',
      label: t.navChat,
      icon: MessageCircle,
      badge: dueReviewCount > 0 ? dueReviewCount : false,
    },
    { id: 'courses', label: t.navCourses, icon: FolderKanban },
    { id: 'reader', label: t.navReader, icon: BookOpen },
    {
      id: 'apprentice',
      label: t.navApprentice,
      icon: Brain,
      badge: activeBlamedRuleIds.length > 0,
    },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#faf6f2] text-[#1c1917] md:flex-row">
      {/* Hidden JSON import input shared across views */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Mobile Compact Header Bar (< md) */}
      <header className="z-20 flex shrink-0 items-center justify-between border-b border-[#e7e0d9] bg-[#f3eeea]/95 px-4 py-2 md:hidden">
        <button
          type="button"
          onClick={() => {
            startNewHomeConversation();
            closeChatHistoryNow();
          }}
          className="flex items-center gap-2 cursor-pointer"
        >
          <GeFeraWordmark size="sm" />
        </button>

        <div className="flex items-center gap-1.5">
          {activeView === 'today' && (
            <button
              type="button"
              onClick={() => setChatHistoryOpen((v) => !v)}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#e7e0d9] bg-white text-[#44403c] cursor-pointer"
              title={t.homeChatsTitle}
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          )}
          {activeView === 'apprentice' && activeSession && (
            <>
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#e7e0d9] bg-white text-[#44403c] cursor-pointer"
                title={t.railTopics}
              >
                <PanelLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleBrainPanel}
                className={`flex h-8 w-8 items-center justify-center rounded-xl border cursor-pointer ${
                  effectiveBrainOpen
                    ? 'border-[#1c1917] bg-[#1c1917] text-white'
                    : 'border-[#e7e0d9] bg-white text-[#44403c]'
                }`}
                title={t.railBrain}
              >
                <Network className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#1c1917] text-white cursor-pointer"
            title={t.settingsTitle}
          >
            <Settings className="h-4 w-4" />
            <span
              className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#f3eeea] ${
                settings.mode === 'demo' ? 'bg-amber-500' : 'bg-emerald-600'
              }`}
            />
          </button>
        </div>
      </header>

      {/* Desktop / Tablet Slim Left Navigation Rail (>= md) */}
      <aside className="z-40 hidden w-[62px] shrink-0 flex-col items-center justify-between border-r border-[#e7e0d9] bg-[#f3eeea] py-3 md:flex">
        <div className="flex w-full flex-col items-center gap-1.5">
          {/* ge-fēra Monogram Brand Seal */}
          <button
            type="button"
            onClick={() => {
              startNewHomeConversation();
              closeChatHistoryNow();
            }}
            title="ge-fēra"
            className="mb-2 flex items-center justify-center rounded-xl transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer"
          >
            <GeFeraMonogram size={34} />
          </button>

          {/* 4 Primary Views */}
          {primaryNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            const isChatNav = item.id === 'today';
            return (
              <div
                key={item.id}
                onMouseEnter={
                  isChatNav && activeView === 'today' ? openChatHistory : closeChatHistoryNow
                }
                onMouseLeave={
                  isChatNav && activeView === 'today' ? scheduleCloseChatHistory : undefined
                }
                className="flex w-full justify-center"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    if (!isChatNav) closeChatHistoryNow();
                  }}
                  title={item.label}
                  className={`relative flex w-11 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 transition-all duration-200 active:scale-95 cursor-pointer ${
                    active
                      ? 'bg-[#1c1917] text-white copilot-card-shadow'
                      : 'text-[#57534e] hover:bg-[#e8e1da] hover:text-[#1c1917]'
                  }`}
                >
                  <Icon
                    className={`h-[17px] w-[17px] ${
                      item.id === 'apprentice' && active ? 'text-amber-300' : ''
                    }`}
                    strokeWidth={1.8}
                  />
                  <span className="text-[9.5px] font-medium leading-none">{item.label}</span>
                  {item.badge && (
                    <span
                      className={`absolute right-1.5 top-1 h-2 w-2 rounded-full ${
                        item.id === 'apprentice' ? 'bg-rose-500 animate-pulse' : 'bg-amber-500'
                      }`}
                    />
                  )}
                </button>
              </div>
            );
          })}

          {/* Contextual Electronic Apprentice Tools (shown only inside Apprentice mode) */}
          {activeView === 'apprentice' && (
            <>
              <div className="my-1.5 h-px w-6 bg-[#ded7cf]" />

              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                title={t.railTopics}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 cursor-pointer ${
                  sidebarOpen
                    ? 'bg-white text-[#1c1917] copilot-card-shadow'
                    : 'text-[#57534e] hover:bg-[#e8e1da] hover:text-[#1c1917]'
                }`}
              >
                <PanelLeft className="h-[17px] w-[17px]" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={() => setNewModalOpen(true)}
                title={t.railNewTopic}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#57534e] transition-all duration-200 hover:bg-[#e8e1da] hover:text-[#1c1917] active:scale-95 cursor-pointer"
              >
                <SquarePen className="h-[17px] w-[17px]" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                disabled={!activeSession}
                onClick={() => setActiveTab('chat')}
                title={t.railChat}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 disabled:opacity-35 cursor-pointer ${
                  activeSession && activeTab === 'chat'
                    ? 'bg-white text-[#1c1917] copilot-card-shadow'
                    : 'text-[#57534e] hover:bg-[#e8e1da] hover:text-[#1c1917]'
                }`}
              >
                <MessageSquare className="h-[17px] w-[17px]" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                disabled={!activeSession}
                onClick={() => setActiveTab('exam')}
                title={t.railExam}
                className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 disabled:opacity-35 cursor-pointer ${
                  activeSession && activeTab === 'exam'
                    ? 'bg-white text-[#1c1917] copilot-card-shadow'
                    : 'text-[#57534e] hover:bg-[#e8e1da] hover:text-[#1c1917]'
                }`}
              >
                <ClipboardCheck className="h-[17px] w-[17px]" strokeWidth={1.75} />
                {activeSession && activeBlamedRuleIds.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-600 animate-pulse" />
                )}
              </button>

              <button
                type="button"
                disabled={!activeSession}
                onClick={toggleBrainPanel}
                title={t.railBrain}
                className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 disabled:opacity-35 cursor-pointer ${
                  effectiveBrainOpen
                    ? 'bg-white text-[#1c1917] copilot-card-shadow'
                    : 'text-[#57534e] hover:bg-[#e8e1da] hover:text-[#1c1917]'
                }`}
              >
                <Network className="h-[17px] w-[17px]" strokeWidth={1.75} />
                {hasBrainContent && !effectiveBrainOpen && (
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#1c1917]" />
                )}
              </button>

              <button
                type="button"
                disabled={sessions.length === 0}
                onClick={() => setResetModalOpen(true)}
                title={t.railReset}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-[#6e6760] hover:bg-[#e8e1da] hover:text-[#1c1917] disabled:opacity-35 cursor-pointer"
              >
                <RotateCcw className="h-[16px] w-[16px]" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                disabled={!activeSession}
                onClick={handleExport}
                title={t.railExport}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-[#6e6760] hover:bg-[#e8e1da] hover:text-[#1c1917] disabled:opacity-35 cursor-pointer"
              >
                <Download className="h-[16px] w-[16px]" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title={t.railImport}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-[#6e6760] hover:bg-[#e8e1da] hover:text-[#1c1917] cursor-pointer"
              >
                <Upload className="h-[16px] w-[16px]" strokeWidth={1.75} />
              </button>
            </>
          )}
        </div>

        {/* Bottom desktop controls + settings */}
        <div className="flex flex-col items-center gap-1.5">
          {isDesktop && (
            <>
              <button
                type="button"
                onClick={() => void handleTogglePin()}
                title={pinned ? t.railUnpin : t.railPin}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 cursor-pointer ${
                  pinned
                    ? 'bg-[#1c1917] text-white'
                    : 'text-[#6e6760] hover:bg-[#e8e1da] hover:text-[#1c1917]'
                }`}
              >
                <Pin className="h-[17px] w-[17px]" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={() => void handleToggleMiniMode()}
                title={miniMode ? t.railMiniClose : t.railMiniOpen}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 cursor-pointer ${
                  miniMode
                    ? 'bg-[#1c1917] text-white'
                    : 'text-[#6e6760] hover:bg-[#e8e1da] hover:text-[#1c1917]'
                }`}
              >
                {miniMode ? (
                  <Maximize2 className="h-[16px] w-[16px]" strokeWidth={1.75} />
                ) : (
                  <Minimize2 className="h-[16px] w-[16px]" strokeWidth={1.75} />
                )}
              </button>

              <div className="my-1 h-px w-6 bg-[#ded7cf]" />
            </>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title={t.railSettings(
              settings.mode === 'demo'
                ? t.demoModeShort
                : settings.model || t.configuredModelFallback
            )}
            className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#1c1917] text-white transition-all duration-200 hover:bg-[#332e2b] active:scale-95 cursor-pointer"
          >
            <Settings className="h-4 w-4" />
            <span
              className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#f3eeea] transition-colors duration-300 ${
                settings.mode === 'demo' ? 'bg-amber-500' : 'bg-emerald-600'
              }`}
            />
          </button>
        </div>
      </aside>

      {/* Hover-Expandable Chat History Drawer (Only active in Chat view) */}
      {isMobileViewport && chatHistoryOpen && activeView === 'today' && (
        <div
          onClick={closeChatHistoryNow}
          className="animate-ea-fade-in fixed inset-0 z-30 bg-[#1c1917]/20 backdrop-blur-[1px] md:hidden"
        />
      )}
      <aside
        aria-hidden={!(chatHistoryOpen && activeView === 'today')}
        onMouseEnter={
          !isMobileViewport && activeView === 'today' ? openChatHistory : undefined
        }
        onMouseLeave={
          !isMobileViewport && activeView === 'today' ? scheduleCloseChatHistory : undefined
        }
        className={`fixed inset-y-0 left-0 z-[35] flex w-[256px] flex-col border-r border-[#e7e0d9] bg-[#f7f3ee]/98 backdrop-blur-md shadow-[10px_0_28px_-10px_rgba(28,25,23,0.14)] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] md:left-[62px] ${
          chatHistoryOpen && activeView === 'today'
            ? 'translate-x-0 opacity-100'
            : 'pointer-events-none -translate-x-3 opacity-0'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#e7e0d9] px-4 py-3.5">
          <span className="text-xs font-semibold text-[#1c1917]">{t.homeChatsTitle}</span>
          <button
            type="button"
            onClick={() => {
              startNewHomeConversation();
              closeChatHistoryNow();
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#1c1917] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#332e2b] cursor-pointer"
          >
            <SquarePen className="h-3 w-3" />
            {t.homeNewChat}
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {homeConversations.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-[#9b938b]">
              {t.homeChatsEmpty}
            </div>
          ) : (
            homeConversations.map((conv) => {
              const active = conv.id === activeHomeConversationId && activeView === 'today';
              return (
                <div
                  key={conv.id}
                  onClick={() => {
                    selectHomeConversation(conv.id);
                    closeChatHistoryNow();
                  }}
                  className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#1c1917] copilot-card-shadow'
                      : 'text-[#57534e] hover:bg-[#efeae4] hover:text-[#1c1917]'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate text-xs font-medium">{conv.title}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteHomeConversation(conv.id);
                    }}
                    title={t.homeDeleteChat}
                    className="rounded p-1 text-[#9b938b] opacity-0 transition-opacity duration-150 group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Content Stage */}
      <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
        {/* Global quiet status toasts */}
        <div className="pointer-events-none fixed left-1/2 top-3 z-40 flex -translate-x-1/2 flex-col items-center gap-1.5">
          {errorBanner && (
            <div className="pointer-events-auto animate-ea-fade-up flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs text-rose-800 copilot-card-shadow">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={clearError}
                className="rounded p-0.5 text-rose-500 hover:bg-rose-50 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {importStatus && (
            <div className="pointer-events-auto animate-ea-fade-up rounded-xl border border-[#e7e0d9] bg-white px-4 py-2 text-xs font-medium text-[#1c1917] copilot-card-shadow">
              {importStatus}
            </div>
          )}
        </div>

        {/* Directional Vertical Slide Stage */}
        {stageViews.map((view) => {
          const isExiting = Boolean(isSlidingViews && viewTransition?.from === view);
          const isEntering = Boolean(isSlidingViews && view === displayedView);
          const slideClass = isExiting
            ? viewTransition?.direction === 'up'
              ? 'pointer-events-none absolute inset-0 z-10 animate-gf-slide-out-up'
              : 'pointer-events-none absolute inset-0 z-10 animate-gf-slide-out-down'
            : isEntering
              ? viewTransition?.direction === 'up'
                ? 'absolute inset-0 z-20 animate-gf-slide-in-up'
                : 'absolute inset-0 z-20 animate-gf-slide-in-down'
              : 'flex-1';

          return (
            <div
              key={view}
              aria-hidden={isExiting}
              className={`flex min-h-0 min-w-0 overflow-hidden bg-[#faf6f2] ${slideClass}`}
            >
              {/* VIEW 1: Serene AI Command & Router Home */}
              {view === 'today' && (
                <HomeChat
                  messages={homeMessages}
                  courses={courses}
                  reviewCards={reviewCards}
                  dismissedReviewIds={dismissedReviewIds}
                  isRouting={isRoutingHome}
                  streamingReply={streamingHomeReply}
                  onSend={sendHomeMessage}
                  onClearMessages={clearHomeMessages}
                  onTriggerAction={(action) => {
                    if (action.target === 'capture' && action.captureId) {
                      openCaptureInspector(action.captureId);
                    } else if (action.target === 'reader' && action.documentId) {
                      openDocumentInReader(action.documentId, action.location ?? null);
                    } else if (action.target === 'apprentice' && action.sessionId) {
                      selectSession(action.sessionId);
                    } else if (action.target === 'apprentice') {
                      setActiveView('apprentice');
                    } else if (action.target === 'course' && action.courseId) {
                      selectCourse(action.courseId);
                    } else if (action.target === 'course') {
                      setActiveView('courses');
                    }
                  }}
                  onOpenCitation={(cit) => {
                    if (cit.documentId) {
                      openDocumentInReader(cit.documentId, cit.location ?? null);
                    } else if (cit.sessionId) {
                      selectSession(cit.sessionId);
                    } else {
                      selectCourse(cit.courseId);
                    }
                  }}
                  onGradeReviewCard={gradeReviewCard}
                  onDismissReviewCard={dismissReviewCard}
                  onReviewWithApprentice={(courseId, prompt) => {
                    void createFreeTalkSession({
                      courseId,
                      initialMessage: t.reviewStartPrompt(prompt),
                    });
                  }}
                />
              )}

              {/* VIEW 2: Course Workspace */}
              {view === 'courses' && (
          <CourseWorkspace
            courses={courses}
            activeCourseId={activeCourseId}
            documents={documents}
            annotations={annotations}
            captures={captures}
            sessions={sessions}
            isGeneratingQuestions={isGeneratingQuestions}
            isAnalyzingCapture={isAnalyzingCapture}
            onSelectCourse={selectCourse}
            onCreateCourse={async (params) => {
              await createCourse(params);
            }}
            onDeleteCourse={deleteCourse}
            onAddDocuments={async (courseId, items) => {
              await addDocumentsToCourse(courseId, items);
              setImportStatus(t.courseImportedToast(items.length));
              setTimeout(() => setImportStatus(null), 2600);
            }}
            onRemoveDocument={removeDocument}
            onOpenDocument={openDocumentInReader}
            onLaunchApprenticeFromDoc={async (courseId, documentId) => {
              await launchApprenticeFromDocument({ courseId, documentId });
            }}
            onAddAnnotation={async (params) => {
              await addAnnotation(params);
            }}
            onUpdateAnnotation={updateAnnotation}
            onDeleteAnnotation={deleteAnnotation}
            onAddQuickNote={async (params) => {
              await addQuickNoteCapture(params);
            }}
            onCaptureBoardImage={async ({ courseId, imageDataUrl, fileName }) => {
              await captureBoardImage({
                courseId,
                imageDataUrl,
                fileName,
                kind: 'board_photo',
                openInspector: true,
              });
            }}
            onInspectCapture={(captureId) => openCaptureInspector(captureId)}
            onDeleteCapture={deleteCapture}
            onOpenSession={selectSession}
            onCreateFreeTalkInCourse={async (courseId) => {
              await createFreeTalkSession({ courseId });
            }}
            onOpenNewApprenticeModal={() => setNewModalOpen(true)}
          />
        )}

              {/* VIEW 3: Interactive Reader Workspace */}
              {view === 'reader' && (
          <ReaderWorkspace
            courses={courses}
            documents={documents}
            annotations={annotations}
            captures={captures}
            connections={connections}
            dismissedConnectionKeys={dismissedConnectionKeys}
            sessions={sessions}
            activeDocumentId={activeDocumentId}
            targetLocation={readerTargetLocation}
            isAssisting={isAssistingReader}
            isCheckingSketch={isAnalyzingCapture}
            isLaunchingApprentice={isGeneratingQuestions}
            getDocumentBlob={getDocumentBlob}
            onSelectDocument={openDocumentInReader}
            onBackToCourse={selectCourse}
            onAssistSelection={assistReaderSelection}
            onAddAnnotation={addAnnotation}
            onUpdateAnnotation={updateAnnotation}
            onDeleteAnnotation={deleteAnnotation}
            onAddConnection={addConnection}
            onDeleteConnection={deleteConnection}
            onDismissAutoConnection={dismissAutoConnection}
            onInspectCapture={(captureId) => openCaptureInspector(captureId)}
            onLaunchApprentice={async (params) => {
              await launchApprenticeFromDocument(params);
            }}
            onCheckSketch={checkHandwritingSketch}
            onSaveSketchCapture={async ({
              courseId,
              title,
              extractedMarkdown,
              linkedDocLocation,
              mediaDataUrl,
              launchApprentice,
            }) => {
              const saved = await addQuickNoteCapture({
                courseId,
                title,
                extractedMarkdown,
                linkedDocLocation,
                kind: 'sketch',
                mediaDataUrl,
              });
              if (launchApprentice) {
                await launchApprenticeFromCapture(saved.id);
              }
            }}
            onOpenSession={selectSession}
          />
        )}

              {/* VIEW 4: Signature Electronic Apprentice Workspace (100% Preserved & Enhanced) */}
              {view === 'apprentice' && (
          <>
            {/* Sliding Left Topics Sidebar */}
            <aside
              aria-hidden={!sidebarOpen}
              className={`ea-drawer-transition shrink-0 overflow-hidden bg-[#f7f3ee] ${
                sidebarOpen
                  ? 'w-[244px] border-r border-[#e7e0d9] opacity-100'
                  : 'pointer-events-none w-0 border-r-0 border-transparent opacity-0'
              }`}
            >
              <div
                className={`flex h-full w-[244px] flex-col transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  sidebarOpen ? 'translate-x-0' : '-translate-x-3'
                }`}
              >
                <div className="flex items-center justify-between border-b border-[#e7e0d9] px-4 py-3.5">
                  <span className="text-xs font-semibold text-[#1c1917]">{t.sidebarTitle}</span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void createFreeTalkSession()}
                      className="text-xs font-medium text-[#6e6760] transition-colors hover:text-[#1c1917] cursor-pointer"
                    >
                      {t.sidebarNewFreeTalk}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewModalOpen(true)}
                      className="text-xs font-medium text-[#6e6760] transition-colors hover:text-[#1c1917] cursor-pointer"
                    >
                      {t.sidebarNewTopic}
                    </button>
                  </div>
                </div>

                <div className="flex-1 space-y-1 overflow-y-auto p-2">
                  {sessions.length === 0 ? (
                    <div className="px-3 py-8 text-center text-xs text-[#9b938b]">
                      {t.sidebarEmpty}
                    </div>
                  ) : (
                    sessions.map((s) => {
                      const active = s.id === activeSession?.id;
                      const isFreeTalk = (s.brain.sessionMode ?? s.mode) === 'freetalk';
                      return (
                        <div
                          key={s.id}
                          onClick={() => selectSession(s.id)}
                          className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-all duration-200 cursor-pointer ${
                            active
                              ? 'bg-white text-[#1c1917] copilot-card-shadow'
                              : 'text-[#57534e] hover:bg-[#efeae4]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-medium">{s.title}</span>
                              {isFreeTalk && (
                                <span className="shrink-0 rounded bg-[#ece6df] px-1 py-0.5 text-[9px] font-medium text-[#6e6760]">
                                  {t.freeTalkBadge}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 font-mono text-[10px] text-[#9b938b]">
                              {t.sidebarStats(s.brain.concepts.length, s.brain.masteryScore)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void deleteSession(s.id);
                            }}
                            title={t.deleteTopic}
                            className="rounded p-1 text-[#9b938b] opacity-0 transition-opacity duration-150 group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </aside>

            {/* Center Minimal Paper Canvas */}
            <div className="flex min-w-0 flex-1 flex-col">
              {activeSession && (
                <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-5 pt-3.5 pb-2">
                  <button
                    type="button"
                    onClick={() => setSidebarOpen((v) => !v)}
                    className="truncate text-xl font-semibold tracking-tight text-[#1c1917] transition-opacity hover:opacity-75 sm:text-2xl cursor-pointer"
                  >
                    {activeSession.title}
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeSession.linkedDocumentId && (
                      <button
                        type="button"
                        onClick={() =>
                          openDocumentInReader(
                            activeSession.linkedDocumentId!,
                            activeSession.linkedLocation ?? null
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#e7e0d9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1c1917] copilot-card-shadow hover:border-[#1c1917] cursor-pointer"
                      >
                        <BookOpen className="h-3 w-3 text-amber-700" />
                        {t.readerBackToSource}
                      </button>
                    )}

                    {activeSession.linkedCaptureId && (
                      <button
                        type="button"
                        onClick={() => openCaptureInspector(activeSession.linkedCaptureId!)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#e7e0d9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1c1917] copilot-card-shadow hover:border-[#1c1917] cursor-pointer"
                      >
                        <ScanText className="h-3 w-3 text-amber-700" />
                        {t.captureInspectTitle}
                      </button>
                    )}

                    {activeSessionDocuments.map((doc) => (
                      <span
                        key={doc.id}
                        title={doc.scannedPagesWarning || doc.fileName}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e0d9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#57534e] copilot-card-shadow"
                      >
                        <FileText className="h-3 w-3 shrink-0 text-[#78716c]" />
                        <span className="text-[#9b938b]">{t.examinerRefBadge}</span>
                        <span className="max-w-[140px] truncate text-[#1c1917]">
                          {doc.fileName}
                        </span>
                        {doc.pageCount && (
                          <span className="font-mono text-[10px] text-[#9b938b]">
                            {doc.pageCount}
                            {t.pageUnit}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void removeDocument(doc.id)}
                          title={t.removeRefDoc}
                          className="rounded-full p-0.5 text-[#9b938b] hover:bg-[#f3eeea] hover:text-[#1c1917] cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </header>
              )}

              {!activeSession ? (
                <div className="animate-ea-fade-up flex min-h-0 flex-1 flex-col items-center justify-center px-6">
                  <div className="mb-3 animate-ea-float">
                    <ApprenticeMark emotion="curious" stage="blank" size={56} />
                  </div>
                  <h2 className="mb-7 text-center text-2xl font-semibold tracking-tight text-[#1c1917]">
                    {t.landingHeading}
                  </h2>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const text = landingDraft.trim();
                      if (!text || isTeaching) return;
                      setLandingDraft('');
                      void createFreeTalkSession({ initialMessage: text });
                    }}
                    className="w-full max-w-[640px] rounded-[24px] bg-white px-4 pt-3.5 pb-3 copilot-composer-shadow"
                  >
                    <textarea
                      value={landingDraft}
                      onChange={(e) => setLandingDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          const text = landingDraft.trim();
                          if (!text || isTeaching) return;
                          setLandingDraft('');
                          void createFreeTalkSession({ initialMessage: text });
                        }
                      }}
                      placeholder={t.landingPlaceholder}
                      rows={2}
                      disabled={isTeaching}
                      className="w-full resize-none bg-transparent px-1 text-[15px] leading-relaxed text-[#1c1917] placeholder:text-[#9b938b] focus:outline-none disabled:opacity-60"
                    />
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#f3eeea] px-2.5 py-1 text-[11px] font-medium text-[#57534e]">
                        {t.landingModeBadge}
                      </span>
                      <button
                        type="submit"
                        disabled={!landingDraft.trim() || isTeaching}
                        title={t.landingSendTitle}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1c1917] text-white transition-all duration-200 hover:bg-[#332e2b] active:scale-90 disabled:cursor-not-allowed disabled:bg-[#e7e0d9] disabled:text-[#a8a29e] cursor-pointer"
                      >
                        {isTeaching ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ArrowUp className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </form>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setNewModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e0d9] bg-white px-4 py-2 text-xs font-medium text-[#3f3a36] copilot-card-shadow transition-all duration-200 hover:border-[#cfc6bd] hover:text-[#1c1917] active:scale-[0.97] cursor-pointer"
                    >
                      <SquarePen className="h-3.5 w-3.5" />
                      {t.landingNewStructured}
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e0d9] bg-white px-4 py-2 text-xs font-medium text-[#3f3a36] copilot-card-shadow transition-all duration-200 hover:border-[#cfc6bd] hover:text-[#1c1917] active:scale-[0.97] cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {t.landingImport}
                    </button>
                  </div>
                </div>
              ) : (
                <div key={activeTab} className="animate-ea-fade-in flex min-h-0 flex-1 flex-col">
                  {activeTab === 'chat' ? (
                    <ChatPanel
                      sessionId={activeSession.id}
                      sessionMode={
                        activeSession.brain.sessionMode ?? activeSession.mode ?? 'structured'
                      }
                      apprenticeName={activeSession.brain.apprenticeName}
                      emotion={activeSession.lastEmotion}
                      knowledgeStage={knowledgeStage}
                      readyForExam={
                        activeSession.brain.gaps.every((g) => g.resolved) &&
                        (activeSession.brain.rules.some((r) => r.origin !== 'foundation') ||
                          activeSession.brain.concepts.some((c) => c.origin !== 'foundation'))
                      }
                      messages={activeSession.brain.messages}
                      gaps={activeSession.brain.gaps}
                      draftText={draftTeachingText}
                      isTeaching={isTeaching}
                      streamingReply={streamingTeachingReply}
                      highlightedMessageId={highlightedMessageId}
                      starterPrompts={activePreset?.starterPrompts ?? []}
                      brainPanelOpen={effectiveBrainOpen}
                      ttsVoiceURI={settings.ttsVoiceURI}
                      ttsRate={settings.ttsRate}
                      onDraftChange={setDraftTeachingText}
                      onSend={(text) => void sendTeaching(text)}
                      onAttachDocuments={async (drafts) => {
                        await attachDocumentsToSession(activeSession.id, drafts);
                        const warnings = drafts
                          .map((d) => d.scannedPagesWarning)
                          .filter((w): w is string => Boolean(w));
                        const warnSuffix =
                          warnings.length > 0 ? t.docWarnNote(warnings.join('；')) : '';
                        setImportStatus(t.docMountedToast(warnSuffix));
                        setTimeout(() => setImportStatus(null), 4000);
                      }}
                      onClearHighlight={clearHighlightedMessage}
                      onGoToExam={() => setActiveTab('exam')}
                      onOpenNewModal={() => setNewModalOpen(true)}
                      onToggleBrainPanel={toggleBrainPanel}
                    />
                  ) : (
                    <ExamPanel
                      apprenticeName={activeSession.brain.apprenticeName}
                      brain={activeSession.brain}
                      questions={activeSession.questions}
                      selectedQuestionId={selectedQuestionId}
                      examHistory={activeSession.examHistory}
                      isExamining={isExamining}
                      isGeneratingQuestions={isGeneratingQuestions}
                      hasBrainKnowledge={hasBrainContent}
                      linkedDocumentId={activeSession.linkedDocumentId}
                      onOpenLinkedDocument={openDocumentInReader}
                      linkedCaptureId={activeSession.linkedCaptureId}
                      onOpenLinkedCapture={(captureId) => openCaptureInspector(captureId)}
                      onSelectQuestion={selectQuestion}
                      onRunExam={(q) => void runExam(q)}
                      onGenerateFromBrain={() => void generateExamQuestionFromBrain()}
                      onAddCustomQuestion={(q) => void addCustomQuestion(q)}
                      onTraceMessage={(msgId) => focusMessage(msgId)}
                      onHighlightNode={(nodeId) => {
                        setBrainPanelOpen(true);
                        setUserToggledBrain(true);
                        focusGraphNode(nodeId);
                      }}
                      onBackToTeach={() => setActiveTab('chat')}
                    />
                  )}
                </div>
              )}
            </div>

            {/* Draggable Split Handle (Desktop) */}
            {effectiveBrainOpen && !isMobileViewport && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label={t.resizeDividerTitle}
                title={t.resizeDividerTitle}
                onPointerDown={handleBrainResizeStart}
                onDoubleClick={handleBrainResizeReset}
                className="group relative z-20 -mx-1.5 flex w-3 shrink-0 cursor-col-resize select-none items-center justify-center"
              >
                <div
                  className={`h-full w-px transition-colors duration-150 ${
                    isResizingBrain
                      ? 'bg-[#1c1917]'
                      : 'bg-[#e7e0d9] group-hover:bg-[#a8a29e]'
                  }`}
                />
                <div
                  className={`pointer-events-none absolute h-9 w-1 rounded-full transition-all duration-150 ${
                    isResizingBrain
                      ? 'scale-y-110 bg-[#1c1917] opacity-100'
                      : 'bg-[#a8a29e] opacity-0 group-hover:opacity-100'
                  }`}
                />
              </div>
            )}

            {/* Resizable Right Brain Inspector Pane (Overlay on mobile, side pane on desktop) */}
            <aside
              aria-hidden={!effectiveBrainOpen}
              style={
                isMobileViewport
                  ? undefined
                  : { width: effectiveBrainOpen ? clampedBrainWidth : 0 }
              }
              className={
                isMobileViewport
                  ? effectiveBrainOpen
                    ? 'fixed inset-0 z-40 flex flex-col bg-[#f7f3ee]'
                    : 'hidden'
                  : `shrink-0 overflow-hidden bg-[#f7f3ee] ${
                      isResizingBrain ? 'transition-none' : 'ea-drawer-transition'
                    } ${effectiveBrainOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`
              }
            >
              <div
                style={isMobileViewport ? undefined : { width: clampedBrainWidth }}
                className={`flex h-full flex-col ${
                  isResizingBrain || isMobileViewport
                    ? 'transition-none'
                    : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
                } ${effectiveBrainOpen ? 'translate-x-0' : 'translate-x-4'}`}
              >
                {activeSession && (
                  <>
                    <ApprenticeAvatar
                      brain={activeSession.brain}
                      emotion={activeSession.lastEmotion}
                      isThinking={isTeaching || isExamining}
                      onClose={() => {
                        setUserToggledBrain(true);
                        setBrainPanelOpen(false);
                      }}
                    />
                    <BrainGraph
                      brain={activeSession.brain}
                      documents={activeSessionDocuments}
                      isExtractingOutline={isExtractingOutline}
                      blamedRuleIds={activeBlamedRuleIds}
                      blamedConceptIds={activeBlamedConceptIds}
                      highlightedNodeId={highlightedNodeId}
                      isPanelOpen={effectiveBrainOpen}
                      resizeTick={brainResizeTick}
                      onTraceMessage={(msgId) => focusMessage(msgId)}
                      onPickGapToAnswer={(gapQ) => {
                        setActiveTab('chat');
                        setDraftTeachingText(t.chatQuickAnswerPrefix(gapQ));
                        if (isMobileViewport) setBrainPanelOpen(false);
                      }}
                      onPickKeyPointToTeach={(title) => {
                        setActiveTab('chat');
                        setDraftTeachingText(t.teachKeyPointPrefix(title));
                        if (isMobileViewport) setBrainPanelOpen(false);
                      }}
                      onExtractOutlines={() => void extractOutlinesForSession(activeSession.id)}
                      onFocusNode={(nodeId) => focusGraphNode(nodeId)}
                    />
                  </>
                )}
              </div>
            </aside>
          </>
        )}
            </div>
          );
        })}
      </div>

      {/* Mobile Bottom 4-Tab Navigation Bar (< md) */}
      <nav className="pb-safe z-30 flex shrink-0 items-center justify-around border-t border-[#e7e0d9] bg-white/95 px-2 pt-1.5 backdrop-blur-xs md:hidden">
        {primaryNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`relative flex min-w-[64px] flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 transition-colors cursor-pointer ${
                active ? 'text-[#1c1917]' : 'text-[#9b938b]'
              }`}
            >
              <div
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  active ? 'bg-[#1c1917] text-white' : ''
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    item.id === 'apprentice' && active ? 'text-amber-300' : ''
                  }`}
                />
              </div>
              <span className="text-[10px] font-semibold">{item.label}</span>
              {item.badge && (
                <span
                  className={`absolute right-3 top-1 h-2 w-2 rounded-full ${
                    item.id === 'apprentice' ? 'bg-rose-500' : 'bg-amber-500'
                  }`}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <NewSessionModal
        open={newModalOpen}
        isGenerating={isGeneratingQuestions}
        onClose={() => setNewModalOpen(false)}
        onStartFreeTalk={async (params) => {
          await createFreeTalkSession(params);
        }}
        onSelectPreset={async (presetId, studentLevel) => {
          await createSessionFromPreset(presetId, studentLevel);
        }}
        onCreateCustom={async (params) => {
          await createCustomSession(params);
        }}
      />

      <ResetBrainModal
        open={resetModalOpen}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onClose={() => setResetModalOpen(false)}
        onConfirm={async (ids) => {
          await resetSessionsByIds(ids);
        }}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={updateSettings}
        onTestConnection={testConnection}
      />

      <CaptureReviewDrawer
        capture={activeCapture}
        isLaunchingApprentice={isGeneratingQuestions}
        onClose={() => openCaptureInspector(null)}
        onUpdate={updateCapture}
        onLaunchApprentice={async (captureId) => {
          await launchApprenticeFromCapture(captureId);
        }}
      />
    </div>
  );
}
