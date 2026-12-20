export type RoomPillFit = { flex: string; maxWidth: string };

/** Keep room pills on one line: natural width when they fit, otherwise shrink the long ones. */
export function fitRoomPillStyles(
  widths: number[],
  avail: number,
  gap = 6,
): RoomPillFit[] {
  if (!widths.length) return [];
  const gaps = gap * Math.max(0, widths.length - 1);
  const total = widths.reduce((sum, width) => sum + width, 0) + gaps;
  if (total <= avail) {
    return widths.map(() => ({ flex: "0 0 auto", maxWidth: "none" }));
  }

  const assigned = Array(widths.length).fill(0);
  let left = avail - gaps;
  let open = widths.length;
  widths
    .map((width, i) => ({ width, i }))
    .sort((a, b) => a.width - b.width)
    .forEach(({ width, i }) => {
      if (width <= left / open) {
        assigned[i] = width;
        left -= width;
        open -= 1;
      }
    });

  return widths.map((_, i) =>
    assigned[i]
      ? { flex: "0 0 auto", maxWidth: `${assigned[i]}px` }
      : { flex: "1 1 0", maxWidth: `${Math.max(32, left / Math.max(1, open))}px` },
  );
}
