import type { Hole } from "../engine/world";
import type { Pt } from "../holes/shape";

/** Rotate the course a quarter turn in portrait, keeping the scenery upright.
 * The inverse projection keeps pull direction aligned with the screen. */
export class View {
  readonly portrait: boolean;
  readonly sx: number;
  readonly sy: number;
  readonly size: number;
  readonly horizon: number;
  readonly cy: number;

  constructor(
    readonly w: number,
    readonly h: number,
    readonly hole: Hole,
  ) {
    this.portrait = h > 1.17 * w;
    const width = this.portrait ? hole.height : hole.width;
    const height = this.portrait ? hole.width : hole.height;
    if (this.portrait) {
      this.sy = Math.min((h * 0.56) / height, (w * 0.99) / width);
      this.sx = Math.min((w * 0.91) / width, this.sy * 1.45);
      this.horizon = Math.round(h * 0.27);
      this.cy = h * 0.554;
    } else {
      this.sx = Math.min((w * 0.8) / width, (h * 1.62) / width);
      this.sy = Math.min((h * 0.515) / height, this.sx * 1.04);
      this.horizon = Math.round(h * 0.311);
      this.cy = h * 0.541;
    }
    this.size = Math.min(this.sx, this.sy);
  }

  project = ([x, y]: Pt): Pt => {
    const dx = x - this.hole.width / 2,
      dy = y - this.hole.height / 2;
    return [this.w / 2 + (this.portrait ? dy : dx) * this.sx, this.cy + (this.portrait ? -dx : dy) * this.sy];
  };

  angle(dx: number, dy: number): number {
    return this.portrait ? Math.atan2(dx / this.sx, -dy / this.sy) : Math.atan2(dy / this.sy, dx / this.sx);
  }
}

export function fitCanvas(canvas: HTMLCanvasElement, hole: Hole): View {
  const { width, height } = canvas.getBoundingClientRect();
  const pixel = Math.max(1.55, Math.min(width, height) / 346, Math.max(width, height) / 635);
  canvas.width = Math.max(1, Math.round(width / pixel));
  canvas.height = Math.max(1, Math.round(height / pixel));
  return new View(canvas.width, canvas.height, hole);
}
