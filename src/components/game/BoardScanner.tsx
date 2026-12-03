import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, ScanLine } from 'lucide-react';
import { applyH, rectify, refineGrid, squareToQuad, type Corners, type Point, type RGBAImage } from '@/engine/vision/image';
import { readBoard, type BoardReading } from '@/engine/vision/recognize';
import { findBoard } from '@/engine/vision/locate';
import type { TileSide } from '@/engine/types';

const MAX_SIDE = 1400;
const CORNERS_KEY = 'rr_scan_corners';
const LABELS = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];

interface Props {
  file: File;
  tiles: TileSide[];
  onRead: (reading: BoardReading, straightenedPhoto: string) => void;
  onCancel: () => void;
  /** Skip the automatic search and go straight to the corner dots. */
  manual?: boolean;
}

/** Corners as fractions of the photo, remembered so repeat scans from the same spot need no dragging. */
function loadCorners(w: number, h: number): Corners {
  try {
    const saved = JSON.parse(localStorage.getItem(CORNERS_KEY) ?? 'null') as Point[] | null;
    if (saved?.length === 4) return saved.map(p => ({ x: p.x * w, y: p.y * h })) as Corners;
  } catch { /* ignore */ }
  const m = Math.min(w, h) * 0.12;
  return [{ x: m, y: m }, { x: w - m, y: m }, { x: w - m, y: h - m }, { x: m, y: h - m }];
}

function saveCorners(c: Corners, w: number, h: number) {
  try { localStorage.setItem(CORNERS_KEY, JSON.stringify(c.map(p => ({ x: p.x / w, y: p.y / h })))); } catch { /* ignore */ }
}

function toDataUrl(img: RGBAImage): string {
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}

/**
 * Full-screen step: find the board in the photo and read it, all on the device
 * (nothing is uploaded). When the board can't be found for certain, the player
 * drags four dots onto its outer corners instead; a 16×16 grid preview shows
 * the fit.
 */
const BoardScanner: React.FC<Props> = ({ file, tiles, onRead, onCancel, manual = false }) => {
  const [photo, setPhoto] = useState<{ url: string; pixels: RGBAImage } | null>(null);
  const [corners, setCorners] = useState<Corners | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 'searching' while looking for the board by itself, 'manual' once the player has the dots.
  const [mode, setMode] = useState<'searching' | 'manual'>(manual ? 'manual' : 'searching');
  const [hint, setHint] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const bmp = await createImageBitmap(file);
        const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        const ctx = c.getContext('2d')!;
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        const data = ctx.getImageData(0, 0, c.width, c.height);
        if (cancelled) return;
        const pixels: RGBAImage = { width: c.width, height: c.height, data: data.data };
        setPhoto({ url: c.toDataURL('image/jpeg', 0.9), pixels });
        if (manual) { setCorners(loadCorners(c.width, c.height)); return; }
        // Let "Finding the board…" paint, then look for the board without any dots.
        setTimeout(() => {
          if (cancelled) return;
          let found: ReturnType<typeof findBoard> = null;
          try { found = findBoard(pixels, tiles); } catch { /* fall back to the dots */ }
          if (cancelled) return;
          if (found?.sure) {
            const straight = rectify(pixels, found.corners, 20, found.warp);
            const reading = readBoard(straight, tiles, rectify(pixels, found.corners, 48, found.warp));
            if (reading) { onRead(reading, toDataUrl(straight)); return; }
          }
          setCorners(found?.corners ?? loadCorners(c.width, c.height));
          setHint(found ? 'This is my best guess at the board. Fix the dots if they are off, then read it.' : 'I could not find the board by myself this time.');
          setMode('manual');
        }, 30);
      } catch {
        if (!cancelled) setError('Could not open that photo.');
      }
    })();
    return () => { cancelled = true; };
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps

  const grid = useMemo(() => {
    if (!corners) return [];
    const m = squareToQuad(corners);
    const lines: { a: Point; b: Point; major: boolean }[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, major = i === 0 || i === 8 || i === 16;
      lines.push({ a: applyH(m, t, 0), b: applyH(m, t, 1), major });
      lines.push({ a: applyH(m, 0, t), b: applyH(m, 1, t), major });
    }
    return lines;
  }, [corners]);

  const toPhoto = (e: React.PointerEvent): Point | null => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = svg.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(ctm.inverse());
    return { x: q.x, y: q.y };
  };

  const onMove = (e: React.PointerEvent) => {
    if (dragging.current === null || !corners || !photo) return;
    const p = toPhoto(e);
    if (!p) return;
    const { width: w, height: h } = photo.pixels;
    const next = [...corners] as Corners;
    next[dragging.current] = { x: Math.min(w, Math.max(0, p.x)), y: Math.min(h, Math.max(0, p.y)) };
    setCorners(next);
  };

  const read = () => {
    if (!photo || !corners) return;
    setBusy(true);
    // Let the button repaint before the (short) synchronous read.
    setTimeout(() => {
      try {
        saveCorners(corners, photo.pixels.width, photo.pixels.height);
        // Nudge the grid onto the printed lines, so corners placed a little off (or a board that isn't quite flat) still read.
        const warp = refineGrid(photo.pixels, corners);
        const straight = rectify(photo.pixels, corners, 20, warp);
        // The target chip in the centre is small, so it gets a sharper copy.
        const reading = readBoard(straight, tiles, rectify(photo.pixels, corners, 48, warp));
        if (!reading) throw new Error('No board sides to match against.');
        onRead(reading, toDataUrl(straight));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not read the board.');
        setBusy(false);
      }
    }, 30);
  };

  const r = photo ? Math.max(photo.pixels.width, photo.pixels.height) * 0.022 : 0;

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <button onClick={onCancel} className="touch-target flex items-center justify-center rounded-xl bg-secondary" aria-label="Cancel scan">
          <X className="w-5 h-5 text-foreground" />
        </button>
        <h2 className="text-lg font-bold text-foreground flex-1 text-center">{mode === 'searching' ? 'Finding the board' : 'Line up the board'}</h2>
        <div className="w-11" />
      </div>
      <p className="text-xs text-center text-muted-foreground px-4 pb-2">
        {mode === 'searching' ? 'Looking for the board in your photo…'
          : `${hint ? `${hint} ` : ''}Drag the four dots onto the outer corners of the 16×16 grid. The thin lines should sit on the squares.`}
      </p>

      <div className="flex-1 min-h-0 px-2">
        {photo && corners ? (
          <svg ref={svgRef} viewBox={`0 0 ${photo.pixels.width} ${photo.pixels.height}`} preserveAspectRatio="xMidYMid meet"
            className="w-full h-full touch-none select-none"
            onPointerMove={onMove} onPointerUp={() => (dragging.current = null)} onPointerCancel={() => (dragging.current = null)}>
            <image href={photo.url} x={0} y={0} width={photo.pixels.width} height={photo.pixels.height} />
            <g pointerEvents="none">
              {grid.map((l, i) => (
                <line key={i} x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y}
                  stroke={l.major ? 'hsl(45, 100%, 60%)' : 'hsla(190, 100%, 70%, 0.55)'} strokeWidth={l.major ? r * 0.18 : r * 0.07} />
              ))}
            </g>
            {corners.map((p, i) => (
              <g key={i} onPointerDown={e => { dragging.current = i; (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId); }}
                style={{ cursor: 'grab' }} aria-label={`${LABELS[i]} corner`}>
                <circle cx={p.x} cy={p.y} r={r * 2.2} fill="transparent" />
                <circle cx={p.x} cy={p.y} r={r} fill="hsla(45, 100%, 55%, 0.35)" stroke="hsl(45, 100%, 60%)" strokeWidth={r * 0.2} />
                <circle cx={p.x} cy={p.y} r={r * 0.15} fill="white" />
              </g>
            ))}
          </svg>
        ) : photo ? (
          <img src={photo.url} alt="Your board photo" className="w-full h-full object-contain opacity-70" />
        ) : (
          <p className="text-center text-muted-foreground mt-10">{error ?? 'Opening photo…'}</p>
        )}
      </div>

      <div className="px-3 py-3 max-w-[500px] mx-auto w-full space-y-1">
        {error && photo && <p className="text-xs text-center text-destructive">{error}</p>}
        <button onClick={read} disabled={!photo || !corners || busy}
          className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold active:scale-95 transition-all disabled:opacity-40">
          <ScanLine className="w-5 h-5" /> {mode === 'searching' && !corners ? 'Finding the board…' : busy ? 'Reading…' : 'Read board'}
        </button>
      </div>
    </div>
  );
};

export default BoardScanner;
