import { useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowUpRight } from 'lucide-react';
import type { ApprenticeBrain, ConceptNode, LearnedRule } from '@core/index.js';

interface ConceptNodeData extends Record<string, unknown> {
  concept: ConceptNode;
  isBlamed: boolean;
  isHighlighted: boolean;
  onTraceMessage: (msgId: string) => void;
}

interface RuleNodeData extends Record<string, unknown> {
  rule: LearnedRule;
  isBlamed: boolean;
  isHighlighted: boolean;
  onTraceMessage: (msgId: string) => void;
}

const STATUS_DOT: Record<ConceptNode['status'], { dot: string; label: string }> = {
  solid: { dot: 'bg-emerald-600', label: '扎实' },
  vague: { dot: 'bg-amber-500', label: '模糊' },
  flawed: { dot: 'bg-rose-600', label: '存在误区' },
};

function ConceptCardNode({ data }: NodeProps<Node<ConceptNodeData>>) {
  const { concept, isBlamed, isHighlighted, onTraceMessage } = data;
  const st = STATUS_DOT[concept.status];

  return (
    <div
      className={`animate-ea-node w-[232px] rounded-2xl border bg-white p-3.5 copilot-card-shadow transition-all duration-300 ${
        isBlamed
          ? 'border-rose-500 ring-2 ring-rose-200'
          : isHighlighted
            ? 'border-[#1c1917] ring-2 ring-stone-300'
            : 'border-[#e7e0d9] hover:border-[#cfc6bd]'
      }`}
    >
      <Handle type="target" position={Position.Top} className="!h-2 !w-2 !border-[#fff] !bg-[#a8a29e]" />

      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className={`h-2 w-2 shrink-0 rounded-full transition-colors duration-300 ${st.dot}`} />
          <span className="truncate text-[13px] font-semibold text-[#1c1917]">
            {concept.label}
          </span>
        </div>
        <span className="shrink-0 font-mono text-[10px] text-[#78716c]">
          {concept.id} · {st.label}
        </span>
      </div>

      <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[#57534e]">
        {concept.understanding}
      </p>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#f0eae4] pt-2">
        <span className="font-mono text-[10px] text-[#9b938b]">
          置信度 {Math.round(concept.confidence * 100)}%
        </span>
        <div className="flex flex-wrap gap-1">
          {concept.sourceMessageIds.map((mid) => (
            <button
              key={mid}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTraceMessage(mid);
              }}
              className="inline-flex items-center gap-0.5 rounded-md border border-[#e7e0d9] bg-[#faf6f2] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#1c1917] transition-all duration-200 hover:border-[#1c1917] hover:bg-[#1c1917] hover:text-white active:scale-95 cursor-pointer"
              title={`定位原话 ${mid}`}
            >
              {mid}
              <ArrowUpRight className="h-2.5 w-2.5" />
            </button>
          ))}
        </div>
      </div>

      {isBlamed && (
        <div className="animate-ea-fade-in mt-2 rounded-lg border border-rose-200/80 bg-rose-50 px-2 py-1 text-center text-[10px] font-semibold text-rose-700">
          考场错因节点
        </div>
      )}

      <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !border-[#fff] !bg-[#a8a29e]" />
    </div>
  );
}

function RuleCardNode({ data }: NodeProps<Node<RuleNodeData>>) {
  const { rule, isBlamed, isHighlighted, onTraceMessage } = data;
  const missingBoundary = rule.condition.includes('未说明');

  return (
    <div
      className={`animate-ea-node w-[252px] rounded-2xl border p-3.5 copilot-card-shadow transition-all duration-300 ${
        isBlamed
          ? 'border-rose-500 bg-rose-50/40 ring-2 ring-rose-200'
          : isHighlighted
            ? 'border-[#1c1917] bg-white ring-2 ring-stone-300'
            : 'border-[#e7e0d9] bg-[#fcfaf7] hover:border-[#cfc6bd]'
      }`}
    >
      <Handle type="target" position={Position.Top} className="!h-2 !w-2 !border-[#fff] !bg-[#78716c]" />

      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-[#78716c]">
          规则 · {rule.id}
        </span>
        {isBlamed && (
          <span className="animate-ea-fade-in rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
            答错依据
          </span>
        )}
      </div>

      <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#1c1917]">
        “{rule.statement}”
      </p>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#efe9e2] pt-2">
        <span
          className={`truncate text-[10px] font-medium ${
            missingBoundary ? 'text-amber-700' : 'text-[#6e6760]'
          }`}
          title={`适用边界：${rule.condition}`}
        >
          边界：{rule.condition}
        </span>

        <div className="flex shrink-0 gap-1">
          {rule.sourceMessageIds.map((mid) => (
            <button
              key={mid}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTraceMessage(mid);
              }}
              className="inline-flex items-center gap-0.5 rounded-md border border-[#e7e0d9] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#1c1917] transition-all duration-200 hover:border-[#1c1917] hover:bg-[#1c1917] hover:text-white active:scale-95 cursor-pointer"
              title={`定位原话 ${mid}`}
            >
              {mid}
              <ArrowUpRight className="h-2.5 w-2.5" />
            </button>
          ))}
        </div>
      </div>

      <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !border-[#fff] !bg-[#78716c]" />
    </div>
  );
}

const nodeTypes = {
  conceptNode: ConceptCardNode,
  ruleNode: RuleCardNode,
};

/**
 * Smoothly glides the React Flow camera when the drawer opens, new nodes appear,
 * or the student clicks a cited rule/concept pill in the Exam panel.
 */
function BrainCameraController({
  nodeCount,
  isPanelOpen,
  highlightedNodeId,
}: {
  nodeCount: number;
  isPanelOpen: boolean;
  highlightedNodeId: string | null;
}) {
  const { fitView } = useReactFlow();

  useEffect(() => {
    if (!isPanelOpen || nodeCount === 0) return;
    const timer = setTimeout(() => {
      void fitView({ duration: 420, padding: 0.22 });
    }, 330);
    return () => clearTimeout(timer);
  }, [isPanelOpen, nodeCount, fitView]);

  useEffect(() => {
    if (!isPanelOpen || !highlightedNodeId) return;
    const timer = setTimeout(() => {
      void fitView({
        nodes: [{ id: highlightedNodeId }],
        duration: 460,
        padding: 0.6,
        maxZoom: 1.15,
      });
    }, 120);
    return () => clearTimeout(timer);
  }, [highlightedNodeId, isPanelOpen, fitView]);

  return null;
}

interface BrainGraphProps {
  brain: ApprenticeBrain;
  blamedRuleIds: string[];
  blamedConceptIds: string[];
  highlightedNodeId: string | null;
  isPanelOpen?: boolean;
  onTraceMessage: (msgId: string) => void;
  onPickGapToAnswer: (gapQuestion: string) => void;
}

export function BrainGraph({
  brain,
  blamedRuleIds,
  blamedConceptIds,
  highlightedNodeId,
  isPanelOpen = true,
  onTraceMessage,
  onPickGapToAnswer,
}: BrainGraphProps) {
  const [subView, setSubView] = useState<'graph' | 'gaps'>('graph');
  const openGaps = brain.gaps.filter((g) => !g.resolved);

  const { nodes, edges } = useMemo(() => {
    const blamedRuleSet = new Set(blamedRuleIds);
    const blamedConceptSet = new Set(blamedConceptIds);
    const computedNodes: Node[] = [];
    const computedEdges: Edge[] = [];

    brain.concepts.forEach((concept, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      computedNodes.push({
        id: concept.id,
        type: 'conceptNode',
        position: { x: 20 + col * 256, y: 20 + row * 172 },
        data: {
          concept,
          isBlamed: blamedConceptSet.has(concept.id),
          isHighlighted: highlightedNodeId === concept.id,
          onTraceMessage,
        },
      });
    });

    const conceptRows = Math.max(1, Math.ceil(brain.concepts.length / 2));
    const ruleBaseY = 44 + conceptRows * 175;

    brain.rules.forEach((rule, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const isBlamed = blamedRuleSet.has(rule.id);

      computedNodes.push({
        id: rule.id,
        type: 'ruleNode',
        position: { x: 20 + col * 272, y: ruleBaseY + row * 168 },
        data: {
          rule,
          isBlamed,
          isHighlighted: highlightedNodeId === rule.id,
          onTraceMessage,
        },
      });

      const validTargets = rule.relatedConceptIds.filter((cid) =>
        brain.concepts.some((c) => c.id === cid)
      );
      for (const cid of validTargets) {
        computedEdges.push({
          id: `e_${cid}_${rule.id}`,
          source: cid,
          target: rule.id,
          animated: isBlamed || highlightedNodeId === rule.id,
          style: {
            stroke: isBlamed ? '#e11d48' : '#78716c',
            strokeWidth: isBlamed ? 2 : 1.4,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: isBlamed ? '#e11d48' : '#78716c',
          },
        });
      }
    });

    return { nodes: computedNodes, edges: computedEdges };
  }, [brain.concepts, brain.rules, blamedRuleIds, blamedConceptIds, highlightedNodeId, onTraceMessage]);

  const isEmpty = brain.concepts.length === 0 && brain.rules.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Gliding sub-view toggle */}
      <div className="flex items-center justify-between border-b border-[#e7e0d9] px-4 py-2">
        <div className="relative grid grid-cols-2 rounded-lg bg-[#ece6df] p-0.5 text-xs">
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-[#1c1917] transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              subView === 'gaps' ? 'translate-x-full' : 'translate-x-0'
            }`}
          />
          <button
            type="button"
            onClick={() => setSubView('graph')}
            className={`relative z-10 rounded-md px-3 py-1 font-medium transition-colors duration-200 cursor-pointer ${
              subView === 'graph' ? 'text-white' : 'text-[#6e6760] hover:text-[#1c1917]'
            }`}
          >
            脑内图谱
          </button>
          <button
            type="button"
            onClick={() => setSubView('gaps')}
            className={`relative z-10 inline-flex items-center justify-center gap-1 rounded-md px-3 py-1 font-medium transition-colors duration-200 cursor-pointer ${
              subView === 'gaps' ? 'text-white' : 'text-[#6e6760] hover:text-[#1c1917]'
            }`}
          >
            知识盲区
            {openGaps.length > 0 && (
              <span
                className={`font-mono text-[10px] ${
                  subView === 'gaps' ? 'text-stone-300' : 'text-amber-700'
                }`}
              >
                {openGaps.length}
              </span>
            )}
          </button>
        </div>

        <span className="font-mono text-[10px] text-[#9b938b]">v{brain.version}</span>
      </div>

      {/* Content */}
      {subView === 'gaps' ? (
        <div key="gaps" className="animate-ea-fade-in flex-1 overflow-y-auto p-4 space-y-2.5">
          {brain.gaps.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-10 text-center">
              <p className="text-xs font-medium text-[#6e6760]">暂无未解决的知识盲区</p>
              <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-[#9b938b]">
                讲课中遗漏的前提或模糊表述，会自动沉淀在这里提醒补课。
              </p>
            </div>
          ) : (
            brain.gaps.map((gap) => (
              <div
                key={gap.id}
                className={`animate-ea-fade-up rounded-2xl border p-3.5 transition-all duration-200 ${
                  gap.resolved
                    ? 'border-[#e7e0d9] bg-white/50 opacity-60'
                    : 'border-[#e7e0d9] bg-white copilot-card-shadow hover:border-[#cfc6bd]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold text-[#78716c]">
                    {gap.id}
                  </span>
                  {gap.resolved ? (
                    <span className="text-[11px] font-medium text-emerald-700">已解决</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onPickGapToAnswer(gap.question)}
                      className="text-[11px] font-medium text-[#1c1917] underline decoration-[#d6cec6] underline-offset-4 transition-colors hover:decoration-[#1c1917] cursor-pointer"
                    >
                      去解答 →
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#1c1917]">{gap.question}</p>
              </div>
            ))
          )}
        </div>
      ) : isEmpty ? (
        <div key="empty" className="animate-ea-fade-in flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="h-2 w-2 rounded-full bg-[#d6cec6]" />
          <p className="mt-3 text-xs font-medium text-[#57534e]">大脑为空白状态</p>
          <p className="mt-1.5 max-w-[230px] text-[11px] leading-relaxed text-[#9b938b]">
            给{brain.apprenticeName}讲完第一段内容后，概念节点与规则连线会在此处实时生长。
          </p>
        </div>
      ) : (
        <div key="graph" className="animate-ea-fade-in relative flex-1 min-h-[240px]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.22 }}
            minZoom={0.45}
            maxZoom={1.45}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="#ded7cf" gap={20} size={1} />
            <Controls showInteractive={false} />
            <BrainCameraController
              nodeCount={nodes.length}
              isPanelOpen={isPanelOpen}
              highlightedNodeId={highlightedNodeId}
            />
          </ReactFlow>

          <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-3 rounded-full border border-[#e7e0d9] bg-white/95 px-3 py-1 text-[10px] font-medium text-[#6e6760] backdrop-blur-xs">
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              模糊
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-600" />
              误区
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              扎实
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
