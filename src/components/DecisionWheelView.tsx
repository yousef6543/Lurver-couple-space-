import React, { useEffect, useState } from 'react';
import {
  CalendarPlus,
  Dices,
  Layers,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import {
  COUPLE_LIVE_EVENT_DOM_EVENT,
  type CoupleLiveEventMessage,
} from '../services/coupleSyncClient';
import {
  WHEEL_SLICE_COLORS,
  computeWheelSpinTarget,
  createDefaultDecisionWheelState,
  type WheelCategoryId,
} from '../utils/creativeSpaceLogic';
import { toIsoDate } from '../utils/spaceLogic';

const CATEGORY_TABS: Array<{ id: WheelCategoryId; label: string; emoji: string }> = [
  { id: 'date', label: 'Date Night', emoji: '✨' },
  { id: 'watch', label: 'What to Watch', emoji: '🎬' },
  { id: 'eat', label: 'What to Eat', emoji: '🍜' },
  { id: 'study', label: 'Study Next', emoji: '📚' },
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArcSlice(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export function DecisionWheelView() {
  const {
    state,
    activePartner,
    resolveSlotLabel,
    sendLiveEvent,
    updateDecisionWheel,
    addEvent,
    showToast,
  } = useSpace();

  const wheel = state.decisionWheel ?? createDefaultDecisionWheelState();
  const activeCat = wheel.activeCategory;
  const options = wheel.optionsByCategory[activeCat] ?? [];

  const [displayMode, setDisplayMode] = useState<'wheel' | 'deck'>('wheel');
  const [rotationDeg, setRotationDeg] = useState<number>(wheel.lastSpin?.targetAngle ?? 0);
  const [spinning, setSpinning] = useState<boolean>(false);
  const [newIdea, setNewIdea] = useState('');
  const [deckIdx, setDeckIdx] = useState(0);

  // Sync live spins broadcast over /ws/couple
  useEffect(() => {
    const onLiveEvent = (e: Event) => {
      const msg = (e as CustomEvent<CoupleLiveEventMessage>).detail;
      if (!msg || msg.eventType !== 'WHEEL_SPIN') return;
      const targetAngle = Number(msg.payload?.targetAngle);
      if (Number.isFinite(targetAngle)) {
        setSpinning(true);
        setRotationDeg(targetAngle);
        window.setTimeout(() => setSpinning(false), 3200);
      }
    };
    window.addEventListener(COUPLE_LIVE_EVENT_DOM_EVENT, onLiveEvent);
    return () => window.removeEventListener(COUPLE_LIVE_EVENT_DOM_EVENT, onLiveEvent);
  }, []);

  const handleSwitchCategory = (cat: WheelCategoryId) => {
    setDeckIdx(0);
    updateDecisionWheel((prev) => ({
      ...prev,
      activeCategory: cat,
    }));
  };

  const handleAddIdea = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newIdea.trim().slice(0, 48);
    if (!label) return;
    const nextItem = {
      id: `opt_${Date.now().toString(36)}`,
      label,
      addedBy: activePartner,
      color: WHEEL_SLICE_COLORS[options.length % WHEEL_SLICE_COLORS.length],
    };
    updateDecisionWheel((prev) => ({
      ...prev,
      optionsByCategory: {
        ...prev.optionsByCategory,
        [activeCat]: [...(prev.optionsByCategory[activeCat] ?? []), nextItem],
      },
    }));
    setNewIdea('');
    showToast(`Added “${label}” to wheel`);
  };

  const handleDeleteIdea = (id: string) => {
    if (options.length <= 2) {
      showToast('Keep at least 2 options to spin');
      return;
    }
    updateDecisionWheel((prev) => ({
      ...prev,
      optionsByCategory: {
        ...prev.optionsByCategory,
        [activeCat]: (prev.optionsByCategory[activeCat] ?? []).filter((o) => o.id !== id),
      },
    }));
  };

  const handleSpin = () => {
    if (spinning || options.length === 0) return;
    const result = computeWheelSpinTarget(options, rotationDeg, Math.random());
    setSpinning(true);
    setRotationDeg(result.targetAngle);
    sendLiveEvent('WHEEL_SPIN', {
      category: activeCat,
      winnerLabel: result.winnerLabel,
      targetAngle: result.targetAngle,
    });
    updateDecisionWheel((prev) => ({
      ...prev,
      lastSpin: {
        id: `spin_${Date.now().toString(36)}`,
        category: activeCat,
        winnerLabel: result.winnerLabel,
        targetAngle: result.targetAngle,
        spunBy: activePartner,
        spunAt: Date.now(),
      },
    }));
    window.setTimeout(() => {
      setSpinning(false);
    }, 3200);
  };

  const handleAddWinnerToCalendar = (label: string) => {
    addEvent({
      title: label,
      date: toIsoDate(new Date()),
      time: '8:00 PM',
      category: activeCat === 'study' ? 'study' : 'date',
      notes: 'Picked together on our Decision Spinner!',
      createdBy: activePartner,
    });
  };

  const sliceAngle = options.length > 0 ? 360 / options.length : 360;
  const activeDeckCard = options[deckIdx % Math.max(1, options.length)];

  return (
    <div data-testid="decision-wheel-view" className="space-y-4">
      {/* Category & View Mode Bar */}
      <div className="surface-card p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORY_TABS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSwitchCategory(cat.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border transition-colors"
              style={{
                background: activeCat === cat.id ? 'var(--acc)' : 'var(--hero)',
                color: activeCat === cat.id ? 'var(--acc-ink)' : 'var(--ink)',
                borderColor: activeCat === cat.id ? 'var(--acc)' : 'var(--line)',
              }}
            >
              <span>{cat.emoji}</span>
              <span>{cat.label}</span>
            </button>
          ))}
        </div>

        <div className="inline-flex items-center p-1 rounded-full border" style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}>
          <button
            type="button"
            onClick={() => setDisplayMode('wheel')}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold"
            style={{
              background: displayMode === 'wheel' ? 'var(--soft)' : 'transparent',
              color: displayMode === 'wheel' ? 'var(--acc)' : 'var(--mut)',
            }}
          >
            <Dices className="w-3.5 h-3.5" />
            <span>Spinner</span>
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode('deck')}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold"
            style={{
              background: displayMode === 'deck' ? 'var(--soft)' : 'transparent',
              color: displayMode === 'deck' ? 'var(--acc)' : 'var(--mut)',
            }}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Card Deck</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-4 items-start">
        {/* Left: Animated SVG Wheel OR Swipeable Date-Night Card Deck */}
        <div className="surface-card p-6 flex flex-col items-center gap-5">
          {displayMode === 'wheel' ? (
            <>
              <div className="relative w-[290px] h-[290px] sm:w-[330px] sm:h-[330px] flex items-center justify-center">
                {/* Top Pointer */}
                <div
                  aria-hidden="true"
                  className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0"
                  style={{
                    borderLeft: '11px solid transparent',
                    borderRight: '11px solid transparent',
                    borderTop: '20px solid var(--acc)',
                    filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))',
                  }}
                />

                <svg
                  viewBox="0 0 300 300"
                  className="w-full h-full drop-shadow-lg"
                  style={{
                    transform: `rotate(${rotationDeg}deg)`,
                    transition: 'transform 3.1s cubic-bezier(0.14, 0.85, 0.22, 1)',
                  }}
                >
                  {options.map((opt, i) => {
                    const startAngle = i * sliceAngle;
                    const endAngle = startAngle + sliceAngle;
                    const midAngle = startAngle + sliceAngle / 2;
                    const labelPos = polarToCartesian(150, 150, 96, midAngle);
                    return (
                      <g key={opt.id}>
                        <path
                          d={describeArcSlice(150, 150, 144, startAngle, endAngle)}
                          fill={opt.color}
                          stroke="rgba(255,255,255,0.65)"
                          strokeWidth="2"
                        />
                        <text
                          x={labelPos.x}
                          y={labelPos.y}
                          fill="#ffffff"
                          fontSize="10.5"
                          fontWeight="800"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${midAngle - 90}, ${labelPos.x}, ${labelPos.y})`}
                        >
                          {opt.label.length > 16 ? `${opt.label.slice(0, 15)}…` : opt.label}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="150" cy="150" r="24" fill="var(--card-solid)" stroke="var(--acc)" strokeWidth="4" />
                </svg>
              </div>

              <button
                type="button"
                data-testid="spin-wheel-btn"
                onClick={handleSpin}
                disabled={spinning || options.length < 2}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-full text-sm font-extrabold shadow-md transition-transform active:scale-95 disabled:opacity-50"
                style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
              >
                <RotateCw className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />
                <span>{spinning ? 'Spinning live…' : 'Spin Together'}</span>
              </button>

              {wheel.lastSpin && !spinning && (
                <div
                  data-testid="wheel-winner-banner"
                  className="w-full p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3"
                  style={{ background: 'var(--soft)', borderColor: 'var(--acc)' }}
                >
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1" style={{ color: 'var(--acc)' }}>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Winner · spun by {resolveSlotLabel(wheel.lastSpin.spunBy)}</span>
                    </p>
                    <p className="text-base font-extrabold mt-0.5">{wheel.lastSpin.winnerLabel}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddWinnerToCalendar(wheel.lastSpin!.winnerLabel)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>Add to Calendar</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            /* Swipeable Date-Night Card Deck */
            <div className="w-full max-w-sm py-4 space-y-5 text-center">
              {activeDeckCard && (
                <div
                  className="rounded-[28px] p-8 text-white shadow-xl min-h-[240px] flex flex-col justify-between text-left transition-all"
                  style={{
                    background: `linear-gradient(145deg, ${activeDeckCard.color} 0%, rgba(15,23,42,0.88) 100%)`,
                  }}
                >
                  <p className="text-[11px] font-extrabold uppercase tracking-widest text-white/75">
                    Card {(deckIdx % options.length) + 1} of {options.length}
                  </p>
                  <h3 className="text-2xl font-extrabold leading-snug">{activeDeckCard.label}</h3>
                  <p className="text-xs font-semibold text-white/80">
                    Suggested by {resolveSlotLabel(activeDeckCard.addedBy)}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDeckIdx((i) => (i + 1) % Math.max(1, options.length))}
                  className="py-3 rounded-full text-xs font-extrabold border"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  Skip · Next Card
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeDeckCard) handleAddWinnerToCalendar(activeDeckCard.label);
                  }}
                  className="py-3 rounded-full text-xs font-extrabold"
                  style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                >
                  Pick &amp; Schedule
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Manage Ideas List */}
        <div className="surface-card p-5 space-y-4">
          <div>
            <h3 className="text-sm font-extrabold">Shared Ideas ({options.length})</h3>
            <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
              Both partners can add ideas and watch the spin together.
            </p>
          </div>

          <form onSubmit={handleAddIdea} className="flex items-center gap-2">
            <input
              type="text"
              data-testid="wheel-add-idea-input"
              value={newIdea}
              onChange={(e) => setNewIdea(e.target.value)}
              placeholder="Add an idea…"
              aria-label="Add a decision wheel idea"
              className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border text-xs font-semibold bg-transparent"
              style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </form>

          <ul className="space-y-2 max-h-[340px] overflow-y-auto pr-0.5">
            {options.map((opt) => (
              <li
                key={opt.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-bold"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ background: opt.color }} />
                  <span className="truncate">{opt.label}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteIdea(opt.id)}
                  aria-label={`Remove ${opt.label}`}
                  className="p-1 rounded-lg opacity-60 hover:opacity-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
