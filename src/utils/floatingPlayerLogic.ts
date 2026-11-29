export interface FloatingPlayerPos {
  x: number;
  y: number;
}

export type HiddenEdge = 'left' | 'right' | 'bottom';

export function getDefaultFloatingPosition(
  viewportWidth: number,
  viewportHeight: number,
  boxWidth: number,
  boxHeight: number,
  topReserve = 82,
  margin = 16
): FloatingPlayerPos {
  const x = Math.max(margin, viewportWidth - boxWidth - margin);
  const maxY = Math.max(margin, viewportHeight - boxHeight - 96);
  const y = Math.min(topReserve, maxY);
  return { x, y };
}

export function clampFloatingPosition(
  pos: FloatingPlayerPos,
  boxWidth: number,
  boxHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 10,
  bottomReserve = 88
): FloatingPlayerPos {
  const maxX = Math.max(margin, viewportWidth - boxWidth - margin);
  const maxY = Math.max(margin, viewportHeight - boxHeight - bottomReserve);
  return {
    x: Math.round(Math.max(margin, Math.min(maxX, pos.x))),
    y: Math.round(Math.max(margin, Math.min(maxY, pos.y))),
  };
}

/**
 * Detects whether a user dragged the floating YouTube window far enough toward
 * a screen edge to trigger drag-to-hide.
 */
export function detectEdgeHideOnDrag(
  rawPos: FloatingPlayerPos,
  boxWidth: number,
  boxHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  edgeOverflowThreshold = 36
): { shouldHide: boolean; edge: HiddenEdge | null } {
  if (rawPos.x < -edgeOverflowThreshold) {
    return { shouldHide: true, edge: 'left' };
  }
  if (rawPos.x + boxWidth > viewportWidth + edgeOverflowThreshold) {
    return { shouldHide: true, edge: 'right' };
  }
  if (rawPos.y + boxHeight > viewportHeight - 16) {
    return { shouldHide: true, edge: 'bottom' };
  }
  return { shouldHide: false, edge: null };
}

export function normalizeStoredFloatingPos(raw: unknown): FloatingPlayerPos | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { x?: unknown; y?: unknown };
  if (
    typeof candidate.x === 'number' &&
    Number.isFinite(candidate.x) &&
    typeof candidate.y === 'number' &&
    Number.isFinite(candidate.y)
  ) {
    return { x: candidate.x, y: candidate.y };
  }
  return null;
}
