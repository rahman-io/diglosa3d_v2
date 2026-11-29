import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eraser,
  Eye,
  EyeOff,
  PenTool,
  RotateCcw,
  Trash2,
  Undo2,
  Volume2,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { DesaWordExplanation } from '../../data/desaSchoolExplanations';
import { VocabEntry } from '../../types/game';

interface StrokePoint {
  x: number;
  y: number;
}

interface InkStroke {
  points: StrokePoint[];
  color: string;
  width: number;
  isEraser: boolean;
}

interface HandwritingNotebookSheetProps {
  vocab: VocabEntry;
  explanation: DesaWordExplanation | null;
  isMastered: boolean;
  onPass: (vocabId: string) => void;
  onNextWord: () => void;
}

const INK_OPTIONS = [
  { id: 'blue', label: 'Pena Biru', color: '#1d4ed8' },
  { id: 'black', label: 'Tinta Hitam', color: '#0f172a' },
  { id: 'graphite', label: 'Pensil', color: '#475569' },
] as const;

const CANVAS_W = 640;
const CANVAS_H = 220;

function computeFontSpec(word: string): string {
  const len = word.length;
  const size = len > 13 ? 44 : len > 9 ? 54 : len > 6 ? 64 : 74;
  return `600 ${size}px "Georgia", "Times New Roman", serif`;
}

function evaluateHandwritingStrokes(
  strokes: InkStroke[],
  targetWord: string,
  guideVisible: boolean,
): { passed: boolean; feedback: string } {
  const drawCanvas = document.createElement('canvas');
  drawCanvas.width = CANVAS_W;
  drawCanvas.height = CANVAS_H;
  const dCtx = drawCanvas.getContext('2d');
  if (!dCtx) return { passed: false, feedback: 'Kanvas tidak siap.' };

  let totalPathLen = 0;
  for (const s of strokes) {
    if (s.isEraser || s.points.length < 2) continue;
    dCtx.strokeStyle = '#000000';
    dCtx.lineWidth = Math.max(8, s.width + 2);
    dCtx.lineCap = 'round';
    dCtx.lineJoin = 'round';
    dCtx.beginPath();
    dCtx.moveTo(s.points[0].x, s.points[0].y);
    for (let i = 1; i < s.points.length; i++) {
      dCtx.lineTo(s.points[i].x, s.points[i].y);
      totalPathLen += Math.hypot(
        s.points[i].x - s.points[i - 1].x,
        s.points[i].y - s.points[i - 1].y,
      );
    }
    dCtx.stroke();
  }

  const minExpectedLen = Math.max(48, targetWord.replace(/\s+/g, '').length * 26);
  if (totalPathLen < minExpectedLen) {
    return {
      passed: false,
      feedback:
        'Goresan masih terlalu singkat, Nak. Tulis seluruh huruf kata "' +
        targetWord +
        '" dengan lengkap ya!',
    };
  }

  // Render target word onto reference canvas
  const refCanvas = document.createElement('canvas');
  refCanvas.width = CANVAS_W;
  refCanvas.height = CANVAS_H;
  const rCtx = refCanvas.getContext('2d');
  if (!rCtx) return { passed: false, feedback: 'Kanvas referensi gagal.' };

  rCtx.font = computeFontSpec(targetWord);
  rCtx.textAlign = 'center';
  rCtx.textBaseline = 'alphabetic';
  rCtx.fillStyle = '#000000';
  const baselineY = 152;
  rCtx.fillText(targetWord, CANVAS_W / 2 + 12, baselineY);

  const refData = rCtx.getImageData(0, 0, CANVAS_W, CANVAS_H).data;
  const userData = dCtx.getImageData(0, 0, CANVAS_W, CANVAS_H).data;

  // Find bounding boxes of reference & user ink (sampled every 2px for speed)
  let rMinX = CANVAS_W;
  let rMaxX = 0;
  let rMinY = CANVAS_H;
  let rMaxY = 0;
  const refCols: number[] = [];

  for (let y = 0; y < CANVAS_H; y += 2) {
    for (let x = 0; x < CANVAS_W; x += 2) {
      if (refData[(y * CANVAS_W + x) * 4 + 3] > 60) {
        if (x < rMinX) rMinX = x;
        if (x > rMaxX) rMaxX = x;
        if (y < rMinY) rMinY = y;
        if (y > rMaxY) rMaxY = y;
      }
    }
  }

  let uMinX = CANVAS_W;
  let uMaxX = 0;
  let uMinY = CANVAS_H;
  let uMaxY = 0;
  let userInkCount = 0;
  for (let y = 0; y < CANVAS_H; y += 2) {
    for (let x = 0; x < CANVAS_W; x += 2) {
      if (userData[(y * CANVAS_W + x) * 4 + 3] > 60) {
        userInkCount++;
        if (x < uMinX) uMinX = x;
        if (x > uMaxX) uMaxX = x;
        if (y < uMinY) uMinY = y;
        if (y > uMaxY) uMaxY = y;
      }
    }
  }

  if (userInkCount < 35 || rMaxX <= rMinX) {
    return {
      passed: false,
      feedback: 'Tuliskan huruf kata "' + targetWord + '" di atas garis biru kertas ya.',
    };
  }

  const rSpanX = Math.max(20, rMaxX - rMinX);
  const uSpanX = Math.max(10, uMaxX - uMinX);
  if (uSpanX < rSpanX * 0.42) {
    return {
      passed: false,
      feedback:
        'Lebar tulisan masih terlalu sempit — pastikan semua huruf "' +
        targetWord +
        '" tertulis penuh dari awal sampai akhir.',
    };
  }

  // If writing freehand (guide hidden), normalize user bounding box horizontally/vertically toward target box
  const uCenterX = (uMinX + uMaxX) / 2;
  const uCenterY = (uMinY + uMaxY) / 2;
  const rCenterX = (rMinX + rMaxX) / 2;
  const rCenterY = (rMinY + rMaxY) / 2;
  const scaleX = guideVisible ? 1 : THREE_CLAMP(rSpanX / uSpanX, 0.72, 1.45);
  const scaleY = guideVisible
    ? 1
    : THREE_CLAMP((rMaxY - rMinY) / Math.max(12, uMaxY - uMinY), 0.72, 1.45);

  // Build dilated corridor lookup on 4px grid
  const gw = Math.ceil(CANVAS_W / 4);
  const gh = Math.ceil(CANVAS_H / 4);
  const targetDilated = new Uint8Array(gw * gh);
  const tolCells = 4; // +/- 16px tolerance

  for (let y = rMinY; y <= rMaxY; y += 4) {
    let hasInCol = false;
    for (let x = rMinX; x <= rMaxX; x += 4) {
      if (refData[(y * CANVAS_W + x) * 4 + 3] > 60) {
        hasInCol = true;
        const gx = Math.floor(x / 4);
        const gy = Math.floor(y / 4);
        for (let dy = -tolCells; dy <= tolCells; dy++) {
          for (let dx = -tolCells; dx <= tolCells; dx++) {
            const nx = gx + dx;
            const ny = gy + dy;
            if (nx >= 0 && nx < gw && ny >= 0 && ny < gh) {
              targetDilated[ny * gw + nx] = 1;
            }
          }
        }
      }
    }
    if (hasInCol) refCols.push(y);
  }

  // Also check target column coverage across horizontal slices (10px wide columns)
  const sliceSize = 10;
  let totalTargetSlices = 0;
  let hitTargetSlices = 0;

  // Map user ink into target space
  const userGrid = new Uint8Array(gw * gh);
  let totalUserGrid = 0;
  let inkInsideTarget = 0;
  for (let y = 0; y < CANVAS_H; y += 4) {
    for (let x = 0; x < CANVAS_W; x += 4) {
      if (userData[(y * CANVAS_W + x) * 4 + 3] > 60) {
        const mappedX = guideVisible ? x : Math.round(rCenterX + (x - uCenterX) * scaleX);
        const mappedY = guideVisible ? y : Math.round(rCenterY + (y - uCenterY) * scaleY);
        const gx = Math.floor(mappedX / 4);
        const gy = Math.floor(mappedY / 4);
        if (gx >= 0 && gx < gw && gy >= 0 && gy < gh) {
          userGrid[gy * gw + gx] = 1;
          totalUserGrid++;
          if (targetDilated[gy * gw + gx] === 1) {
            inkInsideTarget++;
          }
        }
      }
    }
  }

  for (let sx = rMinX; sx <= rMaxX; sx += sliceSize) {
    let sliceHasTarget = false;
    let sliceHasUser = false;
    for (let x = sx; x < Math.min(rMaxX + 1, sx + sliceSize); x += 4) {
      for (let y = rMinY; y <= rMaxY; y += 4) {
        if (refData[(y * CANVAS_W + x) * 4 + 3] > 60) sliceHasTarget = true;
        const gx = Math.floor(x / 4);
        const gy = Math.floor(y / 4);
        for (let dy = -3; dy <= 3; dy++) {
          const ny = gy + dy;
          if (ny >= 0 && ny < gh && userGrid[ny * gw + gx] === 1) {
            sliceHasUser = true;
          }
        }
      }
    }
    if (sliceHasTarget) {
      totalTargetSlices++;
      if (sliceHasUser) hitTargetSlices++;
    }
  }

  const coverage = totalTargetSlices > 0 ? hitTargetSlices / totalTargetSlices : 0;
  const precision = totalUserGrid > 0 ? inkInsideTarget / totalUserGrid : 0;

  if (coverage < 0.56) {
    return {
      passed: false,
      feedback:
        'Sebagian huruf "' +
        targetWord +
        '" belum tertulis lengkap. Periksa lagi bagian yang masih kosong ya!',
    };
  }
  if (precision < 0.36) {
    return {
      passed: false,
      feedback:
        'Goresan masih terlalu banyak keluar dari garis kata. Tulis dengan lebih rapi di atas garis biru ya!',
    };
  }

  return {
    passed: true,
    feedback:
      'Tulisan tangan "' + targetWord + '" terbaca rapi dan jelas! Ibu Guru memberi nilai Bagus!',
  };
}

function THREE_CLAMP(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const HandwritingNotebookSheet: React.FC<HandwritingNotebookSheetProps> = ({
  vocab,
  explanation,
  isMastered,
  onPass,
  onNextWord,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<InkStroke[]>([]);
  const activeStrokeRef = useRef<InkStroke | null>(null);
  const drawingPointerIdRef = useRef<number | null>(null);

  const [inkIdx, setInkIdx] = useState(0);
  const [isEraser, setIsEraser] = useState(false);
  const [penSize, setPenSize] = useState<number>(5);
  const [showGuide, setShowGuide] = useState(true);
  const [result, setResult] = useState<{ passed: boolean; feedback: string } | null>(null);

  // Reset sheet whenever target word changes
  useEffect(() => {
    setStrokes([]);
    activeStrokeRef.current = null;
    drawingPointerIdRef.current = null;
    setResult(null);
    setIsEraser(false);
  }, [vocab.id]);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(CANVAS_W * dpr);
    const targetH = Math.round(CANVAS_H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Warm ivory notebook paper background
    ctx.fillStyle = '#fefcf3';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // 2. Subtle paper horizontal ruling lines
    ctx.strokeStyle = '#bfdbfe';
    ctx.lineWidth = 1.25;
    for (const ly of [44, 80, 152, 188]) {
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(CANVAS_W, ly);
      ctx.stroke();
    }

    // Dashed x-height midline between top & baseline
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 116);
    ctx.lineTo(CANVAS_W, 116);
    ctx.stroke();
    ctx.restore();

    // Red vertical notebook margin line on left
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(42, 0);
    ctx.lineTo(42, CANVAS_H);
    ctx.stroke();

    // 3. Optional tracing guide watermark
    if (showGuide) {
      ctx.save();
      ctx.font = computeFontSpec(vocab.word);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(100, 116, 139, 0.22)';
      ctx.fillText(vocab.word, CANVAS_W / 2 + 12, 152);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeText(vocab.word, CANVAS_W / 2 + 12, 152);
      ctx.restore();
    }

    // 4. Render all committed + live strokes smoothly
    const allStrokes = activeStrokeRef.current
      ? [...strokes, activeStrokeRef.current]
      : strokes;

    for (const s of allStrokes) {
      if (s.points.length === 0) continue;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = s.isEraser ? '#fefcf3' : s.color;
      ctx.lineWidth = s.isEraser ? s.width * 2.8 : s.width;
      ctx.beginPath();
      if (s.points.length === 1) {
        ctx.arc(s.points[0].x, s.points[0].y, (s.isEraser ? s.width * 1.4 : s.width) / 2, 0, Math.PI * 2);
        ctx.fillStyle = s.isEraser ? '#fefcf3' : s.color;
        ctx.fill();
      } else {
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length - 1; i++) {
          const midX = (s.points[i].x + s.points[i + 1].x) / 2;
          const midY = (s.points[i].y + s.points[i + 1].y) / 2;
          ctx.quadraticCurveTo(s.points[i].x, s.points[i].y, midX, midY);
        }
        const last = s.points[s.points.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }, [showGuide, strokes, vocab.word]);

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * CANVAS_W,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * CANVAS_H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingPointerIdRef.current = e.pointerId;
    const pt = toCanvasCoords(e);
    activeStrokeRef.current = {
      points: [pt],
      color: INK_OPTIONS[inkIdx].color,
      width: penSize,
      isEraser,
    };
    setResult(null);
    redrawCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingPointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    const pt = toCanvasCoords(e);
    const pts = activeStrokeRef.current.points;
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.5) {
      pts.push(pt);
      redrawCanvas();
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingPointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    drawingPointerIdRef.current = null;
    setStrokes((prev) => [...prev, finished]);
  };

  const handleCheckHandwriting = () => {
    const evalRes = evaluateHandwritingStrokes(strokes, vocab.word, showGuide);
    setResult(evalRes);
    if (evalRes.passed) {
      soundEngine.playWin();
      soundEngine.speakEnglish(vocab.word);
      onPass(vocab.id);
    } else {
      soundEngine.playNo();
    }
  };

  return (
    <div className="rounded-2xl border-2 border-[#b4834c] bg-[#fefcf3] p-3.5 text-slate-900 shadow-[0_12px_30px_rgba(0,0,0,0.35)] sm:p-5">
      {/* Header Strip on Notebook Top */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200 pb-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Buku Tulis Tangan · Sekolah Desa Sapaan
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
            <span className="text-lg font-black text-slate-900 sm:text-xl">
              Tulis Kata: &ldquo;{vocab.word}&rdquo;
            </span>
            <span className="text-xs font-semibold text-slate-600">
              {vocab.phonetic} · Arti: <strong className="text-emerald-800">{vocab.meaningId}</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isMastered && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-1 text-xs font-extrabold text-emerald-900">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Sudah Dikuasai
            </span>
          )}
          <button
            type="button"
            onClick={() => soundEngine.speakEnglish(vocab.word)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-100 px-3 py-1.5 text-xs font-black text-amber-950 transition hover:bg-amber-200"
          >
            <Volume2 className="h-4 w-4" />
            <span>Dengar</span>
          </button>
        </div>
      </div>

      {/* Pen & Eraser Toolbar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-amber-50/70 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {INK_OPTIONS.map((ink, idx) => {
            const active = !isEraser && inkIdx === idx;
            return (
              <button
                key={ink.id}
                type="button"
                onClick={() => {
                  setInkIdx(idx);
                  setIsEraser(false);
                }}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                  active
                    ? 'border-slate-800 bg-slate-900 text-white shadow-sm'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-sm border border-black/20"
                  style={{ backgroundColor: ink.color }}
                />
                <span>{ink.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setIsEraser((v) => !v)}
            className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
              isEraser
                ? 'border-rose-700 bg-rose-600 text-white shadow-sm'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
            }`}
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>Penghapus</span>
          </button>

          <select
            aria-label="Ketebalan Pena"
            value={penSize}
            onChange={(e) => setPenSize(Number(e.target.value))}
            className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-800"
          >
            <option value={3}>Tipis</option>
            <option value={5}>Sedang</option>
            <option value={8}>Tebal</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-900 hover:bg-sky-100"
          >
            {showGuide ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>{showGuide ? 'Sembunyikan Garis Jiplak' : 'Tampilkan Garis Jiplak'}</span>
          </button>
          <button
            type="button"
            disabled={strokes.length === 0}
            onClick={() => {
              setStrokes((prev) => prev.slice(0, -1));
              setResult(null);
            }}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-45"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>Urung</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStrokes([]);
              setResult(null);
            }}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-900 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Bersihkan</span>
          </button>
        </div>
      </div>

      {/* Ruled Interactive Writing Canvas */}
      <div className="relative mt-3 overflow-hidden rounded-xl border-2 border-slate-300 bg-[#fefcf3] shadow-inner">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          style={{ touchAction: 'none' }}
          className="block h-[190px] w-full cursor-crosshair sm:h-[220px]"
        />
        {strokes.length === 0 && (
          <div className="pointer-events-none absolute right-3 top-2 flex items-center gap-1 rounded bg-amber-100/90 px-2 py-0.5 text-[11px] font-bold text-amber-950">
            <PenTool className="h-3 w-3" />
            <span>Tulis dengan jari atau mouse di atas garis biru</span>
          </div>
        )}
        {result?.passed && (
          <div className="pointer-events-none absolute bottom-3 right-3 rotate-[-4deg] rounded-lg border-2 border-emerald-700 bg-emerald-50/95 px-3 py-1 text-xs font-black text-emerald-900 shadow">
            ✓ Dinilai Ibu Guru: Rapi!
          </div>
        )}
      </div>

      {/* Feedback & Actions */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          {result ? (
            <div
              className={`rounded-lg border px-3 py-2 text-xs font-bold ${
                result.passed
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : 'border-rose-300 bg-rose-50 text-rose-950'
              }`}
            >
              {result.feedback}
              {result.passed && explanation && (
                <div className="mt-1 font-normal text-emerald-900">
                  Catatan Guru: {explanation.usageTipId}
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs font-medium text-slate-600">
              Latih menulis kata <strong className="text-slate-900">{vocab.word}</strong> di buku tulis bergaris, lalu klik Periksa.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCheckHandwriting}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-black text-white shadow transition hover:bg-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Periksa Tulisan Tangan</span>
          </button>
          <button
            type="button"
            onClick={onNextWord}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-amber-100 px-3.5 py-2 text-xs font-black text-amber-950 transition hover:bg-amber-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Kata Berikutnya →</span>
          </button>
        </div>
      </div>
    </div>
  );
};
