import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  GraduationCap,
  Grid,
  Highlighter,
  Lightbulb,
  Loader2,
  PenTool,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type { HelpLevel, SketchCheckResult } from '@core/index.js';
import { useI18n } from '../../i18n/index.js';
import { RichStudyText } from '../RichText/RichStudyText.js';

type ToolKind = 'pen' | 'highlighter' | 'eraser';

interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
}

interface Stroke {
  tool: ToolKind;
  color: string;
  size: number;
  points: StrokePoint[];
}

interface SketchPadModalProps {
  open: boolean;
  courseName: string;
  documentTitle?: string;
  isChecking?: boolean;
  isLaunchingApprentice?: boolean;
  onClose: () => void;
  onCheckSketch: (params: {
    imageDataUrl: string;
    helpLevel: Exclude<HelpLevel, 'L3'>;
    userNote?: string;
  }) => Promise<SketchCheckResult>;
  onSaveSketch: (params: {
    imageDataUrl: string;
    userNote?: string;
    diagnosis?: SketchCheckResult | null;
    launchApprentice?: boolean;
  }) => Promise<void>;
}

const PEN_COLORS = ['#1c1917', '#b45309', '#be123c'];

function renderStrokesToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: Stroke[],
  showGrid: boolean,
  forExport: boolean
) {
  ctx.save();
  ctx.fillStyle = '#fffdf9';
  ctx.fillRect(0, 0, width, height);

  if (showGrid && !forExport) {
    ctx.fillStyle = '#dfd7ce';
    const gap = 22;
    for (let x = gap; x < width; x += gap) {
      for (let y = gap; y < height; y += gap) {
        ctx.beginPath();
        ctx.arc(x, y, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.tool === 'eraser') {
      ctx.strokeStyle = '#fffdf9';
      ctx.globalAlpha = 1;
      ctx.lineWidth = stroke.size;
    } else if (stroke.tool === 'highlighter') {
      ctx.strokeStyle = stroke.color;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = stroke.size;
    } else {
      ctx.strokeStyle = stroke.color;
      ctx.globalAlpha = 1;
      ctx.lineWidth = stroke.size;
    }

    const pts = stroke.points;
    ctx.beginPath();
    if (pts.length === 1) {
      ctx.fillStyle = ctx.strokeStyle;
      ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i += 1) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function SketchPadModal({
  open,
  courseName,
  documentTitle,
  isChecking = false,
  isLaunchingApprentice = false,
  onClose,
  onCheckSketch,
  onSaveSketch,
}: SketchPadModalProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [tool, setTool] = useState<ToolKind>('pen');
  const [color, setColor] = useState(PEN_COLORS[0]);
  const [showGrid, setShowGrid] = useState(true);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const [note, setNote] = useState('');
  const [result, setResult] = useState<SketchCheckResult | null>(null);
  const [checkErr, setCheckErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  strokesRef.current = strokes;

  const redraw = useCallback(
    (extraStroke?: Stroke | null) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);
      const all = extraStroke ? [...strokesRef.current, extraStroke] : strokesRef.current;
      renderStrokesToCanvas(ctx, rect.width, rect.height, all, showGrid, false);
      ctx.restore();
    },
    [showGrid]
  );

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => redraw());
    const onResize = () => redraw();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setStrokes((prev) => prev.slice(0, -1));
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, redraw, onClose]);

  useEffect(() => {
    if (open) redraw();
  }, [open, strokes, showGrid, redraw]);

  if (!open) return null;

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      pressure: e.pressure && e.pressure > 0 ? e.pressure : 0.5,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    const baseSize = tool === 'eraser' ? 18 : tool === 'highlighter' ? 14 : 2.6;
    const stroke: Stroke = {
      tool,
      color: tool === 'highlighter' ? '#f59e0b' : color,
      size: baseSize,
      points: [pt],
    };
    activeStrokeRef.current = stroke;
    redraw(stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const active = activeStrokeRef.current;
    if (!active) return;
    const pt = getPoint(e);
    const prev = active.points[active.points.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.2) return;
    active.points.push(pt);
    redraw(active);
  };

  const finishStroke = () => {
    const active = activeStrokeRef.current;
    if (!active) return;
    activeStrokeRef.current = null;
    setStrokes((prev) => [...prev, active]);
  };

  const exportSketchDataUrl = (): string => {
    const container = containerRef.current;
    const width = Math.max(640, Math.round(container?.clientWidth ?? 960));
    const height = Math.max(420, Math.round(container?.clientHeight ?? 540));
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext('2d');
    if (ctx) {
      renderStrokesToCanvas(ctx, width, height, strokesRef.current, false, true);
    }
    return offscreen.toDataURL('image/png');
  };

  const handleRunCheck = async (level: Exclude<HelpLevel, 'L3'>) => {
    if (strokes.length === 0 && !note.trim()) return;
    setCheckErr(null);
    try {
      const dataUrl = exportSketchDataUrl();
      const res = await onCheckSketch({
        imageDataUrl: dataUrl,
        helpLevel: level,
        userNote: note.trim() || undefined,
      });
      setResult(res);
    } catch (err) {
      setCheckErr(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSave = async (launchApprentice: boolean) => {
    if (strokes.length === 0 && !note.trim()) return;
    setSaving(true);
    try {
      const dataUrl = exportSketchDataUrl();
      await onSaveSketch({
        imageDataUrl: dataUrl,
        userNote: note.trim() || undefined,
        diagnosis: result,
        launchApprentice,
      });
      if (launchApprentice) {
        onClose();
      } else {
        setSavedFlag(true);
        window.setTimeout(() => setSavedFlag(false), 1800);
      }
    } finally {
      setSaving(false);
    }
  };

  const hasContent = strokes.length > 0 || note.trim().length > 0;

  return (
    <div
      onClick={onClose}
      className="animate-ea-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#1c1917]/35 p-3 sm:p-5 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-ea-modal flex h-[min(88vh,760px)] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#e7e0d9] bg-[#faf6f2] shadow-2xl"
      >
        {/* Top toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e7e0d9] bg-white px-4 py-2.5 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-semibold text-[#1c1917] shrink-0">{t.sketchTitle}</span>
            <span className="hidden sm:inline truncate text-xs text-[#9b938b]">
              {documentTitle || courseName}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Ink colors */}
            <div className="flex items-center gap-1 rounded-full border border-[#e7e0d9] bg-[#faf6f2] px-2 py-1">
              {PEN_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    setColor(hex);
                    setTool('pen');
                  }}
                  className={`h-4 w-4 rounded-full transition-transform cursor-pointer ${
                    tool === 'pen' && color === hex ? 'scale-115 ring-2 ring-[#1c1917] ring-offset-1' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => setTool('pen')}
              title={t.sketchPen}
              className={`rounded-full border p-1.5 transition-colors cursor-pointer ${
                tool === 'pen'
                  ? 'border-[#1c1917] bg-[#1c1917] text-white'
                  : 'border-[#e7e0d9] bg-[#faf6f2] text-[#44403c] hover:border-[#1c1917]'
              }`}
            >
              <PenTool className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setTool('highlighter')}
              title={t.sketchHighlighter}
              className={`rounded-full border p-1.5 transition-colors cursor-pointer ${
                tool === 'highlighter'
                  ? 'border-amber-500 bg-amber-400 text-[#1c1917]'
                  : 'border-[#e7e0d9] bg-[#faf6f2] text-[#44403c] hover:border-[#1c1917]'
              }`}
            >
              <Highlighter className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setTool('eraser')}
              title={t.sketchEraser}
              className={`rounded-full border p-1.5 transition-colors cursor-pointer ${
                tool === 'eraser'
                  ? 'border-[#1c1917] bg-[#1c1917] text-white'
                  : 'border-[#e7e0d9] bg-[#faf6f2] text-[#44403c] hover:border-[#1c1917]'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>

            <span className="mx-0.5 h-4 w-px bg-[#e7e0d9]" />

            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={() => setStrokes((prev) => prev.slice(0, -1))}
              title={t.sketchUndo}
              className="rounded-full border border-[#e7e0d9] bg-[#faf6f2] p-1.5 text-[#44403c] hover:border-[#1c1917] disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={() => {
                setStrokes([]);
                setResult(null);
              }}
              title={t.sketchClear}
              className="rounded-full border border-[#e7e0d9] bg-[#faf6f2] p-1.5 text-[#44403c] hover:border-rose-500 hover:text-rose-700 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              title={t.sketchGrid}
              className={`rounded-full border p-1.5 transition-colors cursor-pointer ${
                showGrid
                  ? 'border-[#1c1917] bg-[#f3eeea] text-[#1c1917]'
                  : 'border-[#e7e0d9] bg-[#faf6f2] text-[#78716c]'
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="ml-1 rounded-full p-1.5 text-[#78716c] hover:bg-[#f3eeea] hover:text-[#1c1917] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Drawing surface + optional diagnosis panel */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <div ref={containerRef} className="relative flex-1 bg-[#fffdf9]">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              className="h-full w-full touch-none cursor-crosshair block"
            />
          </div>

          {(result || checkErr) && (
            <div className="animate-gf-drawer-right w-full max-w-xs sm:max-w-sm shrink-0 overflow-y-auto border-l border-[#e7e0d9] bg-[#faf6f2] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-semibold text-[#1c1917]">
                  {result?.summary || 'Error'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setCheckErr(null);
                  }}
                  className="rounded-full p-1 text-[#9b938b] hover:bg-[#efeae4] hover:text-[#1c1917] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {checkErr && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {checkErr}
                </div>
              )}

              {result && (
                <>
                  {result.spottedIssues.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {result.spottedIssues.map((issue, idx) => (
                        <span
                          key={idx}
                          className="rounded-lg bg-amber-100/90 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                        >
                          {issue}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="rounded-2xl border border-[#e7e0d9] bg-white p-3">
                    <RichStudyText content={result.contentMarkdown} />
                  </div>

                  {result.selfCheckQuestion && (
                    <div className="rounded-xl border border-[#e7e0d9] bg-white/75 px-3 py-2 text-xs text-[#44403c]">
                      <RichStudyText content={result.selfCheckQuestion} />
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Bottom action bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e7e0d9] bg-white px-4 py-3 shrink-0">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.sketchNotePlaceholder}
            className="min-w-[180px] flex-1 rounded-full border border-[#e7e0d9] bg-[#faf6f2] px-3.5 py-1.5 text-xs text-[#1c1917] placeholder:text-[#9b938b] focus:border-[#1c1917] focus:bg-white focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!hasContent || isChecking}
              onClick={() => void handleRunCheck('L1')}
              className="inline-flex items-center gap-1 rounded-full border border-[#e7e0d9] bg-[#faf6f2] px-3 py-1.5 text-xs font-medium text-[#1c1917] hover:border-[#1c1917] disabled:opacity-45 transition-colors cursor-pointer"
            >
              {isChecking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lightbulb className="h-3.5 w-3.5" />}
              {t.sketchCheckL1}
            </button>

            <button
              type="button"
              disabled={!hasContent || isChecking}
              onClick={() => void handleRunCheck('L2')}
              className="inline-flex items-center gap-1 rounded-full border border-[#e7e0d9] bg-[#faf6f2] px-3 py-1.5 text-xs font-medium text-[#1c1917] hover:border-[#1c1917] disabled:opacity-45 transition-colors cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {t.sketchCheckL2}
            </button>

            <button
              type="button"
              disabled={!hasContent || saving}
              onClick={() => void handleSave(false)}
              className="inline-flex items-center gap-1 rounded-full border border-[#e7e0d9] bg-[#faf6f2] px-3 py-1.5 text-xs font-medium text-[#1c1917] hover:border-[#1c1917] disabled:opacity-45 transition-colors cursor-pointer"
            >
              {savedFlag ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Save className="h-3.5 w-3.5" />}
              {t.sketchSaveBtn}
            </button>

            <button
              type="button"
              disabled={!hasContent || saving || isLaunchingApprentice}
              onClick={() => void handleSave(true)}
              className="inline-flex items-center gap-1 rounded-full bg-[#1c1917] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#332e2b] disabled:opacity-45 transition-colors cursor-pointer"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              {t.sketchQuizBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
