import { useEffect, useRef, useState } from 'react';
import {
  ClipboardCheck,
  Download,
  MessageSquare,
  Network,
  PanelLeft,
  RotateCcw,
  Settings,
  SquarePen,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ApprenticeAvatar,
  ApprenticeMark,
  getKnowledgeStage,
} from './components/ApprenticeAvatar/ApprenticeAvatar.js';
import { BrainGraph } from './components/BrainGraph/BrainGraph.js';
import { ChatPanel } from './components/ChatPanel/ChatPanel.js';
import { ExamPanel } from './components/ExamPanel/ExamPanel.js';
import { NewSessionModal } from './components/Modals/NewSessionModal.js';
import { SettingsModal } from './components/Modals/SettingsModal.js';
import { PRESET_SCENARIOS } from './presets/index.js';
import { useAppStore } from './store/useAppStore.js';

export default function App() {
  const {
    initialized,
    sessions,
    activeSessionId,
    settings,
    activeTab,
    isTeaching,
    isExamining,
    isGeneratingQuestions,
    errorBanner,
    highlightedMessageId,
    highlightedNodeId,
    activeBlamedRuleIds,
    activeBlamedConceptIds,
    selectedQuestionId,
    draftTeachingText,
    init,
    setActiveTab,
    setDraftTeachingText,
    clearError,
    selectSession,
    createSessionFromPreset,
    createCustomSession,
    deleteSession,
    resetActiveSession,
    sendTeaching,
    runExam,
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
  const [brainPanelOpen, setBrainPanelOpen] = useState(false);
  const [userToggledBrain, setUserToggledBrain] = useState(false);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void init();
  }, [init]);

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;
  const activePreset = activeSession?.presetId
    ? PRESET_SCENARIOS.find((p) => p.id === activeSession.presetId) ?? null
    : null;

  const hasBrainContent = Boolean(
    activeSession &&
      (activeSession.brain.concepts.length > 0 || activeSession.brain.rules.length > 0)
  );

  // Auto-open Brain Inspector smoothly once nodes appear (unless user manually toggled it)
  useEffect(() => {
    if (!userToggledBrain && hasBrainContent) {
      setBrainPanelOpen(true);
    }
  }, [hasBrainContent, userToggledBrain]);

  const toggleBrainPanel = () => {
    setUserToggledBrain(true);
    setBrainPanelOpen((v) => !v);
  };

  const handleExport = () => {
    const json = exportActiveSessionJson();
    if (!json || !activeSession) return;
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `apprentice-${activeSession.brain.apprenticeName}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = await importSessionJson(text);
      setImportStatus(`已导入徒弟档案「${imported.title}」`);
      setTimeout(() => setImportStatus(null), 3500);
    } catch (err) {
      setImportStatus(`导入失败：${err instanceof Error ? err.message : 'JSON 格式无效'}`);
      setTimeout(() => setImportStatus(null), 4500);
    }
  };

  if (!initialized || !activeSession) {
    return (
      <div className="flex h-full items-center justify-center bg-[#faf6f2] text-xs text-[#78716c]">
        正在加载本地徒弟档案…
      </div>
    );
  }

  const brainEmpty = !hasBrainContent;
  const knowledgeStage = getKnowledgeStage(activeSession.brain);

  return (
    <div className="flex h-full overflow-hidden bg-[#faf6f2] text-[#1c1917]">
      {/* Copilot-style Slim Left Icon Rail */}
      <aside className="z-20 flex w-[54px] shrink-0 flex-col items-center justify-between border-r border-[#e7e0d9] bg-[#f3eeea] py-3">
        <div className="flex flex-col items-center gap-1.5">
          {/* Group 1: Brand + Topics Navigation */}
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            title="Electronic Apprentice · 电子徒弟"
            className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 hover:bg-[#e8e1da] active:scale-95 cursor-pointer"
          >
            <ApprenticeMark emotion={activeSession.lastEmotion} stage={knowledgeStage} size={30} />
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            title="展开/收起课题列表"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 cursor-pointer ${
              sidebarOpen
                ? 'bg-[#1c1917] text-white'
                : 'text-[#57534e] hover:bg-[#e8e1da] hover:text-[#1c1917]'
            }`}
          >
            <PanelLeft className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => setNewModalOpen(true)}
            title="新建学习课题 / 学科副本"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#57534e] transition-all duration-200 hover:bg-[#e8e1da] hover:text-[#1c1917] active:scale-95 cursor-pointer"
          >
            <SquarePen className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>

          <div className="my-1.5 h-px w-5 bg-[#ded7cf]" />

          {/* Group 2: Primary Study Stages ONLY (Teaching / Exam) */}
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            title="师徒听课"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 cursor-pointer ${
              activeTab === 'chat'
                ? 'bg-white text-[#1c1917] copilot-card-shadow'
                : 'text-[#57534e] hover:bg-[#e8e1da] hover:text-[#1c1917]'
            }`}
          >
            <MessageSquare className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('exam')}
            title="闭卷考场与错因溯源"
            className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 cursor-pointer ${
              activeTab === 'exam'
                ? 'bg-white text-[#1c1917] copilot-card-shadow'
                : 'text-[#57534e] hover:bg-[#e8e1da] hover:text-[#1c1917]'
            }`}
          >
            <ClipboardCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />
            {activeBlamedRuleIds.length > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-600 animate-pulse" />
            )}
          </button>

          <div className="my-1.5 h-px w-5 bg-[#ded7cf]" />

          {/* Group 3: Explicit Brain Inspector & Archive Tools (moved down one group!) */}
          <button
            type="button"
            onClick={toggleBrainPanel}
            title="展开/隐藏显式脑图谱"
            className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 cursor-pointer ${
              brainPanelOpen
                ? 'bg-white text-[#1c1917] copilot-card-shadow'
                : 'text-[#57534e] hover:bg-[#e8e1da] hover:text-[#1c1917]'
            }`}
          >
            <Network className="h-[18px] w-[18px]" strokeWidth={1.75} />
            {hasBrainContent && !brainPanelOpen && (
              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#1c1917]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void resetActiveSession()}
            title="清空当前徒弟大脑"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#6e6760] transition-all duration-200 hover:bg-[#e8e1da] hover:text-[#1c1917] active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-[17px] w-[17px]" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={handleExport}
            title="导出徒弟档案 (.json)"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#6e6760] transition-all duration-200 hover:bg-[#e8e1da] hover:text-[#1c1917] active:scale-95 cursor-pointer"
          >
            <Download className="h-[17px] w-[17px]" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="导入徒弟档案 (.json)"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#6e6760] transition-all duration-200 hover:bg-[#e8e1da] hover:text-[#1c1917] active:scale-95 cursor-pointer"
          >
            <Upload className="h-[17px] w-[17px]" strokeWidth={1.75} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        {/* Bottom settings avatar with subtle mode dot */}
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          title={`模型与运行模式设置（当前：${settings.mode === 'demo' ? '演示模式' : settings.model || '已配置模型'}）`}
          className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#1c1917] text-white transition-all duration-200 hover:bg-[#332e2b] active:scale-95 cursor-pointer"
        >
          <Settings className="h-4 w-4" />
          <span
            className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#f3eeea] transition-colors duration-300 ${
              settings.mode === 'demo' ? 'bg-amber-500' : 'bg-emerald-600'
            }`}
          />
        </button>
      </aside>

      {/* Smooth Sliding Left Study Topics Sidebar */}
      <aside
        aria-hidden={!sidebarOpen}
        className={`ea-drawer-transition shrink-0 overflow-hidden bg-[#f7f3ee] ${
          sidebarOpen
            ? 'w-[244px] border-r border-[#e7e0d9] opacity-100'
            : 'w-0 border-r-0 border-transparent opacity-0 pointer-events-none'
        }`}
      >
        <div
          className={`flex h-full w-[244px] flex-col transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-3'
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#e7e0d9] px-4 py-3.5">
            <span className="text-xs font-semibold text-[#1c1917]">学习课题</span>
            <button
              type="button"
              onClick={() => setNewModalOpen(true)}
              className="text-xs font-medium text-[#6e6760] transition-colors hover:text-[#1c1917] cursor-pointer"
            >
              + 新建
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {sessions.map((s) => {
              const active = s.id === activeSession.id;
              return (
                <div
                  key={s.id}
                  onClick={() => selectSession(s.id)}
                  className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-all duration-200 cursor-pointer ${
                    active
                      ? 'bg-white copilot-card-shadow text-[#1c1917]'
                      : 'text-[#57534e] hover:bg-[#efeae4]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium">{s.title}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#9b938b]">
                      概念 {s.brain.concepts.length} · 掌握 {s.brain.masteryScore}%
                    </div>
                  </div>
                  {sessions.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteSession(s.id);
                      }}
                      title="删除课题"
                      className="rounded p-1 text-[#9b938b] opacity-0 transition-opacity duration-150 group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Center Minimal Paper Canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Ultra-minimal top subject title only (all controls live in left rail) */}
        <header className="flex shrink-0 items-center px-5 py-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="truncate text-xs font-medium text-[#6e6760] transition-colors hover:text-[#1c1917] cursor-pointer"
          >
            {activeSession.title}
          </button>
        </header>

        {/* Quiet status banners */}
        {errorBanner && (
          <div className="animate-ea-fade-up mx-5 mb-2 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs text-rose-800 copilot-card-shadow">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={clearError}
              className="rounded p-1 text-rose-500 hover:bg-rose-50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {importStatus && (
          <div className="animate-ea-fade-up mx-5 mb-2 rounded-xl border border-[#e7e0d9] bg-white px-4 py-2 text-center text-xs font-medium text-[#1c1917] copilot-card-shadow">
            {importStatus}
          </div>
        )}

        {/* Active Center Workspace (keyed softly for smooth cross-tab entrance) */}
        <div key={activeTab} className="animate-ea-fade-in flex min-h-0 flex-1 flex-col">
          {activeTab === 'chat' ? (
            <ChatPanel
              sessionId={activeSession.id}
              subject={activeSession.title}
              apprenticeName={activeSession.brain.apprenticeName}
              emotion={activeSession.lastEmotion}
              knowledgeStage={knowledgeStage}
              messages={activeSession.brain.messages}
              draftText={draftTeachingText}
              isTeaching={isTeaching}
              highlightedMessageId={highlightedMessageId}
              starterPrompts={activePreset?.starterPrompts ?? []}
              brainPanelOpen={brainPanelOpen}
              onDraftChange={setDraftTeachingText}
              onSend={(text) => void sendTeaching(text)}
              onClearHighlight={clearHighlightedMessage}
              onGoToExam={() => setActiveTab('exam')}
              onOpenNewModal={() => setNewModalOpen(true)}
              onToggleBrainPanel={toggleBrainPanel}
            />
          ) : (
            <ExamPanel
              apprenticeName={activeSession.brain.apprenticeName}
              brainEmpty={brainEmpty}
              questions={activeSession.questions}
              selectedQuestionId={selectedQuestionId}
              examHistory={activeSession.examHistory}
              isExamining={isExamining}
              onSelectQuestion={selectQuestion}
              onRunExam={(q) => void runExam(q)}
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
      </div>

      {/* Smooth Sliding Right Brain Inspector Pane */}
      <aside
        aria-hidden={!brainPanelOpen}
        className={`ea-drawer-transition shrink-0 overflow-hidden bg-[#f7f3ee] ${
          brainPanelOpen
            ? 'w-[360px] xl:w-[430px] border-l border-[#e7e0d9] opacity-100'
            : 'w-0 border-l-0 border-transparent opacity-0 pointer-events-none'
        }`}
      >
        <div
          className={`flex h-full w-[360px] xl:w-[430px] flex-col transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            brainPanelOpen ? 'translate-x-0' : 'translate-x-4'
          }`}
        >
          <ApprenticeAvatar
            brain={activeSession.brain}
            emotion={activeSession.lastEmotion}
            isThinking={isTeaching || isExamining}
          />
          <BrainGraph
            brain={activeSession.brain}
            blamedRuleIds={activeBlamedRuleIds}
            blamedConceptIds={activeBlamedConceptIds}
            highlightedNodeId={highlightedNodeId}
            isPanelOpen={brainPanelOpen}
            onTraceMessage={(msgId) => focusMessage(msgId)}
            onPickGapToAnswer={(gapQ) => {
              setActiveTab('chat');
              setDraftTeachingText(`关于你问的“${gapQ}”，我来给你解释清楚：`);
            }}
          />
        </div>
      </aside>

      {/* Modals */}
      <NewSessionModal
        open={newModalOpen}
        isGenerating={isGeneratingQuestions}
        onClose={() => setNewModalOpen(false)}
        onSelectPreset={async (presetId) => {
          await createSessionFromPreset(presetId);
        }}
        onCreateCustom={async (params) => {
          await createCustomSession(params);
        }}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={updateSettings}
        onTestConnection={testConnection}
      />
    </div>
  );
}
