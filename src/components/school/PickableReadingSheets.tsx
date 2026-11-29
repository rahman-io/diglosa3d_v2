import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Hand,
  RotateCcw,
  Shuffle,
  Volume2,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { getDesaWordExplanation } from '../../data/desaSchoolExplanations';
import { VOCAB_IMAGE_BY_ID } from '../../data/duolingoChallenges';
import { VocabEntry, WordProgress } from '../../types/game';

interface PickableReadingSheetsProps {
  words: VocabEntry[];
  activeWordId: string;
  wordProgress: Record<string, WordProgress>;
  onSelectWord: (vocabId: string) => void;
  onMarkRead: (vocabId: string) => void;
}

const SHEET_ANGLES = [-4, 2, -2.5, 3.5, -1.5];

export const PickableReadingSheets: React.FC<PickableReadingSheetsProps> = ({
  words,
  activeWordId,
  wordProgress,
  onSelectWord,
  onMarkRead,
}) => {
  const [bundleSeed, setBundleSeed] = useState(0);
  const [pickedId, setPickedId] = useState<string>(activeWordId);
  const [readSet, setReadSet] = useState<Record<string, boolean>>({});

  // Pointer drag-by-hand state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [overDropMat, setOverDropMat] = useState(false);
  const dragStartRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const matRef = useRef<HTMLDivElement | null>(null);

  const stackSheets = useMemo(() => {
    if (words.length === 0) return [];
    const offset = (bundleSeed * 5) % words.length;
    const picked: VocabEntry[] = [];
    for (let i = 0; i < Math.min(5, words.length); i++) {
      picked.push(words[(offset + i) % words.length]);
    }
    return picked;
  }, [words, bundleSeed]);

  useEffect(() => {
    if (stackSheets.length > 0 && !stackSheets.some((w) => w.id === pickedId)) {
      setPickedId(stackSheets[0].id);
    }
  }, [stackSheets, pickedId]);

  const activeSheet = useMemo(
    () =>
      stackSheets.find((w) => w.id === pickedId) ??
      words.find((w) => w.id === pickedId) ??
      stackSheets[0] ??
      null,
    [stackSheets, words, pickedId],
  );

  const activeExp = useMemo(
    () => (activeSheet ? getDesaWordExplanation(activeSheet.id) : null),
    [activeSheet],
  );

  const pickSheetOntoMat = (vocab: VocabEntry) => {
    setPickedId(vocab.id);
    onSelectWord(vocab.id);
    soundEngine.playPick();
    soundEngine.speakEnglish(vocab.word);
  };

  const handleSheetPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    vocab: VocabEntry,
  ) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      id: vocab.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
    setDraggingId(vocab.id);
    setDragOffset({ x: 0, y: 0 });
    setOverDropMat(false);
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStartRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;
    if (Math.hypot(dx, dy) > 6) ds.moved = true;
    setDragOffset({ x: dx, y: dy });

    const matRect = matRef.current?.getBoundingClientRect();
    if (matRect) {
      const inside =
        e.clientX >= matRect.left - 18 &&
        e.clientX <= matRect.right + 18 &&
        e.clientY >= matRect.top - 18 &&
        e.clientY <= matRect.bottom + 18;
      setOverDropMat(inside);
    }
  };

  const handleSheetPointerUp = (
    e: React.PointerEvent<HTMLDivElement>,
    vocab: VocabEntry,
  ) => {
    const ds = dragStartRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    const wasTap = !ds.moved;
    const matRect = matRef.current?.getBoundingClientRect();
    const droppedOnMat =
      Boolean(matRect) &&
      e.clientX >= matRect!.left - 24 &&
      e.clientX <= matRect!.right + 24 &&
      e.clientY >= matRect!.top - 24 &&
      e.clientY <= matRect!.bottom + 24;

    dragStartRef.current = null;
    setDraggingId(null);
    setDragOffset({ x: 0, y: 0 });
    setOverDropMat(false);

    if (wasTap || droppedOnMat) {
      pickSheetOntoMat(vocab);
    }
  };

  const handleSheetPointerCancel = () => {
    dragStartRef.current = null;
    setDraggingId(null);
    setDragOffset({ x: 0, y: 0 });
    setOverDropMat(false);
  };

  const activeImage = activeSheet ? VOCAB_IMAGE_BY_ID[activeSheet.id] : undefined;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left Desk Tray: Stack of Physical Loose Reading Sheets */}
      <div className="space-y-3 rounded-2xl border border-[#8f5c30] bg-[#5c391d]/90 p-3.5 shadow-inner lg:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-black text-amber-100">
              <Hand className="h-4 w-4 text-amber-300" />
              <span>Tumpukan Kertas Bacaan di Meja</span>
            </div>
            <p className="mt-0.5 text-[11px] text-amber-100/80">
              Seret kertas dengan tangan (atau ketuk) ke alas baca di sebelah kanan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBundleSeed((s) => s + 1)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-950/70 px-2.5 py-1.5 text-[11px] font-black text-amber-100 hover:bg-amber-900/80"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Lembar Baru</span>
          </button>
        </div>

        <div className="space-y-2 pt-1">
          {stackSheets.map((sheet, idx) => {
            const isPicked = activeSheet?.id === sheet.id;
            const isDragging = draggingId === sheet.id;
            const isRead = Boolean(readSet[sheet.id]) || (wordProgress[sheet.id]?.b ?? 0) >= 3;
            const angle = SHEET_ANGLES[idx % SHEET_ANGLES.length];

            return (
              <div
                key={sheet.id}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    pickSheetOntoMat(sheet);
                  }
                }}
                onPointerDown={(e) => handleSheetPointerDown(e, sheet)}
                onPointerMove={handleSheetPointerMove}
                onPointerUp={(e) => handleSheetPointerUp(e, sheet)}
                onPointerCancel={handleSheetPointerCancel}
                style={{
                  touchAction: 'none',
                  transform: isDragging
                    ? `translate(${dragOffset.x}px, ${dragOffset.y}px) scale(1.04) rotate(0deg)`
                    : `rotate(${isPicked ? 0 : angle * 0.45}deg)`,
                  zIndex: isDragging ? 40 : isPicked ? 10 : 1,
                }}
                className={`relative select-none rounded-xl border-2 px-3.5 py-2.5 transition-shadow ${
                  isDragging
                    ? 'cursor-grabbing border-amber-400 bg-[#fffdf7] shadow-[0_20px_40px_rgba(0,0,0,0.45)]'
                    : isPicked
                    ? 'cursor-grab border-emerald-600 bg-[#fefcf3] shadow-lg'
                    : 'cursor-grab border-[#d6c7a9] bg-[#faf4e4] hover:-translate-y-0.5 hover:shadow-md'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-slate-900">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-amber-700" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-black text-slate-900">
                        {sheet.word}
                      </div>
                      <div className="truncate text-[11px] font-semibold text-slate-600">
                        {sheet.meaningId} · {sheet.phonetic}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {isRead && (
                      <CheckCircle2
                        className="h-4 w-4 text-emerald-700"
                        aria-label="Sudah dibaca"
                      />
                    )}
                    <span className="rounded-md bg-amber-200/80 px-2 py-0.5 text-[10px] font-black text-amber-950">
                      {isDragging ? '✋ Pegang' : isPicked ? 'Di Alas' : '✋ Ambil'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Desk Blotter Mat: Active Reading Sheet */}
      <div
        ref={matRef}
        className={`rounded-2xl border-2 p-4 transition-colors lg:col-span-7 ${
          overDropMat
            ? 'border-amber-300 bg-emerald-900/85'
            : 'border-[#10b981]/45 bg-[#0a4b38]'
        }`}
      >
        <div className="mb-2.5 flex items-center justify-between text-[11px] font-bold text-emerald-100">
          <span>
            {overDropMat
              ? '✋ Lepaskan kertas di alas baca ini...'
              : 'Alas Baca Meja Belajar · Lembar Aktif'}
          </span>
          {activeSheet && (
            <button
              type="button"
              onClick={() => {
                const idx = stackSheets.findIndex((s) => s.id === activeSheet.id);
                const next = stackSheets[(idx + 1) % Math.max(1, stackSheets.length)];
                if (next) pickSheetOntoMat(next);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-950/60 px-2.5 py-1 text-[11px] font-extrabold text-amber-200 hover:bg-emerald-950"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Ambil Lembar Lain</span>
            </button>
          )}
        </div>

        {activeSheet && activeExp ? (
          <div className="space-y-3 rounded-xl border-2 border-[#d6c7a9] bg-[#fefcf3] p-4 text-slate-900 shadow-[0_14px_32px_rgba(0,0,0,0.35)]">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sky-200 pb-3">
              <div className="flex items-center gap-3">
                {activeImage && (
                  <img
                    src={activeImage}
                    alt={activeSheet.word}
                    className="h-16 w-16 shrink-0 rounded-lg border border-amber-300 bg-white object-contain p-1"
                  />
                )}
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    {activeExp.categoryTitleId} · {activeExp.wordTypeId}
                  </div>
                  <h3 className="text-2xl font-black text-slate-900">{activeSheet.word}</h3>
                  <div className="text-xs font-semibold text-slate-700">
                    Pelafalan: <span className="font-mono">{activeSheet.phonetic}</span> · Arti:{' '}
                    <strong className="text-emerald-800">{activeSheet.meaningId}</strong>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => soundEngine.speakEnglish(activeSheet.word)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-100 px-3 py-1.5 text-xs font-black text-amber-950 hover:bg-amber-200"
              >
                <Volume2 className="h-4 w-4" />
                <span>Bacakan Kata</span>
              </button>
            </div>

            <div className="space-y-2 text-xs leading-relaxed text-slate-800 sm:text-sm">
              <p>
                <strong className="text-emerald-900">Catatan Ibu Guru Ratna:</strong>{' '}
                {activeExp.explanationId}
              </p>
              <p className="rounded-lg bg-amber-100/75 px-3 py-2 text-amber-950">
                <strong>Tips Tata Bahasa:</strong> {activeExp.usageTipId}
              </p>
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/75 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-sky-950">Kalimat Bacaan:</span>
                <button
                  type="button"
                  onClick={() => soundEngine.speakEnglish(activeExp.exampleEn)}
                  className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Dengar Kalimat</span>
                </button>
              </div>
              <p className="mt-1.5 font-serif text-base font-bold text-slate-900">
                &ldquo;{activeExp.exampleEn}&rdquo;
              </p>
              <p className="mt-0.5 text-xs text-slate-700">
                Artinya: &ldquo;{activeExp.exampleId}&rdquo;
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-medium text-slate-600">
                Bacalah dengan suara lantang dan santun.
              </span>
              <button
                type="button"
                onClick={() => {
                  setReadSet((prev) => ({ ...prev, [activeSheet.id]: true }));
                  onMarkRead(activeSheet.id);
                  soundEngine.playPick();
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-black text-white shadow hover:bg-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {readSet[activeSheet.id] ? 'Sudah Dibaca ✓' : 'Tandai Sudah Dibaca'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-emerald-200/40 bg-emerald-950/50 p-6 text-center text-xs text-emerald-100">
            Tarik salah satu kertas dari tumpukan meja ke sini untuk membacanya.
          </div>
        )}
      </div>
    </div>
  );
};
