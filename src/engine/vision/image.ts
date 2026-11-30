/** Plain RGBA image, the same shape as the browser's ImageData, so the vision code runs (and is tested) without a canvas. */
export interface RGBAImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface Point { x: number; y: number }

/** Board corners in the photo, in pixels: top-left, top-right, bottom-right, bottom-left of the 16×16 grid. */
export type Corners = [Point, Point, Point, Point];

/** 3×3 projective transform, row-major. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

/**
 * Homography taking the unit square (u, v in 0..1) onto the four corners.
 * Closed form from Heckbert, "Fundamentals of Texture Mapping" (1989).
 */
export function squareToQuad([p0, p1, p2, p3]: Corners): Mat3 {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  let g = 0, h = 0;
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / den;
    h = (dx1 * dy3 - dx3 * dy1) / den;
  }
  return [
    p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x, p0.x,
    p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y, p0.y,
    g, h, 1,
  ];
}

export function applyH(m: Mat3, u: number, v: number): Point {
  const w = m[6] * u + m[7] * v + m[8];
  return { x: (m[0] * u + m[1] * v + m[2]) / w, y: (m[3] * u + m[4] * v + m[5]) / w };
}

export function invert3(m: Mat3): Mat3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [
    A / det, -(b * i - c * h) / det, (b * f - c * e) / det,
    B / det, (a * i - c * g) / det, -(a * f - c * d) / det,
    C / det, -(a * h - b * g) / det, (a * e - b * d) / det,
  ];
}

/** Bilinear sample; out-of-range coordinates are clamped to the edge. */
function sample(img: RGBAImage, x: number, y: number, out: number[], o: number) {
  const W = img.width, H = img.height;
  x = Math.min(Math.max(x - 0.5, 0), W - 1);
  y = Math.min(Math.max(y - 0.5, 0), H - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, W - 1), y1 = Math.min(y0 + 1, H - 1);
  const fx = x - x0, fy = y - y0;
  const d = img.data;
  const i00 = (y0 * W + x0) * 4, i10 = (y0 * W + x1) * 4, i01 = (y1 * W + x0) * 4, i11 = (y1 * W + x1) * 4;
  for (let k = 0; k < 3; k++) {
    const top = d[i00 + k] * (1 - fx) + d[i10 + k] * fx;
    const bot = d[i01 + k] * (1 - fx) + d[i11 + k] * fx;
    out[o + k] = top * (1 - fy) + bot * fy;
  }
}

/**
 * Small correction on top of the four-corner fit. A 3×3 lattice of control
 * points (corners, edge middles, centre) each carries an offset in board
 * squares, blended bilinearly in between. It absorbs what four corners can't:
 * a board that sags on a soft surface, lens distortion, and corners that were
 * placed a little off.
 */
export interface GridWarp { dx: number[]; dy: number[] } // 9 values each, row-major

export const NO_WARP: GridWarp = { dx: Array(9).fill(0), dy: Array(9).fill(0) };

/** Board position (in squares, 0..16) → where to look in the four-corner frame (also in squares). */
function warpPoint(w: GridWarp, bx: number, by: number, out: Point) {
  const gx = Math.min(1.999, Math.max(0, bx / 8)), gy = Math.min(1.999, Math.max(0, by / 8));
  const ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
  const i00 = iy * 3 + ix, i10 = i00 + 1, i01 = i00 + 3, i11 = i01 + 1;
  const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
  out.x = bx + w.dx[i00] * w00 + w.dx[i10] * w10 + w.dx[i01] * w01 + w.dx[i11] * w11;
  out.y = by + w.dy[i00] * w00 + w.dy[i10] * w10 + w.dy[i01] * w01 + w.dy[i11] * w11;
}

/** Where a board position (in squares) lands in the photo. */
export function boardToPhoto(corners: Corners, warp: GridWarp, bx: number, by: number): Point {
  const p = { x: 0, y: 0 };
  warpPoint(warp, bx, by, p);
  return applyH(squareToQuad(corners), p.x / 16, p.y / 16);
}

/**
 * Find the lattice offsets that put the grid lines on the dark gaps between
 * squares and the mid-lines on the pale squares. Works on a low-resolution
 * brightness map of the four-corner frame, so it is quick.
 */
export function refineGrid(img: RGBAImage, corners: Corners): GridWarp {
  const PX = 12, MARGIN = 1, N = 16 + 2 * MARGIN, size = N * PX;
  const m = squareToQuad(corners);
  const lum = new Float32Array(size * size);
  const px = [0, 0, 0];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const p = applyH(m, ((i + 0.5) / PX - MARGIN) / 16, ((j + 0.5) / PX - MARGIN) / 16);
    sample(img, p.x, p.y, px, 0);
    lum[j * size + i] = 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2];
  }
  const at = (x: number, y: number) => {
    const i = Math.min(size - 1, Math.max(0, Math.round((x + MARGIN) * PX - 0.5)));
    const j = Math.min(size - 1, Math.max(0, Math.round((y + MARGIN) * PX - 0.5)));
    return lum[j * size + i];
  };
  const warp: GridWarp = { dx: Array(9).fill(0), dy: Array(9).fill(0) };
  const q = { x: 0, y: 0 };
  // Bright mid-lines minus dark seams, over the whole board.
  const score = () => {
    let s = 0;
    for (let k = 0; k <= 32; k++) {
      const line = k / 2, sign = k % 2 ? 1 : -1; // whole numbers are seams, halves are mid-lines
      for (let t = 0.25; t < 16; t += 0.5) {
        if (Math.abs(t - 8) < 1.2 && Math.abs(line - 8) < 1.2) continue; // centre block
        warpPoint(warp, line, t, q); s += sign * at(q.x, q.y);
        warpPoint(warp, t, line, q); s += sign * at(q.x, q.y);
      }
    }
    return s;
  };
  let best = score();
  const LIMIT = 0.6;
  for (const step of [0.2, 0.1, 0.05]) {
    for (let sweep = 0; sweep < 4; sweep++) {
      let improved = false;
      for (let c = 0; c < 9; c++) for (const arr of [warp.dx, warp.dy]) for (const d of [step, -step]) {
        const old = arr[c];
        if (Math.abs(old + d) > LIMIT) continue;
        arr[c] = old + d;
        const s = score();
        if (s > best + 1e-6) { best = s; improved = true; } else arr[c] = old;
      }
      if (!improved) break;
    }
  }
  return warp;
}

/**
 * Warp the board region of a photo into a straight-on square image
 * `16 * cellPx` pixels wide, so each grid square is `cellPx` × `cellPx`.
 */
export function rectify(img: RGBAImage, corners: Corners, cellPx = 16, warp: GridWarp = NO_WARP): RGBAImage {
  const size = 16 * cellPx;
  const m = squareToQuad(corners);
  const data = new Uint8ClampedArray(size * size * 4);
  const px = [0, 0, 0];
  const q = { x: 0, y: 0 };
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      warpPoint(warp, (i + 0.5) / cellPx, (j + 0.5) / cellPx, q);
      const p = applyH(m, q.x / 16, q.y / 16);
      sample(img, p.x, p.y, px, 0);
      const o = (j * size + i) * 4;
      data[o] = px[0]; data[o + 1] = px[1]; data[o + 2] = px[2]; data[o + 3] = 255;
    }
  }
  return { width: size, height: size, data };
}
