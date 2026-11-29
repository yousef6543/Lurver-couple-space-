import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eraser,
  Eye,
  Grid3X3,
  Heart,
  Paintbrush,
  Palette,
  RefreshCw,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import {
  COUPLE_LIVE_EVENT_DOM_EVENT,
  type CoupleLiveEventMessage,
} from '../services/coupleSyncClient';
import {
  PICTIONARY_WORDS,
  createEmptyDoodleState,
  evaluateTicTacToeWinner,
  mergeDoodleStrokeIdempotent,
  type DoodlePoint,
  type DoodleStroke,
} from '../utils/creativeSpaceLogic';
import { toIsoDate } from '../utils/spaceLogic';

type DeskMode = 'canvas' | 'ttt' | 'pictionary';
type BrushTool = 'pen' | 'eraser' | 'heart';

const BRUSH_COLORS = [
  '#e11d48',
  '#1d4ed8',
  '#0d9488',
  '#d97706',
  '#7c3aed',
  '#111827',
  '#ffffff',
];

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  const topCurveHeight = size * 0.3;
  ctx.moveTo(x, y + topCurveHeight);
  ctx.bezierCurveTo(x, y, x - size / 2, y, x - size / 2, y + topCurveHeight);
  ctx.bezierCurveTo(x - size / 2, y + (size + topCurveHeight) / 2, x, y + (size + topCurveHeight) / 1.25, x, y + size);
  ctx.bezierCurveTo(x, y + (size + topCurveHeight) / 1.25, x + size / 2, y + (size + topCurveHeight) / 2, x + size / 2, y + topCurveHeight);
  ctx.bezierCurveTo(x + size / 2, y, x, y, x, y + topCurveHeight);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function DoodleDeskView() {
  const {
    state,
    activePartner,
    activeDisplayName,
    resolveSlotLabel,
    sendLiveEvent,
    updateDoodleState,
    addMemory,
    showToast,
  } = useSpace();

  const doodle = state.doodleState ?? createEmptyDoodleState();
  const [mode, setMode] = useState<DeskMode>('canvas');
  const [tool, setTool] = useState<BrushTool>('pen');
  const [color, setColor] = useState<string>(BRUSH_COLORS[0]);
  const [brushSize, setBrushSize] = useState<number>(5);
  const [transparentDesk, setTransparentDesk] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<boolean>(false);
  const activeStrokeRef = useRef<DoodleStroke | null>(null);
  const strokesRef = useRef<DoodleStroke[]>(doodle.strokes);
  strokesRef.current = doodle.strokes;

  // Render all strokes onto HTML5 canvas
  const redrawCanvas = useCallback(
    (strokes: DoodleStroke[], draftStroke?: DoodleStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (!transparentDesk) {
        ctx.fillStyle = '#fffdf9';
        ctx.fillRect(0, 0, w, h);
        // Subtle dot-grid paper feel
        ctx.fillStyle = 'rgba(120, 113, 108, 0.14)';
        for (let gx = 24; gx < w; gx += 28) {
          for (let gy = 24; gy < h; gy += 28) {
            ctx.beginPath();
            ctx.arc(gx, gy, 1.1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      const list = draftStroke ? [...strokes, draftStroke] : strokes;
      for (const stroke of list) {
        if (!stroke.points.length) continue;
        if (stroke.kind === 'heart') {
          const p = stroke.points[0];
          drawHeart(ctx, p.x * w, p.y * h - stroke.size * 2, stroke.size * 4.2, stroke.color);
          continue;
        }
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = stroke.kind === 'eraser' ? stroke.size * 3 : stroke.size;
        if (stroke.kind === 'eraser') {
          ctx.globalCompositeOperation = transparentDesk ? 'destination-out' : 'source-over';
          ctx.strokeStyle = '#fffdf9';
        } else {
          ctx.strokeStyle = stroke.color;
        }
        ctx.beginPath();
        stroke.points.forEach((pt, i) => {
          const px = pt.x * w;
          const py = pt.y * h;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        if (stroke.points.length === 1) {
          const p0 = stroke.points[0];
          ctx.lineTo(p0.x * w + 0.5, p0.y * h + 0.5);
        }
        ctx.stroke();
        ctx.restore();
      }
    },
    [transparentDesk]
  );

  useEffect(() => {
    redrawCanvas(doodle.strokes, activeStrokeRef.current);
  }, [doodle.strokes, redrawCanvas, mode]);

  // Listen to real-time DOODLE_EVENT frames from /ws/couple
  useEffect(() => {
    const onLiveEvent = (e: Event) => {
      const msg = (e as CustomEvent<CoupleLiveEventMessage>).detail;
      if (!msg || msg.eventType !== 'DOODLE_EVENT') return;
      const action = msg.payload?.action;
      if (action === 'stroke' && msg.payload?.stroke) {
        const incoming = msg.payload.stroke as DoodleStroke;
        updateDoodleState((prev) => ({
          ...prev,
          strokes: mergeDoodleStrokeIdempotent(prev.strokes, incoming),
        }));
      } else if (action === 'clear') {
        updateDoodleState((prev) => ({ ...prev, strokes: [] }));
      }
    };
    window.addEventListener(COUPLE_LIVE_EVENT_DOM_EVENT, onLiveEvent);
    return () => window.removeEventListener(COUPLE_LIVE_EVENT_DOM_EVENT, onLiveEvent);
  }, [updateDoodleState]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): DoodlePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    const strokeId = `str_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const newStroke: DoodleStroke = {
      id: strokeId,
      author: activePartner,
      color,
      size: brushSize,
      kind: tool,
      points: [pt],
      createdAt: Date.now(),
    };
    if (tool === 'heart') {
      updateDoodleState((prev) => ({
        ...prev,
        strokes: mergeDoodleStrokeIdempotent(prev.strokes, newStroke),
      }));
      sendLiveEvent('DOODLE_EVENT', { action: 'stroke', stroke: newStroke });
      return;
    }
    drawingRef.current = true;
    activeStrokeRef.current = newStroke;
    redrawCanvas(strokesRef.current, newStroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    const pt = getNormalizedPoint(e);
    const pts = activeStrokeRef.current.points;
    const last = pts[pts.length - 1];
    // Thin points slightly to keep WebSocket/Firestore payloads compact
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.005) return;
    activeStrokeRef.current = {
      ...activeStrokeRef.current,
      points: [...pts, pt].slice(0, 120),
    };
    redrawCanvas(strokesRef.current, activeStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    const finished = activeStrokeRef.current;
    drawingRef.current = false;
    activeStrokeRef.current = null;
    updateDoodleState((prev) => ({
      ...prev,
      strokes: mergeDoodleStrokeIdempotent(prev.strokes, finished),
    }));
    sendLiveEvent('DOODLE_EVENT', { action: 'stroke', stroke: finished });
  };

  const handleUndo = () => {
    updateDoodleState((prev) => ({
      ...prev,
      strokes: prev.strokes.slice(0, -1),
    }));
  };

  const handleClearCanvas = () => {
    updateDoodleState((prev) => ({ ...prev, strokes: [] }));
    sendLiveEvent('DOODLE_EVENT', { action: 'clear' });
    showToast('Canvas cleared');
  };

  const handleSaveToMemories = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    addMemory({
      title: `Doodle by ${activeDisplayName}`,
      date: toIsoDate(new Date()),
      author: activePartner,
      caption: 'Sketched together on our shared Doodle Desk.',
      location: 'Doodle Desk',
      tag: 'Everyday',
      favorite: false,
      imageUrl: dataUrl,
    });
  };

  // --- Tic-Tac-Toe Handlers ---
  const handleTttMove = (idx: number) => {
    if (doodle.ttt.winner || doodle.ttt.board[idx]) return;
    const nextBoard = [...doodle.ttt.board];
    const mark = doodle.ttt.nextTurn;
    nextBoard[idx] = mark;
    const winner = evaluateTicTacToeWinner(nextBoard);
    const nextScores = { ...doodle.ttt.scores };
    if (winner === 'X') nextScores.X += 1;
    if (winner === 'O') nextScores.O += 1;

    updateDoodleState((prev) => ({
      ...prev,
      ttt: {
        board: nextBoard,
        nextTurn: mark === 'X' ? 'O' : 'X',
        winner,
        scores: nextScores,
      },
    }));
  };

  const handleTttReset = () => {
    updateDoodleState((prev) => ({
      ...prev,
      ttt: {
        ...prev.ttt,
        board: ['', '', '', '', '', '', '', '', ''],
        nextTurn: 'X',
        winner: null,
      },
    }));
  };

  // --- Pictionary Handlers ---
  const startPictionaryRound = (markSolved = false) => {
    const nextWord = PICTIONARY_WORDS[Math.floor(Math.random() * PICTIONARY_WORDS.length)];
    updateDoodleState((prev) => ({
      ...prev,
      strokes: [],
      pictionary: {
        active: true,
        word: nextWord,
        drawer: activePartner,
        roundStartedAt: Date.now(),
        solvedCount: markSolved ? prev.pictionary.solvedCount + 1 : prev.pictionary.solvedCount,
      },
    }));
    sendLiveEvent('DOODLE_EVENT', { action: 'clear' });
    setMode('pictionary');
  };

  const isDrawer = doodle.pictionary.drawer === activePartner;

  return (
    <div data-testid="doodle-desk-view" className="space-y-4">
      {/* Mode Switcher */}
      <div className="surface-card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Doodle Desk modes">
          {(
            [
              { id: 'canvas', label: 'Live Doodle Board', icon: Palette },
              { id: 'ttt', label: 'Tic-Tac-Toe', icon: Grid3X3 },
              { id: 'pictionary', label: 'Pictionary', icon: Sparkles },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              data-testid={`doodle-mode-${id}`}
              onClick={() => setMode(id)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs sm:text-sm font-extrabold border transition-colors"
              style={{
                background: mode === id ? 'var(--acc)' : 'var(--hero)',
                color: mode === id ? 'var(--acc-ink)' : 'var(--ink)',
                borderColor: mode === id ? 'var(--acc)' : 'var(--line)',
              }}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {(mode === 'canvas' || mode === 'pictionary') && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTransparentDesk((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border"
              style={{
                background: transparentDesk ? 'var(--soft)' : 'var(--hero)',
                borderColor: transparentDesk ? 'var(--acc)' : 'var(--line)',
                color: transparentDesk ? 'var(--acc)' : 'var(--ink)',
              }}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{transparentDesk ? 'Transparent Mode On' : 'Paper Canvas'}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveToMemories}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold border"
              style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--acc)' }}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Save to Memories</span>
            </button>
          </div>
        )}
      </div>

      {/* Pictionary Round Banner */}
      {mode === 'pictionary' && (
        <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              Pictionary · Solved together: {doodle.pictionary.solvedCount}
            </p>
            {doodle.pictionary.active ? (
              <p className="text-base font-extrabold mt-0.5">
                {isDrawer
                  ? `Your secret word to draw: “${doodle.pictionary.word}”`
                  : `${resolveSlotLabel(doodle.pictionary.drawer)} is drawing — guess it in Chat!`}
              </p>
            ) : (
              <p className="text-sm font-bold mt-0.5" style={{ color: 'var(--mut)' }}>
                Start a round to get a secret word while your partner watches live.
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {doodle.pictionary.active && (
              <button
                type="button"
                onClick={() => startPictionaryRound(true)}
                className="px-4 py-2 rounded-full text-xs font-extrabold"
                style={{ background: 'var(--ok)', color: '#fff' }}
              >
                Guessed! Next Word
              </button>
            )}
            <button
              type="button"
              onClick={() => startPictionaryRound(false)}
              className="px-4 py-2 rounded-full text-xs font-extrabold border"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)', borderColor: 'var(--acc)' }}
            >
              {doodle.pictionary.active ? 'Skip Word' : 'Start Round'}
            </button>
          </div>
        </div>
      )}

      {/* Live Canvas Surface (Canvas + Pictionary) */}
      {(mode === 'canvas' || mode === 'pictionary') && (
        <div className="space-y-3">
          {/* Toolbar */}
          <div className="surface-card p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'pen', label: 'Pen', icon: Paintbrush },
                  { id: 'heart', label: 'Heart Stamp', icon: Heart },
                  { id: 'eraser', label: 'Eraser', icon: Eraser },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTool(id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border"
                  style={{
                    background: tool === id ? 'var(--soft)' : 'var(--hero)',
                    borderColor: tool === id ? 'var(--acc)' : 'var(--line)',
                    color: tool === id ? 'var(--acc)' : 'var(--ink)',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}

              <div className="h-5 w-px mx-1" style={{ background: 'var(--line)' }} />

              {BRUSH_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => {
                    setColor(swatch);
                    if (tool === 'eraser') setTool('pen');
                  }}
                  aria-label={`Select color ${swatch}`}
                  className="w-6 h-6 rounded-full border-2 transition-transform"
                  style={{
                    background: swatch,
                    borderColor: color === swatch ? 'var(--acc)' : 'rgba(128,128,128,0.4)',
                    transform: color === swatch ? 'scale(1.16)' : 'scale(1)',
                  }}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="range"
                min={2}
                max={16}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                aria-label="Brush thickness"
                className="w-20 accent-[var(--acc)]"
              />
              <button
                type="button"
                onClick={handleUndo}
                disabled={doodle.strokes.length === 0}
                aria-label="Undo last stroke"
                className="w-8 h-8 rounded-xl grid place-items-center border disabled:opacity-40"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleClearCanvas}
                aria-label="Clear canvas"
                className="w-8 h-8 rounded-xl grid place-items-center border"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--danger)' }}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Drawing Surface */}
          <div
            className={`rounded-[26px] border overflow-hidden shadow-inner ${
              transparentDesk ? 'backdrop-blur-md bg-white/10' : ''
            }`}
            style={{ borderColor: 'var(--line)' }}
          >
            <canvas
              ref={canvasRef}
              data-testid="doodle-canvas"
              width={960}
              height={500}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-[360px] sm:h-[440px] touch-none cursor-crosshair block"
            />
          </div>
        </div>
      )}

      {/* Tic-Tac-Toe Mode */}
      {mode === 'ttt' && (
        <div data-testid="ttt-board-card" className="surface-card p-6 max-w-md mx-auto space-y-5 text-center">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="px-3 py-1.5 rounded-xl border" style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--acc)' }}>
              X · {resolveSlotLabel('Syasya')}: {doodle.ttt.scores.X}
            </span>
            <span className="px-3 py-1.5 rounded-xl border" style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}>
              O · {resolveSlotLabel('Yousef')}: {doodle.ttt.scores.O}
            </span>
          </div>

          <p className="text-base font-extrabold">
            {doodle.ttt.winner === 'draw'
              ? 'It’s a tie! Ready for a rematch?'
              : doodle.ttt.winner
                ? `${doodle.ttt.winner} wins this round!`
                : `Next turn: ${doodle.ttt.nextTurn}`}
          </p>

          <div className="grid grid-cols-3 gap-2.5 max-w-[280px] mx-auto">
            {doodle.ttt.board.map((cell, idx) => (
              <button
                key={idx}
                type="button"
                data-testid={`ttt-cell-${idx}`}
                onClick={() => handleTttMove(idx)}
                disabled={Boolean(cell || doodle.ttt.winner)}
                aria-label={`Square ${idx + 1}: ${cell || 'empty'}`}
                className="aspect-square rounded-2xl border text-3xl font-extrabold grid place-items-center transition-transform active:scale-95 disabled:cursor-default"
                style={{
                  background: cell ? 'var(--soft)' : 'var(--hero)',
                  borderColor: cell ? 'var(--acc)' : 'var(--line)',
                  color: cell === 'X' ? 'var(--acc)' : 'var(--ink)',
                }}
              >
                {cell}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleTttReset}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-extrabold border"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>New Round</span>
          </button>
        </div>
      )}
    </div>
  );
}
