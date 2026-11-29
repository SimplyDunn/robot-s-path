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
 * Warp the board region of a photo into a straight-on square image
 * `16 * cellPx` pixels wide, so each grid square is `cellPx` × `cellPx`.
 */
export function rectify(img: RGBAImage, corners: Corners, cellPx = 16): RGBAImage {
  const size = 16 * cellPx;
  const m = squareToQuad(corners);
  const data = new Uint8ClampedArray(size * size * 4);
  const px = [0, 0, 0];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const p = applyH(m, (i + 0.5) / size, (j + 0.5) / size);
      sample(img, p.x, p.y, px, 0);
      const o = (j * size + i) * 4;
      data[o] = px[0]; data[o + 1] = px[1]; data[o + 2] = px[2]; data[o + 3] = 255;
    }
  }
  return { width: size, height: size, data };
}
