import { CharacterPreset, CharacterPresetId, SpawnPointDef } from '../types/game';

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: 'hoot_emerald',
    name: 'Hoot',
    roleTitle: 'Petualang Blok Kata',
    ageLabel: 'Youth',
    ageYears: 14,
    gender: 'male',
    tagline: 'Jaket biru petualang, kombo pedang 360° & tendangan kilat',
    perkText: 'Jurus tebasan pedang beruntun, tendangan lincah & penglihatan malam.',
    hpStat: 120,
    atkStat: 15,
    nrgStat: 180,
    badgeColor: '#1d8cf0',
    colors: {
      tunicHex: 0x1d8cf0,
      pantsHex: 0x7d8490,
      hatHex: 0x4b240f,
      skinHex: 0xf7cba8,
      packHex: 0xcc8422,
      featherHex: 0xaab82c,
    },
  },
  {
    id: 'aria_sky',
    name: 'Nayla',
    roleTitle: 'Penerjemah Agung',
    ageLabel: 'Youth',
    ageYears: 15,
    gender: 'female',
    tagline: 'Hijab hijau rimba, tunik petualang, tas selempang & pedang pendek baja',
    perkText: 'Mengurai rune kuno, jurus tebasan pedang lengkung lincah & menerjemahkan bahasa.',
    hpStat: 130,
    atkStat: 20,
    nrgStat: 160,
    badgeColor: '#245949',
    colors: {
      tunicHex: 0x5d8d2d,
      pantsHex: 0x4c7623,
      hatHex: 0x245949,
      skinHex: 0xf7cba8,
      packHex: 0x7a441e,
      featherHex: 0x34d399,
    },
  },
  {
    id: 'karsa_crimson',
    name: 'Karsa',
    roleTitle: 'Petualang Tangguh',
    ageLabel: 'Young Adult',
    ageYears: 19,
    gender: 'male',
    tagline: 'Zirah baja biru-kuning, rambut runcing & kapak tempur baja',
    perkText: 'Pertahanan zirah tinggi, hantaman brawler & tebasan kapak baja berat.',
    hpStat: 200,
    atkStat: 45,
    nrgStat: 120,
    badgeColor: '#4b83ba',
    colors: {
      tunicHex: 0x8db6de,
      pantsHex: 0x262e38,
      hatHex: 0x66381b,
      skinHex: 0xf7cba8,
      packHex: 0xf2be22,
      featherHex: 0xf59e0b,
    },
  },
  {
    id: 'raka_gold',
    name: 'Raka',
    roleTitle: 'Cendekiawan Petualang',
    ageLabel: 'Youth',
    ageYears: 15,
    gender: 'male',
    tagline: 'Topi runcing biru-emas, kacamata, jubah panjang, kitab & tombak baja',
    perkText: 'Ahli strategi petualang, navigasi peta kuno & jurus tombak tongkat kayu.',
    hpStat: 110,
    atkStat: 25,
    nrgStat: 150,
    badgeColor: '#1b336b',
    colors: {
      tunicHex: 0x1b336b,
      pantsHex: 0x3e324a,
      hatHex: 0x1b336b,
      skinHex: 0xf7cba8,
      packHex: 0x7a441e,
      featherHex: 0xf2be22,
    },
  },
  {
    id: 'luna_violet',
    name: 'Luna',
    roleTitle: 'Penjaga Alam',
    ageLabel: 'Youth',
    ageYears: 14,
    gender: 'female',
    tagline: 'Rambut pink, kacamata dahi, jaket petualang, senter & busur kayu',
    perkText: 'Penjejak rimba lincah, penglihatan gua dengan senter & tembakan busur panah presisi.',
    hpStat: 150,
    atkStat: 30,
    nrgStat: 170,
    badgeColor: '#e0488e',
    colors: {
      tunicHex: 0xe0488e,
      pantsHex: 0x314a3f,
      hatHex: 0xe0488e,
      skinHex: 0xf7cba8,
      packHex: 0xf2be22,
      featherHex: 0x7dd3fc,
    },
  },
  {
    id: 'nusa_teal',
    name: 'Bima',
    roleTitle: 'Penjelajah Rimba',
    ageLabel: 'Youth',
    ageYears: 16,
    gender: 'male',
    tagline: 'Topi merah, rompi hijau, celana jeans, ransel & pedang lengkung baja',
    perkText: 'Ketangkasan penjelajah rimba, kombo tebasan pedang lengkung & daya jelajah jauh.',
    hpStat: 160,
    atkStat: 35,
    nrgStat: 140,
    badgeColor: '#3e8e2e',
    colors: {
      tunicHex: 0x44962b,
      pantsHex: 0x3b6fa8,
      hatHex: 0xd62828,
      skinHex: 0xf7cba8,
      packHex: 0x874e24,
      featherHex: 0xf1f5f9,
    },
  },
];

export const DEFAULT_CHARACTER_ID: CharacterPresetId = 'hoot_emerald';

export function getCharacterPreset(id?: string | null): CharacterPreset {
  const found = CHARACTER_PRESETS.find((c) => c.id === id);
  return found ?? CHARACTER_PRESETS[0];
}

const CHAR_STORAGE_KEY = 'diglosa_character_id';
const NAME_STORAGE_KEY = 'diglosa_player_name';
const ACCOUNT_CHAR_PREFIX = 'diglosa_account_char_';
const ACCOUNT_NAME_PREFIX = 'diglosa_account_name_';

function isValidPresetId(raw: string | null | undefined): raw is CharacterPresetId {
  return Boolean(raw && CHARACTER_PRESETS.some((c) => c.id === raw));
}

export function sanitizeCharacterName(raw: string | null | undefined): string {
  return (raw || '').trim().replace(/\s+/g, ' ').slice(0, 24);
}

export function loadSavedCharacterId(): CharacterPresetId {
  try {
    const raw = localStorage.getItem(CHAR_STORAGE_KEY);
    if (isValidPresetId(raw)) {
      return raw;
    }
  } catch {
    // ignore
  }
  return DEFAULT_CHARACTER_ID;
}

export function saveCharacterId(id: CharacterPresetId): void {
  try {
    localStorage.setItem(CHAR_STORAGE_KEY, id);
  } catch {
    // ignore
  }
}

export function loadAccountCharacterId(uid?: string | null): CharacterPresetId {
  try {
    if (uid) {
      const accountRaw = localStorage.getItem(`${ACCOUNT_CHAR_PREFIX}${uid}`);
      if (isValidPresetId(accountRaw)) {
        return accountRaw;
      }
    }
  } catch {
    // ignore
  }
  return loadSavedCharacterId();
}

export function saveAccountCharacterId(id: CharacterPresetId, uid?: string | null): void {
  saveCharacterId(id);
  if (!uid) return;
  try {
    localStorage.setItem(`${ACCOUNT_CHAR_PREFIX}${uid}`, id);
  } catch {
    // ignore
  }
}

export function loadSavedPlayerName(fallback = 'Petualang'): string {
  try {
    const raw = sanitizeCharacterName(localStorage.getItem(NAME_STORAGE_KEY));
    if (raw.length >= 2) return raw;
  } catch {
    // ignore
  }
  return sanitizeCharacterName(fallback) || 'Petualang';
}

export function savePlayerName(name: string): void {
  try {
    const clean = sanitizeCharacterName(name);
    if (clean.length >= 2) localStorage.setItem(NAME_STORAGE_KEY, clean);
  } catch {
    // ignore
  }
}

export function loadAccountPlayerName(uid?: string | null, fallback = 'Petualang'): string {
  const safeFallback = sanitizeCharacterName(fallback) || 'Petualang';
  try {
    if (uid) {
      const accountRaw = sanitizeCharacterName(localStorage.getItem(`${ACCOUNT_NAME_PREFIX}${uid}`));
      if (accountRaw.length >= 2) {
        return accountRaw;
      }
      const legacyRaw = sanitizeCharacterName(localStorage.getItem(NAME_STORAGE_KEY));
      if (legacyRaw.length >= 2 && legacyRaw !== 'Petualang' && legacyRaw !== 'Builder') {
        localStorage.setItem(`${ACCOUNT_NAME_PREFIX}${uid}`, legacyRaw);
        return legacyRaw;
      }
      return safeFallback;
    }
  } catch {
    // ignore
  }
  return loadSavedPlayerName(safeFallback);
}

export function saveAccountPlayerName(name: string, uid?: string | null): string {
  const clean = sanitizeCharacterName(name);
  if (clean.length < 2) return clean;
  savePlayerName(clean);
  if (uid) {
    try {
      localStorage.setItem(`${ACCOUNT_NAME_PREFIX}${uid}`, clean);
    } catch {
      // ignore
    }
  }
  return clean;
}

/**
 * 8 pre-verified open, flat, obstacle-free spawn anchors across Desa Sapaan.
 * Also post-validated inside RpgWorldEngine against buildings, trees, and water.
 */
export const RANDOM_SPAWN_POINTS: SpawnPointDef[] = [
  { id: 'alun_timur', label: 'Alun-Alun Timur', x: -1.5, z: 124.5, yaw: Math.PI * 0.9 },
  { id: 'pelataran_selatan', label: 'Pelataran Selatan', x: -7.5, z: 133.5, yaw: Math.PI * 0.95 },
  { id: 'padang_utara', label: 'Padang Utara Desa', x: -10.5, z: 103.5, yaw: 0.12 },
  { id: 'taman_timur', label: 'Taman Timur Desa', x: 11.5, z: 125.0, yaw: -Math.PI * 0.55 },
  { id: 'jalan_barat', label: 'Jalan Barat Desa', x: -11.5, z: 132.0, yaw: Math.PI * 0.75 },
  { id: 'pesisir_selatan', label: 'Pesisir Selatan Desa', x: -12.5, z: 141.5, yaw: Math.PI },
  { id: 'padang_bunga', label: 'Padang Bunga Timur', x: 14.0, z: 114.5, yaw: -Math.PI * 0.65 },
  { id: 'gerbang_utara', label: 'Gerbang Jembatan Desa', x: -10.0, z: 91.5, yaw: 0.25 },
];

/**
 * Titik spawn seragam di Alun-Alun Desa Sapaan untuk seluruh 2-6 pemain dalam satu room.
 * Setiap pemain berjarak ~2.6 meter melingkar agar langsung bertemu tanpa bertumpuk.
 */
export function getMultiplayerGroupSpawnPoint(spawnIndex: number): SpawnPointDef {
  const idx = Math.abs(Math.floor(Number.isFinite(spawnIndex) ? spawnIndex : 0)) % 6;
  const centerX = -6;
  const centerZ = 126;
  const radius = 2.6;
  const angle = idx * ((Math.PI * 2) / 6);
  const x = Math.round((centerX + Math.cos(angle) * radius) * 100) / 100;
  const z = Math.round((centerZ + Math.sin(angle) * radius) * 100) / 100;
  const yaw = Math.atan2(centerX - x, centerZ - z);
  return {
    id: `group_alun_${idx + 1}`,
    label: `Alun-Alun Desa (Formasi #${idx + 1})`,
    x,
    z,
    yaw,
  };
}
