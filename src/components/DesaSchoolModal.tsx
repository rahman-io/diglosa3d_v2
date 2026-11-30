import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Film,
  GraduationCap,
  HelpCircle,
  List,
  Maximize2,
  Minimize2,
  RotateCcw,
  Star,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  DESA_SCHOOL_TOPICS,
  DesaTopicGuide,
  getDesaWordExplanation,
} from '../data/desaSchoolExplanations';
import {
  ALL_DUOLINGO_TYPES,
  buildChallengeOfType,
  DesaVocabId,
  DuolingoChallenge,
  DuolingoChallengeType,
  VOCAB_IMAGE_BY_ID,
} from '../data/duolingoChallenges';
import { getWordsForZone, VOCAB_BY_ID } from '../data/vocabCatalog';
import { CharacterPresetId, DesaSchoolTab, VocabEntry, WordProgress } from '../types/game';
import { DuolingoChallengeView } from './DuolingoChallengeView';
import { DesaStoryBookReader } from './school/DesaStoryBookReader';
import { HandwritingNotebookSheet } from './school/HandwritingNotebookSheet';
import { TypingWorksheetSheet } from './school/TypingWorksheetSheet';
import { RpgPillButton } from './RpgUiKit';
import { getDevicePerfProfile } from '../utils/devicePerf';

interface DesaSchoolModalProps {
  open: boolean;
  initialTab?: DesaSchoolTab;
  playerName: string;
  characterId?: CharacterPresetId;
  wordProgress: Record<string, WordProgress>;
  onRecordWord: (
    vocabId: string,
    correct: boolean,
    suppressLevelUp?: boolean,
    deferSync?: boolean,
  ) => void;
  onReplayIntroVideo?: () => void;
  onClose: () => void;
}

type SchoolTab = DesaSchoolTab;

const CHALLENGE_MODE_LABEL: Record<DuolingoChallengeType, string> = {
  picture_choice: 'Pilih Gambar',
  word_bank_translate: 'Susun Terjemahan',
  speak: 'Ucapkan Kata',
  dialogue_complete: 'Lengkapi Dialog',
  listen_word_bank: 'Dengar & Susun',
  match_pairs: 'Pasangkan Kata',
};

function findTopicGuide(catId: number): DesaTopicGuide {
  return DESA_SCHOOL_TOPICS.find((t) => t.catId === catId) ?? DESA_SCHOOL_TOPICS[0];
}

export const DesaSchoolModal: React.FC<DesaSchoolModalProps> = ({
  open,
  initialTab = 'sheets',
  playerName,
  characterId,
  wordProgress,
  onRecordWord,
  onReplayIntroVideo,
  onClose,
}) => {
  const desaWords = useMemo(() => getWordsForZone('desa_sapaan'), []);
  const [activeTab, setActiveTab] = useState<SchoolTab>(initialTab);
  const [bookSourceMemory, setBookSourceMemory] = useState<'sheets' | 'study'>(
    initialTab === 'study' ? 'study' : 'sheets',
  );
  const [selectedCatId, setSelectedCatId] = useState<number | 'all'>('all');
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [selectedWordId, setSelectedWordId] = useState<string>(
    () => desaWords[0]?.id ?? 'v_0_hello',
  );
  const [isBookFullscreen, setIsBookFullscreen] = useState(false);
  const [bookIndexOpen, setBookIndexOpen] = useState(false);
  const sessionCompletedRef = useRef<Set<string>>(new Set());
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  // Practice deck state
  const [deck, setDeck] = useState<DuolingoChallenge[]>([]);
  const [deckIdx, setDeckIdx] = useState(0);
  const [deckCorrect, setDeckCorrect] = useState(0);
  const [answeredChallenge, setAnsweredChallenge] = useState<{
    vocabId: string;
    correct: boolean;
    matchedVocabIds?: string[];
    mistakeVocabIds?: string[];
  } | null>(null);
  const [selectedReviewVocabId, setSelectedReviewVocabId] = useState<string | null>(null);
  const [practiceFallbackReview, setPracticeFallbackReview] = useState(false);
  const [showTeacherHint, setShowTeacherHint] = useState(true);
  const [practiceFinished, setPracticeFinished] = useState(false);

  const isBookTab = activeTab === 'sheets' || activeTab === 'study';

  useEffect(() => {
    if (!open) {
      soundEngine.stopSpeech();
      setIsBookFullscreen(false);
      setBookIndexOpen(false);
      if (practiceFinished) {
        setPracticeFinished(false);
        setAnsweredChallenge(null);
        setSelectedReviewVocabId(null);
        setDeck([]);
        setDeckIdx(0);
        setDeckCorrect(0);
      }
      return;
    }
    sessionCompletedRef.current.clear();
    setActiveTab(initialTab);
    if (initialTab === 'sheets' || initialTab === 'study') {
      setBookSourceMemory(initialTab);
    }
    setIsBookFullscreen(false);
    setBookIndexOpen(false);
    return () => {
      soundEngine.stopSpeech();
    };
  }, [open, initialTab, practiceFinished]);

  const filteredWords = useMemo(() => {
    return desaWords.filter((w) => {
      if (selectedCatId !== 'all' && w.catId !== selectedCatId) return false;
      if (onlyUnmastered && (wordProgress[w.id]?.b ?? 0) >= 3) return false;
      return true;
    });
  }, [desaWords, selectedCatId, onlyUnmastered, wordProgress]);

  const masteredCount = useMemo(
    () => desaWords.filter((w) => (wordProgress[w.id]?.b ?? 0) >= 3).length,
    [desaWords, wordProgress],
  );

  const activeWord: VocabEntry | null = useMemo(() => {
    const byId = VOCAB_BY_ID[selectedWordId];
    if (byId && filteredWords.some((w) => w.id === byId.id)) return byId;
    return filteredWords[0] ?? desaWords[0] ?? null;
  }, [selectedWordId, filteredWords, desaWords]);

  const activeExplanation = useMemo(
    () => (activeWord ? getDesaWordExplanation(activeWord.id) : null),
    [activeWord],
  );

  const activeTopicGuide = useMemo(() => {
    if (selectedCatId !== 'all') return findTopicGuide(selectedCatId);
    if (activeWord) return findTopicGuide(activeWord.catId);
    return DESA_SCHOOL_TOPICS[0];
  }, [selectedCatId, activeWord]);

  const buildPracticeDeck = (
    catFilter: number | 'all' = selectedCatId,
    unmasteredOnly: boolean = onlyUnmastered,
  ) => {
    soundEngine.stopSpeech();
    let pool = desaWords.filter((w) => (catFilter === 'all' ? true : w.catId === catFilter));
    let usedFallback = false;
    if (unmasteredOnly) {
      const unm = pool.filter((w) => (wordProgress[w.id]?.b ?? 0) < 3);
      if (unm.length > 0) {
        pool = unm;
      } else if (pool.length > 0) {
        usedFallback = true;
      }
    }
    if (pool.length === 0) pool = desaWords;

    const sorted = [...pool].sort((a, b) => {
      const ab = wordProgress[a.id]?.b ?? 0;
      const bb = wordProgress[b.id]?.b ?? 0;
      if (ab !== bb) return ab - bb;
      return Math.random() - 0.5;
    });
    const sessionWords = sorted.slice(0, Math.min(12, sorted.length));

    const challenges: DuolingoChallenge[] = [];
    for (let i = 0; i < sessionWords.length; i++) {
      const target = sessionWords[i];
      const preferredType = ALL_DUOLINGO_TYPES[i % ALL_DUOLINGO_TYPES.length];
      let built = buildChallengeOfType(preferredType, target.id as DesaVocabId, wordProgress);
      if (!built) {
        for (const fallbackType of ALL_DUOLINGO_TYPES) {
          built = buildChallengeOfType(fallbackType, target.id as DesaVocabId, wordProgress);
          if (built) break;
        }
      }
      if (built) challenges.push(built);
    }

    setDeck(challenges);
    setDeckIdx(0);
    setDeckCorrect(0);
    setAnsweredChallenge(null);
    setSelectedReviewVocabId(null);
    setPracticeFallbackReview(usedFallback);
    setPracticeFinished(false);
  };

  useEffect(() => {
    if (open && activeTab === 'practice' && deck.length === 0) {
      buildPracticeDeck(selectedCatId, onlyUnmastered);
    }
  }, [open, activeTab]);

  useEffect(() => {
    if (!open) return;
    bodyScrollRef.current?.scrollTo({ top: 0 });
  }, [open, activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (bookIndexOpen) {
          setBookIndexOpen(false);
          return;
        }
        if (isBookFullscreen) {
          setIsBookFullscreen(false);
          return;
        }
        soundEngine.stopSpeech();
        onClose();
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const el = bodyScrollRef.current;
      if (!el) return;
      if (e.key === 'ArrowDown') {
        el.scrollBy({ top: 90, behavior: 'smooth' });
      } else if (e.key === 'ArrowUp') {
        el.scrollBy({ top: -90, behavior: 'smooth' });
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        el.scrollBy({ top: Math.max(180, el.clientHeight * 0.75), behavior: 'smooth' });
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        el.scrollBy({ top: -Math.max(180, el.clientHeight * 0.75), behavior: 'smooth' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, bookIndexOpen, isBookFullscreen, onClose]);

  if (!open) return null;

  const handleCloseModal = () => {
    soundEngine.stopSpeech();
    setIsBookFullscreen(false);
    setBookIndexOpen(false);
    onClose();
  };

  const handleSwitchTab = (nextTab: SchoolTab) => {
    if (nextTab !== activeTab) {
      soundEngine.stopSpeech();
    }
    setBookIndexOpen(false);
    if (nextTab === 'sheets' || nextTab === 'study') {
      setBookSourceMemory(nextTab);
    } else {
      setIsBookFullscreen(false);
    }
    setActiveTab(nextTab);
    if (nextTab === 'practice' && deck.length === 0) {
      buildPracticeDeck(selectedCatId, onlyUnmastered);
    }
  };

  const handleTopicSelect = (rawVal: string) => {
    if (rawVal === 'all') {
      setSelectedCatId('all');
      if (activeTab === 'practice') buildPracticeDeck('all', onlyUnmastered);
      return;
    }
    const nextCatId = Number(rawVal);
    setSelectedCatId(nextCatId);
    const firstInCat = desaWords.find(
      (w) => w.catId === nextCatId && (!onlyUnmastered || (wordProgress[w.id]?.b ?? 0) < 3),
    ) ?? desaWords.find((w) => w.catId === nextCatId);
    if (firstInCat) setSelectedWordId(firstInCat.id);
    if (activeTab === 'practice') buildPracticeDeck(nextCatId, onlyUnmastered);
  };

  const recordOncePerMode = (modeKey: string, vocabId: string) => {
    const key = `${modeKey}:${vocabId}`;
    if (sessionCompletedRef.current.has(key)) return;
    sessionCompletedRef.current.add(key);
    onRecordWord(vocabId, true, false, false);
  };

  const stepActiveWord = (delta: number) => {
    const list = filteredWords.length > 0 ? filteredWords : desaWords;
    if (list.length === 0) return;
    const idx = list.findIndex((w) => w.id === activeWord?.id);
    const nextIdx = (Math.max(0, idx) + delta + list.length) % list.length;
    const next = list[nextIdx];
    if (next) {
      setSelectedWordId(next.id);
      soundEngine.playPick();
    }
  };

  const currentChallenge = deck[deckIdx] ?? null;
  const matchReviewIds =
    currentChallenge?.type === 'match_pairs'
      ? currentChallenge.pairs.map((p) => p.vocabId)
      : [];
  const activeReviewVocabId =
    currentChallenge?.type === 'match_pairs' &&
    selectedReviewVocabId &&
    matchReviewIds.includes(selectedReviewVocabId)
      ? selectedReviewVocabId
      : currentChallenge?.vocabId ?? null;
  const currentChallengeWord = activeReviewVocabId ? VOCAB_BY_ID[activeReviewVocabId] : null;
  const currentChallengeExp = activeReviewVocabId
    ? getDesaWordExplanation(activeReviewVocabId)
    : null;
  const currentChallengeTopic = currentChallengeWord
    ? findTopicGuide(currentChallengeWord.catId)
    : activeTopicGuide;
  const activeWordImage = activeWord ? VOCAB_IMAGE_BY_ID[activeWord.id] : undefined;

  const useBlurBackdrop = !getDevicePerfProfile().isLowEnd;
  const safePlayerName = playerName || 'Hoot';
  const sourceTitle =
    activeTab === 'study'
      ? 'Rak Buku'
      : activeTab === 'sheets'
      ? 'Buku di Meja'
      : activeTab === 'typing'
      ? 'Lembar Ketik'
      : activeTab === 'handwriting'
      ? 'Tulis Tangan'
      : 'Ujian 6 Mode';

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-x-hidden overflow-y-auto overscroll-contain bg-[#060913]/72 ${
        useBlurBackdrop ? 'backdrop-blur-md' : ''
      }`}
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 50% 48%, rgba(48,30,14,0.22) 0%, rgba(7,10,20,0.74) 62%, rgba(3,5,12,0.92) 100%)',
      }}
    >
      {/* Top Bar: Minimal Floating Capsules OR Discreet Fullscreen Exit Pill */}
      {isBookFullscreen && isBookTab ? (
        <div className="pointer-events-none fixed right-3 top-3 z-50 flex items-center gap-2 sm:right-5 sm:top-4">
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-slate-950/88 p-1 shadow-[0_10px_28px_rgba(0,0,0,0.65)] backdrop-blur-md">
            <button
              type="button"
              onClick={() => setBookIndexOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-amber-100 transition hover:bg-amber-400/15"
              title="Buka Daftar Isi Kosakata"
            >
              <List className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden sm:inline">Daftar Isi ({filteredWords.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setIsBookFullscreen(false)}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-amber-400/15 px-3 py-1.5 text-xs font-extrabold text-amber-100 transition hover:bg-amber-400/25"
              title="Keluar dari Layar Penuh (Esc)"
              aria-label="Keluar dari Layar Penuh"
            >
              <Minimize2 className="h-3.5 w-3.5 text-amber-300" />
              <span>Keluar Penuh</span>
            </button>
            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Tutup Sekolah"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-amber-300/25 bg-slate-900/90 text-amber-100 transition hover:bg-rose-950/70 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <header className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 pt-2.5 sm:px-6 sm:pt-3.5">
          {/* Top-Left Capsule: Location + Player + Topik Dropdown + Filter */}
          <div className="flex max-w-full flex-wrap items-center gap-2 rounded-full border border-amber-300/35 bg-slate-950/82 px-3 py-1.5 text-xs shadow-[0_10px_28px_rgba(0,0,0,0.5)] backdrop-blur-md">
            <div className="flex items-center gap-2 pr-1">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-amber-300/45 bg-gradient-to-br from-amber-500/25 to-emerald-500/20 text-amber-200 shadow-inner">
                {isBookTab ? (
                  <BookOpen className="h-3.5 w-3.5" />
                ) : (
                  <GraduationCap className="h-3.5 w-3.5" />
                )}
              </span>
              <span className="truncate font-bold text-amber-50">
                {sourceTitle} <span className="text-amber-300/80">·</span>{' '}
                <span className="text-amber-200">{safePlayerName}</span>
              </span>
            </div>

            <span className="hidden h-4 w-px bg-amber-200/20 sm:inline-block" />

            {/* Compact Topik Dropdown */}
            <div className="relative flex items-center">
              <label htmlFor="desa-topic-select" className="sr-only">
                Pilih Topik Kosakata
              </label>
              <select
                id="desa-topic-select"
                value={selectedCatId === 'all' ? 'all' : String(selectedCatId)}
                onChange={(e) => handleTopicSelect(e.target.value)}
                className="max-w-[175px] cursor-pointer appearance-none rounded-full border border-amber-300/25 bg-slate-900/90 py-1 pl-3 pr-7 text-[11px] font-bold text-amber-100 transition hover:border-amber-300/55 focus:border-amber-300 focus:outline-none sm:max-w-[230px]"
              >
                <option value="all" className="bg-slate-950 text-amber-100">
                  Topik: Semua ({desaWords.length})
                </option>
                {DESA_SCHOOL_TOPICS.map((topic) => {
                  const count = desaWords.filter((w) => w.catId === topic.catId).length;
                  return (
                    <option
                      key={topic.catId}
                      value={String(topic.catId)}
                      className="bg-slate-950 text-amber-100"
                    >
                      Topik: {topic.titleId} ({count})
                    </option>
                  );
                })}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-amber-300/85" />
            </div>

            {/* Subtle Unmastered Filter Toggle */}
            <button
              type="button"
              onClick={() => {
                const next = !onlyUnmastered;
                setOnlyUnmastered(next);
                if (activeTab === 'practice') buildPracticeDeck(selectedCatId, next);
              }}
              aria-pressed={onlyUnmastered}
              title="Tampilkan hanya kosakata yang belum dikuasai"
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                onlyUnmastered
                  ? 'border-emerald-300/70 bg-emerald-500/25 text-emerald-100'
                  : 'border-white/15 bg-slate-900/75 text-slate-300 hover:border-amber-300/40 hover:text-amber-100'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  onlyUnmastered ? 'bg-emerald-300' : 'bg-slate-500'
                }`}
              />
              <span className="hidden md:inline">Belum Dikuasai</span>
              <span className="md:hidden">Belum</span>
            </button>

            {onReplayIntroVideo && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.stopSpeech();
                  onReplayIntroVideo();
                }}
                title="Putar ulang Video Adab & Penjelasan Guru"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-300/35 bg-emerald-950/65 px-2.5 py-1 text-[11px] font-bold text-emerald-100 transition hover:bg-emerald-900/80"
              >
                <Film className="h-3.5 w-3.5 text-emerald-300" />
                <span className="hidden lg:inline">Video Adab</span>
              </button>
            )}
          </div>

          {/* Top-Right Capsule: Daftar Isi + Dikuasai + Full Screen + Close */}
          <div className="flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-slate-950/82 px-2.5 py-1.5 text-xs shadow-[0_10px_28px_rgba(0,0,0,0.5)] backdrop-blur-md">
            {isBookTab && (
              <button
                type="button"
                onClick={() => setBookIndexOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold transition ${
                  bookIndexOpen
                    ? 'border-amber-300 bg-amber-400/25 text-amber-50'
                    : 'border-amber-300/25 bg-slate-900/80 text-amber-100 hover:border-amber-300/55 hover:bg-slate-800/90'
                }`}
              >
                <List className="h-3.5 w-3.5 text-amber-300" />
                <span>Daftar Isi ({filteredWords.length})</span>
              </button>
            )}

            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/25 bg-slate-900/75 px-3 py-1 font-mono-nums text-[11px] font-black text-amber-100">
              <span className="hidden sm:inline text-slate-300 font-bold">Dikuasai:</span>
              <span>
                {masteredCount}/{desaWords.length}
              </span>
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
            </span>

            {isBookTab && (
              <button
                type="button"
                onClick={() => setIsBookFullscreen(true)}
                title="Perbesar Buku Layar Penuh (Sembunyikan menu lain)"
                aria-label="Layar Penuh Buku"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-extrabold text-amber-100 transition hover:border-amber-300/70 hover:bg-amber-500/28"
              >
                <Maximize2 className="h-3.5 w-3.5 text-amber-300" />
                <span className="hidden md:inline">Layar Penuh</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Tutup Sekolah"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-amber-300/30 bg-slate-900/90 text-amber-100 transition hover:border-rose-400/60 hover:bg-rose-950/75 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>
      )}

      {/* Main Spatial Center Stage */}
      <main
        className={`relative z-10 flex min-h-0 flex-1 items-center justify-center px-2 sm:px-6 ${
          isBookFullscreen && isBookTab ? 'py-2 sm:py-3' : 'py-1.5 sm:py-2'
        }`}
      >
        {isBookTab ? (
          <DesaStoryBookReader
            words={filteredWords}
            activeWordId={
              activeWord?.id ?? filteredWords[0]?.id ?? desaWords[0]?.id ?? 'v_0_hello'
            }
            characterId={characterId}
            bookSource={activeTab === 'sheets' ? 'desk' : 'shelf'}
            isFullscreen={isBookFullscreen}
            indexOpen={bookIndexOpen}
            onCloseIndex={() => setBookIndexOpen(false)}
            wordProgress={wordProgress}
            onSelectWord={(vocabId) => setSelectedWordId(vocabId)}
            onMarkRead={(vocabId) => recordOncePerMode('read', vocabId)}
          />
        ) : (
          <div
            ref={bodyScrollRef}
            tabIndex={0}
            className="max-h-full w-full max-w-5xl overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y rounded-2xl border border-amber-300/30 bg-slate-950/88 p-3 text-slate-100 shadow-[0_24px_64px_rgba(0,0,0,0.75)] backdrop-blur-md focus:outline-none sm:p-5 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-slate-950/55 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-amber-400/65 hover:[&::-webkit-scrollbar-thumb]:bg-amber-300/90"
          >
            {activeTab === 'typing' && activeWord ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/25 bg-slate-900/80 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                    {(filteredWords.length > 0 ? filteredWords : desaWords)
                      .slice(0, 12)
                      .map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => setSelectedWordId(w.id)}
                          className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                            activeWord.id === w.id
                              ? 'border-amber-300 bg-amber-500/25 text-amber-100'
                              : 'border-white/15 bg-slate-950/70 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {w.meaningId}
                        </button>
                      ))}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => stepActiveWord(-1)}
                      aria-label="Kata Sebelumnya"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-slate-800 text-slate-100 hover:bg-slate-700"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepActiveWord(1)}
                      aria-label="Kata Berikutnya"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-slate-800 text-slate-100 hover:bg-slate-700"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <TypingWorksheetSheet
                  vocab={activeWord}
                  explanation={activeExplanation}
                  imageUrl={activeWordImage}
                  isMastered={(wordProgress[activeWord.id]?.b ?? 0) >= 3}
                  onPass={(vocabId) => recordOncePerMode('typing', vocabId)}
                  onNextWord={() => stepActiveWord(1)}
                />
              </div>
            ) : activeTab === 'handwriting' && activeWord ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/25 bg-slate-900/80 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                    {(filteredWords.length > 0 ? filteredWords : desaWords)
                      .slice(0, 12)
                      .map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => setSelectedWordId(w.id)}
                          className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                            activeWord.id === w.id
                              ? 'border-amber-300 bg-amber-500/25 text-amber-100'
                              : 'border-white/15 bg-slate-950/70 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {w.word}
                        </button>
                      ))}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => stepActiveWord(-1)}
                      aria-label="Kata Sebelumnya"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-slate-800 text-slate-100 hover:bg-slate-700"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepActiveWord(1)}
                      aria-label="Kata Berikutnya"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-slate-800 text-slate-100 hover:bg-slate-700"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <HandwritingNotebookSheet
                  vocab={activeWord}
                  explanation={activeExplanation}
                  isMastered={(wordProgress[activeWord.id]?.b ?? 0) >= 3}
                  onPass={(vocabId) => recordOncePerMode('handwriting', vocabId)}
                  onNextWord={() => stepActiveWord(1)}
                />
              </div>
            ) : practiceFinished ? (
              <div className="mx-auto max-w-xl space-y-3 rounded-2xl border border-emerald-300/45 bg-slate-900/90 p-5 text-center">
                <Trophy className="mx-auto h-12 w-12 text-amber-300" />
                <h3 className="text-lg font-black text-amber-100">
                  Sesi Belajar Sekolah Desa Selesai!
                </h3>
                <p className="text-xs text-slate-200 sm:text-sm">
                  Kamu menjawab benar{' '}
                  <span className="font-black text-emerald-300">{deckCorrect}</span> dari{' '}
                  <span className="font-black text-amber-200">{deck.length}</span> tantangan. Terus
                  ulangi {desaWords.length} kosakata Desa Sapaan agar penguasaanmu makin mantap!
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  <RpgPillButton
                    variant="gold"
                    size="sm"
                    onClick={() => buildPracticeDeck(selectedCatId, onlyUnmastered)}
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Latihan Sesi Baru</span>
                  </RpgPillButton>
                  <RpgPillButton
                    variant="cream"
                    size="sm"
                    onClick={() => handleSwitchTab(bookSourceMemory)}
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>Kembali ke Buku</span>
                  </RpgPillButton>
                </div>
              </div>
            ) : currentChallenge ? (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="space-y-2.5 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-slate-900/80 px-3 py-2 text-xs">
                    <span className="font-black text-amber-200">
                      Soal {deckIdx + 1}/{deck.length} ·{' '}
                      {CHALLENGE_MODE_LABEL[currentChallenge.type]}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-nums font-black text-emerald-300">
                        Benar: {deckCorrect}
                      </span>
                      <button
                        type="button"
                        onClick={() => buildPracticeDeck(selectedCatId, onlyUnmastered)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Acak Baru</span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-amber-300/30 bg-slate-900/90 p-3.5 sm:p-4">
                    <DuolingoChallengeView
                      key={`${deckIdx}_${currentChallenge.vocabId}_${currentChallenge.type}`}
                      challenge={currentChallenge}
                      onResolved={(outcome) => {
                        const matchedIds =
                          outcome.matchedVocabIds && outcome.matchedVocabIds.length > 0
                            ? outcome.matchedVocabIds
                            : null;
                        if (matchedIds) {
                          const mistakeSet = new Set(outcome.mistakeVocabIds ?? []);
                          matchedIds.forEach((vId, idx) => {
                            const isLast = idx === matchedIds.length - 1;
                            onRecordWord(
                              vId,
                              outcome.correct && !mistakeSet.has(vId),
                              false,
                              !isLast,
                            );
                          });
                        } else {
                          onRecordWord(outcome.vocabId, outcome.correct, false, false);
                        }
                        if (outcome.correct) setDeckCorrect((c) => c + 1);
                        setSelectedReviewVocabId(
                          matchedIds ? matchedIds[0] : outcome.vocabId,
                        );
                        setAnsweredChallenge({
                          vocabId: outcome.vocabId,
                          correct: outcome.correct,
                          matchedVocabIds: matchedIds ?? undefined,
                          mistakeVocabIds: outcome.mistakeVocabIds,
                        });
                      }}
                    />

                    {answeredChallenge && (
                      <div className="mt-3 flex justify-end border-t border-white/10 pt-3">
                        <RpgPillButton
                          variant="green"
                          size="sm"
                          onClick={() => {
                            soundEngine.stopSpeech();
                            if (deckIdx + 1 < deck.length) {
                              setDeckIdx((i) => i + 1);
                              setAnsweredChallenge(null);
                              setSelectedReviewVocabId(null);
                            } else {
                              setPracticeFinished(true);
                            }
                          }}
                        >
                          <span>
                            {deckIdx + 1 < deck.length ? 'Soal Berikutnya →' : 'Lihat Hasil Belajar'}
                          </span>
                        </RpgPillButton>
                      </div>
                    )}
                  </div>
                  {practiceFallbackReview && (
                    <div className="rounded-xl border border-emerald-300/30 bg-emerald-950/35 px-3 py-1.5 text-[11px] font-bold text-emerald-200">
                      Semua kosakata pada topik ini sudah dikuasai! Sesi ini memutar ulang materi
                      pemantapan.
                    </div>
                  )}
                </div>

                {/* Live Teacher Explanation alongside Challenge */}
                <div className="space-y-2.5 lg:col-span-5">
                  <div className="rounded-2xl border border-emerald-300/40 bg-emerald-950/35 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-black text-emerald-200">
                        <GraduationCap className="h-4 w-4" />
                        <span>Papan Penjelasan Ibu Guru</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowTeacherHint((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/35 bg-slate-950/50 px-2 py-0.5 text-[10px] font-bold text-emerald-100"
                      >
                        <HelpCircle className="h-3 w-3" />
                        <span>{showTeacherHint ? 'Sembunyikan' : 'Tampilkan'}</span>
                      </button>
                    </div>

                    {showTeacherHint && (
                      <div className="mt-2.5 space-y-2.5 text-xs">
                        <div className="rounded-xl border border-white/10 bg-slate-950/65 p-2.5">
                          <div className="font-black text-amber-200">
                            Topik: {currentChallengeTopic.titleId} ({currentChallengeTopic.subtitleEn})
                          </div>
                          <p className="mt-1 leading-relaxed text-slate-200">
                            {currentChallengeTopic.summaryId}
                          </p>
                          <p className="mt-1 text-[11px] font-bold text-emerald-200">
                            Aturan Guru: {currentChallengeTopic.grammarRuleId}
                          </p>
                        </div>

                        {answeredChallenge && currentChallengeExp && currentChallengeWord ? (
                          <div className="space-y-2 rounded-xl border border-amber-300/40 bg-slate-950/80 p-3">
                            {currentChallenge.type === 'match_pairs' && (
                              <div className="space-y-1.5 border-b border-white/10 pb-2">
                                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                                  Pilih Pasangan Kata (5/5) untuk Penjelasan & Audio:
                                </div>
                                <div className="flex flex-wrap gap-1">
                                  {currentChallenge.pairs.map((pair) => {
                                    const isActivePair = activeReviewVocabId === pair.vocabId;
                                    const hadMistake =
                                      answeredChallenge.mistakeVocabIds?.includes(pair.vocabId);
                                    return (
                                      <button
                                        key={pair.vocabId}
                                        type="button"
                                        onClick={() => {
                                          setSelectedReviewVocabId(pair.vocabId);
                                          soundEngine.speakEnglish(pair.audioWord);
                                        }}
                                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-black transition ${
                                          isActivePair
                                            ? 'border-amber-300 bg-amber-500/25 text-amber-100'
                                            : hadMistake
                                            ? 'border-rose-400/40 bg-rose-950/50 text-rose-200 hover:bg-rose-900/50'
                                            : 'border-emerald-300/35 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/50'
                                        }`}
                                      >
                                        {pair.audioWord}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 font-black text-amber-200">
                                <CheckCircle2
                                  className={`h-4 w-4 ${
                                    answeredChallenge.correct ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                />
                                <span>
                                  Pembahasan: {currentChallengeWord.word} (
                                  {currentChallengeWord.meaningId})
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => soundEngine.speakEnglish(currentChallengeWord.word)}
                                className="rounded-lg border border-white/20 bg-slate-800 p-1 text-amber-200 hover:bg-slate-700"
                                title="Dengar pengucapan"
                              >
                                <Volume2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <p className="font-mono text-[11px] text-sky-200">
                              {currentChallengeExp.wordTypeId} · {currentChallengeWord.phonetic}
                            </p>
                            <p className="leading-relaxed text-emerald-50">
                              {currentChallengeExp.explanationId}
                            </p>
                            <p className="rounded-lg bg-amber-950/50 p-2 text-[11px] text-amber-100">
                              <span className="font-black">Tips Guru:</span>{' '}
                              {currentChallengeExp.usageTipId}
                            </p>
                            <div className="text-[11px] text-slate-300">
                              <span className="font-bold text-white">Contoh:</span> &ldquo;
                              {currentChallengeExp.exampleEn}&rdquo; (
                              {currentChallengeExp.exampleId})
                            </div>
                          </div>
                        ) : (
                          currentChallengeExp && (
                            <div className="rounded-xl border border-sky-300/25 bg-sky-950/35 p-2.5 text-sky-100">
                              <div className="font-black text-sky-200">
                                Petunjuk Guru Sebelum Menjawab
                              </div>
                              <p className="mt-1 leading-relaxed">
                                {currentChallengeExp.usageTipId}
                              </p>
                              <p className="mt-1 text-[10px] text-sky-200/80">
                                Penjelasan lengkap kata & contoh kalimat otomatis muncul setelah
                                kamu menjawab soal ini.
                              </p>
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </main>

      {/* Bottom Floating Mode Dock (Hidden in Book Fullscreen Mode) */}
      {!(isBookFullscreen && isBookTab) && (
        <footer className="relative z-30 flex shrink-0 justify-center px-3 pb-2.5 sm:px-6 sm:pb-3.5">
          <nav
            aria-label="Mode Belajar Sekolah Desa"
            className="flex flex-wrap items-center justify-center gap-1 rounded-2xl border border-amber-300/35 bg-slate-950/88 p-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.62)] backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => handleSwitchTab(bookSourceMemory)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition sm:px-4 ${
                isBookTab
                  ? 'border border-[#ffe7a8]/70 bg-gradient-to-b from-[#f3d48f] to-[#caa052] text-[#2b1704] shadow-[0_4px_14px_rgba(234,179,8,0.3)]'
                  : 'text-amber-100/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <img
                src={
                  bookSourceMemory === 'study'
                    ? './assets/ui/btn_school_shelf.png'
                    : './assets/ui/btn_school_book.png'
                }
                alt=""
                aria-hidden="true"
                className="h-5 w-5 shrink-0 object-contain drop-shadow"
                draggable={false}
              />
              <span>Buku</span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchTab('typing')}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition sm:px-4 ${
                activeTab === 'typing'
                  ? 'border border-[#ffe7a8]/70 bg-gradient-to-b from-[#f3d48f] to-[#caa052] text-[#2b1704] shadow-[0_4px_14px_rgba(234,179,8,0.3)]'
                  : 'text-amber-100/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <img
                src="./assets/ui/btn_school_type.png"
                alt=""
                aria-hidden="true"
                className="h-5 w-5 shrink-0 object-contain drop-shadow"
                draggable={false}
              />
              <span>Lembar Ketik</span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchTab('handwriting')}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition sm:px-4 ${
                activeTab === 'handwriting'
                  ? 'border border-[#ffe7a8]/70 bg-gradient-to-b from-[#f3d48f] to-[#caa052] text-[#2b1704] shadow-[0_4px_14px_rgba(234,179,8,0.3)]'
                  : 'text-amber-100/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <img
                src="./assets/ui/btn_school_write.png"
                alt=""
                aria-hidden="true"
                className="h-5 w-5 shrink-0 object-contain drop-shadow"
                draggable={false}
              />
              <span>Tulis Tangan</span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchTab('practice')}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition sm:px-4 ${
                activeTab === 'practice'
                  ? 'border border-[#ffe7a8]/70 bg-gradient-to-b from-[#f3d48f] to-[#caa052] text-[#2b1704] shadow-[0_4px_14px_rgba(234,179,8,0.3)]'
                  : 'text-amber-100/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <img
                src="./assets/ui/btn_school_quiz.png"
                alt=""
                aria-hidden="true"
                className="h-5 w-5 shrink-0 object-contain drop-shadow"
                draggable={false}
              />
              <span>Ujian 6 Mode</span>
            </button>
          </nav>
        </footer>
      )}
    </div>
  );
};
