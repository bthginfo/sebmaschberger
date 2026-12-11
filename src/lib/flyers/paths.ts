// SVG path data of rectangles and ellipses in millimetres, used by the editor (SVG) and the PDF renderer alike.

export const num = (value: number) => Math.round(value * 10000) / 10000;

export function rectPath(x: number, y: number, w: number, h: number, radius: number): string {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  if (!r) return `M${num(x)} ${num(y)}H${num(x + w)}V${num(y + h)}H${num(x)}Z`;
  const c = r * 0.5523;
  return `M${num(x + r)} ${num(y)}H${num(x + w - r)}C${num(x + w - r + c)} ${num(y)} ${num(x + w)} ${num(y + r - c)} ${num(x + w)} ${num(y + r)}V${num(y + h - r)}C${num(x + w)} ${num(y + h - r + c)} ${num(x + w - r + c)} ${num(y + h)} ${num(x + w - r)} ${num(y + h)}H${num(x + r)}C${num(x + r - c)} ${num(y + h)} ${num(x)} ${num(y + h - r + c)} ${num(x)} ${num(y + h - r)}V${num(y + r)}C${num(x)} ${num(y + r - c)} ${num(x + r - c)} ${num(y)} ${num(x + r)} ${num(y)}Z`;
}
export function ellipsePath(x: number, y: number, w: number, h: number): string {
  const rx = w / 2;
  const ry = h / 2;
  const cx = x + rx;
  const cy = y + ry;
  const kx = rx * 0.5523;
  const ky = ry * 0.5523;
  return `M${num(cx - rx)} ${num(cy)}C${num(cx - rx)} ${num(cy - ky)} ${num(cx - kx)} ${num(cy - ry)} ${num(cx)} ${num(cy - ry)}C${num(cx + kx)} ${num(cy - ry)} ${num(cx + rx)} ${num(cy - ky)} ${num(cx + rx)} ${num(cy)}C${num(cx + rx)} ${num(cy + ky)} ${num(cx + kx)} ${num(cy + ry)} ${num(cx)} ${num(cy + ry)}C${num(cx - kx)} ${num(cy + ry)} ${num(cx - rx)} ${num(cy + ky)} ${num(cx - rx)} ${num(cy)}Z`;
}

// The outlines of all shapes, lines and arrowheads are in shapes.ts.
