// Where the panel and the name tag go on the screen (the approved design's `place()`).

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
type Size = { width: number; height: number };
type Point = { left: number; top: number };

/** Below this width the panel is a sheet at the bottom of the screen. */
export const PHONE_MAX = 700;
const EDGE = 10;

const between = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Beside a phone-sized page; else below the part, above it, or next to it; else in the corner. Never on the part when there is room. */
export function placeCard(
  part: Box | null,
  /** Where a phone-sized page ends; null for a computer page. */
  phoneRight: number | null,
  card: Size,
  view: Size,
  top: number,
): Point {
  if (!part) return { left: view.width - card.width - 20, top: top + 14 };
  const centre = (part.left + part.right) / 2 - card.width / 2;
  let spot: Point;
  if (phoneRight !== null && phoneRight + 16 + card.width < view.width)
    spot = { left: phoneRight + 16, top: part.top };
  else if (part.bottom + 14 + card.height < view.height) spot = { left: centre, top: part.bottom + 14 };
  else if (part.top - 44 - card.height > top) spot = { left: centre, top: part.top - 44 - card.height };
  else if (part.right + 14 + card.width < view.width) spot = { left: part.right + 14, top: part.top };
  else if (part.left - 14 - card.width > 0) spot = { left: part.left - 14 - card.width, top: part.top };
  else spot = { left: view.width - card.width - 22, top: view.height - card.height - 18 };
  return {
    left: between(spot.left, EDGE, view.width - card.width - EDGE),
    top: Math.max(top + 8, Math.min(view.height - card.height - EDGE, spot.top)),
  };
}

/** The name tag sits above the part, at its start side (`rtl`: the right); null while the part is scrolled away. */
export function placeTag(
  part: Box | null,
  width: number,
  view: Size,
  top: number,
  rtl = false,
): Point | null {
  if (!part || part.bottom <= top + 10 || part.top >= view.height - 20) return null;
  const start = rtl ? part.right - width : part.left;
  return { left: between(start, 8, view.width - width - 8), top: Math.max(top + 2, part.top - 35) };
}
