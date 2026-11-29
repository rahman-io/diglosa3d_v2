import type { SideModalTab } from '../components/RpgSideModals';
import type { VsSquadMember } from '../components/VsMatchIntroModal';
import { ZONE_INFO } from '../data/diglosaCatalog';
import type {
  CharacterPresetId,
  DifficultyMode,
  GamePhase,
  LearningModeType,
  LearningSessionContext,
  PlayModeType,
  WaveMissionState,
  ZoneId,
} from '../types/game';

export type LobbyWizardStep = 'character' | 'mode';

export interface LobbyDraftState {
  wizardStep: LobbyWizardStep;
  playMode: PlayModeType;
  difficulty: DifficultyMode;
  joinCode: string;
}

export type ActiveSessionStageKind =
  | 'title'
  | 'lobby'
  | 'playing_solo'
  | 'playing_mp'
  | 'quick_learn';

export interface ActiveSessionSnapshot {
  version: 1;
  stage: ActiveSessionStageKind;
  phase: GamePhase;
  characterId: CharacterPresetId;
  playerName: string;
  groupName: string;
  lobbyOpen: boolean;
  lobbyDraft: LobbyDraftState;
  mpRoomId: string | null;
  sideTab: SideModalTab;
  leaderboardOpen: boolean;
  vsIntroData: {
    squadName: string;
    isMultiplayer: boolean;
    members: VsSquadMember[];
    wave: WaveMissionState;
  } | null;
  activeLearning: LearningSessionContext | null;
  updatedAt: number;
}

const SESSION_STAGE_KEY = 'diglosa_active_session_v1';

const VALID_STAGES = new Set<ActiveSessionStageKind>([
  'title',
  'lobby',
  'playing_solo',
  'playing_mp',
  'quick_learn',
]);
const VALID_PHASES = new Set<GamePhase>([
  'title',
  'story',
  'playing',
  'battle',
  'learning',
  'dialogue',
  'academy',
  'paused',
  'gameover',
]);
const VALID_CHAR_IDS = new Set<CharacterPresetId>([
  'hoot_emerald',
  'aria_sky',
  'karsa_crimson',
  'raka_gold',
  'luna_violet',
  'nusa_teal',
]);
const VALID_PLAY_MODES = new Set<PlayModeType>([
  'solo',
  'multiplayer_group',
  'multiplayer_public',
]);
const VALID_DIFFICULTIES = new Set<DifficultyMode>(['santai', 'petualang', 'pendekar']);
const VALID_SIDE_TABS = new Set<Exclude<SideModalTab, null>>([
  'bag',
  'kamus',
  'quests',
  'map',
  'options',
  'guide',
]);
const VALID_LEARNING_MODES = new Set<LearningModeType>([
  'cards',
  'quiz',
  'listen',
  'type',
  'match',
]);

function sanitizeLearningContext(raw: unknown): LearningSessionContext | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Partial<LearningSessionContext>;
  if (!src.mode || !VALID_LEARNING_MODES.has(src.mode)) return null;
  if (!Array.isArray(src.wordIds) || src.wordIds.length === 0) return null;
  const wordIds = src.wordIds
    .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
    .slice(0, 50);
  if (wordIds.length === 0) return null;
  const zoneId =
    typeof src.zoneId === 'string' && src.zoneId in ZONE_INFO ? (src.zoneId as ZoneId) : undefined;
  const catId =
    typeof src.catId === 'number' && Number.isInteger(src.catId) && src.catId >= 0 && src.catId <= 100
      ? src.catId
      : undefined;
  const doorIndex =
    typeof src.doorIndex === 'number' &&
    Number.isInteger(src.doorIndex) &&
    src.doorIndex >= 0 &&
    src.doorIndex <= 4
      ? src.doorIndex
      : undefined;
  const minPct =
    typeof src.minPct === 'number' && Number.isFinite(src.minPct)
      ? Math.max(0, Math.min(100, Math.round(src.minPct)))
      : 60;
  return {
    mode: src.mode,
    title: typeof src.title === 'string' ? src.title.slice(0, 80) : 'Belajar Kosakata',
    zoneId,
    catId,
    doorIndex,
    minPct,
    wordIds,
    isAmmoQuiz: Boolean(src.isAmmoQuiz),
  };
}

function sanitizeVsIntro(raw: unknown): ActiveSessionSnapshot['vsIntroData'] {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Partial<NonNullable<ActiveSessionSnapshot['vsIntroData']>>;
  if (!Array.isArray(src.members) || !src.wave || typeof src.wave !== 'object') return null;
  const members: VsSquadMember[] = src.members
    .filter((m): m is VsSquadMember => Boolean(m && typeof m === 'object'))
    .slice(0, 8)
    .map((m) => ({
      uid: typeof m.uid === 'string' ? m.uid.slice(0, 128) : 'local',
      displayName: typeof m.displayName === 'string' ? m.displayName.slice(0, 32) : 'Petualang',
      characterId: VALID_CHAR_IDS.has(m.characterId) ? m.characterId : 'hoot_emerald',
      isHost: Boolean(m.isHost),
      isMe: Boolean(m.isMe),
    }));
  if (members.length === 0) return null;
  const w = src.wave as Partial<WaveMissionState>;
  const safeTotal =
    typeof w.total === 'number' && Number.isFinite(w.total)
      ? Math.max(1, Math.min(200, Math.floor(w.total)))
      : 20;
  const safeDefeated =
    typeof w.defeated === 'number' && Number.isFinite(w.defeated)
      ? Math.max(0, Math.min(safeTotal, Math.floor(w.defeated)))
      : 0;
  const safeRemaining =
    typeof w.remaining === 'number' && Number.isFinite(w.remaining)
      ? Math.max(0, Math.min(safeTotal, Math.floor(w.remaining)))
      : Math.max(0, safeTotal - safeDefeated);
  const safeGroups = Array.isArray(w.monsterGroups)
    ? w.monsterGroups
        .filter((g) => Boolean(g && typeof g === 'object' && typeof g.type === 'string'))
        .slice(0, 20)
        .map((g) => ({
          type: g.type,
          name: typeof g.name === 'string' ? g.name.slice(0, 48) : String(g.type),
          tier: (g.tier === 'giant' || g.tier === 'large' || g.tier === 'medium' || g.tier === 'small'
            ? g.tier
            : 'small') as 'small' | 'medium' | 'large' | 'giant',
          tierLabel: typeof g.tierLabel === 'string' ? g.tierLabel.slice(0, 24) : 'Kecil',
          count: typeof g.count === 'number' && Number.isFinite(g.count) ? Math.max(0, Math.min(200, Math.floor(g.count))) : 1,
          quizCount: typeof g.quizCount === 'number' && Number.isFinite(g.quizCount) ? Math.max(0, Math.min(200, Math.floor(g.quizCount))) : 0,
          combatCount: typeof g.combatCount === 'number' && Number.isFinite(g.combatCount) ? Math.max(0, Math.min(200, Math.floor(g.combatCount))) : 0,
        }))
    : [];
  const squadName = typeof src.squadName === 'string' ? src.squadName.slice(0, 32) : 'ELITE SQUAD';
  return {
    squadName,
    isMultiplayer: Boolean(src.isMultiplayer),
    members,
    wave: {
      seed: typeof w.seed === 'number' && Number.isFinite(w.seed) ? Math.max(0, Math.floor(w.seed)) : 1,
      squadName: typeof w.squadName === 'string' ? w.squadName.slice(0, 32) : squadName,
      total: safeTotal,
      defeated: safeDefeated,
      remaining: safeRemaining,
      quizTotal: typeof w.quizTotal === 'number' && Number.isFinite(w.quizTotal) ? Math.max(0, Math.min(safeTotal, Math.floor(w.quizTotal))) : 0,
      combatTotal: typeof w.combatTotal === 'number' && Number.isFinite(w.combatTotal) ? Math.max(0, Math.min(safeTotal, Math.floor(w.combatTotal))) : 0,
      completed: Boolean(w.completed),
      monsterGroups: safeGroups,
    },
  };
}

export function loadActiveSessionStage(): ActiveSessionSnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(SESSION_STAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSessionSnapshot>;
    if (!parsed || parsed.version !== 1 || !parsed.stage || !VALID_STAGES.has(parsed.stage)) {
      return null;
    }
    const cleanRoomId =
      typeof parsed.mpRoomId === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(parsed.mpRoomId)
        ? parsed.mpRoomId
        : null;
    const cleanSideTab: SideModalTab =
      typeof parsed.sideTab === 'string' && VALID_SIDE_TABS.has(parsed.sideTab)
        ? parsed.sideTab
        : null;
    return {
      version: 1,
      stage: parsed.stage,
      phase: parsed.phase && VALID_PHASES.has(parsed.phase) ? parsed.phase : 'title',
      characterId:
        parsed.characterId && VALID_CHAR_IDS.has(parsed.characterId)
          ? parsed.characterId
          : 'hoot_emerald',
      playerName: typeof parsed.playerName === 'string' ? parsed.playerName.slice(0, 24) : '',
      groupName:
        typeof parsed.groupName === 'string' ? parsed.groupName.slice(0, 32) : 'ELITE SQUAD',
      lobbyOpen: Boolean(parsed.lobbyOpen),
      lobbyDraft: {
        wizardStep:
          parsed.lobbyDraft?.wizardStep === 'character'
            ? 'character'
            : (parsed.lobbyDraft?.wizardStep as string) === 'name' ||
                parsed.lobbyDraft?.wizardStep === 'mode'
              ? 'mode'
              : 'character',
        playMode:
          parsed.lobbyDraft?.playMode && VALID_PLAY_MODES.has(parsed.lobbyDraft.playMode)
            ? parsed.lobbyDraft.playMode
            : 'solo',
        difficulty:
          parsed.lobbyDraft?.difficulty && VALID_DIFFICULTIES.has(parsed.lobbyDraft.difficulty)
            ? parsed.lobbyDraft.difficulty
            : 'petualang',
        joinCode:
          typeof parsed.lobbyDraft?.joinCode === 'string'
            ? parsed.lobbyDraft.joinCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
            : '',
      },
      mpRoomId: cleanRoomId,
      sideTab: cleanSideTab,
      leaderboardOpen: Boolean(parsed.leaderboardOpen),
      vsIntroData: sanitizeVsIntro(parsed.vsIntroData),
      activeLearning: sanitizeLearningContext(parsed.activeLearning),
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveActiveSessionStage(snapshot: ActiveSessionSnapshot): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(SESSION_STAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function clearActiveSessionStage(): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.removeItem(SESSION_STAGE_KEY);
  } catch {
    // ignore
  }
}
