import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  List,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { getCharacterPreset } from '../../data/characterPresets';
import {
  DESA_SCHOOL_TOPICS,
  DesaWordExplanation,
  getDesaWordExplanation,
} from '../../data/desaSchoolExplanations';
import { VOCAB_IMAGE_BY_ID, VOCAB_VISUAL_BY_ID } from '../../data/duolingoChallenges';
import { CharacterPresetId, VocabEntry, WordProgress } from '../../types/game';

interface DesaStoryBookReaderProps {
  words: VocabEntry[];
  activeWordId: string;
  playerName: string;
  characterId?: CharacterPresetId;
  bookSource?: 'desk' | 'shelf';
  wordProgress: Record<string, WordProgress>;
  onSelectWord: (vocabId: string) => void;
  onMarkRead: (vocabId: string) => void;
  onStartPractice: () => void;
}

interface FlipState {
  direction: 'next' | 'prev';
  fromWord: VocabEntry;
  toWord: VocabEntry;
  fromIndex: number;
  toIndex: number;
  key: number;
}

const FLIP_DURATION_MS = 560;

function hexNumToCss(hexNum: number): string {
  return `#${Math.max(0, Math.min(0xffffff, hexNum)).toString(16).padStart(6, '0')}`;
}

function adjustHex(hexNum: number, delta: number): string {
  const r = Math.max(0, Math.min(255, ((hexNum >> 16) & 0xff) + delta));
  const g = Math.max(0, Math.min(255, ((hexNum >> 8) & 0xff) + delta));
  const b = Math.max(0, Math.min(255, (hexNum & 0xff) + delta));
  return `rgb(${r}, ${g}, ${b})`;
}

const PlayerBookHand: React.FC<{
  side: 'left' | 'right';
  characterId?: CharacterPresetId;
  animating: boolean;
}> = ({ side, characterId, animating }) => {
  const preset = getCharacterPreset(characterId);
  const skinBase = hexNumToCss(preset.colors.skinHex);
  const skinShadow = adjustHex(preset.colors.skinHex, -34);
  const skinHighlight = adjustHex(preset.colors.skinHex, 18);
  const sleeveBase = hexNumToCss(preset.colors.tunicHex);
  const sleeveShadow = adjustHex(preset.colors.tunicHex, -38);
  const cuffAccent = hexNumToCss(preset.colors.featherHex);
  const isLeft = side === 'left';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute bottom-[-5.8%] z-30 w-[19.5%] select-none transition-transform duration-300 ${
        isLeft ? 'left-[-2.8%]' : 'right-[-2.8%]'
      } ${
        animating
          ? isLeft
            ? 'animate-hand-turn-left'
            : 'animate-hand-turn-right'
          : ''
      }`}
    >
      <svg
        viewBox="0 0 220 190"
        className={`h-auto w-full drop-shadow-[0_10px_14px_rgba(0,0,0,0.52)] ${
          isLeft ? '' : '-scale-x-100'
        }`}
      >
        <defs>
          <linearGradient id={`skin_${side}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={skinHighlight} />
            <stop offset="55%" stopColor={skinBase} />
            <stop offset="100%" stopColor={skinShadow} />
          </linearGradient>
          <linearGradient id={`sleeve_${side}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={sleeveBase} />
            <stop offset="100%" stopColor={sleeveShadow} />
          </linearGradient>
        </defs>

        {/* Supporting fingers tucked underneath bottom leather cover */}
        <g opacity="0.92">
          <rect
            x="92"
            y="108"
            width="44"
            height="20"
            rx="10"
            transform="rotate(-8 92 108)"
            fill={skinShadow}
            stroke="#2a1608"
            strokeWidth="2"
          />
          <rect
            x="104"
            y="124"
            width="44"
            height="19"
            rx="9.5"
            transform="rotate(-5 104 124)"
            fill={skinShadow}
            stroke="#2a1608"
            strokeWidth="2"
          />
          <rect
            x="110"
            y="140"
            width="40"
            height="18"
            rx="9"
            transform="rotate(-2 110 140)"
            fill={skinShadow}
            stroke="#2a1608"
            strokeWidth="2"
          />
        </g>

        {/* Forearm + Character Tunic Sleeve */}
        <path
          d="M 2 188 L 40 124 C 48 112 66 112 78 122 L 106 146 L 78 190 Z"
          fill={`url(#sleeve_${side})`}
          stroke="#1d1208"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Sleeve Cuff Trim */}
        <path
          d="M 35 129 C 45 117 65 117 77 126 L 94 140 L 84 152 L 66 138 C 56 131 44 132 37 141 Z"
          fill={cuffAccent}
          stroke="#1d1208"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Palm & Wrist gripping outer leather edge */}
        <path
          d="M 48 121 C 54 102 74 88 94 92 L 122 98 C 134 102 135 120 122 130 L 96 144 C 78 148 56 139 48 121 Z"
          fill={`url(#skin_${side})`}
          stroke="#2a1608"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Thumb resting cleanly on the outer-bottom corner rim of the book */}
        <path
          d="M 76 105 C 84 78 106 60 126 61 C 141 62 146 77 137 89 C 128 101 112 108 97 115 Z"
          fill={`url(#skin_${side})`}
          stroke="#2a1608"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Thumb knuckle crease & nail detail */}
        <path
          d="M 103 83 C 109 85 113 89 115 94"
          fill="none"
          stroke={skinShadow}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M 122 65 C 132 65 137 72 133 79 C 129 83 122 83 118 78 C 115 73 117 66 122 65 Z"
          fill="rgba(255,248,238,0.62)"
          stroke={skinShadow}
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
};

interface LeftPageContentProps {
  word: VocabEntry;
  exp: DesaWordExplanation;
  pageNumber: number;
  boxLevel: number;
  canGoPrev: boolean;
  onPrevPage: () => void;
}

const BookLeftPageContent: React.FC<LeftPageContentProps> = ({
  word,
  exp,
  pageNumber,
  boxLevel,
  canGoPrev,
  onPrevPage,
}) => {
  const imageUrl = VOCAB_IMAGE_BY_ID[word.id];
  const visualSpec = VOCAB_VISUAL_BY_ID[word.id];
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [word.id]);

  const showRealImage = Boolean(imageUrl) && !imgFailed;
  const isMastered = boxLevel >= 3;

  return (
    <div className="flex h-full w-full flex-col justify-between text-[#2a190c]">
      {/* Running Book Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#7a542d]/30 pb-[1.6%]">
        <span
          className="truncate font-semibold tracking-wide text-[#6b4622]"
          style={{ fontSize: 'clamp(9px, 1.08cqw, 12px)' }}
        >
          {exp.categoryTitleId}
        </span>
        <span
          className={`shrink-0 font-bold tabular-nums ${
            isMastered ? 'text-[#166534]' : 'text-[#6b4622]'
          }`}
          style={{ fontSize: 'clamp(9px, 1.04cqw, 11.5px)' }}
        >
          {isMastered ? '✓ Dikuasai' : `Lv ${boxLevel}/3`}
        </span>
      </div>

      {/* Center Illustrated / Typographic Word Plate */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[2.8%] py-[2%]">
        {showRealImage ? (
          <div
            className="flex w-[78%] items-center justify-center rounded-xl border border-[#8b6238]/40 bg-[#fbf1db]/85 p-[2.4%] shadow-[0_3px_10px_rgba(74,42,14,0.12)]"
            style={{ height: 'clamp(76px, 18.2cqw, 178px)' }}
          >
            <img
              src={imageUrl}
              alt={word.word}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.12)]"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-[1.5%]">
            {visualSpec?.kind === 'numeral' && (
              <div
                className="font-book-serif font-bold leading-none text-[#5b3818]"
                style={{ fontSize: 'clamp(34px, 6.2cqw, 64px)' }}
              >
                {visualSpec.text}
              </div>
            )}
            {visualSpec?.kind === 'color' && (
              <div
                className="rounded-full border-2 shadow-inner"
                style={{
                  width: 'clamp(34px, 5.2cqw, 52px)',
                  height: 'clamp(34px, 5.2cqw, 52px)',
                  background:
                    visualSpec.pattern === 'rainbow'
                      ? 'conic-gradient(#ef4444, #f59e0b, #10b981, #3b82f6, #8b5cf6, #ef4444)'
                      : visualSpec.hex,
                  borderColor: visualSpec.borderHex ?? '#5b3818',
                }}
                aria-label={`Warna ${word.meaningId}`}
              />
            )}
            <div className="flex items-center gap-2 text-[#8a6139]/70" aria-hidden="true">
              <span className="h-px w-8 bg-[#8a6139]/45" />
              <span style={{ fontSize: 'clamp(10px, 1.1cqw, 13px)' }}>❦</span>
              <span className="h-px w-8 bg-[#8a6139]/45" />
            </div>
          </div>
        )}

        {/* Word Identity Typography */}
        <div className="flex w-full flex-col items-center text-center">
          <h3
            className="font-book-serif font-bold leading-tight text-[#231206] [text-wrap:balance]"
            style={{ fontSize: 'clamp(17px, 2.7cqw, 30px)' }}
          >
            {word.word}
          </h3>

          <div className="mt-[1.4%] flex flex-wrap items-center justify-center gap-2">
            <span
              className="font-mono font-medium text-[#5c3c1e]"
              style={{ fontSize: 'clamp(10px, 1.25cqw, 13.5px)' }}
            >
              {word.phonetic}
            </span>
            <button
              type="button"
              onClick={() => soundEngine.speakEnglish(word.word)}
              className="inline-flex items-center gap-1 rounded-md border border-[#8b6238]/55 bg-[#e6cb99]/85 px-2 py-0.5 font-bold text-[#2b1707] shadow-sm transition hover:bg-[#dcba7d] active:scale-[0.98]"
              style={{ fontSize: 'clamp(9.5px, 1.05cqw, 11.5px)' }}
            >
              <Volume2 className="h-3 w-3 shrink-0" />
              <span>Dengar</span>
            </button>
          </div>

          <div
            className="mt-[2.2%] font-bold text-[#19542e]"
            style={{ fontSize: 'clamp(12px, 1.55cqw, 17px)' }}
          >
            Arti: {word.meaningId}
          </div>
          <div
            className="mt-[0.8%] font-medium text-[#6b4927]"
            style={{ fontSize: 'clamp(9.5px, 1.08cqw, 12px)' }}
          >
            {exp.wordTypeId}
          </div>
        </div>
      </div>

      {/* Left Page Footer */}
      <div className="flex items-center justify-between gap-2 border-t border-[#7a542d]/20 pt-[1.5%]">
        <button
          type="button"
          disabled={!canGoPrev}
          onClick={onPrevPage}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold text-[#4e3015] transition hover:bg-[#cfa96f]/35 disabled:cursor-not-allowed disabled:opacity-35"
          style={{ fontSize: 'clamp(9.5px, 1.1cqw, 12px)' }}
        >
          <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
          <span>Sebelumnya</span>
        </button>
        <span
          className="font-book-serif font-medium tabular-nums text-[#6b4622]"
          style={{ fontSize: 'clamp(9.5px, 1.05cqw, 12px)' }}
        >
          Hal. {pageNumber}
        </span>
      </div>
    </div>
  );
};

interface RightPageContentProps {
  word: VocabEntry;
  exp: DesaWordExplanation;
  pageNumber: number;
  topicSubtitleEn: string;
  isMarkedRead: boolean;
  canGoNext: boolean;
  onMarkRead: () => void;
  onNextPage: () => void;
}

const BookRightPageContent: React.FC<RightPageContentProps> = ({
  word,
  exp,
  pageNumber,
  topicSubtitleEn,
  isMarkedRead,
  canGoNext,
  onMarkRead,
  onNextPage,
}) => {
  return (
    <div className="flex h-full w-full flex-col justify-between text-[#2a190c]">
      {/* Running Book Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#7a542d]/30 pb-[1.6%]">
        <span
          className="truncate font-bold text-[#5e3b19]"
          style={{ fontSize: 'clamp(9px, 1.08cqw, 12px)' }}
        >
          Catatan Ibu Guru Ratna
        </span>
        <span
          className="truncate font-medium italic text-[#6b4622]"
          style={{ fontSize: 'clamp(9px, 1.02cqw, 11.5px)' }}
        >
          {topicSubtitleEn}
        </span>
      </div>

      {/* Editorial Body */}
      <div className="min-h-0 flex-1 space-y-[2%] overflow-hidden py-[1.4%] pr-0.5">
        <div>
          <div
            className="font-bold text-[#5e3a17]"
            style={{ fontSize: 'clamp(9.5px, 1.08cqw, 12px)' }}
          >
            Penjelasan Kata
          </div>
          <p
            className="mt-[0.8%] leading-[1.46] text-[#281709]"
            style={{ fontSize: 'clamp(11.5px, 1.36cqw, 14px)' }}
          >
            {exp.explanationId}
          </p>
        </div>

        <div className="rounded-md border border-[#8e6437]/35 bg-[#d5b179]/32 px-[3%] py-[2.2%]">
          <div
            className="font-bold text-[#5a3512]"
            style={{ fontSize: 'clamp(10px, 1.12cqw, 12px)' }}
          >
            Tips Tata Bahasa
          </div>
          <p
            className="mt-[0.6%] leading-[1.42] text-[#35200e]"
            style={{ fontSize: 'clamp(11px, 1.28cqw, 13px)' }}
          >
            {exp.usageTipId}
          </p>
        </div>

        <div className="border-t border-[#7a542d]/22 pt-[2.2%]">
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-bold text-[#5e3a17]"
              style={{ fontSize: 'clamp(10px, 1.12cqw, 12px)' }}
            >
              Contoh Kalimat
            </span>
            <button
              type="button"
              onClick={() => soundEngine.speakEnglish(exp.exampleEn)}
              className="inline-flex items-center gap-1 rounded border border-[#8b6238]/50 bg-[#ebd2a2]/85 px-1.5 py-0.5 font-bold text-[#2b1707] transition hover:bg-[#dfbf85]"
              style={{ fontSize: 'clamp(9.5px, 1.02cqw, 11.5px)' }}
            >
              <Volume2 className="h-3 w-3 shrink-0" />
              <span>Putar</span>
            </button>
          </div>
          <p
            className="font-book-serif mt-[1.2%] font-bold leading-snug text-[#1f1005]"
            style={{ fontSize: 'clamp(12px, 1.45cqw, 15px)' }}
          >
            &ldquo;{exp.exampleEn}&rdquo;
          </p>
          <p
            className="mt-[0.7%] italic leading-snug text-[#54381e]"
            style={{ fontSize: 'clamp(10.5px, 1.2cqw, 12.5px)' }}
          >
            Artinya: &ldquo;{exp.exampleId}&rdquo;
          </p>
        </div>
      </div>

      {/* Right Page Footer & Lanjut Baca Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#7a542d]/20 pt-[1.5%]">
        <div className="flex items-center gap-2">
          <span
            className="font-book-serif font-medium tabular-nums text-[#6b4622]"
            style={{ fontSize: 'clamp(9.5px, 1.05cqw, 12px)' }}
          >
            Hal. {pageNumber}
          </span>
          <button
            type="button"
            onClick={onMarkRead}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold transition ${
              isMarkedRead
                ? 'bg-[#166534]/15 text-[#14532d]'
                : 'border border-[#8b6238]/40 bg-[#ebd4a6]/70 text-[#452910] hover:bg-[#dfc085]'
            }`}
            style={{ fontSize: 'clamp(9px, 1cqw, 11px)' }}
            title={`Tandai "${word.word}" sudah dibaca`}
          >
            <CheckCircle2 className="h-3 w-3 shrink-0" />
            <span>{isMarkedRead ? 'Sudah Dibaca' : 'Tandai Dibaca'}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={!canGoNext}
          onClick={onNextPage}
          className="inline-flex items-center gap-1 rounded-md border border-[#245938] bg-[#21633c] px-2.5 py-1 font-extrabold text-[#fef7e6] shadow-sm transition hover:bg-[#194e2f] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
          style={{ fontSize: 'clamp(9.5px, 1.08cqw, 12px)' }}
        >
          <span>Lanjut Baca</span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        </button>
      </div>
    </div>
  );
};

export const DesaStoryBookReader: React.FC<DesaStoryBookReaderProps> = ({
  words,
  activeWordId,
  playerName,
  characterId,
  bookSource = 'shelf',
  wordProgress,
  onSelectWord,
  onMarkRead,
  onStartPractice,
}) => {
  const [flipState, setFlipState] = useState<FlipState | null>(null);
  const [indexOpen, setIndexOpen] = useState(false);
  const [readMarks, setReadMarks] = useState<Record<string, boolean>>({});
  const [mobilePageSide, setMobilePageSide] = useState<'left' | 'right'>('left');
  const flipTimerRef = useRef<number | null>(null);

  const safeWords = words;

  const currentIndex = useMemo(() => {
    if (safeWords.length === 0) return 0;
    const idx = safeWords.findIndex((w) => w.id === activeWordId);
    return idx >= 0 ? idx : 0;
  }, [safeWords, activeWordId]);

  const activeWord = safeWords[currentIndex] ?? null;

  useEffect(() => {
    return () => {
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
    };
  }, []);

  // Reset mobile page side to front/left when word changes
  useEffect(() => {
    setMobilePageSide('left');
  }, [activeWord?.id]);

  const commitFlip = useCallback(
    (pending: FlipState) => {
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
        flipTimerRef.current = null;
      }
      onSelectWord(pending.toWord.id);
      setFlipState(null);
    },
    [onSelectWord],
  );

  const triggerPageFlip = useCallback(
    (delta: 1 | -1) => {
      if (safeWords.length <= 1) return;

      // If already mid-flip, finish the active flip immediately before starting the next one
      let baseIdx = currentIndex;
      if (flipState) {
        baseIdx = flipState.toIndex;
        commitFlip(flipState);
      }

      const nextIdx = (baseIdx + delta + safeWords.length) % safeWords.length;
      const fromWord = safeWords[baseIdx];
      const toWord = safeWords[nextIdx];
      if (!fromWord || !toWord || fromWord.id === toWord.id) return;

      soundEngine.stopSpeech();
      soundEngine.playPick();

      const nextFlip: FlipState = {
        direction: delta > 0 ? 'next' : 'prev',
        fromWord,
        toWord,
        fromIndex: baseIdx,
        toIndex: nextIdx,
        key: Date.now() + nextIdx,
      };
      setFlipState(nextFlip);

      flipTimerRef.current = window.setTimeout(() => {
        flipTimerRef.current = null;
        onSelectWord(toWord.id);
        setFlipState(null);
      }, FLIP_DURATION_MS);
    },
    [safeWords, currentIndex, flipState, commitFlip, onSelectWord],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        triggerPageFlip(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerPageFlip(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerPageFlip]);

  if (safeWords.length === 0 || !activeWord) {
    return (
      <div className="rounded-2xl border border-amber-300/30 bg-slate-900/80 p-6 text-center text-xs text-slate-200 sm:text-sm">
        Semua kosakata di topik ini sudah kamu kuasai! Nonaktifkan centang &ldquo;Hanya yang belum
        dikuasai&rdquo; untuk membaca ulang{' '}
        {bookSource === 'desk' ? 'buku bacaan di meja' : 'isi buku rak perpustakaan'}.
      </div>
    );
  }

  const getSpreadData = (word: VocabEntry) => {
    const exp = getDesaWordExplanation(word.id);
    const topic =
      DESA_SCHOOL_TOPICS.find((t) => t.catId === word.catId) ?? DESA_SCHOOL_TOPICS[0];
    return { word, exp, topic };
  };

  // During a forward flip ('next'):
  // - Static Left Page stays showing `fromWord`
  // - Static Right Page immediately reveals `toWord` underneath the lifting sheet
  // - Flipping Sheet Front = `fromWord` right page; Back = `toWord` left page
  // During a backward flip ('prev'):
  // - Static Left Page immediately reveals `toWord` underneath
  // - Static Right Page stays showing `fromWord`
  // - Flipping Sheet Front = `fromWord` left page; Back = `toWord` right page
  const leftSpreadWord =
    flipState?.direction === 'prev'
      ? flipState.toWord
      : flipState?.direction === 'next'
      ? flipState.fromWord
      : activeWord;
  const leftWordIndex =
    flipState?.direction === 'prev'
      ? flipState.toIndex
      : flipState?.direction === 'next'
      ? flipState.fromIndex
      : currentIndex;

  const rightSpreadWord =
    flipState?.direction === 'next'
      ? flipState.toWord
      : flipState?.direction === 'prev'
      ? flipState.fromWord
      : activeWord;
  const rightWordIndex =
    flipState?.direction === 'next'
      ? flipState.toIndex
      : flipState?.direction === 'prev'
      ? flipState.fromIndex
      : currentIndex;

  const leftData = getSpreadData(leftSpreadWord);
  const rightData = getSpreadData(rightSpreadWord);
  const activeData = getSpreadData(activeWord);

  const flipFromData = flipState ? getSpreadData(flipState.fromWord) : null;
  const flipToData = flipState ? getSpreadData(flipState.toWord) : null;

  const canTurn = safeWords.length > 1;
  const preset = getCharacterPreset(characterId);

  const handleMarkWordRead = (wordId: string) => {
    setReadMarks((prev) => ({ ...prev, [wordId]: true }));
    onMarkRead(wordId);
    soundEngine.playPick();
  };

  const isWordRead = (wordId: string) =>
    Boolean(readMarks[wordId]) || (wordProgress[wordId]?.b ?? 0) >= 3;

  return (
    <div className="relative flex flex-col items-center gap-2.5">
      {/* Compact Top Book Strip: Chapter Context, Daftar Isi, & Quick Practice */}
      <div className="flex w-full max-w-[920px] flex-wrap items-center justify-between gap-2 px-1 text-xs text-amber-100">
        <div className="flex min-w-0 items-center gap-2 text-[11px] font-semibold text-amber-100/90 sm:text-xs">
          <BookOpen className="h-4 w-4 shrink-0 text-amber-300" />
          <span className="truncate font-bold text-amber-50">
            {bookSource === 'desk' ? 'Buku di Meja' : 'Buku Rak'} · {playerName || preset.name}
          </span>
          <span aria-hidden="true" className="text-amber-300/60">
            ·
          </span>
          <span className="truncate text-emerald-200">{activeData.topic.titleId}</span>
          <span aria-hidden="true" className="hidden text-amber-300/60 sm:inline">
            ·
          </span>
          <span className="hidden font-mono-nums text-amber-200/90 sm:inline">
            Kata {currentIndex + 1}/{safeWords.length}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setIndexOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/40 bg-slate-900/80 px-2.5 py-1 text-[11px] font-bold text-amber-100 transition hover:bg-slate-800"
          >
            <List className="h-3.5 w-3.5" />
            <span>Daftar Isi ({safeWords.length})</span>
          </button>
          <button
            type="button"
            onClick={onStartPractice}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-700/90 px-2.5 py-1 text-[11px] font-extrabold text-white transition hover:bg-emerald-600"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Uji Pemahaman</span>
          </button>
        </div>
      </div>

      {/* Collapsible Index Drawer for Instant Jump */}
      {indexOpen && (
        <div className="w-full max-w-[920px] rounded-xl border border-amber-300/35 bg-slate-950/92 p-3 shadow-xl">
          <div className="mb-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-200">
              Pilih Kosakata untuk Dibuka ({safeWords.length} lembar)
            </span>
            <button
              type="button"
              onClick={() => setIndexOpen(false)}
              className="rounded-md p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
              aria-label="Tutup Daftar Isi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid max-h-[168px] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
            {safeWords.map((w, idx) => {
              const selected = w.id === activeWord.id;
              const mastered = (wordProgress[w.id]?.b ?? 0) >= 3;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    if (flipTimerRef.current !== null) {
                      window.clearTimeout(flipTimerRef.current);
                      flipTimerRef.current = null;
                    }
                    setFlipState(null);
                    onSelectWord(w.id);
                    setIndexOpen(false);
                    soundEngine.playPick();
                  }}
                  className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                    selected
                      ? 'border-amber-300 bg-amber-500/25 font-black text-amber-50'
                      : 'border-white/10 bg-slate-900/80 text-slate-200 hover:border-amber-300/40'
                  }`}
                >
                  <span className="truncate">
                    <span className="mr-1 font-mono-nums text-[10px] text-amber-300/75">
                      {idx + 1}.
                    </span>
                    {w.word}
                  </span>
                  {mastered && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Desktop / Tablet / Landscape Open 2-Page Book Stage */}
      <div className="hidden w-full justify-center pb-8 pt-1 sm:flex">
        <div
          className="book-perspective relative mx-auto aspect-[1182/713] select-none"
          style={{
            width: 'min(100%, 900px, max(640px, calc((92dvh - 230px) * 1.6578)))',
            containerType: 'inline-size',
          }}
        >
          {/* Ambient desk drop shadow beneath the open book */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[4%] bottom-[-2.5%] top-[8%] rounded-[28px] bg-black/45 blur-xl"
          />

          {/* Base Open Parchment Book Artwork */}
          <img
            src="./assets/ui/open_book_parchment.png"
            alt="Buku Kosakata Terbuka"
            draggable={false}
            referrerPolicy="no-referrer"
            className="pointer-events-none relative z-0 h-full w-full object-contain"
          />

          {/* Left Static Page Content Safe Zone */}
          <div
            className="absolute z-10 overflow-hidden"
            style={{
              left: '9.0%',
              width: '37.2%',
              top: '5.5%',
              bottom: '11.8%',
            }}
          >
            {leftData.exp && (
              <BookLeftPageContent
                word={leftData.word}
                exp={leftData.exp}
                pageNumber={leftWordIndex * 2 + 1}
                boxLevel={wordProgress[leftData.word.id]?.b ?? 0}
                canGoPrev={canTurn}
                onPrevPage={() => triggerPageFlip(-1)}
              />
            )}
          </div>

          {/* Right Static Page Content Safe Zone */}
          <div
            className="absolute z-10 overflow-hidden"
            style={{
              left: '53.6%',
              width: '37.2%',
              top: '5.5%',
              bottom: '11.8%',
            }}
          >
            {rightData.exp && (
              <BookRightPageContent
                word={rightData.word}
                exp={rightData.exp}
                pageNumber={rightWordIndex * 2 + 2}
                topicSubtitleEn={rightData.topic.subtitleEn}
                isMarkedRead={isWordRead(rightData.word.id)}
                canGoNext={canTurn}
                onMarkRead={() => handleMarkWordRead(rightData.word.id)}
                onNextPage={() => triggerPageFlip(1)}
              />
            )}
          </div>

          {/* Clickable Left & Right Edge Corner Curl Affordances */}
          {canTurn && (
            <>
              <button
                type="button"
                onClick={() => triggerPageFlip(-1)}
                title="Buka Halaman Sebelumnya (Panah Kiri)"
                aria-label="Buka Halaman Sebelumnya"
                className="group absolute bottom-[11.2%] left-[5.6%] z-20 h-[15%] w-[4.8%] cursor-pointer rounded-tr-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <span className="block h-full w-full rounded-tr-xl bg-gradient-to-tr from-[#b88a4d]/0 via-[#b88a4d]/0 to-[#fff2d4]/0 transition group-hover:from-[#8d5d28]/30 group-hover:to-[#fff4d8]/50" />
              </button>
              <button
                type="button"
                onClick={() => triggerPageFlip(1)}
                title="Lanjut Baca Halaman Berikutnya (Panah Kanan)"
                aria-label="Lanjut Baca Halaman Berikutnya"
                className="group absolute bottom-[11.2%] right-[6.2%] z-20 h-[15%] w-[4.8%] cursor-pointer rounded-tl-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <span className="block h-full w-full rounded-tl-xl bg-gradient-to-tl from-[#b88a4d]/0 via-[#b88a4d]/0 to-[#fff2d4]/0 transition group-hover:from-[#8d5d28]/30 group-hover:to-[#fff4d8]/50" />
              </button>
            </>
          )}

          {/* Soft Cast Shadow on Underlying Pages During Fold */}
          {flipState && (
            <div
              key={`shadow_${flipState.key}`}
              aria-hidden="true"
              className="animate-book-shadow-sweep pointer-events-none absolute z-[15]"
              style={{
                top: '2.4%',
                bottom: '9.8%',
                left: flipState.direction === 'next' ? '50%' : '8.2%',
                width: '41.8%',
                background:
                  flipState.direction === 'next'
                    ? 'linear-gradient(90deg, rgba(28,15,4,0.42) 0%, rgba(28,15,4,0.16) 45%, rgba(28,15,4,0) 100%)'
                    : 'linear-gradient(270deg, rgba(28,15,4,0.42) 0%, rgba(28,15,4,0.16) 45%, rgba(28,15,4,0) 100%)',
              }}
            />
          )}

          {/* 3D Animated Folding / Flipping Parchment Sheet */}
          {flipState && flipFromData?.exp && flipToData?.exp && (
            <div
              key={flipState.key}
              aria-hidden="true"
              className={`book-preserve-3d pointer-events-none absolute z-20 ${
                flipState.direction === 'next'
                  ? 'animate-book-flip-next'
                  : 'animate-book-flip-prev'
              }`}
              style={{
                top: '2.2%',
                bottom: '9.6%',
                left: flipState.direction === 'next' ? '50%' : '8.2%',
                width: '41.8%',
                transformOrigin:
                  flipState.direction === 'next' ? 'left center' : 'right center',
              }}
            >
              {/* Front Face of Turning Leaf */}
              <div
                className="book-backface-hidden absolute inset-0 overflow-hidden shadow-[0_12px_28px_rgba(24,12,2,0.38)]"
                style={{
                  borderRadius:
                    flipState.direction === 'next'
                      ? '2px 10px 10px 2px'
                      : '10px 2px 2px 10px',
                  background:
                    flipState.direction === 'next'
                      ? 'linear-gradient(90deg, #8e602e 0%, #c8a26a 7%, #e2c490 22%, #dfc088 76%, #caa166 95%, #a87b43 100%)'
                      : 'linear-gradient(270deg, #8e602e 0%, #c8a26a 7%, #e6cb99 22%, #e4c791 76%, #cca46a 95%, #a87b43 100%)',
                }}
              >
                {/* Paper Fold Highlight & Crease Overlay */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      flipState.direction === 'next'
                        ? 'linear-gradient(90deg, rgba(45,24,8,0.28) 0%, rgba(255,248,225,0.22) 18%, rgba(255,255,255,0) 58%, rgba(90,52,18,0.16) 100%)'
                        : 'linear-gradient(270deg, rgba(45,24,8,0.28) 0%, rgba(255,248,225,0.22) 18%, rgba(255,255,255,0) 58%, rgba(90,52,18,0.16) 100%)',
                  }}
                />
                <div
                  className="relative h-full w-full"
                  style={{
                    paddingTop: '3.8%',
                    paddingBottom: '2.8%',
                    paddingLeft: flipState.direction === 'next' ? '8.6%' : '2.0%',
                    paddingRight: flipState.direction === 'next' ? '2.4%' : '9.2%',
                  }}
                >
                  {flipState.direction === 'next' ? (
                    <BookRightPageContent
                      word={flipFromData.word}
                      exp={flipFromData.exp}
                      pageNumber={flipState.fromIndex * 2 + 2}
                      topicSubtitleEn={flipFromData.topic.subtitleEn}
                      isMarkedRead={isWordRead(flipFromData.word.id)}
                      canGoNext={false}
                      onMarkRead={() => {}}
                      onNextPage={() => {}}
                    />
                  ) : (
                    <BookLeftPageContent
                      word={flipFromData.word}
                      exp={flipFromData.exp}
                      pageNumber={flipState.fromIndex * 2 + 1}
                      boxLevel={wordProgress[flipFromData.word.id]?.b ?? 0}
                      canGoPrev={false}
                      onPrevPage={() => {}}
                    />
                  )}
                </div>
              </div>

              {/* Back Face of Turning Leaf (Revealed past 90 deg) */}
              <div
                className="book-backface-hidden absolute inset-0 overflow-hidden shadow-[0_12px_28px_rgba(24,12,2,0.38)]"
                style={{
                  transform: 'rotateY(180deg)',
                  borderRadius:
                    flipState.direction === 'next'
                      ? '10px 2px 2px 10px'
                      : '2px 10px 10px 2px',
                  background:
                    flipState.direction === 'next'
                      ? 'linear-gradient(270deg, #8e602e 0%, #c8a26a 7%, #e6cb99 22%, #e4c791 76%, #cca46a 95%, #a87b43 100%)'
                      : 'linear-gradient(90deg, #8e602e 0%, #c8a26a 7%, #e2c490 22%, #dfc088 76%, #caa166 95%, #a87b43 100%)',
                }}
              >
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      flipState.direction === 'next'
                        ? 'linear-gradient(270deg, rgba(45,24,8,0.24) 0%, rgba(255,248,225,0.18) 20%, rgba(255,255,255,0) 60%, rgba(90,52,18,0.14) 100%)'
                        : 'linear-gradient(90deg, rgba(45,24,8,0.24) 0%, rgba(255,248,225,0.18) 20%, rgba(255,255,255,0) 60%, rgba(90,52,18,0.14) 100%)',
                  }}
                />
                <div
                  className="relative h-full w-full"
                  style={{
                    paddingTop: '3.8%',
                    paddingBottom: '2.8%',
                    paddingLeft: flipState.direction === 'next' ? '2.0%' : '8.6%',
                    paddingRight: flipState.direction === 'next' ? '9.2%' : '2.4%',
                  }}
                >
                  {flipState.direction === 'next' ? (
                    <BookLeftPageContent
                      word={flipToData.word}
                      exp={flipToData.exp}
                      pageNumber={flipState.toIndex * 2 + 1}
                      boxLevel={wordProgress[flipToData.word.id]?.b ?? 0}
                      canGoPrev={false}
                      onPrevPage={() => {}}
                    />
                  ) : (
                    <BookRightPageContent
                      word={flipToData.word}
                      exp={flipToData.exp}
                      pageNumber={flipState.toIndex * 2 + 2}
                      topicSubtitleEn={flipToData.topic.subtitleEn}
                      isMarkedRead={isWordRead(flipToData.word.id)}
                      canGoNext={false}
                      onMarkRead={() => {}}
                      onNextPage={() => {}}
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Player Character's Left & Right Hands Holding the Book */}
          <PlayerBookHand
            side="left"
            characterId={characterId}
            animating={flipState?.direction === 'prev'}
          />
          <PlayerBookHand
            side="right"
            characterId={characterId}
            animating={flipState?.direction === 'next'}
          />
        </div>
      </div>

      {/* Narrow Mobile Portrait Fallback (< 640px): Single Parchment Leaf + Flip */}
      <div className="w-full space-y-2 sm:hidden">
        <div className="book-perspective relative overflow-hidden rounded-2xl border-4 border-[#462912] bg-gradient-to-br from-[#edd6a8] via-[#e4c68e] to-[#cfa467] p-4 shadow-2xl">
          <div className="mb-2 flex items-center justify-between border-b border-[#7a542d]/30 pb-1.5 text-[11px] font-bold text-[#6b4622]">
            <span>
              {mobilePageSide === 'left'
                ? `${activeData.topic.titleId} · Kata ${currentIndex + 1}/${safeWords.length}`
                : 'Catatan Ibu Guru Ratna'}
            </span>
            <button
              type="button"
              onClick={() =>
                setMobilePageSide((s) => (s === 'left' ? 'right' : 'left'))
              }
              className="rounded border border-[#8b6238]/50 bg-[#f6e5c3] px-2 py-0.5 text-[11px] font-extrabold text-[#3a210c]"
            >
              {mobilePageSide === 'left' ? 'Baca Catatan →' : '← Lihat Kata'}
            </button>
          </div>

          {activeData.exp && (
            <div className="min-h-[240px]">
              {mobilePageSide === 'left' ? (
                <BookLeftPageContent
                  word={activeData.word}
                  exp={activeData.exp}
                  pageNumber={currentIndex * 2 + 1}
                  boxLevel={wordProgress[activeData.word.id]?.b ?? 0}
                  canGoPrev={canTurn}
                  onPrevPage={() => triggerPageFlip(-1)}
                />
              ) : (
                <BookRightPageContent
                  word={activeData.word}
                  exp={activeData.exp}
                  pageNumber={currentIndex * 2 + 2}
                  topicSubtitleEn={activeData.topic.subtitleEn}
                  isMarkedRead={isWordRead(activeData.word.id)}
                  canGoNext={canTurn}
                  onMarkRead={() => handleMarkWordRead(activeData.word.id)}
                  onNextPage={() => triggerPageFlip(1)}
                />
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={!canTurn}
            onClick={() => triggerPageFlip(-1)}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-amber-300/35 bg-slate-900/90 px-3 py-1.5 font-bold text-amber-100 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Halaman Sebelumnya</span>
          </button>
          <button
            type="button"
            disabled={!canTurn}
            onClick={() => triggerPageFlip(1)}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-1.5 font-extrabold text-white disabled:opacity-40"
          >
            <span>Lanjut Baca</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Quiet Bottom Book Caption */}
      <p className="hidden text-center text-[11px] text-amber-100/75 sm:block">
        Ketuk <strong>Lanjut Baca</strong>, sudut halaman, atau tekan panah{' '}
        <span className="font-mono text-amber-200">← / →</span> untuk membalik lembar buku satu per satu.
      </p>
    </div>
  );
};
