import React, { useRef, useState } from 'react';
import {
  Compass,
  Heart,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import {
  WORLD_BUCKET_CITY_PRESETS,
  latLngToMapPercent,
  mapPercentToLatLng,
  type PolaroidCardPosition,
} from '../utils/creativeSpaceLogic';
import type { SharedMemory } from '../utils/spaceLogic';

const MEMORY_GRADIENTS = [
  'linear-gradient(135deg, #fecdd3 0%, #fda4af 100%)',
  'linear-gradient(135deg, #bae6fd 0%, #93c5fd 100%)',
  'linear-gradient(135deg, #fde68a 0%, #fca5a5 100%)',
  'linear-gradient(135deg, #bbf7d0 0%, #99f6e4 100%)',
];

function getDefaultPolaroidPos(index: number): PolaroidCardPosition {
  const col = index % 3;
  const row = Math.floor(index / 3);
  return {
    xPct: Math.min(72, 4 + col * 31 + (row % 2) * 3),
    yPct: Math.min(64, 5 + row * 38),
    rotateDeg: ((index % 5) - 2) * 2.5,
  };
}

export function PolaroidScrapbookBoard({ memories }: { memories: SharedMemory[] }) {
  const { state, updatePolaroidPosition, resolveSlotLabel } = useSpace();
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOffsetRef = useRef<{ offsetX: number; offsetY: number; rotateDeg: number }>({
    offsetX: 0,
    offsetY: 0,
    rotateDeg: 0,
  });

  const layouts = state.polaroidLayout ?? {};

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    memId: string,
    pos: PolaroidCardPosition
  ) => {
    const board = boardRef.current;
    if (!board) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = board.getBoundingClientRect();
    const curLeftPx = (pos.xPct / 100) * rect.width;
    const curTopPx = (pos.yPct / 100) * rect.height;
    dragOffsetRef.current = {
      offsetX: e.clientX - rect.left - curLeftPx,
      offsetY: e.clientY - rect.top - curTopPx,
      rotateDeg: pos.rotateDeg,
    };
    setDraggingId(memId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>, memId: string) => {
    if (draggingId !== memId || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left - dragOffsetRef.current.offsetX) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top - dragOffsetRef.current.offsetY) / rect.height) * 100;
    updatePolaroidPosition(memId, {
      xPct: Number(Math.max(2, Math.min(74, rawX)).toFixed(1)),
      yPct: Number(Math.max(2, Math.min(68, rawY)).toFixed(1)),
      rotateDeg: dragOffsetRef.current.rotateDeg,
    });
  };

  const handlePointerUp = () => {
    setDraggingId(null);
  };

  if (memories.length === 0) {
    return (
      <div className="surface-card p-10 text-center space-y-2">
        <p className="text-base font-extrabold">Your Polaroid Scrapbook is waiting</p>
        <p className="text-xs font-medium" style={{ color: 'var(--mut)' }}>
          Save a memory above and it will appear here as a draggable Polaroid with handwritten captions.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={boardRef}
      data-testid="polaroid-scrapbook-board"
      className="surface-card relative w-full min-h-[560px] rounded-[28px] overflow-hidden p-4 select-none"
      style={{
        backgroundImage:
          'radial-gradient(rgba(120,113,108,0.16) 1px, transparent 1px)',
        backgroundSize: '22px 22px',
      }}
    >
      <p className="text-[11px] font-extrabold uppercase tracking-wider mb-3" style={{ color: 'var(--mut)' }}>
        Drag any Polaroid to arrange your shared scrapbook wall
      </p>

      {memories.slice(0, 12).map((mem, idx) => {
        const pos = layouts[mem.id] ?? getDefaultPolaroidPos(idx);
        const isDragging = draggingId === mem.id;
        return (
          <div
            key={mem.id}
            data-testid={`polaroid-card-${mem.id}`}
            onPointerDown={(e) => handlePointerDown(e, mem.id, pos)}
            onPointerMove={(e) => handlePointerMove(e, mem.id)}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`absolute w-[205px] sm:w-[225px] bg-[#fffdf9] text-[#1c1917] p-2.5 pb-4 rounded-sm shadow-xl border border-stone-200 touch-none ${
              isDragging ? 'z-30 cursor-grabbing scale-105' : 'z-10 cursor-grab hover:z-20'
            } transition-shadow`}
            style={{
              left: `${pos.xPct}%`,
              top: `${pos.yPct}%`,
              transform: `rotate(${pos.rotateDeg}deg)`,
            }}
          >
            {/* Tape Strip */}
            <span
              aria-hidden="true"
              className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-12 h-4 bg-amber-100/80 border border-amber-200/60 rotate-[-2deg]"
            />

            <div
              className="w-full aspect-square overflow-hidden rounded-[2px] flex items-center justify-center"
              style={{ background: MEMORY_GRADIENTS[mem.paletteSeed % MEMORY_GRADIENTS.length] }}
            >
              {mem.imageUrl ? (
                <img src={mem.imageUrl} alt={mem.title} className="w-full h-full object-cover pointer-events-none" />
              ) : (
                <Heart className="w-10 h-10 text-white/80" />
              )}
            </div>

            <div className="pt-2.5 px-1 space-y-0.5">
              <p
                className="text-sm font-bold leading-snug truncate"
                style={{ fontFamily: "'Lora', Georgia, serif", fontStyle: 'italic' }}
              >
                {mem.title}
              </p>
              <p
                className="text-[11px] text-stone-600 line-clamp-2 leading-snug"
                style={{ fontFamily: "'Lora', Georgia, serif" }}
              >
                {mem.caption}
              </p>
              <p className="text-[10px] font-bold text-stone-400 pt-1">
                {mem.date} · {resolveSlotLabel(mem.author)}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MemoryWorldBucketMap() {
  const { state, addMemoryMapPin, deleteMemoryMapPin } = useSpace();
  const pins = state.memoryMapPins ?? [];

  const [pinName, setPinName] = useState('');
  const [pinCountry, setPinCountry] = useState('');
  const [pinStatus, setPinStatus] = useState<'visited' | 'wishlist'>('wishlist');
  const [pinNote, setPinNote] = useState('');
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number }>({
    lat: 35.01,
    lng: 135.77,
  });

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    const coords = mapPercentToLatLng(xPct, yPct);
    setSelectedCoords(coords);
  };

  const handleAddPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinName.trim()) return;
    addMemoryMapPin({
      name: pinName.trim().slice(0, 60),
      country: pinCountry.trim().slice(0, 60),
      lat: selectedCoords.lat,
      lng: selectedCoords.lng,
      status: pinStatus,
      note: pinNote.trim().slice(0, 160),
    });
    setPinName('');
    setPinCountry('');
    setPinNote('');
  };

  const handleQuickPreset = (preset: (typeof WORLD_BUCKET_CITY_PRESETS)[number]) => {
    setPinName(preset.name);
    setPinCountry(preset.country);
    setSelectedCoords({ lat: preset.lat, lng: preset.lng });
  };

  const visitedCount = pins.filter((p) => p.status === 'visited').length;
  const wishlistCount = pins.filter((p) => p.status === 'wishlist').length;
  const previewPos = latLngToMapPercent(selectedCoords.lat, selectedCoords.lng);

  return (
    <div data-testid="memory-world-map" className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_0.6fr] gap-4 items-start">
        {/* Interactive Equirectangular World Map */}
        <div className="surface-card p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                <Compass className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                <span>Places We’ve Been &amp; Want to Visit</span>
              </h3>
              <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
                Click anywhere on the map or pick a city below to drop a shared pin
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-extrabold tabular-nums">
              <span className="inline-flex items-center gap-1.5" style={{ color: '#0d9488' }}>
                <span className="w-2.5 h-2.5 rounded-full bg-[#0d9488]" />
                Visited ({visitedCount})
              </span>
              <span className="inline-flex items-center gap-1.5" style={{ color: '#e11d48' }}>
                <span className="w-2.5 h-2.5 rounded-full bg-[#e11d48]" />
                Bucket List ({wishlistCount})
              </span>
            </div>
          </div>

          <div
            className="relative w-full aspect-[2/1] rounded-2xl overflow-hidden border"
            style={{
              background: 'linear-gradient(180deg, rgba(14,116,144,0.16) 0%, rgba(30,58,138,0.22) 100%)',
              borderColor: 'var(--line)',
            }}
          >
            <svg
              viewBox="0 0 1000 500"
              onClick={handleMapClick}
              className="w-full h-full cursor-crosshair block"
              role="img"
              aria-label="Interactive couple world bucket list map"
            >
              {/* Subtle latitude / longitude grid */}
              {[125, 250, 375].map((y) => (
                <line key={y} x1="0" y1={y} x2="1000" y2={y} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="4 4" />
              ))}
              {[200, 400, 600, 800].map((x) => (
                <line key={x} x1={x} y1="0" x2={x} y2="500" stroke="currentColor" strokeOpacity="0.1" strokeDasharray="4 4" />
              ))}

              {/* Stylized Simplified World Continents Silhouettes */}
              <g fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.2">
                {/* North America */}
                <path d="M90,78 L195,62 L270,95 L285,148 L245,185 L220,222 L195,228 L170,192 L130,175 L108,135 Z" />
                {/* South America */}
                <path d="M242,248 L295,252 L340,295 L320,365 L285,432 L264,420 L255,340 L236,285 Z" />
                {/* Europe */}
                <path d="M455,82 L538,70 L585,95 L575,142 L528,155 L485,152 L456,125 Z" />
                {/* Africa */}
                <path d="M465,172 L548,166 L608,215 L590,305 L548,382 L512,374 L488,288 L452,235 Z" />
                {/* Asia */}
                <path d="M578,86 L745,70 L860,115 L845,190 L795,235 L730,245 L675,215 L625,208 L585,162 Z" />
                {/* Southeast Asia & Indonesia */}
                <path d="M742,245 L795,252 L835,280 L790,288 L748,268 Z" />
                {/* Australia */}
                <path d="M792,322 L878,318 L902,368 L866,408 L800,395 L784,358 Z" />
              </g>

              {/* Draft selection crosshair */}
              <circle
                cx={previewPos.xPct * 10}
                cy={previewPos.yPct * 5}
                r="6"
                fill="none"
                stroke="var(--acc)"
                strokeWidth="2"
                strokeDasharray="2 2"
              />

              {/* Saved Pins */}
              {pins.map((pin) => {
                const pos = latLngToMapPercent(pin.lat, pin.lng);
                const cx = pos.xPct * 10;
                const cy = pos.yPct * 5;
                const fill = pin.status === 'visited' ? '#0d9488' : '#e11d48';
                return (
                  <g key={pin.id}>
                    <circle cx={cx} cy={cy} r="10" fill={fill} fillOpacity="0.22" />
                    <circle cx={cx} cy={cy} r="5.5" fill={fill} stroke="#ffffff" strokeWidth="1.8" />
                    <text
                      x={cx}
                      y={cy - 11}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="800"
                      fill="currentColor"
                    >
                      {pin.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Quick City Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold mr-1" style={{ color: 'var(--mut)' }}>
              Quick cities:
            </span>
            {WORLD_BUCKET_CITY_PRESETS.map((city) => (
              <button
                key={city.name}
                type="button"
                onClick={() => handleQuickPreset(city)}
                className="px-2.5 py-1 rounded-xl text-[11px] font-bold border hover:bg-[var(--soft)]"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                {city.name}
              </button>
            ))}
          </div>
        </div>

        {/* Pin Composer + Saved Pins List */}
        <div className="surface-card p-5 space-y-4">
          <form onSubmit={handleAddPin} className="space-y-3">
            <p className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--mut)' }}>
              <MapPin className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
              <span>Drop a New Pin</span>
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPinStatus('visited')}
                className="py-2 rounded-xl text-xs font-extrabold border"
                style={{
                  background: pinStatus === 'visited' ? 'rgba(13,148,136,0.14)' : 'var(--hero)',
                  borderColor: pinStatus === 'visited' ? '#0d9488' : 'var(--line)',
                  color: pinStatus === 'visited' ? '#0d9488' : 'var(--ink)',
                }}
              >
                Been There
              </button>
              <button
                type="button"
                onClick={() => setPinStatus('wishlist')}
                className="py-2 rounded-xl text-xs font-extrabold border"
                style={{
                  background: pinStatus === 'wishlist' ? 'rgba(225,29,72,0.14)' : 'var(--hero)',
                  borderColor: pinStatus === 'wishlist' ? '#e11d48' : 'var(--line)',
                  color: pinStatus === 'wishlist' ? '#e11d48' : 'var(--ink)',
                }}
              >
                Want to Visit
              </button>
            </div>

            <input
              type="text"
              data-testid="map-pin-name-input"
              value={pinName}
              onChange={(e) => setPinName(e.target.value)}
              placeholder="City or place name (e.g. Kyoto)"
              required
              className="w-full px-3 py-2 rounded-xl border text-xs font-semibold bg-transparent"
              style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <input
              type="text"
              value={pinCountry}
              onChange={(e) => setPinCountry(e.target.value)}
              placeholder="Country (optional)"
              className="w-full px-3 py-2 rounded-xl border text-xs font-semibold bg-transparent"
              style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <input
              type="text"
              value={pinNote}
              onChange={(e) => setPinNote(e.target.value)}
              placeholder="Memory or bucket-list dream note…"
              className="w-full px-3 py-2 rounded-xl border text-xs font-semibold bg-transparent"
              style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
            />

            <button
              type="submit"
              data-testid="map-add-pin-btn"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full text-xs font-extrabold"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Pin on Shared Map</span>
            </button>
          </form>

          {pins.length > 0 && (
            <div className="pt-3 border-t space-y-2 max-h-[240px] overflow-y-auto" style={{ borderColor: 'var(--line)' }}>
              {pins.map((pin) => (
                <div
                  key={pin.id}
                  className="flex items-start justify-between gap-2 p-2.5 rounded-xl border text-xs"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <div className="min-w-0">
                    <p className="font-extrabold flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: pin.status === 'visited' ? '#0d9488' : '#e11d48' }}
                      />
                      <span className="truncate">
                        {pin.name}
                        {pin.country ? `, ${pin.country}` : ''}
                      </span>
                    </p>
                    {pin.note && (
                      <p className="text-[11px] mt-0.5 line-clamp-2" style={{ color: 'var(--mut)' }}>
                        {pin.note}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteMemoryMapPin(pin.id)}
                    aria-label={`Remove pin ${pin.name}`}
                    className="p-1 opacity-60 hover:opacity-100 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
