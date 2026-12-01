import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, RotateCw } from 'lucide-react';
import promoVillageImg from '../assets/images/diglosa_loading_splash_1795294009280.jpg';
import promoCaveImg from '../assets/images/promo_voxel_cave_1796082540931.jpg';
import promoSchoolImg from '../assets/images/promo_voxel_school_1796082541216.jpg';
import promoSkyOceanImg from '../assets/images/promo_voxel_sky_ocean_1796082541575.jpg';
import promoBossSquadImg from '../assets/images/promo_voxel_boss_squad_1796082541503.jpg';
import { RpgPillButton } from './RpgUiKit';

interface LandscapeOnboardingGateProps {
  onGetStarted: () => Promise<void> | void;
}

interface CarouselSlide {
  id: string;
  kicker: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  iconUrl: string;
  fallbackGradient: string;
}

const CAROUSEL_SLIDES: CarouselSlide[] = [
  {
    id: 'world-combat',
    kicker: 'Dunia Terbuka 3D · A1 – IELTS',
    title: 'Taklukkan Monster, Kuasai Bahasa',
    description:
      'Jelajahi desa, hutan satwa, dan 6 pulau penuh misi sambil menaklukkan monster dengan Ketapel Kristal.',
    image: promoVillageImg,
    imageAlt: 'Pahlawan voxel Diglosa menembakkan Ketapel Kristal ke arah monster di depan gerbang desa',
    iconUrl: './assets/ui/icon_slingshot.png',
    fallbackGradient: 'from-emerald-950 via-slate-900 to-amber-950',
  },
  {
    id: 'voxel-cave',
    kicker: 'Gua Kristal · Teka-Teki 5 Pintu',
    title: 'Gali Gua Voxel & Pecahkan Segel',
    description:
      'Gunakan beliung dan obor di bawah tanah, lalu jawab kuis kosakata untuk membuka gerbang Bos Wilayah.',
    image: promoCaveImg,
    imageAlt: 'Petualang voxel dengan obor dan beliung emas di depan pintu segel kristal gua',
    iconUrl: './assets/ui/icon_pickaxe.png',
    fallbackGradient: 'from-cyan-950 via-slate-900 to-teal-950',
  },
  {
    id: 'desa-school',
    kicker: 'Sekolah Desa · Kamus & Latihan',
    title: 'Buku Mantra, Ketik & Tulis Tangan',
    description:
      'Kuasai kosakata lewat buku interaktif, latihan ejaan, tulisan tangan, hingga 6 mode ujian bersama mentor.',
    image: promoSchoolImg,
    imageAlt: 'Interior sekolah desa kayu hangat dengan buku mantra bercahaya dan burung hantu mentor',
    iconUrl: './assets/ui/icon_kamus.png',
    fallbackGradient: 'from-amber-950 via-stone-900 to-emerald-950',
  },
  {
    id: 'sky-ocean',
    kicker: 'Darat, Laut & Udara · Kepulauan 3D',
    title: 'Terbang Menuju Istana IELTS',
    description:
      'Kendarai mobil desa, selami terumbu karang, dan terbangkan pesawat tempur melintasi kepulauan terapung.',
    image: promoSkyOceanImg,
    imageAlt: 'Pesawat baling-baling voxel terbang melewati istana langit terapung di atas lautan biru',
    iconUrl: './assets/ui/icon_map.png',
    fallbackGradient: 'from-sky-950 via-slate-900 to-amber-950',
  },
  {
    id: 'boss-squad',
    kicker: 'Mabar Squad · Papan Peringkat',
    title: 'Duel Bos & Raih 6 Mahkota',
    description:
      'Bentuk skuad bersama teman secara online maupun lokal, kalahkan Raja IELTS, dan ukir skor tertinggi.',
    image: promoBossSquadImg,
    imageAlt: 'Tiga pahlawan voxel bertarung bersama melawan bos bayangan raksasa di arena langit',
    iconUrl: './assets/ui/icon_crown.png',
    fallbackGradient: 'from-indigo-950 via-slate-900 to-rose-950',
  },
];

const AUTO_ADVANCE_MS = 4800;

export const LandscapeOnboardingGate: React.FC<LandscapeOnboardingGateProps> = ({
  onGetStarted,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [starting, setStarting] = useState(false);
  const [rotateHintVisible, setRotateHintVisible] = useState(false);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  const totalSlides = CAROUSEL_SLIDES.length;
  const activeSlide = CAROUSEL_SLIDES[activeIndex];

  const goToSlide = useCallback(
    (nextIndex: number) => {
      setActiveIndex(((nextIndex % totalSlides) + totalSlides) % totalSlides);
    },
    [totalSlides],
  );

  const handleNext = useCallback(() => {
    setPaused(true);
    goToSlide(activeIndex + 1);
  }, [activeIndex, goToSlide]);

  const handlePrev = useCallback(() => {
    setPaused(true);
    goToSlide(activeIndex - 1);
  }, [activeIndex, goToSlide]);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [paused, totalSlides]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev]);

  useEffect(() => {
    return () => {
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
    };
  }, []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) handleNext();
      else handlePrev();
    }
  };

  const handleStartClick = async () => {
    if (starting) return;
    setStarting(true);
    try {
      await onGetStarted();
    } finally {
      setStarting(false);
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
      hintTimerRef.current = window.setTimeout(() => {
        if (window.innerHeight > window.innerWidth) {
          setRotateHintVisible(true);
        }
      }, 360);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-[#08101d] text-white select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Pengenalan Diglosa 3D dan Aktivasi Mode Landscape"
    >
      {/* Ambient backdrop synced with active slide */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {!imgErrors[activeSlide.id] && (
          <img
            src={activeSlide.image}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="h-full w-full scale-110 object-cover opacity-30 blur-2xl transition-opacity duration-500"
          />
        )}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(15,23,42,0.35),rgba(8,16,29,0.96)_72%)]" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#08101d]/75 via-transparent to-[#08101d]" />
      </div>

      {/* Top Subtle Orientation Bar */}
      <header className="relative z-10 flex w-full shrink-0 items-center justify-between px-4 pt-3 pb-1 sm:px-6 sm:pt-4">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200/90 sm:text-xs">
          <RotateCw className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>Mode Landscape</span>
        </div>
        <div className="font-mono-nums text-[11px] font-bold text-slate-300 sm:text-xs">
          {String(activeIndex + 1).padStart(2, '0')} / {String(totalSlides).padStart(2, '0')}
        </div>
      </header>

      {/* Center Showcase Stage + Centered Diglosa Logo + Carousel Narrative */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-4 py-1 sm:px-6">
        <div className="flex w-full max-w-[440px] flex-col items-center">
          {/* 5-Slide Swipeable Game Showcase Frame */}
          <div
            className="relative w-full overflow-hidden rounded-2xl border border-amber-300/45 bg-slate-950 shadow-[0_20px_50px_rgba(0,0,0,0.75)]"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <div
              className="flex transition-transform duration-300 ease-out"
              style={{ transform: `translate3d(-${activeIndex * 100}%, 0, 0)` }}
            >
              {CAROUSEL_SLIDES.map((slide) => (
                <div
                  key={slide.id}
                  className={`relative aspect-[16/10] max-h-[34dvh] w-full shrink-0 bg-gradient-to-br ${slide.fallbackGradient}`}
                >
                  {!imgErrors[slide.id] ? (
                    <img
                      src={slide.image}
                      alt={slide.imageAlt}
                      draggable={false}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImgErrors((prev) => ({ ...prev, [slide.id]: true }))
                      }
                      className="h-full w-full object-cover object-center"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
                      <img
                        src={slide.iconUrl}
                        alt=""
                        aria-hidden="true"
                        className="mb-2 h-12 w-12 object-contain"
                      />
                      <span className="text-sm font-bold text-amber-200">{slide.title}</span>
                    </div>
                  )}

                  {/* Measured Contrast Scrim */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08101d] via-[#08101d]/25 to-black/20" />

                  {/* Authentic Diglosa Game Emblem Anchor */}
                  <img
                    src={slide.iconUrl}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute left-3 top-3 h-8 w-8 select-none object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)] sm:h-9 sm:w-9"
                  />
                </div>
              ))}
            </div>

            {/* Prev / Next Touch Controls */}
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Slide sebelumnya"
              className="absolute left-1.5 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/55 text-amber-100 backdrop-blur-sm transition hover:bg-slate-950/80 active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Slide berikutnya"
              className="absolute right-1.5 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/55 text-amber-100 backdrop-blur-sm transition hover:bg-slate-950/80 active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          {/* Diglosa Centerpiece Crest Logo Overlapping the Middle Seam */}
          <div className="relative z-20 -mt-10 flex justify-center sm:-mt-12">
            <img
              src="./assets/ui/diglosa_logo.png"
              alt="Diglosa - Taklukkan Monster, Kuasai Bahasa!"
              draggable={false}
              className="pointer-events-none h-auto w-[195px] select-none object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.9)] sm:w-[235px]"
            />
          </div>

          {/* Slide Headline & Description */}
          <div className="mt-1 flex min-h-[82px] flex-col items-center justify-center px-2 text-center">
            <p className="text-[11px] font-bold tracking-wide text-amber-300 sm:text-xs">
              {activeSlide.kicker}
            </p>
            <h1 className="mt-0.5 text-balance text-lg font-extrabold leading-snug tracking-tight text-white sm:text-xl">
              {activeSlide.title}
            </h1>
            <p className="mt-1 max-w-[36ch] text-xs leading-relaxed text-slate-300 sm:text-[13px]">
              {activeSlide.description}
            </p>
          </div>

          {/* 5 Carousel Pagination Controls */}
          <div
            className="mt-1 flex items-center justify-center gap-0.5"
            role="tablist"
            aria-label="Pilih sorotan fitur game"
          >
            {CAROUSEL_SLIDES.map((slide, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Slide ${idx + 1}: ${slide.title}`}
                  onClick={() => {
                    setPaused(true);
                    goToSlide(idx);
                  }}
                  className="flex min-h-[44px] min-w-[28px] items-center justify-center px-1 focus-visible:outline-2 focus-visible:outline-amber-300"
                >
                  <span
                    className={`block h-2 rounded-full transition-all duration-200 ${
                      isActive
                        ? 'w-7 bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.55)]'
                        : 'w-2 bg-white/30 hover:bg-white/55'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </main>

      {/* Bottom Primary CTA Zone */}
      <footer className="relative z-10 flex w-full shrink-0 flex-col items-center gap-1.5 px-5 pb-5 pt-1 text-center sm:pb-6">
        <RpgPillButton
          variant="green"
          onClick={() => void handleStartClick()}
          disabled={starting}
          className="w-full max-w-[300px] min-h-[50px] text-base tracking-wide whitespace-nowrap"
        >
          <Play className="h-4 w-4 fill-current shrink-0" />
          <span>{starting ? 'Membuka Layar Penuh...' : 'Ayo Mulai'}</span>
        </RpgPillButton>

        <p
          className={`max-w-[38ch] text-[11px] font-medium leading-snug ${
            rotateHintVisible ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          {rotateHintVisible
            ? 'Putar posisi HP Anda menjadi mendatar (landscape) untuk langsung bermain.'
            : 'Ketuk Ayo Mulai atau putar HP ke posisi mendatar (landscape).'}
        </p>
      </footer>
    </div>
  );
};
