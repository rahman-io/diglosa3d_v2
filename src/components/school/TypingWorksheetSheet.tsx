import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Keyboard,
  Lightbulb,
  RotateCcw,
  Volume2,
  XCircle,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { DesaWordExplanation } from '../../data/desaSchoolExplanations';
import { VocabEntry } from '../../types/game';

interface TypingWorksheetSheetProps {
  vocab: VocabEntry;
  explanation: DesaWordExplanation | null;
  imageUrl?: string;
  isMastered: boolean;
  onPass: (vocabId: string) => void;
  onNextWord: () => void;
}

function normalizeTypedEnglish(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ');
}

export const TypingWorksheetSheet: React.FC<TypingWorksheetSheetProps> = ({
  vocab,
  explanation,
  imageUrl,
  isMastered,
  onPass,
  onNextWord,
}) => {
  const [typed, setTyped] = useState('');
  const [revealedCount, setRevealedCount] = useState(0);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [showAnswerPeek, setShowAnswerPeek] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTyped('');
    setRevealedCount(0);
    setStatus('idle');
    setShowAnswerPeek(false);
    const id = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(id);
  }, [vocab.id]);

  const targetNorm = normalizeTypedEnglish(vocab.word);
  const typedNorm = normalizeTypedEnglish(typed);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedNorm) return;
    if (typedNorm === targetNorm) {
      setStatus('correct');
      soundEngine.playWin();
      soundEngine.speakEnglish(vocab.word);
      onPass(vocab.id);
    } else {
      setStatus('wrong');
      soundEngine.playNo();
    }
  };

  const handleRevealLetter = () => {
    const nextCount = Math.min(vocab.word.length, revealedCount + 1);
    setRevealedCount(nextCount);
    setTyped(vocab.word.slice(0, nextCount));
    setStatus('idle');
    inputRef.current?.focus();
  };

  return (
    <div className="rounded-2xl border-2 border-[#b4834c] bg-[#fefcf3] p-4 text-slate-900 shadow-[0_12px_30px_rgba(0,0,0,0.35)] sm:p-5">
      {/* Worksheet Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200 pb-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-900">
            Lembar Ketik Kosakata · Sekolah Desa Sapaan
          </div>
          <h3 className="mt-0.5 text-lg font-black text-slate-900">
            Ketik Bahasa Inggris dari: &ldquo;{vocab.meaningId}&rdquo;
          </h3>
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
            <span>Dengar Pelafalan</span>
          </button>
        </div>
      </div>

      {/* Visual Prompt & Letter Slots */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
        <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/75 p-3 md:col-span-5">
          {imageUrl && (
            <img
              src={imageUrl}
              alt={vocab.meaningId}
              className="h-16 w-16 shrink-0 rounded-lg border border-amber-300 bg-white object-contain p-1"
            />
          )}
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-500">Arti Bahasa Indonesia</div>
            <div className="text-base font-black text-emerald-900">{vocab.meaningId}</div>
            <div className="mt-1 font-mono text-xs font-semibold text-slate-700">
              Pelafalan: {vocab.phonetic}
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-center rounded-xl border border-sky-200 bg-sky-50/50 p-3 md:col-span-7">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
            Petunjuk Jumlah Huruf ({vocab.word.length} karakter)
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {vocab.word.split('').map((ch, idx) => {
              if (ch === ' ') {
                return <span key={idx} className="w-3" />;
              }
              const typedCh = typed[idx] ?? '';
              const matches =
                typedCh !== '' && typedCh.toLowerCase() === ch.toLowerCase();
              const wrongChar = typedCh !== '' && !matches;
              const shownChar =
                status === 'correct' || showAnswerPeek
                  ? ch
                  : typedCh || (idx < revealedCount ? ch : '');
              return (
                <span
                  key={idx}
                  className={`flex h-9 w-8 items-center justify-center rounded-lg border-b-2 font-mono text-base font-black ${
                    matches || status === 'correct'
                      ? 'border-emerald-600 bg-emerald-100 text-emerald-900'
                      : wrongChar
                      ? 'border-rose-600 bg-rose-100 text-rose-900'
                      : 'border-slate-400 bg-white text-slate-800'
                  }`}
                >
                  {shownChar || '_'}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Ruled Typing Form */}
      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div className="relative rounded-xl border-2 border-slate-300 bg-white px-4 py-3 focus-within:border-emerald-700">
          <label
            htmlFor="desa-typing-input"
            className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500"
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>Ketik jawaban di atas garis kerja</span>
          </label>
          <input
            ref={inputRef}
            id="desa-typing-input"
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              if (status !== 'idle') setStatus('idle');
            }}
            placeholder={`Ketik "${vocab.word.replace(/[a-zA-Z]/g, '•')}" di sini...`}
            className="mt-1.5 w-full border-b-2 border-sky-300 bg-transparent pb-1 font-mono text-xl font-black tracking-wide text-slate-900 outline-none placeholder:text-slate-300 focus:border-emerald-700"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRevealLetter}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-100 px-3 py-1.5 text-xs font-extrabold text-amber-950 hover:bg-amber-200"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>Buka 1 Huruf</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAnswerPeek((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{showAnswerPeek ? 'Tutup Contekan' : 'Intip Ejaan'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-black text-white shadow transition hover:bg-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Periksa Ketikan</span>
            </button>
            <button
              type="button"
              onClick={onNextWord}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-amber-100 px-3.5 py-2 text-xs font-black text-amber-950 transition hover:bg-amber-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Lembar Berikutnya →</span>
            </button>
          </div>
        </div>
      </form>

      {/* Teacher Grading Result */}
      {status === 'wrong' && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-950">
          <XCircle className="h-4 w-4 shrink-0 text-rose-700" />
          <span>
            Ejaan masih kurang tepat. Periksa huruf yang berwarna merah atau dengarkan lagi pelafalannya!
          </span>
        </div>
      )}

      {status === 'correct' && (
        <div className="mt-3 space-y-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-950">
          <div className="flex items-center gap-1.5 text-sm font-black text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            <span>Ejaan Tepat! &ldquo;{vocab.word}&rdquo; = {vocab.meaningId}</span>
          </div>
          {explanation && (
            <>
              <p className="leading-relaxed">{explanation.explanationId}</p>
              <p className="font-semibold text-emerald-900">
                Contoh: &ldquo;{explanation.exampleEn}&rdquo; ({explanation.exampleId})
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
};
