import { ZoneId } from '../types/game';

export const ISLAND_ENTITLEMENT_KEY = 'diglosa_island_entitlement_v1';

export interface IslandEntitlementProof {
  orderId: string;
  gateway: 'midtrans' | 'xendit';
  signature?: string;
  entitlementToken?: string;
}

interface StoredEntitlementRecord {
  version: number;
  uid: string;
  orderId: string;
  gateway: 'midtrans' | 'xendit';
  signature?: string;
  entitlementToken?: string;
  unlockedAtMs: number;
  mac: string;
}

export interface SaveIntegrityInput {
  ownerUid?: string;
  otherIslandsUnlocked?: boolean;
  xp?: number;
  diamonds?: number;
  score?: number;
  maxHp?: number;
  monstersDefeated?: number;
  ieltsCleared?: boolean;
  ribbons?: ZoneId[];
  liberatedZones?: ZoneId[];
  captiveRescuedZones?: ZoneId[];
  guardianReunitedZones?: ZoneId[];
  defeatedBossZones?: ZoneId[];
  ownedWeapons?: string[];
  ownedRelics?: string[];
  areaTrophies?: ZoneId[];
  areaDoorsCleared?: Partial<Record<ZoneId, number[]>>;
  ieltsScores?: Record<string, number>;
  oceanGear?: string[];
  zoneCaveProgress?: Partial<Record<ZoneId, { defeated: number; remaining: number; total: number }>>;
  unlockedPrisonCells?: string[];
  caveIntrosSeen?: ZoneId[];
  hutanSatwaRefugeeStorySeen?: boolean;
  schoolGuideActive?: boolean;
  lastWorldMode?: string;
  lastDungeonZoneId?: ZoneId;
  lastHeroPos?: { x: number; y: number; z: number; yaw: number };
  savedOverworldHeroPos?: { x: number; y: number; z: number };
  entitlementOrderId?: string;
  entitlementGateway?: 'midtrans' | 'xendit';
  integrityMac?: string;
}

// Application-level keyed digest salt (prevents naive JSON boolean/field edits in DevTools)
const SAVE_SALT_A = 0x9e3779b1;
const SAVE_SALT_B = 0x85ebca77;
const ENTITLEMENT_SALT = 'dgl3d::island_gate::v2::9f4c2a1e';

function mixHash32(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x85ebca6b) >>> 0;
  }
  h ^= str.length;
  h ^= h >>> 16;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

function keyedDigest(canonical: string): string {
  const salted = `${ENTITLEMENT_SALT}|${canonical}|${canonical.length}`;
  const p1 = mixHash32(salted, SAVE_SALT_A);
  const p2 = mixHash32(`${p1.toString(16)}|${salted}`, SAVE_SALT_B);
  const p3 = mixHash32(`${p2.toString(16)}::${canonical}`, p1 ^ SAVE_SALT_B);
  return `v2:${p1.toString(16).padStart(8, '0')}${p2.toString(16).padStart(8, '0')}${p3
    .toString(16)
    .padStart(8, '0')}`;
}

export function normalizeAccountUid(uid?: string | null): string {
  const clean = typeof uid === 'string' ? uid.trim().slice(0, 128) : '';
  return clean || 'local';
}

function sortedStrings(list?: readonly string[]): string {
  if (!Array.isArray(list) || list.length === 0) return '';
  return Array.from(new Set(list.map((v) => String(v))))
    .sort()
    .join(',');
}

function roundCoord(n: number | undefined): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  return Math.round(n * 10) / 10;
}

function canonicalDoors(doors?: Partial<Record<ZoneId, number[]>>): string {
  if (!doors || typeof doors !== 'object') return '';
  return Object.keys(doors)
    .sort()
    .map((z) => {
      const arr = doors[z as ZoneId];
      const nums = Array.isArray(arr)
        ? Array.from(new Set(arr.filter((n) => typeof n === 'number' && Number.isInteger(n)))).sort(
            (a, b) => a - b,
          )
        : [];
      return `${z}:${nums.join('.')}`;
    })
    .join(';');
}

function canonicalScores(scores?: Record<string, number>): string {
  if (!scores || typeof scores !== 'object') return '';
  return Object.keys(scores)
    .sort()
    .map((k) => `${k}:${Math.max(0, Math.floor(Number(scores[k]) || 0))}`)
    .join(',');
}

function canonicalCaveProgress(
  prog?: Partial<Record<ZoneId, { defeated: number; remaining: number; total: number }>>,
): string {
  if (!prog || typeof prog !== 'object') return '';
  return Object.keys(prog)
    .sort()
    .map((z) => {
      const p = prog[z as ZoneId];
      if (!p || typeof p !== 'object') return `${z}:0`;
      return `${z}:${Math.floor(Number(p.defeated) || 0)}/${Math.floor(Number(p.remaining) || 0)}/${Math.floor(Number(p.total) || 0)}`;
    })
    .join(';');
}

function hasCryptographicProofFields(
  proof?: { signature?: string; entitlementToken?: string } | null,
): boolean {
  const hasSig = typeof proof?.signature === 'string' && proof.signature.trim().length >= 8;
  const hasTok =
    typeof proof?.entitlementToken === 'string' && proof.entitlementToken.trim().length >= 8;
  return hasSig || hasTok;
}

export function computeSaveIntegrityMac(
  data: SaveIntegrityInput,
  ownerUidOverride?: string | null,
): string {
  const uid = normalizeAccountUid(ownerUidOverride ?? data.ownerUid);
  const canonical = [
    `u=${uid}`,
    `unlock=${data.otherIslandsUnlocked ? 1 : 0}`,
    `xp=${Math.max(0, Math.floor(Number(data.xp) || 0))}`,
    `dm=${Math.max(0, Math.floor(Number(data.diamonds) || 0))}`,
    `sc=${Math.max(0, Math.floor(Number(data.score) || 0))}`,
    `mhp=${Math.max(0, Math.floor(Number(data.maxHp) || 0))}`,
    `md=${Math.max(0, Math.floor(Number(data.monstersDefeated) || 0))}`,
    `ic=${data.ieltsCleared ? 1 : 0}`,
    `rb=${sortedStrings(data.ribbons)}`,
    `lz=${sortedStrings(data.liberatedZones)}`,
    `cz=${sortedStrings(data.captiveRescuedZones)}`,
    `gz=${sortedStrings(data.guardianReunitedZones)}`,
    `bz=${sortedStrings(data.defeatedBossZones)}`,
    `wp=${sortedStrings(data.ownedWeapons)}`,
    `rl=${sortedStrings(data.ownedRelics)}`,
    `tr=${sortedStrings(data.areaTrophies)}`,
    `dc=${canonicalDoors(data.areaDoorsCleared)}`,
    `ielts=${canonicalScores(data.ieltsScores)}`,
    `og=${sortedStrings(data.oceanGear)}`,
    `zcp=${canonicalCaveProgress(data.zoneCaveProgress)}`,
    `cells=${sortedStrings(data.unlockedPrisonCells)}`,
    `ci=${sortedStrings(data.caveIntrosSeen)}`,
    `hsr=${data.hutanSatwaRefugeeStorySeen ? 1 : 0}`,
    `sg=${data.schoolGuideActive ? 1 : 0}`,
    `wm=${data.lastWorldMode || 'overworld'}`,
    `dz=${data.lastDungeonZoneId || ''}`,
    `lhp=${roundCoord(data.lastHeroPos?.x)},${roundCoord(data.lastHeroPos?.y)},${roundCoord(data.lastHeroPos?.z)}`,
    `ohp=${roundCoord(data.savedOverworldHeroPos?.x)},${roundCoord(data.savedOverworldHeroPos?.z)}`,
    `ord=${data.entitlementOrderId || ''}`,
    `gw=${data.entitlementGateway || ''}`,
  ].join('|');
  return keyedDigest(canonical);
}

function computeEntitlementMac(rec: Omit<StoredEntitlementRecord, 'mac'>): string {
  const canonical = [
    `v=${rec.version}`,
    `uid=${normalizeAccountUid(rec.uid)}`,
    `orderId=${rec.orderId}`,
    `gateway=${rec.gateway}`,
    `sig=${rec.signature || ''}`,
    `tok=${rec.entitlementToken || ''}`,
    `ts=${rec.unlockedAtMs}`,
  ].join('|');
  return keyedDigest(canonical);
}

export function saveVerifiedIslandEntitlement(
  ownerUid: string | null | undefined,
  proof?: IslandEntitlementProof | null,
): boolean {
  if (typeof localStorage === 'undefined') return false;
  const uid = normalizeAccountUid(ownerUid);
  if (uid === 'local') return false;
  const orderId = typeof proof?.orderId === 'string' ? proof.orderId.trim().slice(0, 128) : '';
  if (orderId.length < 4 || !hasCryptographicProofFields(proof)) {
    return false;
  }
  const gateway: 'midtrans' | 'xendit' = proof?.gateway === 'xendit' ? 'xendit' : 'midtrans';
  const base: Omit<StoredEntitlementRecord, 'mac'> = {
    version: 1,
    uid,
    orderId,
    gateway,
    signature: proof?.signature?.trim().slice(0, 256),
    entitlementToken: proof?.entitlementToken?.trim().slice(0, 512),
    unlockedAtMs: Date.now(),
  };
  const record: StoredEntitlementRecord = {
    ...base,
    mac: computeEntitlementMac(base),
  };
  try {
    localStorage.setItem(ISLAND_ENTITLEMENT_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

export function readVerifiedIslandEntitlement(
  ownerUid?: string | null,
): StoredEntitlementRecord | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const reqUid = normalizeAccountUid(ownerUid);
    if (reqUid === 'local') return null;
    const raw = localStorage.getItem(ISLAND_ENTITLEMENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredEntitlementRecord>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.version !== 1 ||
      typeof parsed.orderId !== 'string' ||
      parsed.orderId.trim().length < 4 ||
      (parsed.gateway !== 'midtrans' && parsed.gateway !== 'xendit') ||
      typeof parsed.unlockedAtMs !== 'number' ||
      !Number.isFinite(parsed.unlockedAtMs) ||
      typeof parsed.mac !== 'string' ||
      !hasCryptographicProofFields(parsed)
    ) {
      return null;
    }
    const recUid = normalizeAccountUid(parsed.uid);
    if (recUid === 'local' || recUid !== reqUid) {
      return null;
    }
    const expectedMac = computeEntitlementMac({
      version: parsed.version,
      uid: recUid,
      orderId: parsed.orderId,
      gateway: parsed.gateway,
      signature: parsed.signature,
      entitlementToken: parsed.entitlementToken,
      unlockedAtMs: parsed.unlockedAtMs,
    });
    if (parsed.mac !== expectedMac) {
      return null;
    }
    return {
      version: 1,
      uid: recUid,
      orderId: parsed.orderId,
      gateway: parsed.gateway,
      signature: parsed.signature,
      entitlementToken: parsed.entitlementToken,
      unlockedAtMs: parsed.unlockedAtMs,
      mac: parsed.mac,
    };
  } catch {
    return null;
  }
}

export function hasVerifiedIslandEntitlement(ownerUid?: string | null): boolean {
  return readVerifiedIslandEntitlement(ownerUid) !== null;
}

export interface SaveIntegrityResult {
  validMac: boolean;
  hasMac: boolean;
  accountMismatch: boolean;
  verifiedUnlock: boolean;
  tampered: boolean;
}

export function verifySavePayloadIntegrity(
  data: SaveIntegrityInput,
  currentAccountUid?: string | null,
): SaveIntegrityResult {
  const activeUid = normalizeAccountUid(currentAccountUid);
  const saveUid = normalizeAccountUid(data.ownerUid);
  const accountMismatch =
    activeUid !== 'local' ? saveUid !== activeUid : saveUid !== 'local';

  const hasMac = typeof data.integrityMac === 'string' && data.integrityMac.startsWith('v2:');
  const expectedMac = computeSaveIntegrityMac(data, saveUid);
  const validMac = hasMac && data.integrityMac === expectedMac;
  const tampered = !hasMac || !validMac;

  const entitlement = readVerifiedIslandEntitlement(currentAccountUid);
  const rawUnlock = Boolean(data.otherIslandsUnlocked);
  const hasOrderProof =
    typeof data.entitlementOrderId === 'string' && data.entitlementOrderId.trim().length >= 4;
  // Require intact per-account entitlement record or MAC-verified save carrying a valid order proof
  const verifiedUnlock =
    !accountMismatch &&
    (Boolean(entitlement) || (rawUnlock && validMac && hasOrderProof));

  return {
    validMac,
    hasMac,
    accountMismatch,
    verifiedUnlock,
    tampered,
  };
}
