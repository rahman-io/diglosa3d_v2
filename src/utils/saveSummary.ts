import { auth } from '../firebase';
import { getLevelInfo, SAVE_KEY, ZONE_INFO } from '../data/diglosaCatalog';
import {
  CharacterPresetId,
  DifficultyMode,
  GameSettings,
  WordProgress,
  WorldLocationMode,
  ZoneId,
} from '../types/game';
import { SaveIntegrityInput, verifySavePayloadIntegrity } from './saveIntegrity';

export interface SavedGameSummary {
  level: number;
  score: number;
  diamonds: number;
  crowns: number;
  wordsMastered: number;
  monstersDefeated: number;
  difficulty: DifficultyMode;
  worldMode: WorldLocationMode;
  zoneName: string;
  characterId?: CharacterPresetId;
}

interface SavedSummaryRaw extends SaveIntegrityInput {
  xp?: number;
  diamonds?: number;
  score?: number;
  monstersDefeated?: number;
  wordProgress?: Record<string, WordProgress>;
  ribbons?: ZoneId[];
  settings?: Partial<GameSettings>;
  lastWorldMode?: WorldLocationMode;
  lastDungeonZoneId?: ZoneId;
  characterId?: CharacterPresetId;
}

export function readSavedGameSummary(currentAccountUid?: string | null): SavedGameSummary | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as SavedSummaryRaw;
    if (!data || typeof data !== 'object') return null;
    const resolvedUid = currentAccountUid !== undefined ? currentAccountUid : auth.currentUser?.uid;
    const integrity = verifySavePayloadIntegrity(data, resolvedUid);
    if (integrity.tampered || integrity.accountMismatch) {
      return null;
    }
    const xp = typeof data.xp === 'number' && Number.isFinite(data.xp) ? Math.max(0, data.xp) : 0;
    const levelInfo = getLevelInfo(xp);
    const wordProgress = data.wordProgress || {};
    let wordsMastered = 0;
    for (const wp of Object.values(wordProgress)) {
      if (wp && typeof wp.b === 'number' && wp.b >= 3) wordsMastered++;
    }
    const rawWorldMode: WorldLocationMode = data.lastWorldMode || 'overworld';
    const rawZoneId = data.lastDungeonZoneId;
    const worldMode: WorldLocationMode =
      !integrity.verifiedUnlock &&
      (rawWorldMode === 'ocean' ||
        rawWorldMode === 'academy' ||
        (rawWorldMode === 'dungeon' && rawZoneId !== 'desa_sapaan'))
        ? 'overworld'
        : rawWorldMode;
    const zoneId = worldMode === 'dungeon' ? rawZoneId : undefined;
    const zoneName =
      worldMode === 'dungeon' && zoneId && ZONE_INFO[zoneId]
        ? `Gua ${ZONE_INFO[zoneId].name}`
        : worldMode === 'school'
          ? 'Sekolah Desa Sapaan'
          : worldMode === 'ocean'
            ? 'Dunia Bawah Laut'
            : worldMode === 'academy'
              ? 'Istana IELTS'
              : 'Nusantara Kata';
    const rawRibbons = Array.isArray(data.ribbons) ? data.ribbons : [];
    const crowns = integrity.verifiedUnlock
      ? rawRibbons.length
      : rawRibbons.filter((z) => z === 'desa_sapaan').length;
    return {
      level: levelInfo.level,
      score: typeof data.score === 'number' && Number.isFinite(data.score) ? Math.max(0, data.score) : 0,
      diamonds:
        typeof data.diamonds === 'number' && Number.isFinite(data.diamonds)
          ? Math.max(0, data.diamonds)
          : 0,
      crowns,
      wordsMastered,
      monstersDefeated:
        typeof data.monstersDefeated === 'number' && Number.isFinite(data.monstersDefeated)
          ? Math.max(0, data.monstersDefeated)
          : 0,
      difficulty: data.settings?.difficulty || 'petualang',
      worldMode,
      zoneName,
      characterId: data.characterId,
    };
  } catch {
    return null;
  }
}
