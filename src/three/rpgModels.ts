import * as THREE from 'three';
import { WEAPON_ORDER, ZONE_CAVE_STORIES, ZONE_DOORS, ZONE_INFO } from '../data/diglosaCatalog';
import {
  CaveBlockKind,
  CharacterPresetId,
  DivingGearId,
  DoorDef,
  HeroAppearanceColors,
  JumpDiveTrick,
  MonsterType,
  SwimStyleId,
  WeaponId,
  ZoneId,
} from '../types/game';
import { MaterialPalette, SurfaceMaterial } from './materials';
import {
  getArchipelagoGroundY,
  getArchipelagoZoneForPosition,
  ISLAND_DISKS,
} from './archipelagoWorld';
import { createMinecraftHouse } from './minecraftVillage';
import { createEnemyBlasterMesh, createWeaponMesh } from './weaponModels';
import { createDesaCaveEnvironment } from './desaCaveWorld';
import {
  buildDiverseNpcRig,
  NpcAppearanceVariant,
  NpcArchetypeId,
  resolveNpcArchetype,
} from './diverseNpcs';
import {
  buildMonsterRig,
  MonsterAnimRig,
} from './monstersCatalog';
export type { MonsterAnimRig } from './monstersCatalog';

export interface HeroAvatarRig {
  root: THREE.Group;
  body: THREE.Group;
  upperBody: THREE.Group;
  headGroup: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  leftBrow?: THREE.Mesh;
  rightBrow?: THREE.Mesh;
  mouthMesh?: THREE.Mesh;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  dashRing: THREE.Mesh;
  swimRing: THREE.Mesh;
  scubaMask: THREE.Group;
  scubaTanks: THREE.Group;
  scubaTorch: THREE.Group;
  wetsuitAccents: THREE.Mesh[];
  flippers: THREE.Group[];
  turtleMount: THREE.Group;
  weaponGroup: THREE.Group;
  weaponMeshes: Record<WeaponId, THREE.Group>;
  weaponTipMat: SurfaceMaterial;
  activePresetId?: CharacterPresetId;
  variantGroups?: Record<CharacterPresetId, THREE.Object3D[]>;
  standardBaseParts?: THREE.Object3D[];
  hootEyeHighlights?: THREE.Object3D[];
  hootSmileGroup?: THREE.Group;
  hootShowcaseSword?: THREE.Group;
  ariaSmileGroup?: THREE.Group;
  ariaShowcaseSword?: THREE.Group;
  karsaSmileGroup?: THREE.Group;
  karsaShowcaseAxe?: THREE.Group;
  rakaSmileGroup?: THREE.Group;
  rakaShowcaseSpear?: THREE.Group;
  lunaSmileGroup?: THREE.Group;
  lunaFlashlightProp?: THREE.Group;
  lunaShowcaseBow?: THREE.Group;
  lunaShowcaseArrow?: THREE.Group;
  nusaSmileGroup?: THREE.Group;
  nusaShowcaseSabre?: THREE.Group;
  leftSleeveMesh?: THREE.Mesh;
  rightSleeveMesh?: THREE.Mesh;
  appearanceMats?: {
    skin: SurfaceMaterial;
    tunic: SurfaceMaterial;
    pants: SurfaceMaterial;
    hat: SurfaceMaterial;
    pack: SurfaceMaterial;
    feather: SurfaceMaterial;
  };
}

export interface OwlMessengerRig {
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  envelope: THREE.Group;
}

export function computeBlinkScale(elapsed: number, phase = 0): number {
  const period = 3.4 + (Math.abs(Math.sin(phase * 3.17)) * 1.1);
  const cycle = (elapsed + Math.abs(phase) * 2.13) % period;
  if (cycle < 0.14) {
    return Math.max(0.08, 1 - Math.sin((cycle / 0.14) * Math.PI) * 0.92);
  }
  // Occasional quick natural double-blink
  if (cycle > 0.24 && cycle < 0.36 && Math.sin(phase * 7.3) > 0.25) {
    return Math.max(0.08, 1 - Math.sin(((cycle - 0.24) / 0.12) * Math.PI) * 0.92);
  }
  // Rare micro-flutter / eyelid twitch
  const twitchCycle = (elapsed + Math.abs(phase) * 4.7) % 10.7;
  if (twitchCycle < 0.08) {
    return 0.45 + 0.55 * Math.cos((twitchCycle / 0.08) * Math.PI * 2);
  }
  return 1;
}

type IdleActionKind =
  | 'none'
  | 'scan'
  | 'scratch'
  | 'yawn_stretch'
  | 'posture_shift'
  | 'leg_bounce'
  | 'chin_daydream'
  | 'sword_kata'
  | 'aria_sword_kata'
  | 'brawler_smash'
  | 'spear_kata'
  | 'bow_kata'
  | 'sabre_kata';

interface IdleBehaviorSample {
  action: IdleActionKind;
  /** Smooth 0..1..0 envelope across active gesture */
  env: number;
  /** Raw 0..1 progress inside active gesture */
  t: number;
  /** Periodic deep sigh boost (0..1) */
  deepBreath: number;
  /** Subtle swallow reflex head nod */
  swallowNod: number;
  /** Brief micro-twitch impulse */
  twitch: number;
  /** Pseudo-random direction sign (-1 or +1) */
  side: number;
}

function computeIdleBehavior(elapsed: number, phase = 0): IdleBehaviorSample {
  const deepCycle = (elapsed + Math.abs(phase) * 3.1) % 10.5;
  const deepBreath = deepCycle < 2.8 ? Math.sin((deepCycle / 2.8) * Math.PI) : 0;

  const swallowCycle = (elapsed + Math.abs(phase) * 5.3) % 9.2;
  const swallowNod = swallowCycle < 0.28 ? Math.sin((swallowCycle / 0.28) * Math.PI) * 0.085 : 0;

  const twitchCycle = (elapsed + Math.abs(phase) * 6.7) % 7.4;
  const twitch = twitchCycle < 0.14 ? Math.sin((twitchCycle / 0.14) * Math.PI * 2) * 0.055 : 0;

  const slotDur = 5.4;
  const shifted = Math.max(0, elapsed + Math.abs(phase) * 3.7);
  const slot = Math.floor(shifted / slotDur);
  const localT = (shifted - slot * slotDur) / slotDur; // 0..1

  const h = Math.abs(Math.sin((slot + 1) * 12.9898 + phase * 78.233) * 43758.5453) % 1;
  const side = Math.sin(slot * 9.13 + phase * 3.1) >= 0 ? 1 : -1;

  const actions: IdleActionKind[] = [
    'sword_kata',
    'aria_sword_kata',
    'brawler_smash',
    'spear_kata',
    'bow_kata',
    'sabre_kata',
    'scan',
    'scratch',
    'posture_shift',
    'sword_kata',
    'aria_sword_kata',
    'brawler_smash',
    'spear_kata',
    'bow_kata',
    'sabre_kata',
    'yawn_stretch',
    'leg_bounce',
    'chin_daydream',
    'none',
  ];
  const action = actions[Math.min(actions.length - 1, Math.floor(h * actions.length))];

  // Active gesture occupies localT 0.14..0.84 with smooth fade-in / fade-out
  if (action === 'none' || localT < 0.14 || localT > 0.84) {
    return { action: 'none', env: 0, t: 0, deepBreath, swallowNod, twitch, side };
  }
  const t = (localT - 0.14) / 0.7;
  const env = Math.min(1, Math.sin(t * Math.PI) * 1.45);
  return { action, env, t, deepBreath, swallowNod, twitch, side };
}

export interface PortalArchRig {
  root: THREE.Group;
  ringOuter: THREE.Mesh;
  ringInner: THREE.Mesh;
  coreDisc: THREE.Mesh;
}

export interface IslandRibbonPedestalRig {
  zoneId: ZoneId;
  root: THREE.Group;
  ribbonPivot: THREE.Group;
  lockDome: THREE.Mesh;
  beaconRingMat: THREE.MeshBasicMaterial;
  lockCollarMat: THREE.MeshStandardMaterial;
}

export interface DungeonDoorRig {
  index: number;
  def: DoorDef;
  group: THREE.Group;
  orbMesh: THREE.Mesh;
  frameMat: SurfaceMaterial;
  orbMat: SurfaceMaterial;
  runeMat?: SurfaceMaterial;
  clearedCrestGroup?: THREE.Group;
  signCanvas?: HTMLCanvasElement;
  signCtx?: CanvasRenderingContext2D;
  signTex?: THREE.CanvasTexture;
  signSprite?: THREE.Sprite;
}

export interface CaveBlockDef {
  id: string;
  kind: CaveBlockKind;
  label: string;
  x: number;
  y: number;
  z: number;
  halfW: number;
  halfH?: number;
  isRibbonCrate?: boolean;
  hp: number;
  maxHp: number;
  mesh: THREE.Mesh;
  alive: boolean;
  hasAmbush?: boolean;
  crackMesh?: THREE.Mesh;
}

export interface CaveStaticCollider {
  x: number;
  z: number;
  halfW: number;
  halfD?: number;
  rotY?: number;
  minY?: number;
  maxY?: number;
  blockProjectiles?: boolean;
  isRiverCrystal?: boolean;
  isPrisonCollider?: boolean;
}

export interface CaveCliffPlatform {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  topY: number;
}

export interface CaveLavaChasm {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  lavaMat: SurfaceMaterial;
}

export interface CaveTrapRig {
  id: string;
  kind: 'lava' | 'spikes';
  x: number;
  z: number;
  halfW: number;
  phaseOffset: number;
  group: THREE.Group;
  coreMat: SurfaceMaterial;
  spikesGroup?: THREE.Group;
  active: boolean;
}

export interface CaveWeaponChestRig {
  x: number;
  y: number;
  z: number;
  group: THREE.Group;
  orb: THREE.Mesh;
  collected: boolean;
}

export interface DungeonPrisonCaptiveEntry {
  id: string;
  name: string;
  kind: 'girl' | 'mother' | 'fox_kit' | 'student' | 'spirit';
  color: number;
  mesh: THREE.Group;
  localPos: THREE.Vector3;
  worldPos: THREE.Vector3;
  followOffset: THREE.Vector3;
}

export interface DungeonPrisonCellRig {
  id: string;
  label: string;
  group: THREE.Group;
  pos: THREE.Vector3;
  facingDir: THREE.Vector3;
  bars: THREE.Group;
  lockMat: SurfaceMaterial;
  captives: DungeonPrisonCaptiveEntry[];
  unlocked: boolean;
}

export interface DungeonFrontDoorRig {
  group: THREE.Group;
  leftLeafPivot: THREE.Group;
  rightLeafPivot: THREE.Group;
  openProgress: number;
}

export interface CaveButterflyEntry {
  group: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  center: THREE.Vector3;
  radiusX: number;
  radiusZ: number;
  baseY: number;
  speed: number;
  phase: number;
  flapSpeed: number;
}

export interface DungeonArenaRig {
  group: THREE.Group;
  animatables: THREE.Object3D[];
  doors: DungeonDoorRig[];
  exitPadPos: THREE.Vector3;
  exitClickable: THREE.Object3D;
  frontDoor?: DungeonFrontDoorRig;
  mistGroup?: THREE.Group;
  gardenGroup?: THREE.Group;
  gardenBlooms?: THREE.Object3D[];
  butterflies?: CaveButterflyEntry[];
  craftingTablePos: THREE.Vector3;
  caveBlocks: CaveBlockDef[];
  caveColliders: CaveStaticCollider[];
  platforms: CaveCliffPlatform[];
  chasms: CaveLavaChasm[];
  traps: CaveTrapRig[];
  blockHighlight: THREE.LineSegments;
  blockPlacePreview: THREE.LineSegments;
  torchPreview: THREE.Group;
  shieldBlockMat: THREE.Material;
  shieldBlockGeo: THREE.BufferGeometry;
  crackMaterials: THREE.MeshBasicMaterial[];
  crackGeo: THREE.BufferGeometry;
  weaponChest: CaveWeaponChestRig;
  seaWeaponChest: CaveWeaponChestRig;
  hasInsideGuardian: boolean;
  guardianPos: THREE.Vector3;
  guardianMesh: THREE.Group;
  guardianAuraMat: THREE.MeshBasicMaterial;
  prisonPos: THREE.Vector3;
  prisonGroup: THREE.Group;
  prisonBars: THREE.Group;
  prisonLockMat: SurfaceMaterial;
  captiveMesh: THREE.Group;
  prisonCells?: DungeonPrisonCellRig[];
  prisonKeyGroup: THREE.Group;
  ribbonPos: THREE.Vector3;
  ribbonGroup: THREE.Group;
  ribbonPivot: THREE.Group;
  ribbonRingMat: THREE.MeshBasicMaterial;
  cameraOccluders: THREE.Object3D[];
  disposables: Array<{ dispose: () => void }>;
  halfBound: number;
  ceilingY: number;
  spawnPos: THREE.Vector3;
  bossSpawnPos: THREE.Vector3;
  bossGuardCoords: Array<[number, number]>;
  monsterSpawns?: {
    quizCoords: Array<[number, number]>;
    brawlerCoords: Array<[number, number]>;
    creeperSpots: Array<[number, number]>;
    batSpots: Array<[number, number]>;
    shooterCoords: Array<[number, number]>;
    riverSpots?: Array<[number, number]>;
    extraSkySpots?: Array<[number, number]>;
    extraGroundSpots?: Array<[number, number]>;
    waterPoolCenters?: Array<{ x: number; z: number; radius: number }>;
  };
  customGroundHeight?: (x: number, z: number, refY: number) => number;
}

export interface AcademyHallRig {
  group: THREE.Group;
  animatables: THREE.Object3D[];
  exitPadPos: THREE.Vector3;
  exitClickable: THREE.Object3D;
  cameraOccluders: THREE.Object3D[];
  colliders: Array<{ x: number; z: number; halfW: number; halfD: number; maxY: number }>;
}

function addShadow(group: THREE.Group, palette: MaterialPalette, radius: number): void {
  const s = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2.2, radius * 2.2),
    palette.contactShadowMat,
  );
  s.rotation.x = -Math.PI / 2;
  s.position.y = 0.04;
  group.add(s);
}

export const DEFAULT_HERO_APPEARANCE: HeroAppearanceColors = {
  tunicHex: 0x16a34a,
  pantsHex: 0x1e3a8a,
  hatHex: 0x92400e,
  skinHex: 0xfed7aa,
  packHex: 0xb45309,
  featherHex: 0xef4444,
};

// 1. Composite 3D Hero Explorer ("Hoot Sang Petualang Kata")
export function createHeroAvatar(
  palette: MaterialPalette,
  appearance: HeroAppearanceColors = DEFAULT_HERO_APPEARANCE,
  presetId: CharacterPresetId = 'hoot_emerald',
): HeroAvatarRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  // Use YXZ Euler order so yaw (Y) always resolves first for 360-deg swimming & diving pitch/roll
  body.rotation.order = 'YXZ';
  root.add(body);
  addShadow(root, palette, 1.0);

  const skin = palette.createSurfaceMat({ color: appearance.skinHex, roughness: 0.85, metalness: 0.04 });
  const tunic = palette.createSurfaceMat({ color: appearance.tunicHex, roughness: 0.85, metalness: 0.04 });
  const pants = palette.createSurfaceMat({ color: appearance.pantsHex, roughness: 0.85, metalness: 0.04 });
  const boot = palette.getMat(0x78350f, 'matte');
  const pack = palette.createSurfaceMat({ color: appearance.packHex, roughness: 0.85, metalness: 0.04 });
  const hatMat = palette.createSurfaceMat({ color: appearance.hatHex, roughness: 0.85, metalness: 0.04 });
  const featherMat = palette.createSurfaceMat({ color: appearance.featherHex, roughness: 0.3, metalness: 0.12 });
  const gold = palette.getMat(0xfbbf24, 'metal');

  const isCustomInit =
    presetId === 'hoot_emerald' ||
    presetId === 'aria_sky' ||
    presetId === 'karsa_crimson' ||
    presetId === 'raka_gold' ||
    presetId === 'luna_violet' ||
    presetId === 'nusa_teal';
  const standardBaseParts: THREE.Object3D[] = [];
  const regStandard = (parent: THREE.Object3D, obj: THREE.Object3D) => {
    parent.add(obj);
    standardBaseParts.push(obj);
    obj.visible = !isCustomInit;
  };

  // Legs
  const makeLeg = (x: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 1.05, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.7, 0.38), pants);
    thigh.position.y = -0.35;
    thigh.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.35, 0.52), boot);
    shoe.position.set(0, -0.87, 0.06);
    shoe.castShadow = true;
    regStandard(leg, thigh);
    regStandard(leg, shoe);
    return leg;
  };

  const rightLeg = makeLeg(-0.24);
  const leftLeg = makeLeg(0.24);
  body.add(leftLeg, rightLeg);

  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.1, 0);
  body.add(upperBody);

  // Torso & Belt
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.05, 0.58), tunic);
  torso.position.y = 0.48;
  torso.castShadow = true;
  regStandard(upperBody, torso);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 0.62), boot);
  belt.position.y = 0.08;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.08), gold);
  buckle.position.set(0, 0.08, 0.32);
  regStandard(upperBody, belt);
  regStandard(upperBody, buckle);

  // Head pivoted at neck
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.05, 0);
  upperBody.add(headGroup);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.84, 0.82), skin);
  head.position.y = 0.4;
  head.castShadow = true;
  regStandard(headGroup, head);

  const isHootInit = presetId === 'hoot_emerald';
  const isAriaInit = presetId === 'aria_sky';
  const isKarsaInit = presetId === 'karsa_crimson';
  const isRakaInit = presetId === 'raka_gold';
  const isLunaInit = presetId === 'luna_violet';
  const isNusaInit = presetId === 'nusa_teal';
  const isCustomFaceInit =
    isHootInit || isAriaInit || isKarsaInit || isRakaInit || isLunaInit || isNusaInit;
  const eyeZInit =
    isHootInit || isKarsaInit || isNusaInit
      ? 0.442
      : isRakaInit
        ? 0.436
        : isAriaInit || isLunaInit
          ? 0.432
          : 0.42;
  const eyeMat = palette.getMat(0x141216, 'gloss');
  const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.205, 0.056), eyeMat);
  rightEye.position.set(isCustomFaceInit ? -0.185 : -0.2, isCustomFaceInit ? 0.42 : 0.41, eyeZInit);
  rightEye.scale.set(isCustomFaceInit ? 0.82 : 1, 1, isCustomFaceInit ? 0.9 : 1);
  const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.205, 0.056), eyeMat);
  leftEye.position.set(isCustomFaceInit ? 0.185 : 0.2, isCustomFaceInit ? 0.42 : 0.41, eyeZInit);
  leftEye.scale.set(isCustomFaceInit ? 0.82 : 1, 1, isCustomFaceInit ? 0.9 : 1);

  const eyeSpecMat = palette.createSurfaceMat({ color: 0xfefefe, roughness: 0.25, metalness: 0.05 });
  const hootEyeHighlights: THREE.Object3D[] = [];
  for (const eye of [rightEye, leftEye]) {
    const spec = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.014), eyeSpecMat);
    spec.position.set(-0.025, 0.058, 0.028);
    spec.visible = isCustomFaceInit;
    eye.add(spec);
    hootEyeHighlights.push(spec);
  }

  const browMat = palette.getMat(0x3b1e0d, 'matte');
  const browZInit =
    isHootInit || isKarsaInit || isNusaInit
      ? 0.444
      : isRakaInit
        ? 0.438
        : isAriaInit || isLunaInit
          ? 0.434
          : 0.428;
  const browYInit =
    isHootInit
      ? 0.575
      : isKarsaInit || isRakaInit || isNusaInit
        ? 0.568
        : isAriaInit || isLunaInit
          ? 0.562
          : 0.515;
  const rightBrow = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.052, 0.05), browMat);
  rightBrow.position.set(isCustomFaceInit ? -0.185 : -0.2, browYInit, browZInit);
  rightBrow.scale.set(
    isCustomFaceInit ? 0.88 : 1,
    isAriaInit || isLunaInit ? 0.72 : isHootInit || isKarsaInit || isNusaInit ? 1.08 : 1,
    1,
  );
  rightBrow.rotation.z = isKarsaInit ? -0.16 : 0;
  rightBrow.visible = isCustomFaceInit;
  const leftBrow = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.052, 0.05), browMat);
  leftBrow.position.set(isCustomFaceInit ? 0.185 : 0.2, browYInit, browZInit);
  leftBrow.scale.set(
    isCustomFaceInit ? 0.88 : 1,
    isAriaInit || isLunaInit ? 0.72 : isHootInit || isKarsaInit || isNusaInit ? 1.08 : 1,
    1,
  );
  leftBrow.rotation.z = isKarsaInit ? 0.16 : 0;
  leftBrow.visible = isCustomFaceInit;
  const mouthMat = palette.getMat(0x2a1810, 'matte');
  const mouthMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.045), mouthMat);
  mouthMesh.position.set(0, isCustomFaceInit ? 0.19 : 0.205, eyeZInit);
  mouthMesh.visible = false;
  headGroup.add(leftEye, rightEye, leftBrow, rightBrow, mouthMesh);

  // Weapon tip custom material fallback
  const weaponTipMat = palette.createSurfaceMat({
    color: 0x4fd8ff,
    emissive: 0x4fd8ff,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  const weaponGroup = new THREE.Group();
  const weaponMeshes = {} as Record<WeaponId, THREE.Group>;
  let leftSleeveMesh!: THREE.Mesh;
  let rightSleeveMesh!: THREE.Mesh;
  const makeArm = (x: number, withWeapon: boolean): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(x, 0.88, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.32), tunic);
    sleeve.position.y = -0.18;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.28), skin);
    hand.position.y = -0.56;
    regStandard(arm, sleeve);
    regStandard(arm, hand);
    if (withWeapon) {
      rightSleeveMesh = sleeve;
      weaponGroup.position.set(0, -0.72, 0.06);
      weaponGroup.rotation.x = Math.PI / 2;
      WEAPON_ORDER.forEach((wId) => {
        const wMesh = createWeaponMesh(wId, palette, 0.92);
        wMesh.visible = wId === 'ketapel';
        weaponMeshes[wId] = wMesh;
        weaponGroup.add(wMesh);
      });
      arm.add(weaponGroup);
    } else {
      leftSleeveMesh = sleeve;
    }
    return arm;
  };

  // When Hero faces +Z with +Y up, Hero's true RIGHT side is -X and LEFT side is +X
  const rightArm = makeArm(-0.62, true);
  const leftArm = makeArm(0.62, false);
  upperBody.add(leftArm, rightArm);

  // =========================================================================
  // 6 SHEET-ACCURATE 3D HERO VARIANTS (Hoot, Aria, Karsa, Raka, Luna, Nusa)
  // =========================================================================
  const variantGroups: Record<CharacterPresetId, THREE.Object3D[]> = {
    hoot_emerald: [],
    aria_sky: [],
    karsa_crimson: [],
    raka_gold: [],
    luna_violet: [],
    nusa_teal: [],
  };
  const regVariant = (id: CharacterPresetId, parent: THREE.Object3D, obj: THREE.Object3D) => {
    parent.add(obj);
    variantGroups[id].push(obj);
    obj.visible = id === presetId;
  };

  const hairDarkBrown = palette.getMat(0x4a2f1d, 'matte');
  const hairWarmBrown = palette.getMat(0x6b3e26, 'matte');
  const owlCream = palette.getMat(0xfef3c7, 'matte');
  const cyanGlow = palette.getMat(0x22d3ee, 'emissive');
  const aquaGlow = palette.getMat(0x67e8f9, 'emissive');
  const darkSlate = palette.getMat(0x1e293b, 'matte');
  const steelMat = palette.getMat(0xcbd5e1, 'metal');
  const greenLeaf = palette.getMat(0x22c55e, 'matte');
  const pinkAccent = palette.getMat(0xec4899, 'matte');
  const purpleAccent = palette.getMat(0x9333ea, 'matte');
  const tealCoat = palette.getMat(0x0d9488, 'matte');
  const scholarCoat = palette.getMat(0x47413c, 'matte');
  const oceanPlate = palette.getMat(0x38bdf8, 'metal');

  // --- 1. HOOT (Blocky Adventurer): Split Brown/Olive Hair + Blue Jacket + Backpack + Knee-Joints + Broadsword ---
  let hootSmileGroup!: THREE.Group;
  let hootShowcaseSword!: THREE.Group;
  {
    const hJacketBlue = tunic; // 0x1d8cf0 royal sky-blue
    const hJacketTrim = palette.createSurfaceMat({ color: 0x54bfff, roughness: 0.72, metalness: 0.06 });
    const hInnerShirt = palette.createSurfaceMat({ color: 0x824c24, roughness: 0.85, metalness: 0.03 });
    const hBeltBrown = palette.createSurfaceMat({ color: 0x4a2710, roughness: 0.72, metalness: 0.06 });
    const hBuckleSilver = palette.createSurfaceMat({ color: 0x9aa3b2, roughness: 0.34, metalness: 0.68 });
    const hStrapBrown = palette.createSurfaceMat({ color: 0x5c2e14, roughness: 0.76, metalness: 0.05 });
    const hPackFlap = palette.createSurfaceMat({ color: 0xdca036, roughness: 0.82, metalness: 0.04 });
    const hPackPocket = palette.createSurfaceMat({ color: 0xb46f18, roughness: 0.84, metalness: 0.04 });
    const hHairBrown = hatMat; // 0x4b240f deep chocolate brown
    const hHairOlive = featherMat; // 0xaab82c chartreuse-olive blonde
    const hNoseSkin = palette.createSurfaceMat({ color: 0xe6af87, roughness: 0.82, metalness: 0.04 });
    const hKneeOrange = palette.createSurfaceMat({ color: 0xe36c27, roughness: 0.56, metalness: 0.08 });
    const hKneeCapGray = palette.createSurfaceMat({ color: 0x5d6470, roughness: 0.65, metalness: 0.14 });
    const hBootLeather = palette.createSurfaceMat({ color: 0x7c461c, roughness: 0.74, metalness: 0.06 });
    const hBootCuff = palette.createSurfaceMat({ color: 0x8a5122, roughness: 0.76, metalness: 0.05 });
    const hBootSole = palette.createSurfaceMat({ color: 0x522b10, roughness: 0.86, metalness: 0.04 });
    const hRedAccent = palette.createSurfaceMat({ color: 0xd63329, roughness: 0.58, metalness: 0.08 });
    const hSwordGuard = palette.createSurfaceMat({ color: 0x8f4e27, roughness: 0.42, metalness: 0.52 });
    const hSwordBlade = palette.createSurfaceMat({ color: 0xc2bcb0, roughness: 0.3, metalness: 0.68 });
    const hSwordSpine = palette.createSurfaceMat({ color: 0x9a9181, roughness: 0.38, metalness: 0.58 });

    // 1A. Head, Ears, Nose, Smile & Asymmetric Split Hair
    const hHead = new THREE.Group();
    const hHeadCube = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.86, 0.86), skin);
    hHeadCube.position.set(0, 0.43, 0);
    hHeadCube.castShadow = true;

    const hEarL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.18), skin);
    hEarL.position.set(0.49, 0.37, -0.02);
    const hEarR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.18), skin);
    hEarR.position.set(-0.49, 0.37, -0.02);

    const hNose = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.06), hNoseSkin);
    hNose.position.set(0, 0.3, 0.455);

    hootSmileGroup = new THREE.Group();
    const smileBase = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, 0.035), mouthMat);
    smileBase.position.set(0, 0.175, 0.442);
    const smileTickL = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.038, 0.035), mouthMat);
    smileTickL.position.set(0.08, 0.2, 0.442);
    const smileTickR = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.038, 0.035), mouthMat);
    smileTickR.position.set(-0.08, 0.2, 0.442);
    hootSmileGroup.add(smileBase, smileTickL, smileTickR);

    // Dark Chocolate Brown Half (-X = character's right + slightly across forehead center)
    const brownCrown = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.94), hHairBrown);
    brownCrown.position.set(-0.22, 0.92, -0.01);
    brownCrown.castShadow = true;
    const brownBangCrest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.14), hHairBrown);
    brownBangCrest.position.set(-0.23, 0.76, 0.43);
    const brownBangCorner = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.14), hHairBrown);
    brownBangCorner.position.set(-0.42, 0.67, 0.42);
    const brownSideFront = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.26), hHairBrown);
    brownSideFront.position.set(-0.47, 0.66, 0.28);
    const brownSideburn = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.16), hHairBrown);
    brownSideburn.position.set(-0.47, 0.46, 0.18);
    const brownAboveEar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.5), hHairBrown);
    brownAboveEar.position.set(-0.47, 0.71, -0.06);
    const brownBehindEar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.54, 0.34), hHairBrown);
    brownBehindEar.position.set(-0.47, 0.46, -0.26);
    const brownBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.16), hHairBrown);
    brownBack.position.set(-0.25, 0.56, -0.42);

    // Olive-Chartreuse Half (+X = character's left, two-tier stepped crown + side + back)
    const oliveBackCrown = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.58), hHairOlive);
    oliveBackCrown.position.set(0.285, 0.91, -0.18);
    oliveBackCrown.castShadow = true;
    const oliveFrontCrown = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.36), hHairOlive);
    oliveFrontCrown.position.set(0.27, 0.87, 0.28);
    const oliveBangCorner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.14), hHairOlive);
    oliveBangCorner.position.set(0.4, 0.71, 0.41);
    const oliveBangInner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.13), hHairOlive);
    oliveBangInner.position.set(0.2, 0.76, 0.42);
    const oliveSideFront = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.24), hHairOlive);
    oliveSideFront.position.set(0.47, 0.65, 0.26);
    const oliveSideburn = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.15), hHairOlive);
    oliveSideburn.position.set(0.47, 0.45, 0.18);
    const oliveAboveEar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.5), hHairOlive);
    oliveAboveEar.position.set(0.47, 0.71, -0.06);
    const oliveBehindEar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.54, 0.34), hHairOlive);
    oliveBehindEar.position.set(0.47, 0.46, -0.26);
    const oliveBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.16), hHairOlive);
    oliveBack.position.set(0.25, 0.56, -0.42);

    hHead.add(
      hHeadCube,
      hEarL,
      hEarR,
      hNose,
      hootSmileGroup,
      brownCrown,
      brownBangCrest,
      brownBangCorner,
      brownSideFront,
      brownSideburn,
      brownAboveEar,
      brownBehindEar,
      brownBack,
      oliveBackCrown,
      oliveFrontCrown,
      oliveBangCorner,
      oliveBangInner,
      oliveSideFront,
      oliveSideburn,
      oliveAboveEar,
      oliveBehindEar,
      oliveBack,
    );
    regVariant('hoot_emerald', headGroup, hHead);

    // 1B. Upper Body: Brown Shirt + Belt + Buckle + Open Blue Jacket w/ Light-Blue Trim + Backpack
    const hBody = new THREE.Group();
    const hNeck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.4), skin);
    hNeck.position.set(0, 0.96, 0.02);

    const hShirt = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.88, 0.5), hInnerShirt);
    hShirt.position.set(0, 0.5, 0);
    hShirt.castShadow = true;

    const hBelt = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.11, 0.54), hBeltBrown);
    hBelt.position.set(0, 0.11, 0);
    const hBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), hBuckleSilver);
    hBuckle.position.set(0, 0.11, 0.27);

    const hJacketBack = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.84, 0.24), hJacketBlue);
    hJacketBack.position.set(0, 0.5, -0.15);
    hJacketBack.castShadow = true;
    const hJacketFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.84, 0.34), hJacketBlue);
    hJacketFrontL.position.set(0.305, 0.5, 0.12);
    hJacketFrontL.castShadow = true;
    const hJacketFrontR = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.84, 0.34), hJacketBlue);
    hJacketFrontR.position.set(-0.305, 0.5, 0.12);
    hJacketFrontR.castShadow = true;

    const hLapelL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.82, 0.06), hJacketTrim);
    hLapelL.position.set(0.175, 0.51, 0.285);
    const hLapelR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.82, 0.06), hJacketTrim);
    hLapelR.position.set(-0.175, 0.51, 0.285);

    const hCollarBack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.14), hJacketTrim);
    hCollarBack.position.set(0, 0.96, -0.2);
    const hCollarL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.42), hJacketTrim);
    hCollarL.position.set(0.34, 0.96, -0.02);
    const hCollarR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.42), hJacketTrim);
    hCollarR.position.set(-0.34, 0.96, -0.02);

    const hHemBack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.09, 0.26), hJacketTrim);
    hHemBack.position.set(0, 0.055, -0.15);
    const hHemL = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.09, 0.35), hJacketTrim);
    hHemL.position.set(0.305, 0.055, 0.125);
    const hHemR = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.09, 0.35), hJacketTrim);
    hHemR.position.set(-0.305, 0.055, 0.125);

    // Ochre Adventure Backpack + Overhanging Lid + Lower Pocket + Brown Straps
    const hPackMain = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.64, 0.26), pack);
    hPackMain.position.set(0, 0.5, -0.4);
    hPackMain.castShadow = true;
    const hPackLid = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.2, 0.32), hPackFlap);
    hPackLid.position.set(0, 0.76, -0.41);
    hPackLid.castShadow = true;
    const hPackPouch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.11), hPackPocket);
    hPackPouch.position.set(0, 0.34, -0.55);

    const hStrapTopL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.56), hStrapBrown);
    hStrapTopL.position.set(0.31, 0.93, 0);
    const hStrapTopR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.56), hStrapBrown);
    hStrapTopR.position.set(-0.31, 0.93, 0);
    const hStrapFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.08), hStrapBrown);
    hStrapFrontL.position.set(0.31, 0.62, 0.29);
    const hStrapFrontR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.08), hStrapBrown);
    hStrapFrontR.position.set(-0.31, 0.62, 0.29);
    const hWaistStrap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 0.3), hStrapBrown);
    hWaistStrap.position.set(0, 0.24, -0.22);

    hBody.add(
      hNeck,
      hShirt,
      hBelt,
      hBuckle,
      hJacketBack,
      hJacketFrontL,
      hJacketFrontR,
      hLapelL,
      hLapelR,
      hCollarBack,
      hCollarL,
      hCollarR,
      hHemBack,
      hHemL,
      hHemR,
      hPackMain,
      hPackLid,
      hPackPouch,
      hStrapTopL,
      hStrapTopR,
      hStrapFrontL,
      hStrapFrontR,
      hWaistStrap,
    );
    regVariant('hoot_emerald', upperBody, hBody);

    // 1C. Articulated Legs (Gray Pants + Orange Knee Joints + Cuffed Brown Boots)
    for (const leg of [leftLeg, rightLeg]) {
      const hLegGroup = new THREE.Group();
      const hThigh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.34), pants);
      hThigh.position.set(0, -0.18, 0);
      hThigh.castShadow = true;

      const hKneeJoint = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.16, 0.26), hKneeOrange);
      hKneeJoint.position.set(0, -0.435, 0.01);
      const hKneePins = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.1), hKneeCapGray);
      hKneePins.position.set(0, -0.435, 0);

      const hShin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.19, 0.34), pants);
      hShin.position.set(0, -0.59, 0);
      hShin.castShadow = true;

      const hCuff = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.11, 0.37), hBootCuff);
      hCuff.position.set(0, -0.73, 0.01);
      const hBoot = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.19, 0.46), hBootLeather);
      hBoot.position.set(0, -0.875, 0.05);
      hBoot.castShadow = true;
      const hSole = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.48), hBootSole);
      hSole.position.set(0, -1.005, 0.05);

      hLegGroup.add(hThigh, hKneeJoint, hKneePins, hShin, hCuff, hBoot, hSole);
      regVariant('hoot_emerald', leg, hLegGroup);
    }

    // 1D. Articulated Sleeved Arms + Light-Blue Cuffs + Hands w/ Red Accents + Red-Hilted Broadsword
    for (const [arm, dir] of [
      [leftArm, 1],
      [rightArm, -1],
    ] as const) {
      const hArmGroup = new THREE.Group();
      const hUpperSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), hJacketBlue);
      hUpperSleeve.position.set(0, -0.14, 0);
      hUpperSleeve.castShadow = true;

      const hForearm = new THREE.Group();
      hForearm.position.set(0, -0.28, 0);
      hForearm.rotation.x = -0.22;

      const hLowerSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.3), hJacketBlue);
      hLowerSleeve.position.set(0, -0.12, 0);
      const hSleeveCuff = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.1, 0.33), hJacketTrim);
      hSleeveCuff.position.set(0, -0.24, 0);
      const hHand = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.22, 0.25), skin);
      hHand.position.set(0, -0.37, 0);
      const hThumb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.1), skin);
      hThumb.position.set(dir * -0.11, -0.33, 0.11);
      const hHandRed = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.09), hRedAccent);
      hHandRed.position.set(dir * -0.09, -0.34, 0.08);

      hForearm.add(hLowerSleeve, hSleeveCuff, hHand, hThumb, hHandRed);
      hArmGroup.add(hUpperSleeve, hForearm);

      if (dir === -1) {
        hootShowcaseSword = new THREE.Group();
        hootShowcaseSword.position.set(0, -0.39, 0.08);
        hootShowcaseSword.rotation.set(Math.PI * 0.38, 0, -0.08);

        const sPommel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.11), hSwordGuard);
        sPommel.position.y = -0.26;
        const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.08), hRedAccent);
        sGrip.position.y = -0.06;
        const sGuard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.12), hSwordGuard);
        sGuard.position.y = 0.14;
        const sBladeMain = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.92, 0.055), hSwordBlade);
        sBladeMain.position.y = 0.63;
        sBladeMain.castShadow = true;
        const sBladeSpine = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.88, 0.07), hSwordSpine);
        sBladeSpine.position.y = 0.62;
        const sBladeTip = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.2, 0.045), hSwordBlade);
        sBladeTip.position.y = 1.15;
        const sBladePoint = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.035), hSwordBlade);
        sBladePoint.position.y = 1.27;

        hootShowcaseSword.add(sPommel, sGrip, sGuard, sBladeMain, sBladeSpine, sBladeTip, sBladePoint);
        hForearm.add(hootShowcaseSword);
      }

      regVariant('hoot_emerald', arm, hArmGroup);
    }
  }

  // --- 2. ARIA (Blocky Female Adventurer & Penerjemah Agung): Layered Forest-Teal Hijab + Green Tunic + Crossbody Strap & Pouch + Cuffed Boots + Realistic Steel Ranger Shortsword ---
  let ariaSmileGroup!: THREE.Group;
  let ariaShowcaseSword!: THREE.Group;
  {
    const aHijabMain = hatMat; // 0x245949 deep forest pine-teal
    const aHijabInner = palette.createSurfaceMat({ color: 0x1b4538, roughness: 0.86, metalness: 0.03 });
    const aHijabFold = palette.createSurfaceMat({ color: 0x2f6e5a, roughness: 0.8, metalness: 0.04 });
    const aTunicGreen = tunic; // 0x5d8d2d fresh leaf/moss green
    const aTunicDark = pants; // 0x4c7623 deep leaf-green trim & cuffs
    const aTunicLight = palette.createSurfaceMat({ color: 0x6ea338, roughness: 0.82, metalness: 0.04 });
    const aLeather = pack; // 0x7a441e warm chestnut brown
    const aStrap = palette.createSurfaceMat({ color: 0x874d24, roughness: 0.76, metalness: 0.05 });
    const aBootCuffMat = palette.createSurfaceMat({ color: 0x8f5327, roughness: 0.74, metalness: 0.05 });
    const aBootSoleMat = palette.createSurfaceMat({ color: 0x4c280f, roughness: 0.86, metalness: 0.04 });
    const aBuckleMat = palette.createSurfaceMat({ color: 0xd6b87c, roughness: 0.4, metalness: 0.42 });
    const aNoseSkin = palette.createSurfaceMat({ color: 0xe6af87, roughness: 0.82, metalness: 0.04 });
    const aBlushMat = palette.createSurfaceMat({ color: 0xf1a188, roughness: 0.85, metalness: 0.02 });
    const aLipMat = palette.getMat(0x7c3e2b, 'matte');
    const aBladeMat = palette.createSurfaceMat({ color: 0xd5dde8, roughness: 0.25, metalness: 0.8 });
    const aBladeSpineMat = palette.createSurfaceMat({ color: 0x9aa4b2, roughness: 0.34, metalness: 0.68 });
    const aBrassGuardMat = palette.createSurfaceMat({ color: 0xc9963b, roughness: 0.35, metalness: 0.65 });

    // 2A. Head, Feminine Face Features & Multi-Tier Stepped Voxel Hijab
    const aHead = new THREE.Group();
    const aHeadCube = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.84, 0.84), skin);
    aHeadCube.position.set(0, 0.43, 0);
    aHeadCube.castShadow = true;

    const aNose = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.045), aNoseSkin);
    aNose.position.set(0, 0.295, 0.438);

    const aCheekL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.02), aBlushMat);
    aCheekL.position.set(0.28, 0.265, 0.42);
    const aCheekR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.02), aBlushMat);
    aCheekR.position.set(-0.28, 0.265, 0.42);

    const aLashL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.042, 0.03), eyeMat);
    aLashL.position.set(0.245, 0.495, 0.43);
    const aLashR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.042, 0.03), eyeMat);
    aLashR.position.set(-0.245, 0.495, 0.43);

    ariaSmileGroup = new THREE.Group();
    const aSmileBase = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.034, 0.034), aLipMat);
    aSmileBase.position.set(0, 0.18, 0.432);
    const aSmileCornerL = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.034, 0.034), aLipMat);
    aSmileCornerL.position.set(0.07, 0.2, 0.432);
    const aSmileCornerR = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.034, 0.034), aLipMat);
    aSmileCornerR.position.set(-0.07, 0.2, 0.432);
    ariaSmileGroup.add(aSmileBase, aSmileCornerL, aSmileCornerR);

    // Stepped Rounded Crown Dome
    const hCrownLow = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.22, 0.96), aHijabMain);
    hCrownLow.position.set(0, 0.77, -0.02);
    hCrownLow.castShadow = true;
    const hCrownMid = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.84), aHijabMain);
    hCrownMid.position.set(0, 0.91, -0.03);
    hCrownMid.castShadow = true;
    const hCrownTop = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.68), aHijabFold);
    hCrownTop.position.set(0, 0.985, -0.04);

    // Forehead Frame & Inner Rim
    const hForeheadInner = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.11, 0.12), aHijabInner);
    hForeheadInner.position.set(0, 0.7, 0.405);
    const hForeheadOuter = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.11, 0.13), aHijabMain);
    hForeheadOuter.position.set(0, 0.785, 0.42);
    const hCornerL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.12), aHijabMain);
    hCornerL.position.set(0.39, 0.7, 0.415);
    const hCornerR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.12), aHijabMain);
    hCornerR.position.set(-0.39, 0.7, 0.415);

    // Cheek Framing Panels (left & right)
    const hCheekWrapL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.6, 0.88), aHijabMain);
    hCheekWrapL.position.set(0.435, 0.43, -0.02);
    const hCheekWrapR = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.6, 0.88), aHijabMain);
    hCheekWrapR.position.set(-0.435, 0.43, -0.02);
    const hCheekOuterL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.68), aHijabFold);
    hCheekOuterL.position.set(0.505, 0.44, -0.04);
    const hCheekOuterR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.68), aHijabFold);
    hCheekOuterR.position.set(-0.505, 0.44, -0.04);
    const hCheekRimL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.11), aHijabInner);
    hCheekRimL.position.set(0.4, 0.42, 0.39);
    const hCheekRimR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.11), aHijabInner);
    hCheekRimR.position.set(-0.4, 0.42, 0.39);

    // Under-Chin Snug Band & Front Collar Shawl Drape
    const hChinInner = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.78), aHijabInner);
    hChinInner.position.set(0, 0.04, 0.02);
    const hShawlFront = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.13, 0.22), aHijabMain);
    hShawlFront.position.set(0, 0.0, 0.24);
    const hShawlTip = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.14), aHijabMain);
    hShawlTip.position.set(0, -0.06, 0.31);

    // Back Cascading Stepped Hijab Drape (matching back view reference)
    const hBackUpper = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.34, 0.24), aHijabMain);
    hBackUpper.position.set(0, 0.64, -0.39);
    hBackUpper.castShadow = true;
    const hBackMid = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.24), aHijabMain);
    hBackMid.position.set(0, 0.34, -0.39);
    hBackMid.castShadow = true;
    const hBackLow = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.22, 0.22), aHijabMain);
    hBackLow.position.set(0, 0.1, -0.37);
    const hBackTail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.18), aHijabInner);
    hBackTail.position.set(0, -0.02, -0.34);
    const hBackFoldL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.06), aHijabFold);
    hBackFoldL.position.set(0.24, 0.36, -0.5);
    const hBackFoldR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.06), aHijabFold);
    hBackFoldR.position.set(-0.24, 0.36, -0.5);

    aHead.add(
      aHeadCube,
      aNose,
      aCheekL,
      aCheekR,
      aLashL,
      aLashR,
      ariaSmileGroup,
      hCrownLow,
      hCrownMid,
      hCrownTop,
      hForeheadInner,
      hForeheadOuter,
      hCornerL,
      hCornerR,
      hCheekWrapL,
      hCheekWrapR,
      hCheekOuterL,
      hCheekOuterR,
      hCheekRimL,
      hCheekRimR,
      hChinInner,
      hShawlFront,
      hShawlTip,
      hBackUpper,
      hBackMid,
      hBackLow,
      hBackTail,
      hBackFoldL,
      hBackFoldR,
    );
    regVariant('aria_sky', headGroup, aHead);

    // 2B. Upper Body: Leaf-Green Tunic + Flared A-Line Skirt Hem + Belt + Buckle + Diagonal Strap + Back Pouch
    const aBody = new THREE.Group();
    const aNeckBase = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.44), aHijabInner);
    aNeckBase.position.set(0, 0.94, 0);

    const aTorso = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.78, 0.48), aTunicGreen);
    aTorso.position.set(0, 0.55, 0);
    aTorso.castShadow = true;

    const aShoulderYoke = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.5), aTunicLight);
    aShoulderYoke.position.set(0, 0.86, 0);

    // Flared A-Line Tunic Skirt
    const aSkirtTop = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.18, 0.54), aTunicGreen);
    aSkirtTop.position.set(0, 0.11, 0);
    aSkirtTop.castShadow = true;
    const aSkirtHem = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.58), aTunicGreen);
    aSkirtHem.position.set(0, -0.07, 0);
    aSkirtHem.castShadow = true;
    const aSkirtTrimFront = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.04), aTunicDark);
    aSkirtTrimFront.position.set(0, -0.04, 0.285);
    const aSkirtTrimBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.04), aTunicDark);
    aSkirtTrimBack.position.set(0, -0.04, -0.285);

    // Waist Belt & Tan/Brass Square Buckle
    const aBelt = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.11, 0.54), aLeather);
    aBelt.position.set(0, 0.22, 0);
    const aBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.06), aBuckleMat);
    aBuckle.position.set(0, 0.22, 0.275);
    const aBuckleInner = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.07), aLeather);
    aBuckleInner.position.set(0, 0.22, 0.28);

    // Crossbody Leather Strap (from left shoulder +X down to right belt -X, front & back)
    const aStrapFront = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.88, 0.055), aStrap);
    aStrapFront.position.set(0, 0.57, 0.255);
    aStrapFront.rotation.z = -0.72;
    const aStrapTop = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.52), aStrap);
    aStrapTop.position.set(0.29, 0.96, 0);
    const aStrapBack = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.88, 0.055), aStrap);
    aStrapBack.position.set(0, 0.57, -0.255);
    aStrapBack.rotation.z = -0.72;

    // Back Right Belt Leather Pouch (clearly visible in back turnaround)
    const aBackPouchGroup = new THREE.Group();
    aBackPouchGroup.position.set(-0.24, 0.17, -0.32);
    const aPouchBody = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.13), aLeather);
    aPouchBody.castShadow = true;
    const aPouchFlap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.15), aStrap);
    aPouchFlap.position.set(0, 0.07, -0.01);
    const aPouchButton = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), aBuckleMat);
    aPouchButton.position.set(0, 0.02, -0.08);
    aBackPouchGroup.add(aPouchBody, aPouchFlap, aPouchButton);

    aBody.add(
      aNeckBase,
      aTorso,
      aShoulderYoke,
      aSkirtTop,
      aSkirtHem,
      aSkirtTrimFront,
      aSkirtTrimBack,
      aBelt,
      aBuckle,
      aBuckleInner,
      aStrapFront,
      aStrapTop,
      aStrapBack,
      aBackPouchGroup,
    );
    regVariant('aria_sky', upperBody, aBody);

    // 2C. Articulated Legs + Knee Band + Tall Cuffed Chestnut-Brown Boots
    for (const leg of [leftLeg, rightLeg]) {
      const aLegGroup = new THREE.Group();
      const aUpperLeg = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.24, 0.3), aTunicDark);
      aUpperLeg.position.set(0, -0.12, 0);
      const aKneeSkin = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.22, 0.28), skin);
      aKneeSkin.position.set(0, -0.33, 0);
      aKneeSkin.castShadow = true;
      const aBootCuff = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, 0.36), aBootCuffMat);
      aBootCuff.position.set(0, -0.47, 0.01);
      const aBootShaft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.34), aLeather);
      aBootShaft.position.set(0, -0.66, 0.01);
      aBootShaft.castShadow = true;
      const aBootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.45), aLeather);
      aBootFoot.position.set(0, -0.89, 0.05);
      aBootFoot.castShadow = true;
      const aBootSole = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.47), aBootSoleMat);
      aBootSole.position.set(0, -1.01, 0.05);

      aLegGroup.add(aUpperLeg, aKneeSkin, aBootCuff, aBootShaft, aBootFoot, aBootSole);
      regVariant('aria_sky', leg, aLegGroup);
    }

    // 2D. Articulated Green-Sleeved Arms + Cuffs + Feminine Hands + Summonable Kitab Rune
    for (const [arm, dir] of [
      [leftArm, 1],
      [rightArm, -1],
    ] as const) {
      const aArmGroup = new THREE.Group();
      const aUpperSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.34, 0.28), aTunicGreen);
      aUpperSleeve.position.set(0, -0.14, 0);
      aUpperSleeve.castShadow = true;

      const aForearm = new THREE.Group();
      aForearm.position.set(0, -0.28, 0);
      aForearm.rotation.x = -0.18;

      const aLowerSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.26), aTunicGreen);
      aLowerSleeve.position.set(0, -0.11, 0);
      const aSleeveCuff = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.08, 0.29), aTunicDark);
      aSleeveCuff.position.set(0, -0.22, 0);
      const aHand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), skin);
      aHand.position.set(0, -0.34, 0);
      const aThumb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.09), skin);
      aThumb.position.set(dir * -0.1, -0.31, 0.1);

      aForearm.add(aLowerSleeve, aSleeveCuff, aHand, aThumb);
      aArmGroup.add(aUpperSleeve, aForearm);

      if (dir === -1) {
        // Realistic Sleek Steel Ranger Shortsword / Sabre
        ariaShowcaseSword = new THREE.Group();
        ariaShowcaseSword.position.set(0, -0.38, 0.08);
        ariaShowcaseSword.rotation.set(Math.PI * 0.38, 0, -0.06);

        const sPommel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.1), aBrassGuardMat);
        sPommel.position.y = -0.23;
        const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.3, 0.075), aLeather);
        sGrip.position.y = -0.05;
        const sGuard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 0.11), aBrassGuardMat);
        sGuard.position.y = 0.12;
        const sBladeMain = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.84, 0.048), aBladeMat);
        sBladeMain.position.y = 0.57;
        sBladeMain.castShadow = true;
        const sBladeSpine = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.8, 0.06), aBladeSpineMat);
        sBladeSpine.position.y = 0.56;
        const sBladeTip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.04), aBladeMat);
        sBladeTip.position.y = 1.05;
        const sBladePoint = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.03), aBladeMat);
        sBladePoint.position.y = 1.16;

        ariaShowcaseSword.add(sPommel, sGrip, sGuard, sBladeMain, sBladeSpine, sBladeTip, sBladePoint);
        ariaShowcaseSword.visible = false;
        aForearm.add(ariaShowcaseSword);
      }

      regVariant('aria_sky', arm, aArmGroup);
    }
  }

  // --- 3. KARSA (Blocky Vanguard Brawler): Spiky Brown Hair + Ice-Blue Steel Chestplate & Pauldrons + Yellow Sleeves + Steel Knee Guards + Realistic Steel Battle Axe ---
  let karsaSmileGroup!: THREE.Group;
  let karsaShowcaseAxe!: THREE.Group;
  {
    const kArmorBlueMat = tunic; // 0x8db6de steel ice-blue armor
    const kArmorTrimMat = palette.createSurfaceMat({ color: 0x628cb8, roughness: 0.36, metalness: 0.48 });
    const kArmorLightMat = palette.createSurfaceMat({ color: 0xb6d6f4, roughness: 0.3, metalness: 0.52 });
    const kPantsMat = pants; // 0x262e38 dark charcoal navy
    const kHairMat = hatMat; // 0x66381b warm spiky chestnut
    const kHairDarkMat = palette.createSurfaceMat({ color: 0x4d2812, roughness: 0.86, metalness: 0.04 });
    const kYellowMat = pack; // 0xf2be22 golden-yellow tunic sleeves & collar
    const kYellowShadeMat = palette.createSurfaceMat({ color: 0xd9a318, roughness: 0.8, metalness: 0.04 });
    const kBeltMat = palette.createSurfaceMat({ color: 0x3b2f26, roughness: 0.76, metalness: 0.06 });
    const kBuckleMat = palette.createSurfaceMat({ color: 0x9aa3b2, roughness: 0.34, metalness: 0.68 });
    const kBootLeatherMat = palette.createSurfaceMat({ color: 0x7c461c, roughness: 0.74, metalness: 0.06 });
    const kBootCuffMat = palette.createSurfaceMat({ color: 0x8f5327, roughness: 0.76, metalness: 0.05 });
    const kBootSoleMat = palette.createSurfaceMat({ color: 0x4c280f, roughness: 0.86, metalness: 0.04 });
    const kNoseSkinMat = palette.createSurfaceMat({ color: 0xe6af87, roughness: 0.82, metalness: 0.04 });

    // 3A. Head, Ears, Nose, Determined Smirk & Messy Spiky Chestnut Hair
    const kHead = new THREE.Group();
    const kHeadCube = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.86, 0.86), skin);
    kHeadCube.position.set(0, 0.43, 0);
    kHeadCube.castShadow = true;

    const kEarL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.18), skin);
    kEarL.position.set(0.49, 0.37, -0.02);
    const kEarR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.18), skin);
    kEarR.position.set(-0.49, 0.37, -0.02);

    const kNose = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.055), kNoseSkinMat);
    kNose.position.set(0, 0.295, 0.452);

    karsaSmileGroup = new THREE.Group();
    const kSmileMain = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, 0.035), mouthMat);
    kSmileMain.position.set(0, 0.178, 0.442);
    const kSmileTick = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.034, 0.035), mouthMat);
    kSmileTick.position.set(-0.08, 0.198, 0.442);
    karsaSmileGroup.add(kSmileMain, kSmileTick);

    // Messy Multi-Spike Hair Crown, Jagged Bangs, Side Tufts & Spiky Back
    const kHairCrown = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.9), kHairMat);
    kHairCrown.position.set(0, 0.87, -0.02);
    kHairCrown.castShadow = true;

    const kSpikeC = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), kHairMat);
    kSpikeC.position.set(0.02, 1.03, 0.06);
    kSpikeC.rotation.set(0.15, 0.2, -0.1);
    const kSpikeTL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.22), kHairMat);
    kSpikeTL.position.set(0.26, 1.0, 0.04);
    kSpikeTL.rotation.z = -0.34;
    const kSpikeTR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.22), kHairMat);
    kSpikeTR.position.set(-0.26, 1.0, 0.06);
    kSpikeTR.rotation.z = 0.32;
    const kSpikeFL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.2), kHairMat);
    kSpikeFL.position.set(0.2, 0.94, 0.34);
    kSpikeFL.rotation.set(0.32, 0, -0.18);
    const kSpikeFR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), kHairMat);
    kSpikeFR.position.set(-0.18, 0.95, 0.32);
    kSpikeFR.rotation.set(0.28, 0, 0.22);
    const kSpikeBL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), kHairDarkMat);
    kSpikeBL.position.set(0.24, 0.97, -0.26);
    kSpikeBL.rotation.set(-0.32, 0, -0.24);
    const kSpikeBR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), kHairDarkMat);
    kSpikeBR.position.set(-0.24, 0.97, -0.26);
    kSpikeBR.rotation.set(-0.32, 0, 0.24);

    // Jagged Forehead Bangs (leaving eyebrows clearly visible)
    const kBangL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.13), kHairMat);
    kBangL.position.set(0.26, 0.74, 0.42);
    const kBangMid = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.13), kHairMat);
    kBangMid.position.set(-0.02, 0.75, 0.43);
    const kBangR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.13), kHairMat);
    kBangR.position.set(-0.32, 0.73, 0.42);

    // Side Hair & Outward Ear-Top Tufts
    const kSideL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.66), kHairMat);
    kSideL.position.set(0.47, 0.62, -0.06);
    const kSideR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.66), kHairMat);
    kSideR.position.set(-0.47, 0.62, -0.06);
    const kTuftL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.16), kHairMat);
    kTuftL.position.set(0.53, 0.72, -0.04);
    kTuftL.rotation.z = -0.35;
    const kTuftR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.16), kHairMat);
    kTuftR.position.set(-0.53, 0.72, -0.04);
    kTuftR.rotation.z = 0.35;
    const kSideBehindL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.28), kHairDarkMat);
    kSideBehindL.position.set(0.47, 0.39, -0.26);
    const kSideBehindR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.28), kHairDarkMat);
    kSideBehindR.position.set(-0.47, 0.39, -0.26);

    // Spiky Back Hair Layer
    const kBackMain = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.56, 0.18), kHairMat);
    kBackMain.position.set(0, 0.54, -0.41);
    kBackMain.castShadow = true;
    const kBackLower = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.14), kHairDarkMat);
    kBackLower.position.set(0, 0.24, -0.39);
    const kBackSpikeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.16), kHairMat);
    kBackSpikeL.position.set(0.41, 0.54, -0.42);
    kBackSpikeL.rotation.z = -0.35;
    const kBackSpikeR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.16), kHairMat);
    kBackSpikeR.position.set(-0.41, 0.54, -0.42);
    kBackSpikeR.rotation.z = 0.35;

    kHead.add(
      kHeadCube,
      kEarL,
      kEarR,
      kNose,
      karsaSmileGroup,
      kHairCrown,
      kSpikeC,
      kSpikeTL,
      kSpikeTR,
      kSpikeFL,
      kSpikeFR,
      kSpikeBL,
      kSpikeBR,
      kBangL,
      kBangMid,
      kBangR,
      kSideL,
      kSideR,
      kTuftL,
      kTuftR,
      kSideBehindL,
      kSideBehindR,
      kBackMain,
      kBackLower,
      kBackSpikeL,
      kBackSpikeR,
    );
    regVariant('karsa_crimson', headGroup, kHead);

    // 3B. Upper Body: Yellow Collar + Segmented Ice-Blue Steel Chestplate + Belt & Buckle + Steel Hip Tassets
    const kBody = new THREE.Group();
    const kNeck = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.4), skin);
    kNeck.position.set(0, 0.97, 0.01);
    const kYellowCollar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.46), kYellowMat);
    kYellowCollar.position.set(0, 0.89, 0);

    const kInnerCore = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.74, 0.48), kPantsMat);
    kInnerCore.position.set(0, 0.49, 0);

    // Main Steel Chestplate & Backplate
    const kChestShell = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.64, 0.56), kArmorBlueMat);
    kChestShell.position.set(0, 0.58, 0);
    kChestShell.castShadow = true;

    const kChestRidge = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.06), kArmorLightMat);
    kChestRidge.position.set(0, 0.66, 0.285);
    const kAbPlate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.05), kArmorTrimMat);
    kAbPlate.position.set(0, 0.39, 0.28);
    const kNeckTrim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.58), kArmorTrimMat);
    kNeckTrim.position.set(0, 0.88, 0);

    const kBackPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.5, 0.06), kArmorLightMat);
    kBackPlate.position.set(0, 0.59, -0.285);
    const kBackSpine = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.07), kArmorTrimMat);
    kBackSpine.position.set(0, 0.58, -0.288);

    // Dark Waist Belt & Metallic Buckle
    const kBelt = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.11, 0.58), kBeltMat);
    kBelt.position.set(0, 0.2, 0);
    const kBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.06), kBuckleMat);
    kBuckle.position.set(0, 0.2, 0.295);

    // Flared Steel Hip Tassets (Left, Right, and Back — matching both front & back turnarounds!)
    const kTassetL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.25, 0.58), kArmorBlueMat);
    kTassetL.position.set(0.38, 0.05, 0);
    kTassetL.rotation.z = 0.14;
    const kTassetTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.06, 0.59), kArmorTrimMat);
    kTassetTrimL.position.set(0.395, -0.05, 0);
    kTassetTrimL.rotation.z = 0.14;

    const kTassetR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.25, 0.58), kArmorBlueMat);
    kTassetR.position.set(-0.38, 0.05, 0);
    kTassetR.rotation.z = -0.14;
    const kTassetTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.06, 0.59), kArmorTrimMat);
    kTassetTrimR.position.set(-0.395, -0.05, 0);
    kTassetTrimR.rotation.z = -0.14;

    const kTassetBack = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.24, 0.14), kArmorBlueMat);
    kTassetBack.position.set(0, 0.06, -0.26);
    kTassetBack.rotation.x = 0.12;
    const kTassetBackTrim = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.15), kArmorTrimMat);
    kTassetBackTrim.position.set(0, -0.04, -0.27);
    kTassetBackTrim.rotation.x = 0.12;

    kBody.add(
      kNeck,
      kYellowCollar,
      kInnerCore,
      kChestShell,
      kChestRidge,
      kAbPlate,
      kNeckTrim,
      kBackPlate,
      kBackSpine,
      kBelt,
      kBuckle,
      kTassetL,
      kTassetTrimL,
      kTassetR,
      kTassetTrimR,
      kTassetBack,
      kTassetBackTrim,
    );
    regVariant('karsa_crimson', upperBody, kBody);

    // 3C. Articulated Legs: Dark Charcoal Trousers + Steel Knee Guards + Brown Leather Boots
    for (const leg of [leftLeg, rightLeg]) {
      const kLegGroup = new THREE.Group();
      const kThigh = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.38, 0.34), kPantsMat);
      kThigh.position.set(0, -0.18, 0);
      kThigh.castShadow = true;

      const kKneePlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.1), kArmorBlueMat);
      kKneePlate.position.set(0, -0.43, 0.155);
      const kKneeCenter = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.05), kArmorLightMat);
      kKneeCenter.position.set(0, -0.43, 0.195);

      const kShin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.34), kPantsMat);
      kShin.position.set(0, -0.58, 0);
      kShin.castShadow = true;

      const kBootCuff = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.11, 0.37), kBootCuffMat);
      kBootCuff.position.set(0, -0.74, 0.01);
      const kBootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.19, 0.46), kBootLeatherMat);
      kBootFoot.position.set(0, -0.88, 0.05);
      kBootFoot.castShadow = true;
      const kBootSole = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.48), kBootSoleMat);
      kBootSole.position.set(0, -1.005, 0.05);

      kLegGroup.add(kThigh, kKneePlate, kKneeCenter, kShin, kBootCuff, kBootFoot, kBootSole);
      regVariant('karsa_crimson', leg, kLegGroup);
    }

    // 3D. Articulated Arms: Steel Shoulder Pauldrons + Golden-Yellow Sleeves + Steel Wrist Cuffs + Hands + Summonable Mining Pickaxe
    for (const [arm, dir] of [
      [leftArm, 1],
      [rightArm, -1],
    ] as const) {
      const kArmGroup = new THREE.Group();

      const kPauldron = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.21, 0.38), kArmorBlueMat);
      kPauldron.position.set(dir * 0.03, -0.03, 0);
      kPauldron.castShadow = true;
      const kPauldronTop = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.3), kArmorLightMat);
      kPauldronTop.position.set(dir * 0.02, 0.09, 0);
      const kPauldronRim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.4), kArmorTrimMat);
      kPauldronRim.position.set(dir * 0.2, -0.07, 0);

      const kUpperSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.25, 0.3), kYellowMat);
      kUpperSleeve.position.set(0, -0.2, 0);
      kUpperSleeve.castShadow = true;

      const kForearm = new THREE.Group();
      kForearm.position.set(0, -0.3, 0);
      kForearm.rotation.x = -0.2;

      const kLowerSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.2, 0.29), kYellowShadeMat);
      kLowerSleeve.position.set(0, -0.1, 0);
      const kWristCuff = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.32), kArmorBlueMat);
      kWristCuff.position.set(0, -0.22, 0);
      const kHand = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.21, 0.25), skin);
      kHand.position.set(0, -0.35, 0);
      const kThumb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.1), skin);
      kThumb.position.set(dir * -0.11, -0.31, 0.11);

      kForearm.add(kLowerSleeve, kWristCuff, kHand, kThumb);
      kArmGroup.add(kPauldron, kPauldronTop, kPauldronRim, kUpperSleeve, kForearm);

      if (dir === -1) {
        // Realistic Steel Knight's Battle Axe (Kapak Tempur Baja)
        karsaShowcaseAxe = new THREE.Group();
        karsaShowcaseAxe.position.set(0, -0.38, 0.1);
        karsaShowcaseAxe.rotation.set(Math.PI * 0.4, 0, -0.05);

        const aShaft = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.12, 0.09), kBootLeatherMat);
        aShaft.position.y = 0.28;
        const aPommel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.12), kBuckleMat);
        aPommel.position.y = -0.26;
        const aCollar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.15), kBuckleMat);
        aCollar.position.y = 0.68;
        const aHeadCenter = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.14), steelMat);
        aHeadCenter.position.y = 0.7;
        const aBladeMain = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.44, 0.36), steelMat);
        aBladeMain.position.set(0, 0.72, 0.22);
        aBladeMain.castShadow = true;
        const aBladeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.48, 0.11), kArmorLightMat);
        aBladeEdge.position.set(0, 0.72, 0.4);
        const aBackSpike = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.14, 0.18), kArmorTrimMat);
        aBackSpike.position.set(0, 0.72, -0.14);

        karsaShowcaseAxe.add(aShaft, aPommel, aCollar, aHeadCenter, aBladeMain, aBladeEdge, aBackSpike);
        karsaShowcaseAxe.visible = false;
        kForearm.add(karsaShowcaseAxe);
      }

      regVariant('karsa_crimson', arm, kArmGroup);
    }
  }

  // --- 4. RAKA (Character #3 — Scholar / Cendekiawan Petualang): Pointed Blue-Gold Wizard Hat + Glasses + Blue-Gold Robe + Leather Book + Realistic Hardwood-Steel Spear-Staff ---
  let rakaSmileGroup!: THREE.Group;
  let rakaShowcaseSpear!: THREE.Group;
  {
    const rRobeBlue = tunic; // 0x1b336b deep royal navy-blue
    const rRobeInner = palette.createSurfaceMat({ color: 0x122044, roughness: 0.85, metalness: 0.04 });
    const rRobeShade = palette.createSurfaceMat({ color: 0x152754, roughness: 0.84, metalness: 0.04 });
    const rGoldTrim = featherMat; // 0xf2be22 bright golden trim
    const rHairBrown = palette.createSurfaceMat({ color: 0x542c14, roughness: 0.86, metalness: 0.04 });
    const rGlassMat = palette.createSurfaceMat({ color: 0x221c1a, roughness: 0.42, metalness: 0.25 });
    const rBootPlum = pants; // 0x3e324a dark slate-plum boots
    const rBootSoleMat = palette.createSurfaceMat({ color: 0x211a29, roughness: 0.86, metalness: 0.04 });
    const rLeatherMat = pack; // 0x7a441e book leather & hardwood shaft
    const rNoseSkin = palette.createSurfaceMat({ color: 0xe6af87, roughness: 0.82, metalness: 0.04 });
    const rSteelSpearMat = palette.createSurfaceMat({ color: 0xd5dde8, roughness: 0.25, metalness: 0.8 });
    const rSteelRidgeMat = palette.createSurfaceMat({ color: 0x64748b, roughness: 0.35, metalness: 0.7 });

    // 4A. Head, Ears, Square Glasses, Brown Hair & Tall Curved Blue-Gold Pointed Wizard Hat
    const rHead = new THREE.Group();
    const rHeadCube = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.84, 0.84), skin);
    rHeadCube.position.set(0, 0.43, 0);
    rHeadCube.castShadow = true;

    const rEarL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.16), skin);
    rEarL.position.set(0.48, 0.36, -0.02);
    const rEarR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.16), skin);
    rEarR.position.set(-0.48, 0.36, -0.02);

    const rNose = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.075, 0.048), rNoseSkin);
    rNose.position.set(0, 0.295, 0.442);

    rakaSmileGroup = new THREE.Group();
    const rSmileMain = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.032, 0.032), mouthMat);
    rSmileMain.position.set(0, 0.18, 0.436);
    const rSmileL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.032), mouthMat);
    rSmileL.position.set(0.075, 0.198, 0.436);
    const rSmileR = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.032), mouthMat);
    rSmileR.position.set(-0.075, 0.198, 0.436);
    rakaSmileGroup.add(rSmileMain, rSmileL, rSmileR);

    // Classic Rectangular Dark-Framed Glasses (matching Character #3 front view)
    const rGlasses = new THREE.Group();
    const rBridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.04), rGlassMat);
    rBridge.position.set(0, 0.45, 0.452);
    for (const side of [-1, 1]) {
      const gx = side * 0.195;
      const gTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.042, 0.045), rGlassMat);
      gTop.position.set(gx, 0.525, 0.452);
      const gBot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.042, 0.045), rGlassMat);
      gBot.position.set(gx, 0.315, 0.452);
      const gOut = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.24, 0.045), rGlassMat);
      gOut.position.set(gx + side * 0.125, 0.42, 0.452);
      const gIn = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.045), rGlassMat);
      gIn.position.set(gx - side * 0.12, 0.42, 0.452);
      const gArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.36), rGlassMat);
      gArm.position.set(side * 0.455, 0.46, 0.26);
      rGlasses.add(gTop, gBot, gOut, gIn, gArm);
    }
    rGlasses.add(rBridge);

    // Neat Dark Brown Hair under Hat Brim (front forehead corners, sideburns, full back hair)
    const rHairFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.12), rHairBrown);
    rHairFrontL.position.set(0.35, 0.67, 0.38);
    const rHairFrontR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.12), rHairBrown);
    rHairFrontR.position.set(-0.35, 0.67, 0.38);
    const rHairSideL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.68), rHairBrown);
    rHairSideL.position.set(0.45, 0.52, -0.06);
    const rHairSideR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.68), rHairBrown);
    rHairSideR.position.set(-0.45, 0.52, -0.06);
    const rHairBack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.18), rHairBrown);
    rHairBack.position.set(0, 0.46, -0.37);
    rHairBack.castShadow = true;

    // Tall Pointed Blue Wizard Hat with Wide Brim & Gold Band
    const rHatBrimMain = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 1.42), rRobeBlue);
    rHatBrimMain.position.set(0, 0.72, -0.02);
    rHatBrimMain.castShadow = true;
    const rHatBrimX = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 1.08), rRobeBlue);
    rHatBrimX.position.set(0, 0.72, -0.02);
    const rHatBrimZ = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.09, 1.56), rRobeBlue);
    rHatBrimZ.position.set(0, 0.72, -0.02);

    const rHatBase = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.15, 0.86), rRobeBlue);
    rHatBase.position.set(0, 0.83, -0.02);
    const rHatGoldBand = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.13, 0.9), rGoldTrim);
    rHatGoldBand.position.set(0, 0.95, -0.02);
    const rHatTier1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 0.72), rRobeBlue);
    rHatTier1.position.set(0, 1.09, -0.03);
    rHatTier1.castShadow = true;
    const rHatTier2 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.56), rRobeBlue);
    rHatTier2.position.set(0, 1.26, -0.06);
    const rHatTier3 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.17, 0.4), rRobeBlue);
    rHatTier3.position.set(0, 1.42, -0.1);
    const rHatTier4 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.26), rRobeBlue);
    rHatTier4.position.set(0, 1.57, -0.15);
    const rHatTip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), rRobeShade);
    rHatTip.position.set(0, 1.69, -0.2);

    rHead.add(
      rHeadCube,
      rEarL,
      rEarR,
      rNose,
      rakaSmileGroup,
      rGlasses,
      rHairFrontL,
      rHairFrontR,
      rHairSideL,
      rHairSideR,
      rHairBack,
      rHatBrimMain,
      rHatBrimX,
      rHatBrimZ,
      rHatBase,
      rHatGoldBand,
      rHatTier1,
      rHatTier2,
      rHatTier3,
      rHatTier4,
      rHatTip,
    );
    regVariant('raka_gold', headGroup, rHead);

    // 4B. Upper Body: Long Flared Royal-Blue Robe + Golden V-Collar + Split Front Trim & Gold Hem
    const rBody = new THREE.Group();
    const rNeck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.38), skin);
    rNeck.position.set(0, 0.96, 0.01);

    const rInnerTunic = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.18, 0.48), rRobeInner);
    rInnerTunic.position.set(0, 0.26, 0);

    const rChest = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.72, 0.56), rRobeBlue);
    rChest.position.set(0, 0.59, 0);
    rChest.castShadow = true;

    // Golden V-Neck Collar & Back Collar Trim
    const rCollarVL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.06), rGoldTrim);
    rCollarVL.position.set(0.14, 0.72, 0.285);
    rCollarVL.rotation.z = -0.58;
    const rCollarVR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.06), rGoldTrim);
    rCollarVR.position.set(-0.14, 0.72, 0.285);
    rCollarVR.rotation.z = 0.58;
    const rCollarShoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.58), rGoldTrim);
    rCollarShoulderL.position.set(0.24, 0.92, 0);
    const rCollarShoulderR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.58), rGoldTrim);
    rCollarShoulderR.position.set(-0.24, 0.92, 0);
    const rCollarBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.07), rGoldTrim);
    rCollarBack.position.set(0, 0.9, -0.275);

    // Flared Front Split Robe Panels (Left & Right) + Vertical Gold Slit Trim
    const rSkirtFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.58), rRobeBlue);
    rSkirtFrontL.position.set(0.25, -0.05, 0.02);
    rSkirtFrontL.rotation.z = 0.09;
    rSkirtFrontL.castShadow = true;
    const rSkirtFrontR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.58), rRobeBlue);
    rSkirtFrontR.position.set(-0.25, -0.05, 0.02);
    rSkirtFrontR.rotation.z = -0.09;
    rSkirtFrontR.castShadow = true;

    const rSlitGoldL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.88, 0.055), rGoldTrim);
    rSlitGoldL.position.set(0.085, 0.06, 0.295);
    rSlitGoldL.rotation.z = 0.13;
    const rSlitGoldR = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.88, 0.055), rGoldTrim);
    rSlitGoldR.position.set(-0.085, 0.06, 0.295);
    rSlitGoldR.rotation.z = -0.13;

    // Gold Front Bottom Hem Borders
    const rHemFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.075, 0.6), rGoldTrim);
    rHemFrontL.position.set(0.28, -0.37, 0.02);
    rHemFrontL.rotation.z = 0.09;
    const rHemFrontR = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.075, 0.6), rGoldTrim);
    rHemFrontR.position.set(-0.28, -0.37, 0.02);
    rHemFrontR.rotation.z = -0.09;

    // Full Back Flared Robe & Back Gold Hem (matching Character #3 back turnaround)
    const rRobeBack = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.68, 0.24), rRobeBlue);
    rRobeBack.position.set(0, -0.05, -0.2);
    rRobeBack.rotation.x = 0.08;
    rRobeBack.castShadow = true;
    const rRobeBackHem = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.075, 0.26), rGoldTrim);
    rRobeBackHem.position.set(0, -0.37, -0.22);
    rRobeBackHem.rotation.x = 0.08;

    rBody.add(
      rNeck,
      rInnerTunic,
      rChest,
      rCollarVL,
      rCollarVR,
      rCollarShoulderL,
      rCollarShoulderR,
      rCollarBack,
      rSkirtFrontL,
      rSkirtFrontR,
      rSlitGoldL,
      rSlitGoldR,
      rHemFrontL,
      rHemFrontR,
      rRobeBack,
      rRobeBackHem,
    );
    regVariant('raka_gold', upperBody, rBody);

    // 4C. Legs & Dark Plum-Slate Boots under Robe Hem
    for (const leg of [leftLeg, rightLeg]) {
      const rLegGroup = new THREE.Group();
      const rTrouser = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.66, 0.32), rRobeInner);
      rTrouser.position.set(0, -0.32, 0);
      const rBootShaft = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.14, 0.35), rBootPlum);
      rBootShaft.position.set(0, -0.71, 0.01);
      const rBootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.19, 0.45), rBootPlum);
      rBootFoot.position.set(0, -0.87, 0.05);
      rBootFoot.castShadow = true;
      const rBootSole = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.07, 0.47), rBootSoleMat);
      rBootSole.position.set(0, -1.0, 0.05);
      rLegGroup.add(rTrouser, rBootShaft, rBootFoot, rBootSole);
      regVariant('raka_gold', leg, rLegGroup);
    }

    // 4D. Robe Sleeves with Gold Cuffs, Reference Leather Book (Left Hand) & Realistic Hardwood-Steel Spear-Staff (Right Hand)
    for (const [arm, dir] of [
      [leftArm, 1],
      [rightArm, -1],
    ] as const) {
      const rArmGroup = new THREE.Group();
      const rUpperSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.31), rRobeBlue);
      rUpperSleeve.position.set(0, -0.14, 0);
      rUpperSleeve.castShadow = true;

      const rForearm = new THREE.Group();
      rForearm.position.set(0, -0.28, 0);
      rForearm.rotation.x = -0.18;

      const rLowerSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.33), rRobeShade);
      rLowerSleeve.position.set(0, -0.11, 0);
      const rGoldCuff = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.085, 0.35), rGoldTrim);
      rGoldCuff.position.set(0, -0.23, 0);
      const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.24), skin);
      rHand.position.set(0, -0.35, 0);
      const rThumb = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.095), skin);
      rThumb.position.set(dir * -0.1, -0.31, 0.1);

      rForearm.add(rLowerSleeve, rGoldCuff, rHand, rThumb);
      rArmGroup.add(rUpperSleeve, rForearm);

      if (dir === 1) {
        // Signature Leather-Bound Book tucked in Left Hand (exact Character #3 turnaround prop!)
        const rBook = new THREE.Group();
        rBook.position.set(0.08, -0.38, 0.08);
        rBook.rotation.set(0.18, 0.15, -0.1);
        const bCoverL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.26), rLeatherMat);
        bCoverL.castShadow = true;
        const bPages = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.22), owlCream);
        bPages.position.set(-0.02, 0, 0.01);
        const bSpineGold = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.07), rGoldTrim);
        bSpineGold.position.set(0.06, 0, 0.11);
        rBook.add(bCoverL, bPages, bSpineGold);
        rForearm.add(rBook);
      }

      if (dir === -1) {
        // Realistic Hardwood & Forged Steel Spear-Staff (Tombak Kayu & Mata Baja)
        rakaShowcaseSpear = new THREE.Group();
        rakaShowcaseSpear.position.set(0, -0.38, 0.09);
        rakaShowcaseSpear.rotation.set(Math.PI * 0.4, 0, -0.06);

        const pShaft = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.56, 0.075), rLeatherMat);
        pShaft.position.y = 0.26;
        pShaft.castShadow = true;
        const pButtCap = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.09, 0.095), rSteelRidgeMat);
        pButtCap.position.y = -0.5;
        const pCollar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.11), rGoldTrim);
        pCollar.position.y = 1.02;
        const pGuard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.1), rSteelRidgeMat);
        pGuard.position.y = 1.08;
        const pBladeBase = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.28, 0.045), rSteelSpearMat);
        pBladeBase.position.y = 1.24;
        const pBladeRidge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.06), rSteelRidgeMat);
        pBladeRidge.position.y = 1.26;
        const pBladeTip = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.16, 0.038), rSteelSpearMat);
        pBladeTip.position.y = 1.44;
        const pBladePoint = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.09, 0.03), rSteelSpearMat);
        pBladePoint.position.y = 1.54;

        rakaShowcaseSpear.add(
          pShaft,
          pButtCap,
          pCollar,
          pGuard,
          pBladeBase,
          pBladeRidge,
          pBladeTip,
          pBladePoint,
        );
        rakaShowcaseSpear.visible = false;
        rForearm.add(rakaShowcaseSpear);
      }

      regVariant('raka_gold', arm, rArmGroup);
    }
  }

  // --- 5. LUNA (Character #6 - Penjaga Alam): Pink Hair + Cyan Goggles + Pink/Yellow Jacket + Olive Cargo Pants + Flashlight + Wooden Recurve Bow ---
  let lunaSmileGroup!: THREE.Group;
  let lunaFlashlightProp!: THREE.Group;
  let lunaShowcaseBow!: THREE.Group;
  let lunaShowcaseArrow!: THREE.Group;
  {
    const lPinkHair = hatMat; // 0xe0488e vibrant magenta-pink hair
    const lPinkHairShade = palette.createSurfaceMat({ color: 0xc23175, roughness: 0.76, metalness: 0.04 });
    const lPinkJacket = tunic; // 0xe0488e front explorer jacket
    const lPinkJacketShade = palette.createSurfaceMat({ color: 0xc63578, roughness: 0.78, metalness: 0.05 });
    const lYellowBack = pack; // 0xf2be22 golden-yellow jacket back panel
    const lCharcoalShirt = palette.createSurfaceMat({ color: 0x262e38, roughness: 0.82, metalness: 0.06 });
    const lStrapTaupe = palette.createSurfaceMat({ color: 0x5c575e, roughness: 0.74, metalness: 0.1 });
    const lGoggleSilver = palette.createSurfaceMat({ color: 0x9aa4b4, roughness: 0.34, metalness: 0.65 });
    const lGoggleRim = palette.createSurfaceMat({ color: 0x677282, roughness: 0.44, metalness: 0.45 });
    const lGoggleLens = featherMat; // 0x7dd3fc sky-cyan glass lenses
    const lCargoOlive = pants; // 0x314a3f dark olive cargo trousers
    const lCargoShade = palette.createSurfaceMat({ color: 0x253a30, roughness: 0.82, metalness: 0.05 });
    const lBeltDark = palette.createSurfaceMat({ color: 0x2b2d34, roughness: 0.76, metalness: 0.1 });
    const lBuckleMat = palette.createSurfaceMat({ color: 0xa4adb9, roughness: 0.35, metalness: 0.68 });
    const lBootGray = palette.createSurfaceMat({ color: 0x3b424c, roughness: 0.76, metalness: 0.08 });
    const lBootSoleMat = palette.createSurfaceMat({ color: 0x1e2229, roughness: 0.88, metalness: 0.05 });
    const lNoseSkin = palette.createSurfaceMat({ color: 0xe6af87, roughness: 0.82, metalness: 0.04 });
    const lBlushMat = palette.createSurfaceMat({ color: 0xf1a188, roughness: 0.85, metalness: 0.02 });
    const lLipMat = palette.getMat(0x7c3e2b, 'matte');
    const lTorchYellow = palette.createSurfaceMat({ color: 0xfacc15, roughness: 0.42, metalness: 0.18 });
    const lTorchLens = palette.createSurfaceMat({ color: 0xfef08a, roughness: 0.2, metalness: 0.08 });
    const lWalnutWood = palette.createSurfaceMat({ color: 0x6b3e1e, roughness: 0.72, metalness: 0.06 });
    const lAshWood = palette.createSurfaceMat({ color: 0xa47148, roughness: 0.7, metalness: 0.05 });
    const lHornTip = palette.createSurfaceMat({ color: 0x2b211a, roughness: 0.65, metalness: 0.12 });
    const lBowString = palette.createSurfaceMat({ color: 0xe5dcc8, roughness: 0.8, metalness: 0.02 });
    const lArrowSteel = palette.createSurfaceMat({ color: 0xd5dde8, roughness: 0.26, metalness: 0.82 });

    // 5A. Head, Feminine Face Features, Pink Bob/Framing Hair & Forehead Cyan Goggles
    const lHead = new THREE.Group();
    const lHeadCube = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.84, 0.84), skin);
    lHeadCube.position.set(0, 0.43, 0);
    lHeadCube.castShadow = true;

    const lNose = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.045), lNoseSkin);
    lNose.position.set(0, 0.295, 0.438);

    const lCheekL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.02), lBlushMat);
    lCheekL.position.set(0.28, 0.265, 0.42);
    const lCheekR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.02), lBlushMat);
    lCheekR.position.set(-0.28, 0.265, 0.42);

    const lLashL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.042, 0.03), eyeMat);
    lLashL.position.set(0.245, 0.495, 0.43);
    const lLashR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.042, 0.03), eyeMat);
    lLashR.position.set(-0.245, 0.495, 0.43);

    lunaSmileGroup = new THREE.Group();
    const lSmileBase = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.034, 0.034), lLipMat);
    lSmileBase.position.set(0, 0.18, 0.432);
    const lSmileCornerL = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.034, 0.034), lLipMat);
    lSmileCornerL.position.set(0.07, 0.2, 0.432);
    const lSmileCornerR = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.034, 0.034), lLipMat);
    lSmileCornerR.position.set(-0.07, 0.2, 0.432);
    lunaSmileGroup.add(lSmileBase, lSmileCornerL, lSmileCornerR);

    // Pink Hair Crown, Parted Side Bangs & Chunky Back Hair
    const lHairCrown = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.22, 0.92), lPinkHair);
    lHairCrown.position.set(0, 0.83, -0.02);
    lHairCrown.castShadow = true;
    const lHairCrownTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.8), lPinkHair);
    lHairCrownTop.position.set(0, 0.94, -0.02);
    const lHairForeheadL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.11), lPinkHair);
    lHairForeheadL.position.set(0.36, 0.67, 0.415);
    const lHairForeheadR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.11), lPinkHair);
    lHairForeheadR.position.set(-0.36, 0.67, 0.415);
    const lHairSideL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.72), lPinkHair);
    lHairSideL.position.set(0.45, 0.43, -0.08);
    lHairSideL.castShadow = true;
    const lHairSideR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.72), lPinkHair);
    lHairSideR.position.set(-0.45, 0.43, -0.08);
    lHairSideR.castShadow = true;
    const lHairCheekTipL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.46, 0.2), lPinkHair);
    lHairCheekTipL.position.set(0.45, 0.36, 0.25);
    const lHairCheekTipR = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.46, 0.2), lPinkHair);
    lHairCheekTipR.position.set(-0.45, 0.36, 0.25);
    const lHairCheekShadeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.16), lPinkHairShade);
    lHairCheekShadeL.position.set(0.41, 0.28, 0.26);
    const lHairCheekShadeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.16), lPinkHairShade);
    lHairCheekShadeR.position.set(-0.41, 0.28, 0.26);
    const lHairBackMain = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.66, 0.2), lPinkHair);
    lHairBackMain.position.set(0, 0.45, -0.42);
    lHairBackMain.castShadow = true;
    const lHairBackTrim = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.18), lPinkHairShade);
    lHairBackTrim.position.set(0, 0.1, -0.4);

    // Explorer Goggles & Full Wraparound Strap (Character #6 signature!)
    const lGoggleStrapSideL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.94), lStrapTaupe);
    lGoggleStrapSideL.position.set(0.505, 0.77, -0.02);
    const lGoggleStrapSideR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.94), lStrapTaupe);
    lGoggleStrapSideR.position.set(-0.505, 0.77, -0.02);
    const lGoggleStrapBack = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.12, 0.12), lStrapTaupe);
    lGoggleStrapBack.position.set(0, 0.77, -0.48);
    const lGoggleBridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.08), lGoggleRim);
    lGoggleBridge.position.set(0, 0.77, 0.46);

    const makeGoggleCup = (gx: number): THREE.Group => {
      const cup = new THREE.Group();
      cup.position.set(gx, 0.77, 0.465);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.21, 0.11), lGoggleSilver);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.17, 0.125), lGoggleRim);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.125, 0.14), lGoggleLens);
      cup.add(frame, rim, lens);
      return cup;
    };
    const lGoggleL = makeGoggleCup(0.22);
    const lGoggleR = makeGoggleCup(-0.22);

    lHead.add(
      lHeadCube,
      lNose,
      lCheekL,
      lCheekR,
      lLashL,
      lLashR,
      lunaSmileGroup,
      lHairCrown,
      lHairCrownTop,
      lHairForeheadL,
      lHairForeheadR,
      lHairSideL,
      lHairSideR,
      lHairCheekTipL,
      lHairCheekTipR,
      lHairCheekShadeL,
      lHairCheekShadeR,
      lHairBackMain,
      lHairBackTrim,
      lGoggleStrapSideL,
      lGoggleStrapSideR,
      lGoggleStrapBack,
      lGoggleBridge,
      lGoggleL,
      lGoggleR,
    );
    regVariant('luna_violet', headGroup, lHead);

    // 5B. Upper Body: Open Pink Explorer Jacket Front + Dark Shirt + Silver Belt + Yellow Back Jacket w/ Charcoal V-Yoke
    const lBody = new THREE.Group();
    const lNeck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.36), skin);
    lNeck.position.set(0, 0.96, 0.01);

    const lInnerShirt = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.94, 0.5), lCharcoalShirt);
    lInnerShirt.position.set(0, 0.49, 0.01);

    // Front Pink Explorer Jacket Panels & Lapels
    const lJacketFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.82, 0.34), lPinkJacket);
    lJacketFrontL.position.set(0.29, 0.54, 0.12);
    lJacketFrontL.castShadow = true;
    const lJacketFrontR = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.82, 0.34), lPinkJacket);
    lJacketFrontR.position.set(-0.29, 0.54, 0.12);
    lJacketFrontR.castShadow = true;
    const lJacketLapelL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.08), lPinkJacketShade);
    lJacketLapelL.position.set(0.16, 0.68, 0.29);
    lJacketLapelL.rotation.z = -0.14;
    const lJacketLapelR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.08), lPinkJacketShade);
    lJacketLapelR.position.set(-0.16, 0.68, 0.29);
    lJacketLapelR.rotation.z = 0.14;
    const lJacketCollarL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.46), lPinkJacket);
    lJacketCollarL.position.set(0.24, 0.93, 0.02);
    const lJacketCollarR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.46), lPinkJacket);
    lJacketCollarR.position.set(-0.24, 0.93, 0.02);

    // Back Golden-Yellow Jacket + Dark Charcoal V-Collar Yoke & Dark Hem (matching Character #6 back turnaround!)
    const lJacketBack = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.82, 0.26), lYellowBack);
    lJacketBack.position.set(0, 0.54, -0.16);
    lJacketBack.castShadow = true;
    const lBackVTop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.06), lCharcoalShirt);
    lBackVTop.position.set(0, 0.84, -0.275);
    const lBackVMid = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.06), lCharcoalShirt);
    lBackVMid.position.set(0, 0.7, -0.275);
    const lBackVTip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), lCharcoalShirt);
    lBackVTip.position.set(0, 0.58, -0.275);
    const lBackHem = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.11, 0.28), lCharcoalShirt);
    lBackHem.position.set(0, 0.12, -0.16);

    // Waist Belt & Silver Buckle
    const lBelt = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.56), lBeltDark);
    lBelt.position.set(0, 0.11, 0.02);
    const lBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.06), lBuckleMat);
    lBuckle.position.set(0, 0.11, 0.295);

    lBody.add(
      lNeck,
      lInnerShirt,
      lJacketFrontL,
      lJacketFrontR,
      lJacketLapelL,
      lJacketLapelR,
      lJacketCollarL,
      lJacketCollarR,
      lJacketBack,
      lBackVTop,
      lBackVMid,
      lBackVTip,
      lBackHem,
      lBelt,
      lBuckle,
    );
    regVariant('luna_violet', upperBody, lBody);

    // 5C. Olive-Green Cargo Pants + Thigh Pockets + Dark Charcoal Explorer Boots
    for (const [leg, dir] of [
      [leftLeg, 1],
      [rightLeg, -1],
    ] as const) {
      const lLegGroup = new THREE.Group();
      const lTrouser = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.54, 0.36), lCargoOlive);
      lTrouser.position.set(0, -0.27, 0);
      lTrouser.castShadow = true;
      const lCargoPocket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.26), lCargoShade);
      lCargoPocket.position.set(dir * 0.19, -0.3, 0);
      const lTrouserHem = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.09, 0.39), lCargoShade);
      lTrouserHem.position.set(0, -0.57, 0);
      const lBootShaft = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.36), lBootGray);
      lBootShaft.position.set(0, -0.7, 0.01);
      const lBootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.19, 0.46), lBootGray);
      lBootFoot.position.set(0, -0.87, 0.05);
      lBootFoot.castShadow = true;
      const lBootSole = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.48), lBootSoleMat);
      lBootSole.position.set(0, -1.0, 0.05);
      lLegGroup.add(lTrouser, lCargoPocket, lTrouserHem, lBootShaft, lBootFoot, lBootSole);
      regVariant('luna_violet', leg, lLegGroup);
    }

    // 5D. Sleeves (Pink Front / Yellow Back + Dark Cuffs), Handheld Flashlight & Realistic Hardwood Recurve Bow + Arrow
    for (const [arm, dir] of [
      [leftArm, 1],
      [rightArm, -1],
    ] as const) {
      const lArmGroup = new THREE.Group();
      const lUpperSleeveF = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.17), lPinkJacket);
      lUpperSleeveF.position.set(0, -0.14, 0.08);
      lUpperSleeveF.castShadow = true;
      const lUpperSleeveB = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.16), lYellowBack);
      lUpperSleeveB.position.set(0, -0.14, -0.08);
      lUpperSleeveB.castShadow = true;

      const lForearm = new THREE.Group();
      lForearm.position.set(0, -0.28, 0);
      lForearm.rotation.x = -0.18;

      const lLowerSleeveF = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.22, 0.17), lPinkJacketShade);
      lLowerSleeveF.position.set(0, -0.1, 0.08);
      const lLowerSleeveB = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.22, 0.16), lYellowBack);
      lLowerSleeveB.position.set(0, -0.1, -0.08);
      const lDarkCuff = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.08, 0.34), lCharcoalShirt);
      lDarkCuff.position.set(0, -0.22, 0);
      const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.24), skin);
      lHand.position.set(0, -0.34, 0);
      const lThumb = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.095), skin);
      lThumb.position.set(dir * -0.1, -0.3, 0.1);

      lForearm.add(lUpperSleeveF, lUpperSleeveB, lLowerSleeveF, lLowerSleeveB, lDarkCuff, lHand, lThumb);
      // Keep upper sleeves anchored to shoulder pivot while forearm bends
      lForearm.remove(lUpperSleeveF, lUpperSleeveB);
      lArmGroup.add(lUpperSleeveF, lUpperSleeveB, lForearm);

      if (dir === 1) {
        // Character #6 Signature Handheld Explorer Flashlight (Left Hand, pointing forward)
        lunaFlashlightProp = new THREE.Group();
        lunaFlashlightProp.position.set(0.02, -0.37, 0.14);
        lunaFlashlightProp.rotation.set(Math.PI * 0.45, 0, 0);
        const fHandle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.11), lCharcoalShirt);
        fHandle.castShadow = true;
        const fHead = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.16), lTorchYellow);
        fHead.position.y = 0.17;
        const fLens = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.12), lTorchLens);
        fLens.position.y = 0.23;
        lunaFlashlightProp.add(fHandle, fHead, fLens);
        lForearm.add(lunaFlashlightProp);

        // Realistic Hardwood Recurve Bow (Left Hand, shown during combat & bow showcase)
        lunaShowcaseBow = new THREE.Group();
        lunaShowcaseBow.position.set(0.02, -0.36, 0.12);
        lunaShowcaseBow.rotation.set(0.18, 0, 0);
        const bRiser = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.36, 0.095), lWalnutWood);
        bRiser.castShadow = true;
        const bGripWrap = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.18, 0.105), lHornTip);
        const bLimbTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.07), lAshWood);
        bLimbTop.position.set(0, 0.34, -0.09);
        bLimbTop.rotation.x = 0.44;
        const bLimbBot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.07), lAshWood);
        bLimbBot.position.set(0, -0.34, -0.09);
        bLimbBot.rotation.x = -0.44;
        const bRecurveTop = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.055), lHornTip);
        bRecurveTop.position.set(0, 0.56, -0.22);
        bRecurveTop.rotation.x = 0.85;
        const bRecurveBot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.055), lHornTip);
        bRecurveBot.position.set(0, -0.56, -0.22);
        bRecurveBot.rotation.x = -0.85;
        const bString = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1.18, 0.022), lBowString);
        bString.position.set(0, 0, -0.26);
        lunaShowcaseBow.add(bRiser, bGripWrap, bLimbTop, bLimbBot, bRecurveTop, bRecurveBot, bString);
        lunaShowcaseBow.visible = false;
        lForearm.add(lunaShowcaseBow);
      }

      if (dir === -1) {
        // Realistic Wooden & Steel-Tipped Feathered Arrow (Right Hand, shown during combat & bow showcase)
        lunaShowcaseArrow = new THREE.Group();
        lunaShowcaseArrow.position.set(0, -0.36, 0.12);
        lunaShowcaseArrow.rotation.set(Math.PI * 0.48, 0, 0);
        const aShaft = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.92, 0.042), lAshWood);
        aShaft.position.y = 0.16;
        aShaft.castShadow = true;
        const aHeadBase = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.12, 0.032), lArrowSteel);
        aHeadBase.position.y = 0.64;
        const aHeadPoint = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.08, 0.026), lArrowSteel);
        aHeadPoint.position.y = 0.72;
        const aFletchA = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.018), lPinkHair);
        aFletchA.position.y = -0.24;
        const aFletchB = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.16, 0.11), lPinkHair);
        aFletchB.position.y = -0.24;
        lunaShowcaseArrow.add(aShaft, aHeadBase, aHeadPoint, aFletchA, aFletchB);
        lunaShowcaseArrow.visible = false;
        lForearm.add(lunaShowcaseArrow);
      }

      regVariant('luna_violet', arm, lArmGroup);
    }
  }

  // --- 6. BIMA (Character #5 - Penjelajah Rimba): Backwards Red Cap + Brown Hair + White Tee + Green Utility Vest + Blue Jeans + Red-White Sneakers + Brown Backpack + Steel Sabre ---
  let nusaSmileGroup!: THREE.Group;
  let nusaShowcaseSabre!: THREE.Group;
  {
    const bCapRed = hatMat; // 0xd62828 vibrant red cap & sneaker upper
    const bCapShade = palette.createSurfaceMat({ color: 0xa61c1c, roughness: 0.74, metalness: 0.05 });
    const bHairMat = palette.createSurfaceMat({ color: 0x562c14, roughness: 0.8, metalness: 0.04 });
    const bWhiteTee = featherMat; // 0xf1f5f9 crisp white inner tee & sleeve
    const bTeeShade = palette.createSurfaceMat({ color: 0xdce4ee, roughness: 0.84, metalness: 0.03 });
    const bVestGreen = tunic; // 0x44962b leaf-green utility vest
    const bVestShade = palette.createSurfaceMat({ color: 0x2f6d1d, roughness: 0.8, metalness: 0.04 });
    const bJeansBlue = pants; // 0x3b6fa8 classic denim jeans
    const bJeansShade = palette.createSurfaceMat({ color: 0x2a5382, roughness: 0.82, metalness: 0.04 });
    const bPackBrown = pack; // 0x874e24 explorer leather backpack
    const bPackDark = palette.createSurfaceMat({ color: 0x673917, roughness: 0.78, metalness: 0.05 });
    const bSneakerWhite = palette.createSurfaceMat({ color: 0xf8fafc, roughness: 0.68, metalness: 0.04 });
    const bNoseSkin = palette.createSurfaceMat({ color: 0xe6af87, roughness: 0.82, metalness: 0.04 });
    const bBuckleSilver = palette.createSurfaceMat({ color: 0xa4adb9, roughness: 0.35, metalness: 0.68 });
    const bBrassGuardMat = palette.createSurfaceMat({ color: 0xc9963b, roughness: 0.34, metalness: 0.66 });
    const bSteelBladeMat = palette.createSurfaceMat({ color: 0xd5dde8, roughness: 0.24, metalness: 0.82 });
    const bSteelSpineMat = palette.createSurfaceMat({ color: 0x94a3b8, roughness: 0.34, metalness: 0.68 });

    // 6A. Head, Boy Smile, Brown Hair & Backwards Red Explorer Cap
    const nHead = new THREE.Group();
    const nHeadCube = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.86, 0.86), skin);
    nHeadCube.position.set(0, 0.43, 0);
    nHeadCube.castShadow = true;

    const nEarL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.18), skin);
    nEarL.position.set(0.49, 0.37, -0.02);
    const nEarR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.18), skin);
    nEarR.position.set(-0.49, 0.37, -0.02);

    const nNose = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.06), bNoseSkin);
    nNose.position.set(0, 0.3, 0.455);

    nusaSmileGroup = new THREE.Group();
    const nSmileBase = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, 0.035), mouthMat);
    nSmileBase.position.set(0, 0.175, 0.442);
    const nSmileTickL = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.038, 0.035), mouthMat);
    nSmileTickL.position.set(0.08, 0.2, 0.442);
    const nSmileTickR = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.038, 0.035), mouthMat);
    nSmileTickR.position.set(-0.08, 0.2, 0.442);
    nusaSmileGroup.add(nSmileBase, nSmileTickL, nSmileTickR);

    // Brown Hair Below Cap (bangs, sideburns, full back block)
    const nHairBangMid = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.1), bHairMat);
    nHairBangMid.position.set(0, 0.67, 0.415);
    const nHairBangL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.12), bHairMat);
    nHairBangL.position.set(0.39, 0.63, 0.41);
    const nHairBangR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.12), bHairMat);
    nHairBangR.position.set(-0.39, 0.63, 0.41);
    const nHairSideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.22), bHairMat);
    nHairSideL.position.set(0.47, 0.56, 0.24);
    const nHairSideR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.22), bHairMat);
    nHairSideR.position.set(-0.47, 0.56, 0.24);
    const nHairBehindEarL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.38, 0.34), bHairMat);
    nHairBehindEarL.position.set(0.47, 0.49, -0.22);
    const nHairBehindEarR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.38, 0.34), bHairMat);
    nHairBehindEarR.position.set(-0.47, 0.49, -0.22);
    const nHairBack = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.52, 0.18), bHairMat);
    nHairBack.position.set(0, 0.4, -0.4);
    nHairBack.castShadow = true;

    // Backwards Red Baseball Cap (Dome + Side Rim Corners + Backwards Visor Bill)
    const nCapDome = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.23, 0.9), bCapRed);
    nCapDome.position.set(0, 0.83, -0.01);
    nCapDome.castShadow = true;
    const nCapTopTier = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.78), bCapRed);
    nCapTopTier.position.set(0, 0.94, -0.02);
    const nCapButton = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.12), bCapShade);
    nCapButton.position.set(0, 0.99, -0.02);
    const nCapFrontBand = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.08), bCapShade);
    nCapFrontBand.position.set(0, 0.73, 0.42);
    const nCapSnapTab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.07), bCapRed);
    nCapSnapTab.position.set(0, 0.74, 0.435);
    const nCapSideRimL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.86), bCapRed);
    nCapSideRimL.position.set(0.51, 0.73, -0.04);
    const nCapSideRimR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.86), bCapRed);
    nCapSideRimR.position.set(-0.51, 0.73, -0.04);
    const nCapVisorBack = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.085, 0.38), bCapRed);
    nCapVisorBack.position.set(0, 0.72, -0.54);
    nCapVisorBack.castShadow = true;
    const nCapVisorUnder = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 0.3), bCapShade);
    nCapVisorUnder.position.set(0, 0.685, -0.52);

    nHead.add(
      nHeadCube,
      nEarL,
      nEarR,
      nNose,
      nusaSmileGroup,
      nHairBangMid,
      nHairBangL,
      nHairBangR,
      nHairSideL,
      nHairSideR,
      nHairBehindEarL,
      nHairBehindEarR,
      nHairBack,
      nCapDome,
      nCapTopTier,
      nCapButton,
      nCapFrontBand,
      nCapSnapTab,
      nCapSideRimL,
      nCapSideRimR,
      nCapVisorBack,
      nCapVisorUnder,
    );
    regVariant('nusa_teal', headGroup, nHead);

    // 6B. Upper Body: White Inner Tee + Open Leaf-Green Utility Vest + Brown Explorer Backpack
    const nBody = new THREE.Group();
    const nNeck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.38), skin);
    nNeck.position.set(0, 0.96, 0.01);

    const nWhiteShirt = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.92, 0.52), bWhiteTee);
    nWhiteShirt.position.set(0, 0.5, 0.01);
    const nTeeHem = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.54), bTeeShade);
    nTeeHem.position.set(0, 0.05, 0.01);

    // Open Leaf-Green Utility Vest (Front panels + shoulder yokes + full back)
    const nVestFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.86, 0.34), bVestGreen);
    nVestFrontL.position.set(0.29, 0.51, 0.12);
    nVestFrontL.castShadow = true;
    const nVestFrontR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.86, 0.34), bVestGreen);
    nVestFrontR.position.set(-0.29, 0.51, 0.12);
    nVestFrontR.castShadow = true;
    const nVestPocketL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.06), bVestShade);
    nVestPocketL.position.set(0.29, 0.24, 0.29);
    const nVestPocketR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.06), bVestShade);
    nVestPocketR.position.set(-0.29, 0.24, 0.29);
    const nVestCollarL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.48), bVestGreen);
    nVestCollarL.position.set(0.28, 0.92, 0);
    const nVestCollarR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.48), bVestGreen);
    nVestCollarR.position.set(-0.28, 0.92, 0);
    const nVestBack = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.86, 0.26), bVestGreen);
    nVestBack.position.set(0, 0.51, -0.15);
    nVestBack.castShadow = true;

    // Brown Explorer Backpack & Shoulder Straps (matching Character #5 back view)
    const nPackMain = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.28), bPackBrown);
    nPackMain.position.set(0, 0.54, -0.42);
    nPackMain.castShadow = true;
    const nPackFlap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.3), bPackDark);
    nPackFlap.position.set(0, 0.82, -0.43);
    const nPackPocket = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.32, 0.1), bPackDark);
    nPackPocket.position.set(0, 0.38, -0.57);
    const nPackBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.06), bBuckleSilver);
    nPackBuckle.position.set(0, 0.74, -0.585);
    const nStrapL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.52), bPackDark);
    nStrapL.position.set(0.26, 0.9, -0.08);
    const nStrapR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.52), bPackDark);
    nStrapR.position.set(-0.26, 0.9, -0.08);

    nBody.add(
      nNeck,
      nWhiteShirt,
      nTeeHem,
      nVestFrontL,
      nVestFrontR,
      nVestPocketL,
      nVestPocketR,
      nVestCollarL,
      nVestCollarR,
      nVestBack,
      nPackMain,
      nPackFlap,
      nPackPocket,
      nPackBuckle,
      nStrapL,
      nStrapR,
    );
    regVariant('nusa_teal', upperBody, nBody);

    // 6C. Classic Blue Denim Jeans + Red-and-White Sneakers
    for (const leg of [leftLeg, rightLeg]) {
      const nLegGroup = new THREE.Group();
      const nJean = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.36), bJeansBlue);
      nJean.position.set(0, -0.31, 0);
      nJean.castShadow = true;
      const nJeanCuff = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.38), bJeansShade);
      nJeanCuff.position.set(0, -0.63, 0);
      const nShoeCollar = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.1, 0.36), bSneakerWhite);
      nShoeCollar.position.set(0, -0.71, 0.02);
      const nShoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.17, 0.47), bCapRed);
      nShoeUpper.position.set(0, -0.84, 0.06);
      nShoeUpper.castShadow = true;
      const nShoeToeWhite = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.12), bSneakerWhite);
      nShoeToeWhite.position.set(0, -0.86, 0.25);
      const nShoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.49), bSneakerWhite);
      nShoeSole.position.set(0, -0.98, 0.06);
      nLegGroup.add(nJean, nJeanCuff, nShoeCollar, nShoeUpper, nShoeToeWhite, nShoeSole);
      regVariant('nusa_teal', leg, nLegGroup);
    }

    // 6D. Short White T-Shirt Sleeves + Bare Forearms + Realistic Steel Explorer Sabre (Right Hand)
    for (const [arm, dir] of [
      [leftArm, 1],
      [rightArm, -1],
    ] as const) {
      const nArmGroup = new THREE.Group();
      const nShortSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.26, 0.33), bWhiteTee);
      nShortSleeve.position.set(0, -0.1, 0);
      nShortSleeve.castShadow = true;
      const nSleeveCuff = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.34), bTeeShade);
      nSleeveCuff.position.set(0, -0.24, 0);

      const nForearm = new THREE.Group();
      nForearm.position.set(0, -0.28, 0);
      nForearm.rotation.x = -0.18;

      const nBareArm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.26), skin);
      nBareArm.position.set(0, -0.11, 0);
      nBareArm.castShadow = true;
      const nHand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 0.24), skin);
      nHand.position.set(0, -0.34, 0);
      const nThumb = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.095), skin);
      nThumb.position.set(dir * -0.1, -0.3, 0.1);

      nForearm.add(nBareArm, nHand, nThumb);
      nArmGroup.add(nShortSleeve, nSleeveCuff, nForearm);

      if (dir === -1) {
        // Realistic Forged-Steel Explorer Sabre / Cutlass (Right Hand)
        nusaShowcaseSabre = new THREE.Group();
        nusaShowcaseSabre.position.set(0, -0.36, 0.1);
        nusaShowcaseSabre.rotation.set(Math.PI * 0.44, 0, -0.05);

        const sPommel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.11), bBrassGuardMat);
        sPommel.position.y = -0.19;
        const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.24, 0.088), bPackDark);
        sGrip.position.y = -0.04;
        const sGuard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.28), bBrassGuardMat);
        sGuard.position.y = 0.11;
        const sKnuckleBow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.05), bBrassGuardMat);
        sKnuckleBow.position.set(0, -0.03, 0.12);
        const sBladeLower = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.46, 0.14), bSteelBladeMat);
        sBladeLower.position.set(0, 0.36, 0.01);
        sBladeLower.castShadow = true;
        const sBladeSpine = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.52, 0.05), bSteelSpineMat);
        sBladeSpine.position.set(0, 0.38, -0.05);
        const sBladeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.34, 0.13), bSteelBladeMat);
        sBladeUpper.position.set(0, 0.72, 0.06);
        sBladeUpper.rotation.x = 0.22;
        const sBladePoint = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.07), bSteelBladeMat);
        sBladePoint.position.set(0, 0.91, 0.12);
        sBladePoint.rotation.x = 0.36;

        nusaShowcaseSabre.add(
          sPommel,
          sGrip,
          sGuard,
          sKnuckleBow,
          sBladeLower,
          sBladeSpine,
          sBladeUpper,
          sBladePoint,
        );
        nusaShowcaseSabre.visible = false;
        nForearm.add(nusaShowcaseSabre);
      }

      regVariant('nusa_teal', arm, nArmGroup);
    }
  }

  // Apply bare arms immediately if Karsa is initial preset
  if (presetId === 'karsa_crimson') {
    leftSleeveMesh.material = skin;
    rightSleeveMesh.material = skin;
  }

  // Scuba Explore Gear (visible exclusively during scuba_explore pose)
  const scubaSlate = palette.getMat(0x1e293b, 'matte');
  const scubaTankMetal = palette.getMat(0x94a3b8, 'metal');
  const scubaAccent = palette.getMat(0x06b6d4, 'emissive');
  const scubaLens = palette.createSurfaceMat({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.15,
  });

  const scubaMask = new THREE.Group();
  const gogglesRim = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.28, 0.12), scubaSlate);
  gogglesRim.position.set(0, 0.41, 0.43);
  const gogglesVisor = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.2, 0.06), scubaLens);
  gogglesVisor.position.set(0, 0.41, 0.47);
  const maskStrap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.86), scubaSlate);
  maskStrap.position.set(0, 0.41, 0);
  const snorkelTube = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.1), palette.getMat(0xf59e0b, 'matte'));
  snorkelTube.position.set(0.46, 0.56, 0.18);
  scubaMask.add(gogglesRim, gogglesVisor, maskStrap, snorkelTube);
  scubaMask.visible = false;
  headGroup.add(scubaMask);

  const scubaTanks = new THREE.Group();
  for (const tx of [-0.17, 0.17]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.78, 10), scubaTankMetal);
    tank.position.set(tx, 0.52, -0.7);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 10), palette.getMat(0xfacc15, 'matte'));
    band.position.set(tx, 0.62, -0.7);
    scubaTanks.add(tank, band);
  }
  scubaTanks.visible = false;
  upperBody.add(scubaTanks);

  const scubaTorch = new THREE.Group();
  scubaTorch.position.set(0, -0.76, 0.12);
  scubaTorch.rotation.x = Math.PI / 2;
  const torchBody = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.42, 8), scubaSlate);
  torchBody.rotation.x = Math.PI / 2;
  torchBody.position.z = 0.14;
  const torchGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.08, 10), scubaAccent);
  torchGlow.rotation.x = Math.PI / 2;
  torchGlow.position.z = 0.36;
  const torchBeam = new THREE.Mesh(
    new THREE.ConeGeometry(0.46, 1.45, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  torchBeam.rotation.x = -Math.PI / 2;
  torchBeam.position.z = 1.1;
  scubaTorch.add(torchBody, torchGlow, torchBeam);
  scubaTorch.visible = false;
  rightArm.add(scubaTorch);

  // Dash / Pulse ring
  const dashRing = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.45, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  dashRing.rotation.x = -Math.PI / 2;
  dashRing.position.y = 0.08;
  root.add(dashRing);

  // Diving Wetsuit Vest + Cyan Trim + Flippers + Turtle Mount (toggled via worn DivingGear / mount)
  const wetsuitSlate = palette.getMat(0x0f172a, 'matte');
  const wetsuitTrim = palette.getMat(0x06b6d4, 'emissive');
  const finYellow = palette.getMat(0xfacc15, 'matte');

  const wetsuitChest = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.96, 0.64), wetsuitSlate);
  wetsuitChest.position.y = 0.5;
  wetsuitChest.visible = false;
  const wetsuitStripe = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 0.66), wetsuitTrim);
  wetsuitStripe.position.y = 0.72;
  wetsuitStripe.visible = false;
  upperBody.add(wetsuitChest, wetsuitStripe);
  const wetsuitAccents: THREE.Mesh[] = [wetsuitChest, wetsuitStripe];

  const flippers: THREE.Group[] = [];
  for (const leg of [leftLeg, rightLeg]) {
    const fin = new THREE.Group();
    fin.position.set(0, -0.98, 0.34);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.68), finYellow);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.22), wetsuitSlate);
    strap.position.z = -0.22;
    fin.add(blade, strap);
    fin.visible = false;
    leg.add(fin);
    flippers.push(fin);
  }

  // Rideable Sea Turtle Mount ("MOUNT: Yes") - saddle-proportioned so Hero sits cleanly ON TOP of shell
  const turtleMount = new THREE.Group();
  const tShell = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.48, 1.78), palette.getMat(0x166534, 'matte'));
  tShell.position.y = 0.36;
  const tShellRim = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 1.92), palette.getMat(0x14532d, 'matte'));
  tShellRim.position.y = 0.2;
  const tShellCap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 1.32), palette.getMat(0x22c55e, 'matte'));
  tShellCap.position.y = 0.68;
  const tHead = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.68), palette.getMat(0x4ade80, 'matte'));
  tHead.position.set(0, 0.46, 1.12);
  const tEyeMat = palette.getMat(0x0f172a, 'gloss');
  const tEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.1), tEyeMat);
  tEyeL.position.set(0.26, 0.56, 1.28);
  const tEyeR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.1), tEyeMat);
  tEyeR.position.set(-0.26, 0.56, 1.28);
  const tFlapL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.46), palette.getMat(0x22c55e, 'matte'));
  tFlapL.position.set(1.06, 0.26, 0.44);
  const tFlapR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.46), palette.getMat(0x22c55e, 'matte'));
  tFlapR.position.set(-1.06, 0.26, 0.44);
  const tRearL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.38), palette.getMat(0x16a34a, 'matte'));
  tRearL.position.set(0.72, 0.22, -0.78);
  const tRearR = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.38), palette.getMat(0x16a34a, 'matte'));
  tRearR.position.set(-0.72, 0.22, -0.78);
  turtleMount.add(tShell, tShellRim, tShellCap, tHead, tEyeL, tEyeR, tFlapL, tFlapR, tRearL, tRearR);
  turtleMount.userData.flaps = [tFlapL, tFlapR, tRearL, tRearR];
  turtleMount.visible = false;
  root.add(turtleMount);

  // Water surface swim ripple ring (positioned dynamically at water y=0 in engine)
  const swimRing = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 1.12, 24),
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  swimRing.rotation.x = -Math.PI / 2;
  swimRing.position.y = 0.06;
  swimRing.visible = false;
  root.add(swimRing);

  return {
    root,
    body,
    upperBody,
    headGroup,
    leftEye,
    rightEye,
    leftBrow,
    rightBrow,
    mouthMesh,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    dashRing,
    swimRing,
    scubaMask,
    scubaTanks,
    scubaTorch,
    wetsuitAccents,
    flippers,
    turtleMount,
    weaponGroup,
    weaponMeshes,
    weaponTipMat,
    activePresetId: presetId,
    variantGroups,
    standardBaseParts,
    hootEyeHighlights,
    hootSmileGroup,
    hootShowcaseSword,
    ariaSmileGroup,
    ariaShowcaseSword,
    karsaSmileGroup,
    karsaShowcaseAxe,
    rakaSmileGroup,
    rakaShowcaseSpear,
    lunaSmileGroup,
    lunaFlashlightProp,
    lunaShowcaseBow,
    lunaShowcaseArrow,
    nusaSmileGroup,
    nusaShowcaseSabre,
    leftSleeveMesh,
    rightSleeveMesh,
    appearanceMats: {
      skin,
      tunic,
      pants,
      hat: hatMat,
      pack,
      feather: featherMat,
    },
  };
}

export function applyHeroAppearance(
  rig: HeroAvatarRig,
  colors: HeroAppearanceColors,
  presetId?: CharacterPresetId,
): void {
  const mats = rig.appearanceMats;
  if (!mats) return;
  mats.skin.color.setHex(colors.skinHex);
  mats.tunic.color.setHex(colors.tunicHex);
  mats.pants.color.setHex(colors.pantsHex);
  mats.hat.color.setHex(colors.hatHex);
  mats.pack.color.setHex(colors.packHex);
  mats.feather.color.setHex(colors.featherHex);

  if (presetId && rig.variantGroups) {
    rig.activePresetId = presetId;
    const isHoot = presetId === 'hoot_emerald';
    const isAria = presetId === 'aria_sky';
    const isKarsa = presetId === 'karsa_crimson';
    const isRaka = presetId === 'raka_gold';
    const isLuna = presetId === 'luna_violet';
    const isNusa = presetId === 'nusa_teal';
    const isCustomRig = isHoot || isAria || isKarsa || isRaka || isLuna || isNusa;
    if (rig.standardBaseParts) {
      for (const obj of rig.standardBaseParts) {
        obj.visible = !isCustomRig;
      }
    }
    (Object.keys(rig.variantGroups) as CharacterPresetId[]).forEach((id) => {
      const visible = id === presetId;
      for (const obj of rig.variantGroups![id]) {
        obj.visible = visible;
      }
    });
    if (rig.hootEyeHighlights) {
      for (const hl of rig.hootEyeHighlights) {
        hl.visible = isCustomRig;
      }
    }
    const eyeZ =
      isHoot || isKarsa || isNusa ? 0.442 : isRaka ? 0.436 : isAria || isLuna ? 0.432 : 0.42;
    rig.rightEye.position.set(isCustomRig ? -0.185 : -0.2, isCustomRig ? 0.42 : 0.41, eyeZ);
    rig.rightEye.scale.set(isCustomRig ? 0.82 : 1, rig.rightEye.scale.y, isCustomRig ? 0.9 : 1);
    rig.leftEye.position.set(isCustomRig ? 0.185 : 0.2, isCustomRig ? 0.42 : 0.41, eyeZ);
    rig.leftEye.scale.set(isCustomRig ? 0.82 : 1, rig.leftEye.scale.y, isCustomRig ? 0.9 : 1);
    if (rig.rightBrow && rig.leftBrow) {
      const browY =
        isHoot ? 0.575 : isKarsa || isRaka || isNusa ? 0.568 : isAria || isLuna ? 0.562 : 0.515;
      const browZ =
        isHoot || isKarsa || isNusa ? 0.444 : isRaka ? 0.438 : isAria || isLuna ? 0.434 : 0.428;
      rig.rightBrow.position.set(isCustomRig ? -0.185 : -0.2, browY, browZ);
      rig.rightBrow.scale.set(
        isCustomRig ? 0.88 : 1,
        isAria || isLuna ? 0.72 : isHoot || isKarsa || isNusa ? 1.08 : 0.95,
        1,
      );
      rig.rightBrow.rotation.z = isKarsa ? -0.16 : 0;
      rig.leftBrow.position.set(isCustomRig ? 0.185 : 0.2, browY, browZ);
      rig.leftBrow.scale.set(
        isCustomRig ? 0.88 : 1,
        isAria || isLuna ? 0.72 : isHoot || isKarsa || isNusa ? 1.08 : 0.95,
        1,
      );
      rig.leftBrow.rotation.z = isKarsa ? 0.16 : 0;
      rig.leftBrow.visible = isCustomRig;
      rig.rightBrow.visible = isCustomRig;
    }
    if (rig.mouthMesh) {
      rig.mouthMesh.position.set(0, isCustomRig ? 0.19 : 0.205, eyeZ);
    }
    if (rig.hootSmileGroup) {
      rig.hootSmileGroup.visible = isHoot;
    }
    if (rig.ariaSmileGroup) {
      rig.ariaSmileGroup.visible = isAria;
    }
    if (rig.karsaSmileGroup) {
      rig.karsaSmileGroup.visible = isKarsa;
    }
    if (rig.rakaSmileGroup) {
      rig.rakaSmileGroup.visible = isRaka;
    }
    if (rig.lunaSmileGroup) {
      rig.lunaSmileGroup.visible = isLuna;
    }
    if (rig.nusaSmileGroup) {
      rig.nusaSmileGroup.visible = isNusa;
    }
    if (rig.hootShowcaseSword) {
      rig.hootShowcaseSword.visible = isHoot && !rig.weaponGroup.visible && !rig.scubaTorch.visible;
    }
    if (rig.ariaShowcaseSword) {
      rig.ariaShowcaseSword.visible = false;
    }
    if (rig.karsaShowcaseAxe) {
      rig.karsaShowcaseAxe.visible = false;
    }
    if (rig.rakaShowcaseSpear) {
      rig.rakaShowcaseSpear.visible = false;
    }
    if (rig.lunaShowcaseBow) {
      rig.lunaShowcaseBow.visible = false;
    }
    if (rig.lunaShowcaseArrow) {
      rig.lunaShowcaseArrow.visible = false;
    }
    if (rig.lunaFlashlightProp) {
      rig.lunaFlashlightProp.visible = isLuna && !rig.weaponGroup.visible && !rig.scubaTorch.visible;
    }
    if (rig.nusaShowcaseSabre) {
      rig.nusaShowcaseSabre.visible = false;
    }
    const sleeveMat = mats.tunic;
    if (rig.leftSleeveMesh) rig.leftSleeveMesh.material = sleeveMat;
    if (rig.rightSleeveMesh) rig.rightSleeveMesh.material = sleeveMat;
  }
}

export function setHeroFacialExpression(
  rig: HeroAvatarRig,
  mode: 'neutral' | 'tense' | 'fierce',
  elapsed: number,
  isSpeaking: boolean,
): void {
  const { leftBrow, rightBrow, mouthMesh, leftEye, rightEye } = rig;
  const isHoot = rig.activePresetId === 'hoot_emerald';
  const isAria = rig.activePresetId === 'aria_sky';
  const isKarsa = rig.activePresetId === 'karsa_crimson';
  const isRaka = rig.activePresetId === 'raka_gold';
  const isLuna = rig.activePresetId === 'luna_violet';
  const isNusa = rig.activePresetId === 'nusa_teal';
  const isCustomFace = isHoot || isAria || isKarsa || isRaka || isLuna || isNusa;
  const browRestY =
    isHoot ? 0.575 : isKarsa || isRaka || isNusa ? 0.568 : isAria || isLuna ? 0.562 : 0.515;
  const browRestTilt = isKarsa ? 0.16 : 0;

  if (mode === 'neutral' && !isSpeaking) {
    if (leftBrow) {
      leftBrow.visible = isCustomFace;
      leftBrow.rotation.z = browRestTilt;
      leftBrow.position.y = browRestY;
    }
    if (rightBrow) {
      rightBrow.visible = isCustomFace;
      rightBrow.rotation.z = -browRestTilt;
      rightBrow.position.y = browRestY;
    }
    if (mouthMesh) mouthMesh.visible = false;
    if (rig.hootSmileGroup) rig.hootSmileGroup.visible = isHoot;
    if (rig.ariaSmileGroup) rig.ariaSmileGroup.visible = isAria;
    if (rig.karsaSmileGroup) rig.karsaSmileGroup.visible = isKarsa;
    if (rig.rakaSmileGroup) rig.rakaSmileGroup.visible = isRaka;
    if (rig.lunaSmileGroup) rig.lunaSmileGroup.visible = isLuna;
    if (rig.nusaSmileGroup) rig.nusaSmileGroup.visible = isNusa;
    return;
  }

  if (leftBrow && rightBrow) {
    leftBrow.visible = isCustomFace || mode !== 'neutral';
    rightBrow.visible = isCustomFace || mode !== 'neutral';
    if (mode === 'fierce') {
      rightBrow.rotation.z = -0.36;
      leftBrow.rotation.z = 0.36;
      rightBrow.position.y = browRestY - 0.02;
      leftBrow.position.y = browRestY - 0.02;
      leftEye.scale.y = Math.min(leftEye.scale.y, 0.72);
      rightEye.scale.y = Math.min(rightEye.scale.y, 0.72);
    } else if (mode === 'tense') {
      rightBrow.rotation.z = -0.22;
      leftBrow.rotation.z = 0.22;
      rightBrow.position.y = browRestY - 0.005;
      leftBrow.position.y = browRestY - 0.005;
      leftEye.scale.y = Math.min(leftEye.scale.y, 0.86);
      rightEye.scale.y = Math.min(rightEye.scale.y, 0.86);
    } else {
      rightBrow.rotation.z = -browRestTilt;
      leftBrow.rotation.z = browRestTilt;
      rightBrow.position.y = browRestY;
      leftBrow.position.y = browRestY;
    }
  }

  if (rig.hootSmileGroup) {
    rig.hootSmileGroup.visible = isHoot && !isSpeaking && mode === 'neutral';
  }
  if (rig.ariaSmileGroup) {
    rig.ariaSmileGroup.visible = isAria && !isSpeaking && mode === 'neutral';
  }
  if (rig.karsaSmileGroup) {
    rig.karsaSmileGroup.visible = isKarsa && !isSpeaking && mode === 'neutral';
  }
  if (rig.rakaSmileGroup) {
    rig.rakaSmileGroup.visible = isRaka && !isSpeaking && mode === 'neutral';
  }
  if (rig.lunaSmileGroup) {
    rig.lunaSmileGroup.visible = isLuna && !isSpeaking && mode === 'neutral';
  }
  if (rig.nusaSmileGroup) {
    rig.nusaSmileGroup.visible = isNusa && !isSpeaking && mode === 'neutral';
  }

  if (mouthMesh) {
    mouthMesh.visible = !isCustomFace || isSpeaking || mode !== 'neutral';
    if (isSpeaking) {
      const talkOpen = 0.75 + Math.abs(Math.sin(elapsed * 16.5)) * 1.55;
      const talkWide = 0.92 + Math.cos(elapsed * 11.8) * 0.14;
      mouthMesh.scale.set(talkWide, talkOpen, 1);
    } else if (mode === 'fierce') {
      mouthMesh.scale.set(1.14, 0.58, 1);
    } else {
      mouthMesh.scale.set(0.86, 0.65, 1);
    }
  }
}

export function setHeroWeaponVisual(
  rig: HeroAvatarRig,
  weaponOrColorHex: WeaponId | number,
  owned: boolean,
): void {
  rig.weaponGroup.visible = owned;
  if (rig.hootShowcaseSword) {
    rig.hootShowcaseSword.visible =
      rig.activePresetId === 'hoot_emerald' && !owned && !rig.scubaTorch.visible;
  }
  if (rig.ariaShowcaseSword && owned) {
    rig.ariaShowcaseSword.visible = false;
  }
  if (rig.karsaShowcaseAxe && owned) {
    rig.karsaShowcaseAxe.visible = false;
  }
  if (rig.rakaShowcaseSpear && owned) {
    rig.rakaShowcaseSpear.visible = false;
  }
  if (rig.lunaShowcaseBow && owned) {
    rig.lunaShowcaseBow.visible = false;
  }
  if (rig.lunaShowcaseArrow && owned) {
    rig.lunaShowcaseArrow.visible = false;
  }
  if (rig.lunaFlashlightProp) {
    rig.lunaFlashlightProp.visible =
      rig.activePresetId === 'luna_violet' && !owned && !rig.scubaTorch.visible;
  }
  if (rig.nusaShowcaseSabre && owned) {
    rig.nusaShowcaseSabre.visible = false;
  }
  if (typeof weaponOrColorHex === 'string') {
    WEAPON_ORDER.forEach((id) => {
      const m = rig.weaponMeshes[id];
      if (m) m.visible = id === weaponOrColorHex;
    });
  } else {
    rig.weaponTipMat.color.setHex(weaponOrColorHex);
    rig.weaponTipMat.emissive.setHex(weaponOrColorHex);
  }
}

export type WeaponPoseClass =
  | 'pistol'
  | 'handcannon'
  | 'cqb_smg'
  | 'rifle_twohand'
  | 'heavy_gatling';

export function getWeaponPoseClass(weaponId: WeaponId): WeaponPoseClass {
  if (weaponId === 'ketapel') return 'pistol';
  if (weaponId === 'emas') return 'handcannon';
  if (weaponId === 'saus' || weaponId === 'kristal') return 'cqb_smg';
  if (weaponId === 'jarum') return 'heavy_gatling';
  return 'rifle_twohand'; // kerikil, biji, kertas
}

export interface HeroWeaponPoseInput {
  speed: number;
  walkCycle: number;
  aimAlpha: number; // 0 = carry/ready stance, 1 = full aiming stance
  recoil: number; // 0..1 kickback impulse right after shooting
  dt: number;
  elapsed?: number;
  aimPitch?: number; // + = aiming up, - = aiming down
  onGround?: boolean;
  velY?: number;
  landImpulse?: number;
  idleDuration?: number;
  isSwimming?: boolean;
  swimStyle?: SwimStyleId;
  swimBankRoll?: number;
  divingGear?: DivingGearId[];
  wearingSwimsuit?: boolean;
  ridingTurtle?: boolean;
  jumpDiveTrick?: JumpDiveTrick | null;
  jumpDiveElapsed?: number;
  carPose?: {
    seated: boolean;
    steerAngle: number;
    speedRatio: number;
  } | null;
}

/**
 * Smoothly animates legs, torso lean/twist, head counter-look, both arms,
 * swimming stroke/kick, and weapon grip angle for distinct weapons.
 */
export function applyHeroWeaponPose(
  rig: HeroAvatarRig,
  weaponId: WeaponId,
  hasWeapon: boolean,
  input: HeroWeaponPoseInput,
): void {
  const {
    speed,
    walkCycle,
    aimAlpha,
    recoil,
    dt,
    elapsed = 0,
    aimPitch = 0,
    onGround = true,
    velY = 0,
    landImpulse = 0,
    idleDuration = 0,
    isSwimming = false,
    swimStyle,
    swimBankRoll = 0,
    divingGear = [],
    wearingSwimsuit = false,
    ridingTurtle = false,
    jumpDiveTrick = null,
    jumpDiveElapsed = 0,
    carPose = null,
  } = input;
  const clampedAimPitch = THREE.MathUtils.clamp(aimPitch, -0.68, 1.32);
  const moving = speed > 0.6;
  const airborne = !onGround && !isSwimming;
  const jumpRise = THREE.MathUtils.clamp(velY / 11.4, -1, 1);
  const swing = moving ? Math.sin(walkCycle) * 0.6 : 0;
  const idleActive = !moving && !airborne && !isSwimming && aimAlpha < 0.08 && idleDuration >= 1.8;
  const idleBlend = idleActive ? THREE.MathUtils.clamp((idleDuration - 1.8) / 0.55, 0, 1) : 0;
  const idle = computeIdleBehavior(elapsed, 0.25);

  const breathWave = Math.sin(elapsed * 2.5);
  const deepExpand = !moving && !airborne && !isSwimming ? idle.deepBreath * 0.038 : 0;
  const breath = breathWave * 0.025 + deepExpand * 0.4;
  const dampRate = Math.min(28, 18);

  // Living Hero breathing & jump squash-and-stretch (volume preserving, grounded at feet!)
  const strideBounce = moving && onGround ? Math.abs(Math.sin(walkCycle)) * 0.048 : 0;
  const jumpStretch = airborne
    ? Math.max(0, jumpRise) * 0.095 + Math.max(0, -jumpRise) * 0.045
    : -landImpulse * 0.16;
  const targetBodySy =
    1 +
    (airborne
      ? jumpStretch
      : breathWave * 0.042 + deepExpand + strideBounce + jumpStretch) -
    recoil * 0.065;
  const curBodySy = THREE.MathUtils.damp(rig.body.scale.y, targetBodySy, 16, dt);
  const safeBodySy = Math.max(0.76, curBodySy);
  const bodySxz = 1 / Math.sqrt(safeBodySy);
  rig.body.scale.set(bodySxz, safeBodySy, bodySxz);

  // Natural eye blinking on Hero
  const blinkY = computeBlinkScale(elapsed, 0.25);
  rig.leftEye.scale.y = blinkY;
  rig.rightEye.scale.y = blinkY;

  // Target leg & body height
  const jumpLead = moving && Math.sin(walkCycle) < 0 ? -1 : 1;
  const airBlend = (jumpRise + 1) * 0.5; // 1 = rising takeoff, 0 = falling
  let targetLeftLegX = airborne
    ? jumpLead * THREE.MathUtils.lerp(-0.42, -0.86, airBlend)
    : moving
    ? swing
    : -landImpulse * 0.24;
  let targetRightLegX = airborne
    ? jumpLead * THREE.MathUtils.lerp(0.32, 0.68, airBlend)
    : moving
    ? -swing
    : landImpulse * 0.24;
  let targetLeftLegZ = airborne ? 0.1 : landImpulse * 0.14;
  let targetRightLegZ = airborne ? -0.1 : -landImpulse * 0.14;
  let targetBodyY = airborne
    ? Math.max(0, jumpRise) * 0.08
    : (moving ? Math.abs(Math.sin(walkCycle)) * 0.12 : 0) - landImpulse * 0.14;

  let targetUpperX = airborne
    ? THREE.MathUtils.lerp(0.22, 0.08, airBlend)
    : breath * 0.75 + landImpulse * 0.18;
  let targetUpperY = !moving && !airborne && aimAlpha < 0.35 ? Math.sin(elapsed * 1.15) * 0.045 : 0;
  let targetHeadX = airborne
    ? -0.09
    : !moving && aimAlpha < 0.35
    ? Math.sin(elapsed * 1.55) * 0.04
    : 0;
  let targetHeadY = !moving && !airborne && aimAlpha < 0.35 ? Math.sin(elapsed * 0.85) * 0.14 : 0;
  let targetHeadZ = !moving && !airborne && aimAlpha < 0.35 ? Math.sin(elapsed * 1.05) * 0.025 : 0;

  let targetRightArmX = airborne
    ? THREE.MathUtils.lerp(-0.68, -1.48, airBlend)
    : moving
    ? swing * 0.55
    : breathWave * 0.055;
  let targetRightArmY = 0;
  let targetRightArmZ = airborne
    ? THREE.MathUtils.lerp(-0.42, -0.22, airBlend)
    : !moving
    ? -0.03 - breathWave * 0.015
    : 0;

  let targetLeftArmX = airborne
    ? THREE.MathUtils.lerp(-0.78, -1.25, airBlend)
    : moving
    ? -swing * 0.65
    : -breathWave * 0.055;
  let targetLeftArmY = 0;
  let targetLeftArmZ = airborne
    ? THREE.MathUtils.lerp(0.42, 0.24, airBlend)
    : !moving
    ? 0.03 + breathWave * 0.015
    : 0;

  let targetWeaponPosY = -0.72;
  let targetWeaponPosZ = 0.06;
  let targetWeaponRotY = 0;
  let targetWeaponRotZ = 0;

  if (hasWeapon) {
    const cls = getWeaponPoseClass(weaponId);

    if (cls === 'pistol') {
      // Tactical Pistol: right-hand trigger grip, left hand cups under right wrist when aiming
      targetUpperY = THREE.MathUtils.lerp(-0.08, -0.18, aimAlpha);
      targetHeadY = -targetUpperY * 0.9;
      targetUpperX = aimAlpha * 0.04 - recoil * 0.06;

      targetRightArmX = THREE.MathUtils.lerp(
        moving ? -0.58 + swing * 0.22 : -0.64,
        -1.56 - recoil * 0.34,
        aimAlpha,
      );
      targetRightArmZ = THREE.MathUtils.lerp(0.06, 0.14, aimAlpha);

      // Left arm swings naturally while walking with pistol, or cups under right wrist when aiming!
      targetLeftArmX = THREE.MathUtils.lerp(
        moving ? -swing * 0.68 : 0.14,
        -1.36 - recoil * 0.2,
        aimAlpha,
      );
      targetLeftArmZ = THREE.MathUtils.lerp(-0.04, -0.52, aimAlpha);
      targetWeaponRotY = THREE.MathUtils.lerp(0, -0.14, aimAlpha);
    } else if (cls === 'handcannon') {
      // Golden Revolver: right-handed gunslinger stance & strong muzzle flip recoil
      targetUpperY = THREE.MathUtils.lerp(-0.22, -0.32, aimAlpha);
      targetHeadY = -targetUpperY * 0.92;
      targetUpperX = -recoil * 0.1;

      targetRightArmX = THREE.MathUtils.lerp(
        moving ? -0.75 + swing * 0.18 : -0.88,
        -1.58 - recoil * 0.48,
        aimAlpha,
      );
      targetRightArmZ = THREE.MathUtils.lerp(0.1, 0.22, aimAlpha);

      // Counterweight left arm swept outward behind hip when firing
      targetLeftArmX = THREE.MathUtils.lerp(
        moving ? -swing * 0.55 : 0.28,
        0.46 + recoil * 0.18,
        aimAlpha,
      );
      targetLeftArmZ = THREE.MathUtils.lerp(0.08, 0.28, aimAlpha);
      targetWeaponRotY = THREE.MathUtils.lerp(-0.05, -0.24, aimAlpha);
    } else if (cls === 'cqb_smg') {
      // Drum SMG / Crystal Fang Blaster: right-handed tight two-hand CQB stance across chest
      targetUpperY = THREE.MathUtils.lerp(-0.2, -0.28, aimAlpha);
      targetHeadY = -targetUpperY * 0.92;
      targetUpperX = THREE.MathUtils.lerp(0.06, 0.11 - recoil * 0.09, aimAlpha);

      targetRightArmX = THREE.MathUtils.lerp(
        -0.96 + (moving ? swing * 0.12 : 0),
        -1.46 - recoil * 0.16,
        aimAlpha,
      );
      targetRightArmZ = THREE.MathUtils.lerp(0.2, 0.24, aimAlpha);
      targetRightArmY = THREE.MathUtils.lerp(-0.14, -0.18, aimAlpha);

      targetLeftArmX = THREE.MathUtils.lerp(
        -0.9 + (moving ? -swing * 0.1 : 0),
        -1.4 - recoil * 0.14,
        aimAlpha,
      );
      targetLeftArmZ = THREE.MathUtils.lerp(-0.46, -0.54, aimAlpha);
      targetWeaponRotY = THREE.MathUtils.lerp(-0.22, -0.28, aimAlpha);
      targetWeaponPosZ = 0.08;
    } else if (cls === 'rifle_twohand') {
      // Combat Shotgun / Precision Sniper / Sky Railgun: right-shoulder two-handed shooter stance!
      targetUpperY = THREE.MathUtils.lerp(-0.34, -0.44, aimAlpha);
      targetHeadY = -targetUpperY * 0.94;
      targetHeadZ = -aimAlpha * 0.08;
      targetHeadX = aimAlpha * 0.06;
      targetUpperX = THREE.MathUtils.lerp(0.04, 0.09 - recoil * 0.14, aimAlpha);

      targetRightArmX = THREE.MathUtils.lerp(
        -0.82 + (moving ? swing * 0.1 : 0),
        -1.52 - recoil * 0.24,
        aimAlpha,
      );
      targetRightArmZ = THREE.MathUtils.lerp(0.22, 0.26, aimAlpha);
      targetRightArmY = THREE.MathUtils.lerp(-0.18, -0.22, aimAlpha);

      targetLeftArmX = THREE.MathUtils.lerp(
        -0.98 + (moving ? -swing * 0.1 : 0),
        -1.46 - recoil * 0.18,
        aimAlpha,
      );
      targetLeftArmZ = THREE.MathUtils.lerp(-0.48, -0.58, aimAlpha);
      targetLeftArmY = 0.15;

      targetWeaponRotY = THREE.MathUtils.lerp(-0.26, -0.34, aimAlpha);
      targetWeaponPosY = -0.68;
      targetWeaponPosZ = 0.08;

      if (!moving && aimAlpha > 0.3) {
        targetLeftLegZ = 0.1 * aimAlpha;
        targetRightLegZ = -0.1 * aimAlpha;
        targetLeftLegX = 0.18 * aimAlpha;
        targetRightLegX = -0.16 * aimAlpha;
      }
    } else {
      // Heavy Triple-Barrel Gatling ('jarum'): right-side braced hip-carry, left hand gripping top carry bar!
      targetUpperY = THREE.MathUtils.lerp(-0.22, -0.28, aimAlpha);
      targetHeadY = -targetUpperY * 0.9;
      targetUpperX = THREE.MathUtils.lerp(-0.08, -0.15 - recoil * 0.1, aimAlpha);

      targetRightArmX = THREE.MathUtils.lerp(
        -0.52 + (moving ? swing * 0.1 : 0),
        -1.15 - recoil * 0.16,
        aimAlpha,
      );
      targetRightArmZ = 0.18;

      targetLeftArmX = THREE.MathUtils.lerp(
        -0.98 + (moving ? -swing * 0.08 : 0),
        -1.26 - recoil * 0.14,
        aimAlpha,
      );
      targetLeftArmZ = THREE.MathUtils.lerp(-0.46, -0.56, aimAlpha);
      targetWeaponRotY = THREE.MathUtils.lerp(-0.18, -0.24, aimAlpha);
      targetWeaponPosY = -0.76;

      if (!moving) {
        targetLeftLegZ = 0.12;
        targetRightLegZ = -0.12;
      }
    }
    // Apply vertical crosshair aim pitch across torso, head, and weapon arms (including steep skyward aiming)!
    if (aimAlpha > 0.02 && Math.abs(clampedAimPitch) > 0.005) {
      const pitchShift = clampedAimPitch * aimAlpha;
      targetRightArmX -= pitchShift;
      if (cls !== 'handcannon') {
        targetLeftArmX -= pitchShift;
      } else if (pitchShift > 0.22) {
        targetLeftArmX -= (pitchShift - 0.22) * 0.35;
      }
      targetHeadX -= pitchShift * 0.72;
      targetUpperX -= pitchShift * 0.34;
    }
  } else if (rig.activePresetId === 'hoot_emerald' && (aimAlpha > 0.05 || recoil > 0.02)) {
    // Hoot Broadsword Combat Guard & Diagonal Cleave (BattleArenaCanvas / unarmed combat pose)
    const slash = THREE.MathUtils.clamp(recoil, 0, 1);
    targetUpperY = THREE.MathUtils.lerp(-0.34, 0.52, slash) * aimAlpha;
    targetUpperX = THREE.MathUtils.lerp(0.08, 0.24, slash) * aimAlpha;
    targetHeadY = -targetUpperY * 0.75;
    targetRightArmX = THREE.MathUtils.lerp(-0.98, -2.05 + slash * 1.85, aimAlpha);
    targetRightArmY = THREE.MathUtils.lerp(-0.18, 0.34, slash) * aimAlpha;
    targetRightArmZ = THREE.MathUtils.lerp(-0.36, 0.56, slash) * aimAlpha;
    targetLeftArmX = THREE.MathUtils.lerp(-0.78, 0.36, slash) * aimAlpha;
    targetLeftArmZ = THREE.MathUtils.lerp(0.28, 0.45, slash) * aimAlpha;
    if (!moving) {
      targetLeftLegX = THREE.MathUtils.lerp(-0.18, -0.38, slash);
      targetRightLegX = THREE.MathUtils.lerp(0.18, 0.36, slash);
      targetLeftLegZ = 0.09;
      targetRightLegZ = -0.09;
    }
  } else if (rig.activePresetId === 'aria_sky' && (aimAlpha > 0.05 || recoil > 0.02)) {
    // Aria Agile Ranger Shortsword Slash (BattleArenaCanvas / unarmed combat pose)
    const slash = THREE.MathUtils.clamp(recoil, 0, 1);
    targetUpperY = THREE.MathUtils.lerp(-0.46, 0.52, slash) * aimAlpha;
    targetUpperX = THREE.MathUtils.lerp(-0.08, 0.24, slash) * aimAlpha;
    targetHeadY = -targetUpperY * 0.78;
    targetRightArmX = THREE.MathUtils.lerp(-1.24, -2.05 + slash * 1.95, aimAlpha);
    targetRightArmY = THREE.MathUtils.lerp(-0.18, 0.34, slash) * aimAlpha;
    targetRightArmZ = THREE.MathUtils.lerp(-0.4, 0.5, slash) * aimAlpha;
    targetLeftArmX = THREE.MathUtils.lerp(-0.85, 0.28, slash) * aimAlpha;
    targetLeftArmZ = THREE.MathUtils.lerp(0.28, 0.44, slash) * aimAlpha;
    if (!moving) {
      targetLeftLegX = THREE.MathUtils.lerp(-0.16, -0.34, slash);
      targetRightLegX = THREE.MathUtils.lerp(0.16, 0.34, slash);
      targetLeftLegZ = 0.08;
      targetRightLegZ = -0.08;
    }
  } else if (rig.activePresetId === 'karsa_crimson' && (aimAlpha > 0.05 || recoil > 0.02)) {
    // Karsa Heavy Vanguard Battle Axe Overhead Cleave (BattleArenaCanvas / unarmed combat pose)
    const smash = THREE.MathUtils.clamp(recoil, 0, 1);
    targetUpperY = THREE.MathUtils.lerp(-0.42, 0.54, smash) * aimAlpha;
    targetUpperX = THREE.MathUtils.lerp(-0.08, 0.34, smash) * aimAlpha;
    targetHeadY = -targetUpperY * 0.72;
    targetRightArmX = THREE.MathUtils.lerp(-1.12, -2.25 + smash * 2.1, aimAlpha);
    targetRightArmY = THREE.MathUtils.lerp(-0.18, 0.28, smash) * aimAlpha;
    targetRightArmZ = THREE.MathUtils.lerp(-0.42, 0.44, smash) * aimAlpha;
    targetLeftArmX = THREE.MathUtils.lerp(-0.85, 0.42, smash) * aimAlpha;
    targetLeftArmZ = THREE.MathUtils.lerp(0.32, 0.52, smash) * aimAlpha;
    if (!moving) {
      targetLeftLegX = THREE.MathUtils.lerp(-0.22, -0.44, smash);
      targetRightLegX = THREE.MathUtils.lerp(0.22, 0.4, smash);
      targetLeftLegZ = 0.14;
      targetRightLegZ = -0.14;
    }
  } else if (rig.activePresetId === 'raka_gold' && (aimAlpha > 0.05 || recoil > 0.02)) {
    // Raka Hardwood-Steel Spear Thrust & Sweep (BattleArenaCanvas / unarmed combat pose)
    const thrust = THREE.MathUtils.clamp(recoil, 0, 1);
    targetUpperY = THREE.MathUtils.lerp(0.28, -0.42, thrust) * aimAlpha;
    targetUpperX = THREE.MathUtils.lerp(0.06, 0.24, thrust) * aimAlpha;
    targetHeadY = -targetUpperY * 0.76;
    targetRightArmX = THREE.MathUtils.lerp(-0.85, -1.58, thrust) * aimAlpha;
    targetRightArmY = THREE.MathUtils.lerp(0.18, -0.24, thrust) * aimAlpha;
    targetRightArmZ = THREE.MathUtils.lerp(-0.24, 0.18, thrust) * aimAlpha;
    targetLeftArmX = THREE.MathUtils.lerp(-0.42, -0.68, thrust) * aimAlpha;
    targetLeftArmZ = 0.22 * aimAlpha;
    if (!moving) {
      targetLeftLegX = THREE.MathUtils.lerp(-0.22, -0.42, thrust);
      targetRightLegX = THREE.MathUtils.lerp(0.22, 0.38, thrust);
      targetLeftLegZ = 0.09;
      targetRightLegZ = -0.09;
    }
  } else if (rig.activePresetId === 'luna_violet' && (aimAlpha > 0.05 || recoil > 0.02)) {
    // Luna Hardwood Recurve Bow Draw & Loose (BattleArenaCanvas / unarmed combat pose)
    const draw = THREE.MathUtils.clamp(recoil, 0, 1);
    targetUpperY = THREE.MathUtils.lerp(0.42, 0.56, draw) * aimAlpha;
    targetUpperX = 0.06 * aimAlpha;
    targetHeadY = -targetUpperY * 0.82;
    targetLeftArmX = -1.48 * aimAlpha;
    targetLeftArmY = -0.24 * aimAlpha;
    targetLeftArmZ = 0.14 * aimAlpha;
    targetRightArmX = THREE.MathUtils.lerp(-1.42, -1.08, draw) * aimAlpha;
    targetRightArmY = THREE.MathUtils.lerp(-0.42, -0.62, draw) * aimAlpha;
    targetRightArmZ = THREE.MathUtils.lerp(0.28, 0.54, draw) * aimAlpha;
    if (!moving) {
      targetLeftLegX = -0.28;
      targetRightLegX = 0.28;
      targetLeftLegZ = 0.09;
      targetRightLegZ = -0.09;
    }
  } else if (rig.activePresetId === 'nusa_teal' && (aimAlpha > 0.05 || recoil > 0.02)) {
    // Bima Forged-Steel Explorer Sabre Cross-Slash (BattleArenaCanvas / unarmed combat pose)
    const slash = THREE.MathUtils.clamp(recoil, 0, 1);
    targetUpperY = THREE.MathUtils.lerp(-0.44, 0.56, slash) * aimAlpha;
    targetUpperX = THREE.MathUtils.lerp(-0.08, 0.24, slash) * aimAlpha;
    targetHeadY = -targetUpperY * 0.78;
    targetRightArmX = THREE.MathUtils.lerp(-1.26, -2.02 + slash * 1.9, aimAlpha);
    targetRightArmY = THREE.MathUtils.lerp(-0.18, 0.36, slash) * aimAlpha;
    targetRightArmZ = THREE.MathUtils.lerp(-0.38, 0.52, slash) * aimAlpha;
    targetLeftArmX = THREE.MathUtils.lerp(-0.78, 0.32, slash) * aimAlpha;
    targetLeftArmZ = THREE.MathUtils.lerp(0.26, 0.44, slash) * aimAlpha;
    if (!moving) {
      targetLeftLegX = THREE.MathUtils.lerp(-0.18, -0.36, slash);
      targetRightLegX = THREE.MathUtils.lerp(0.18, 0.36, slash);
      targetLeftLegZ = 0.09;
      targetRightLegZ = -0.09;
    }
  }

  let targetUpperZ = 0;
  if (idleBlend > 0.01) {
    // Autonomous swallow reflex & subtle shoulder twitch
    targetHeadX += (idle.swallowNod + idle.twitch * 0.4) * idleBlend;
    targetLeftArmZ += idle.twitch * 0.9 * idleBlend;

    const e = idle.env * idleBlend;
    if (idle.action === 'scan') {
      const lookSweep = Math.sin(idle.t * Math.PI * 2) * 0.42 * idle.side;
      targetHeadY += lookSweep * e;
      targetUpperY += lookSweep * 0.24 * e;
      targetHeadX += -0.06 * Math.sin(idle.t * Math.PI) * e;
    } else if (idle.action === 'scratch') {
      // Raise free left hand toward back/side of head & gently scratch
      const rub = Math.sin(idle.t * Math.PI * 7) * 0.14;
      targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -2.05 + rub, e);
      targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, -0.34, e);
      targetHeadZ += -0.14 * e;
      targetHeadY += 0.16 * e;
      targetHeadX += 0.08 * e;
    } else if (idle.action === 'yawn_stretch') {
      // Deep yawn tilt + arm/shoulder stretch
      targetHeadX += -0.26 * e;
      targetUpperX += -0.1 * e;
      targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -1.05, e);
      targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, 0.36, e);
      if (!hasWeapon) {
        targetRightArmX = THREE.MathUtils.lerp(targetRightArmX, -1.05, e);
        targetRightArmZ = THREE.MathUtils.lerp(targetRightArmZ, -0.36, e);
      } else {
        targetRightArmX = THREE.MathUtils.lerp(targetRightArmX, -0.55, e);
      }
    } else if (idle.action === 'posture_shift') {
      // Shift body weight onto one leg & relax shoulders
      targetUpperZ += 0.065 * idle.side * e;
      targetHeadZ += -0.05 * idle.side * e;
      if (idle.side > 0) {
        targetLeftLegX += 0.13 * e;
        targetLeftLegZ += 0.06 * e;
      } else {
        targetRightLegX += 0.13 * e;
        targetRightLegZ -= 0.06 * e;
      }
    } else if (idle.action === 'leg_bounce') {
      // Nervous/bored rhythmic foot tap & leg bounce
      const tap = Math.abs(Math.sin(idle.t * Math.PI * 6)) * 0.24;
      if (idle.side > 0) {
        targetRightLegX -= tap * e;
      } else {
        targetLeftLegX -= tap * e;
      }
      targetHeadY += Math.sin(idle.t * Math.PI * 2) * 0.08 * e;
    } else if (idle.action === 'chin_daydream') {
      // Hand to chin or inspect weapon while daydreaming upward
      targetHeadX += -0.19 * e;
      targetHeadY += 0.22 * idle.side * e;
      targetHeadZ += 0.09 * idle.side * e;
      if (hasWeapon) {
        targetWeaponRotZ += 0.38 * Math.sin(idle.t * Math.PI * 2) * e;
        targetRightArmX = THREE.MathUtils.lerp(targetRightArmX, -1.05, e);
        targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -1.28, e);
        targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, -0.32, e);
      } else {
        targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -1.72, e);
        targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, -0.4, e);
      }
    } else if (idle.action === 'sword_kata' && rig.activePresetId === 'hoot_emerald' && !hasWeapon) {
      // Hoot's signature 2-hit practice sword combo + agile guard on Title Screen & overworld idle!
      const t = idle.t;
      if (t < 0.32) {
        const p = t / 0.32;
        const slash1 = Math.sin(p * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(-0.45, 0.55, p) * e;
        targetUpperX = 0.16 * slash1 * e;
        targetRightArmX = THREE.MathUtils.lerp(-2.05, -0.25, p) * e;
        targetRightArmZ = THREE.MathUtils.lerp(-0.45, 0.48, p) * e;
        targetLeftArmX = THREE.MathUtils.lerp(-0.72, 0.32, p) * e;
        targetLeftArmZ = 0.38 * e;
        targetLeftLegX = -0.28 * slash1 * e;
        targetRightLegX = 0.28 * slash1 * e;
      } else if (t < 0.64) {
        const p = (t - 0.32) / 0.32;
        const slash2 = Math.sin(p * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(0.55, -0.58, p) * e;
        targetUpperX = -0.06 * slash2 * e;
        targetRightArmX = THREE.MathUtils.lerp(-0.25, -1.55, p) * e;
        targetRightArmZ = THREE.MathUtils.lerp(0.48, -0.66, p) * e;
        targetLeftArmX = THREE.MathUtils.lerp(0.32, -1.18, p) * e;
        targetLeftArmZ = 0.28 * e;
        targetLeftLegX = 0.24 * slash2 * e;
        targetRightLegX = -0.26 * slash2 * e;
      } else {
        // Confident blade-on-shoulder hero finish
        targetUpperY = 0.14 * e;
        targetHeadY = -0.18 * e;
        targetRightArmX = THREE.MathUtils.lerp(targetRightArmX, -2.18, e);
        targetRightArmZ = THREE.MathUtils.lerp(targetRightArmZ, -0.32, e);
        targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, 0.14, e);
        targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, 0.46, e);
      }
      targetLeftLegZ = 0.08;
      targetRightLegZ = -0.08;
    } else if (idle.action === 'aria_sword_kata' && rig.activePresetId === 'aria_sky' && !hasWeapon) {
      // Aria's signature agile Ranger Shortsword 2-hit practice combo on Title Screen & overworld idle!
      const t = idle.t;
      if (t < 0.34) {
        const p = t / 0.34;
        const slash1 = Math.sin(p * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(-0.42, 0.52, p) * e;
        targetUpperX = 0.16 * slash1 * e;
        targetRightArmX = THREE.MathUtils.lerp(-1.95, -0.24, p) * e;
        targetRightArmZ = THREE.MathUtils.lerp(-0.42, 0.46, p) * e;
        targetLeftArmX = THREE.MathUtils.lerp(-0.68, 0.24, p) * e;
        targetLeftArmZ = 0.32 * e;
        targetLeftLegX = -0.24 * slash1 * e;
        targetRightLegX = 0.24 * slash1 * e;
      } else if (t < 0.68) {
        const p = (t - 0.34) / 0.34;
        const slash2 = Math.sin(p * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(0.52, -0.54, p) * e;
        targetRightArmX = THREE.MathUtils.lerp(-0.24, -1.48, p) * e;
        targetRightArmZ = THREE.MathUtils.lerp(0.46, -0.62, p) * e;
        targetLeftArmX = -0.95 * e;
        targetLeftArmZ = 0.24 * e;
        targetLeftLegX = 0.2 * slash2 * e;
        targetRightLegX = -0.22 * slash2 * e;
      } else {
        targetUpperY = -0.12 * e;
        targetHeadY = 0.14 * e;
        targetRightArmX = THREE.MathUtils.lerp(targetRightArmX, -0.22, e);
        targetRightArmZ = -0.16 * e;
        targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -0.22, e);
        targetLeftArmZ = 0.16 * e;
      }
      targetLeftLegZ = 0.08;
      targetRightLegZ = -0.08;
    } else if (idle.action === 'brawler_smash' && rig.activePresetId === 'karsa_crimson' && !hasWeapon) {
      // Karsa's signature heavy Battle Axe smash & warrior greeting pose on Title Screen & overworld idle!
      const t = idle.t;
      if (t < 0.36) {
        const p = t / 0.36;
        const slam = Math.sin(p * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(-0.38, 0.48, p) * e;
        targetUpperX = 0.26 * slam * e;
        targetRightArmX = THREE.MathUtils.lerp(-2.22, -0.22, p) * e;
        targetRightArmZ = THREE.MathUtils.lerp(-0.4, 0.42, p) * e;
        targetLeftArmX = THREE.MathUtils.lerp(-0.88, 0.36, p) * e;
        targetLeftArmZ = 0.4 * e;
        targetLeftLegX = -0.32 * slam * e;
        targetRightLegX = 0.3 * slam * e;
      } else if (t < 0.68) {
        const p = (t - 0.36) / 0.32;
        const sweep = Math.sin(p * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(0.48, -0.52, p) * e;
        targetRightArmX = THREE.MathUtils.lerp(-0.22, -1.45, p) * e;
        targetRightArmZ = THREE.MathUtils.lerp(0.42, -0.62, p) * e;
        targetLeftArmX = -0.95 * e;
        targetLeftArmZ = 0.36 * e;
        targetLeftLegX = 0.22 * sweep * e;
        targetRightLegX = -0.24 * sweep * e;
      } else {
        targetUpperY = 0.12 * e;
        targetHeadY = -0.14 * e;
        targetRightArmX = THREE.MathUtils.lerp(targetRightArmX, -1.18, e);
        targetRightArmZ = THREE.MathUtils.lerp(targetRightArmZ, -0.24, e);
        targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, 0.08, e);
        targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, 0.16, e);
      }
      targetLeftLegZ = 0.11;
      targetRightLegZ = -0.11;
    } else if (idle.action === 'spear_kata' && rig.activePresetId === 'raka_gold' && !hasWeapon) {
      // Raka's signature Hardwood-Steel Spear thrust & book study on Title Screen & overworld idle!
      const t = idle.t;
      if (t < 0.36) {
        const p = t / 0.36;
        const thrust = Math.sin(p * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(0.28, -0.42, p) * e;
        targetUpperX = 0.18 * thrust * e;
        targetRightArmX = THREE.MathUtils.lerp(-0.78, -1.58, p) * e;
        targetRightArmZ = THREE.MathUtils.lerp(-0.26, 0.18, p) * e;
        targetLeftArmX = -0.48 * e;
        targetLeftArmZ = 0.22 * e;
        targetLeftLegX = -0.24 * thrust * e;
        targetRightLegX = 0.24 * thrust * e;
      } else if (t < 0.68) {
        const p = (t - 0.36) / 0.32;
        const sweep = Math.sin(p * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(-0.42, 0.46, p) * e;
        targetRightArmX = THREE.MathUtils.lerp(-1.58, -0.58, p) * e;
        targetRightArmZ = THREE.MathUtils.lerp(0.18, -0.68, p) * e;
        targetLeftArmX = -0.45 * e;
        targetLeftArmZ = 0.2 * e;
        targetLeftLegX = 0.18 * sweep * e;
        targetRightLegX = -0.18 * sweep * e;
      } else {
        targetUpperY = 0.1 * e;
        targetHeadY = -0.12 * e;
        targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -0.35, e);
        targetLeftArmZ = 0.16 * e;
        targetRightArmX = THREE.MathUtils.lerp(targetRightArmX, -0.18, e);
        targetRightArmZ = -0.14 * e;
      }
      targetLeftLegZ = 0.08;
      targetRightLegZ = -0.08;
    } else if (idle.action === 'bow_kata' && rig.activePresetId === 'luna_violet' && !hasWeapon) {
      // Luna's signature Hardwood Recurve Bow draw & flashlight scout idle!
      const t = idle.t;
      if (t < 0.38) {
        const p = t / 0.38;
        const draw = Math.sin(p * Math.PI * 0.5);
        targetUpperY = 0.48 * draw * e;
        targetHeadY = -0.42 * draw * e;
        targetLeftArmX = -1.46 * draw * e;
        targetLeftArmY = -0.24 * draw * e;
        targetLeftArmZ = 0.16 * e;
        targetRightArmX = -1.42 * draw * e;
        targetRightArmY = -0.42 * draw * e;
        targetRightArmZ = 0.32 * draw * e;
        targetLeftLegX = -0.26 * draw * e;
        targetRightLegX = 0.26 * draw * e;
      } else if (t < 0.68) {
        const p = (t - 0.38) / 0.3;
        targetUpperY = THREE.MathUtils.lerp(0.48, 0.24, p) * e;
        targetHeadY = -0.24 * e;
        targetLeftArmX = -1.46 * e;
        targetLeftArmY = -0.2 * e;
        targetLeftArmZ = 0.16 * e;
        targetRightArmX = THREE.MathUtils.lerp(-1.42, -1.04, p) * e;
        targetRightArmY = -0.58 * e;
        targetRightArmZ = 0.46 * e;
        targetLeftLegX = -0.22 * e;
        targetRightLegX = 0.22 * e;
      } else {
        targetUpperY = -0.1 * e;
        targetHeadY = 0.1 * e;
        targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -0.32, e);
        targetLeftArmZ = 0.14 * e;
        targetRightArmX = THREE.MathUtils.lerp(targetRightArmX, -0.14, e);
        targetRightArmZ = -0.14 * e;
      }
      targetLeftLegZ = 0.08;
      targetRightLegZ = -0.08;
    } else if (idle.action === 'sabre_kata' && rig.activePresetId === 'nusa_teal' && !hasWeapon) {
      // Bima's signature Forged-Steel Explorer Sabre 2-hit practice combo!
      const t = idle.t;
      if (t < 0.34) {
        const p = t / 0.34;
        const slash1 = Math.sin(p * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(-0.44, 0.54, p) * e;
        targetUpperX = 0.16 * slash1 * e;
        targetRightArmX = THREE.MathUtils.lerp(-1.98, -0.24, p) * e;
        targetRightArmZ = THREE.MathUtils.lerp(-0.42, 0.48, p) * e;
        targetLeftArmX = THREE.MathUtils.lerp(-0.68, 0.26, p) * e;
        targetLeftArmZ = 0.32 * e;
        targetLeftLegX = -0.24 * slash1 * e;
        targetRightLegX = 0.24 * slash1 * e;
      } else if (t < 0.68) {
        const p = (t - 0.34) / 0.34;
        const slash2 = Math.sin(p * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(0.54, -0.56, p) * e;
        targetRightArmX = THREE.MathUtils.lerp(-0.24, -1.5, p) * e;
        targetRightArmZ = THREE.MathUtils.lerp(0.48, -0.64, p) * e;
        targetLeftArmX = -0.95 * e;
        targetLeftArmZ = 0.26 * e;
        targetLeftLegX = 0.2 * slash2 * e;
        targetRightLegX = -0.22 * slash2 * e;
      } else {
        targetUpperY = -0.1 * e;
        targetHeadY = 0.12 * e;
        targetRightArmX = THREE.MathUtils.lerp(targetRightArmX, -0.18, e);
        targetRightArmZ = -0.16 * e;
        targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -0.18, e);
        targetLeftArmZ = 0.16 * e;
      }
      targetLeftLegZ = 0.08;
      targetRightLegZ = -0.08;
    }
  }

  let targetBodyRotX = 0;
  let targetBodyRotZ = 0;
  let showScuba = false;
  const activeJumpTrick = !isSwimming && airborne ? jumpDiveTrick : null;

  if (activeJumpTrick === 'backflip') {
    // 1. Backflip: backward 360° somersault into the sea
    targetBodyRotX = -Math.min(Math.PI * 2.15, jumpDiveElapsed * 8.4);
    targetBodyY = 0.45;
    targetUpperX = 0.22;
    targetHeadX = 0.24;
    targetRightArmX = -2.15;
    targetRightArmZ = -0.28;
    targetLeftArmX = -2.15;
    targetLeftArmZ = 0.28;
    targetLeftLegX = -1.25;
    targetRightLegX = -1.25;
    targetLeftLegZ = 0.08;
    targetRightLegZ = -0.08;
  } else if (activeJumpTrick === 'cannonball') {
    // 2. Cannonball: tight curled knee-hug ball plunge
    const t = Math.min(1, jumpDiveElapsed * 2.4);
    targetBodyRotX = 0.42 + Math.sin(t * Math.PI) * 0.36;
    targetBodyRotZ = 0.14;
    targetBodyY = 0.26;
    targetUpperX = 0.46;
    targetHeadX = 0.44;
    targetRightArmX = -1.24;
    targetRightArmZ = 0.34;
    targetLeftArmX = -1.24;
    targetLeftArmZ = -0.34;
    targetLeftLegX = -1.56;
    targetRightLegX = -1.56;
    targetLeftLegZ = 0.12;
    targetRightLegZ = -0.12;
  } else if (activeJumpTrick === 'spreadeagle') {
    // 3. Spreadeagle: wide X-shape star jump above the waves
    targetBodyRotX = 0.48;
    targetBodyY = 0.42;
    targetUpperX = -0.1;
    targetHeadX = -0.36;
    targetRightArmX = -2.35;
    targetRightArmZ = -1.06;
    targetLeftArmX = -2.35;
    targetLeftArmZ = 1.06;
    targetLeftLegX = -0.14;
    targetRightLegX = -0.14;
    targetLeftLegZ = 0.58;
    targetRightLegZ = -0.58;
  } else if (activeJumpTrick === 'swan_dive') {
    // 4. Swan Dive: proud arched wings pitching into a clean dive
    const noseT = Math.min(1, jumpDiveElapsed * 1.65);
    targetBodyRotX = THREE.MathUtils.lerp(0.66, 1.48, noseT);
    targetBodyY = 0.48;
    targetUpperX = -0.26;
    targetHeadX = -0.68;
    targetRightArmX = -1.35;
    targetRightArmZ = -1.18;
    targetLeftArmX = -1.35;
    targetLeftArmZ = 1.18;
    targetLeftLegX = 0.36;
    targetRightLegX = 0.36;
    targetLeftLegZ = 0.03;
    targetRightLegZ = -0.03;
  } else if (activeJumpTrick === 'front_flip') {
    // 5. Front Flip: crisp forward tucked somersault
    targetBodyRotX = Math.min(Math.PI * 2.32, jumpDiveElapsed * 8.6);
    targetBodyY = 0.44;
    targetUpperX = 0.36;
    targetHeadX = 0.32;
    targetRightArmX = -1.45;
    targetRightArmZ = -0.22;
    targetLeftArmX = -1.45;
    targetLeftArmZ = 0.22;
    targetLeftLegX = -1.18;
    targetRightLegX = -1.18;
    targetLeftLegZ = 0.06;
    targetRightLegZ = -0.06;
  } else if (activeJumpTrick === 'corkscrew') {
    // 6. Corkscrew Dive: streamlined dive with mid-air spiral spin
    targetBodyRotX = 1.06;
    targetBodyY = 0.46;
    targetUpperX = 0.08;
    targetHeadX = -0.68;
    targetRightArmX = -2.72;
    targetRightArmZ = -0.16;
    targetLeftArmX = -2.72;
    targetLeftArmZ = 0.16;
    targetLeftLegX = 0.24;
    targetRightLegX = 0.2;
    targetLeftLegZ = 0.04;
    targetRightLegZ = -0.04;
    rig.body.rotation.y += jumpDiveElapsed * 9.5;
  } else if (!isSwimming && airborne && swimStyle === 'jump_dive') {
    // Fallback Jump Dive (Terjun Bebas) while airborne plunging toward water
    targetBodyRotX = 0.86;
    targetBodyY = 0.35;
    targetUpperX = 0.08;
    targetHeadX = -0.68;
    targetRightArmX = -2.55;
    targetRightArmZ = -0.14;
    targetLeftArmX = -2.55;
    targetLeftArmZ = 0.14;
    targetLeftLegX = 0.28;
    targetRightLegX = 0.24;
    targetLeftLegZ = 0.05;
    targetRightLegZ = -0.05;
  } else if (isSwimming) {
    if (hasWeapon && aimAlpha > 0.12) {
      const tread = Math.sin(elapsed * 3.8);
      targetBodyRotX = 0.08;
      targetBodyY = 0.1 + Math.sin(elapsed * 2.6) * 0.05;
      targetLeftLegX = tread * 0.42;
      targetRightLegX = -tread * 0.42;
    } else {
      const effectiveStyle: SwimStyleId = swimStyle ?? (moving ? 'front_crawl' : 'water_tread');
      if (effectiveStyle === 'surface_paddle') {
        // 1. Surface Paddle (Gaya Dada)
        const stroke = walkCycle * 0.92;
        const kick = Math.max(0, Math.sin(stroke + 0.6));
        targetBodyRotX = 0.56;
        targetBodyY = 0.64 + Math.sin(stroke * 2) * 0.04;
        targetUpperX = 0.06;
        targetUpperZ = 0;
        targetHeadX = -0.46;
        targetHeadY = Math.sin(stroke * 0.5) * 0.08;
        targetHeadZ = 0;
        targetRightArmX = -1.25 + Math.cos(stroke) * 0.54;
        targetRightArmZ = -0.52 - Math.max(0, Math.sin(stroke)) * 0.66;
        targetLeftArmX = targetRightArmX;
        targetLeftArmZ = -targetRightArmZ;
        targetLeftLegX = 0.16 + kick * 0.54;
        targetRightLegX = 0.16 + kick * 0.54;
        targetLeftLegZ = 0.14 + kick * 0.24;
        targetRightLegZ = -0.14 - kick * 0.24;
      } else if (effectiveStyle === 'underwater_glide') {
        // 3. Underwater Glide (Meluncur)
        targetBodyRotX = 1.42;
        targetBodyY = 0.88 + Math.sin(elapsed * 4.2) * 0.03;
        targetUpperX = 0.02;
        targetUpperZ = Math.sin(walkCycle * 0.5) * 0.06;
        targetHeadX = -1.16;
        targetHeadY = 0;
        targetHeadZ = 0;
        targetRightArmX = -2.92 + Math.sin(walkCycle * 0.8) * 0.08;
        targetRightArmZ = -0.14;
        targetLeftArmX = -2.92 - Math.sin(walkCycle * 0.8) * 0.08;
        targetLeftArmZ = 0.14;
        targetLeftLegX = 0.12 + Math.sin(walkCycle * 2.1) * 0.36;
        targetRightLegX = 0.12 - Math.sin(walkCycle * 2.1) * 0.36;
        targetLeftLegZ = 0.04;
        targetRightLegZ = -0.04;
      } else if (effectiveStyle === 'jump_dive') {
        // 4. Jump Dive (Terjun Bebas) in water entry glide
        targetBodyRotX = 1.1;
        targetBodyY = 1.04 + Math.abs(Math.sin(walkCycle * 0.8)) * 0.08;
        targetUpperX = 0.08;
        targetUpperZ = 0;
        targetHeadX = -0.82;
        targetHeadY = 0;
        targetHeadZ = 0;
        targetRightArmX = -2.68 + Math.sin(walkCycle * 0.9) * 0.14;
        targetRightArmZ = -0.12;
        targetLeftArmX = -2.68 + Math.sin(walkCycle * 0.9) * 0.14;
        targetLeftArmZ = 0.12;
        targetLeftLegX = 0.24 + Math.sin(walkCycle * 1.4) * 0.18;
        targetRightLegX = 0.24 - Math.sin(walkCycle * 1.4) * 0.18;
        targetLeftLegZ = 0.05;
        targetRightLegZ = -0.05;
      } else if (effectiveStyle === 'deep_submerge') {
        // 5. Deep Submerge (Menyelam Dalam)
        const pull = walkCycle * 0.95;
        targetBodyRotX = 1.54;
        targetBodyY = 0.88 + Math.sin(walkCycle * 1.2) * 0.04;
        targetUpperX = 0.08;
        targetUpperZ = 0;
        targetHeadX = -1.24;
        targetHeadY = 0;
        targetHeadZ = 0;
        targetRightArmX = -2.05 + Math.cos(pull) * 0.85;
        targetRightArmZ = -0.34 - Math.max(0, Math.sin(pull)) * 0.45;
        targetLeftArmX = targetRightArmX;
        targetLeftArmZ = -targetRightArmZ;
        targetLeftLegX = 0.16 + Math.sin(walkCycle * 1.6) * 0.48;
        targetRightLegX = 0.16 - Math.sin(walkCycle * 1.6) * 0.48;
        targetLeftLegZ = 0.08;
        targetRightLegZ = -0.08;
      } else if (effectiveStyle === 'scuba_explore') {
        // 6. Scuba Explore (Eksplorasi Scuba - With Gear)
        showScuba = true;
        targetBodyRotX = 1.38;
        targetBodyY = 0.9 + Math.sin(elapsed * 2.8) * 0.04;
        targetUpperX = 0.04;
        targetUpperZ = Math.sin(walkCycle * 0.45) * 0.08;
        targetHeadX = -1.08;
        targetHeadY = Math.sin(elapsed * 1.2) * 0.18;
        targetHeadZ = 0;
        targetRightArmX = -1.62 + Math.sin(elapsed * 2.2) * 0.06;
        targetRightArmZ = -0.14;
        targetLeftArmX = -1.15 + Math.sin(walkCycle * 0.85) * 0.35;
        targetLeftArmZ = 0.42 + Math.cos(walkCycle * 0.85) * 0.2;
        targetLeftLegX = 0.1 + Math.sin(walkCycle * 1.25) * 0.54;
        targetRightLegX = 0.1 - Math.sin(walkCycle * 1.25) * 0.54;
        targetLeftLegZ = 0.07;
        targetRightLegZ = -0.07;
      } else if (effectiveStyle === 'quick_dodge') {
        // 8. Quick Dodge (Manuver Aman)
        const bank = Math.abs(swimBankRoll) > 0.08 ? swimBankRoll : Math.sin(walkCycle * 0.95) * 0.46;
        targetBodyRotX = 1.12;
        targetBodyRotZ = THREE.MathUtils.clamp(bank, -0.58, 0.58);
        targetBodyY = 0.9 + Math.sin(walkCycle * 2) * 0.04;
        targetUpperX = 0.04;
        targetUpperZ = -targetBodyRotZ * 0.42;
        targetHeadX = -0.92;
        targetHeadY = 0;
        targetHeadZ = -targetBodyRotZ * 0.55;
        targetRightArmX = -1.55 + Math.sin(walkCycle * 1.3) * 0.95;
        targetRightArmZ = -0.42 - Math.cos(walkCycle * 1.3) * 0.35;
        targetLeftArmX = -1.55 - Math.sin(walkCycle * 1.3) * 0.95;
        targetLeftArmZ = 0.42 + Math.cos(walkCycle * 1.3) * 0.35;
        targetLeftLegX = Math.sin(walkCycle * 1.8) * 0.68;
        targetRightLegX = -Math.sin(walkCycle * 1.8) * 0.68;
        targetLeftLegZ = 0.1;
        targetRightLegZ = -0.1;
      } else if (effectiveStyle === 'water_dash') {
        // 9. Water Dash (Mencoba Cepat - Butterfly Burst)
        const fly = walkCycle * 1.35;
        const dolphin = Math.sin(fly + 0.5) * 0.58;
        targetBodyRotX = 1.28;
        targetBodyY = 0.98 + Math.sin(fly) * 0.08;
        targetUpperX = 0.1 + Math.cos(fly) * 0.14;
        targetUpperZ = 0;
        targetHeadX = -1.04 + Math.cos(fly) * 0.16;
        targetHeadY = 0;
        targetHeadZ = 0;
        targetRightArmX = -1.85 + Math.sin(fly) * 1.25;
        targetRightArmZ = -0.34 - Math.cos(fly) * 0.36;
        targetLeftArmX = targetRightArmX;
        targetLeftArmZ = -targetRightArmZ;
        targetLeftLegX = dolphin;
        targetRightLegX = dolphin;
        targetLeftLegZ = 0.04;
        targetRightLegZ = -0.04;
      } else if (effectiveStyle === 'backstroke') {
        // 10. Backstroke (Gaya Punggung)
        const bCycle = walkCycle * 0.85;
        targetBodyRotX = -1.24;
        targetBodyY = 1.04 + Math.sin(elapsed * 2.8) * 0.04;
        targetUpperX = -0.05;
        targetUpperZ = Math.sin(bCycle) * 0.18;
        targetHeadX = 0.52;
        targetHeadY = 0;
        targetHeadZ = Math.sin(bCycle) * 0.08;
        targetRightArmX = -2.45 + Math.sin(bCycle) * 1.25;
        targetRightArmZ = -0.28 - Math.cos(bCycle) * 0.28;
        targetLeftArmX = -2.45 - Math.sin(bCycle) * 1.25;
        targetLeftArmZ = 0.28 + Math.cos(bCycle) * 0.28;
        targetLeftLegX = -0.18 + Math.sin(walkCycle * 1.4) * 0.45;
        targetRightLegX = -0.18 - Math.sin(walkCycle * 1.4) * 0.45;
        targetLeftLegZ = 0.07;
        targetRightLegZ = -0.07;
      } else if (effectiveStyle === 'front_crawl') {
        // 2. Front Crawl (Gaya Bebas)
        targetBodyRotX = 1.24;
        targetBodyY = 0.94 + Math.sin(walkCycle * 2) * 0.04;
        targetUpperX = 0.04;
        targetUpperZ = Math.sin(walkCycle) * 0.28;
        targetHeadX = -0.96;
        targetHeadY = Math.sin(walkCycle) * 0.1;
        targetHeadZ = -Math.sin(walkCycle) * 0.14;
        targetRightArmX = -1.82 + Math.sin(walkCycle) * 1.22;
        targetRightArmZ = -0.26 - Math.cos(walkCycle) * 0.24;
        targetLeftArmX = -1.82 - Math.sin(walkCycle) * 1.22;
        targetLeftArmZ = 0.26 + Math.cos(walkCycle) * 0.24;
        targetLeftLegX = Math.sin(walkCycle * 1.7) * 0.64;
        targetRightLegX = -Math.sin(walkCycle * 1.7) * 0.64;
        targetLeftLegZ = 0.08;
        targetRightLegZ = -0.08;
      } else {
        // 7. Water Tread (Mengapung)
        const tread = Math.sin(elapsed * 3.1);
        targetBodyRotX = 0.1;
        targetBodyY = 0.14 + Math.sin(elapsed * 2.6) * 0.05;
        targetUpperX = 0.04;
        targetUpperZ = 0;
        targetHeadX = -0.05;
        targetHeadY = Math.sin(elapsed * 0.9) * 0.15;
        targetHeadZ = 0;
        targetRightArmX = -0.78 + tread * 0.22;
        targetRightArmZ = -0.64 - tread * 0.34;
        targetLeftArmX = -0.78 - tread * 0.22;
        targetLeftArmZ = 0.64 + tread * 0.34;
        targetLeftLegX = tread * 0.36;
        targetRightLegX = -tread * 0.36;
        targetLeftLegZ = 0.08;
        targetRightLegZ = -0.08;
      }
    }
  }

  const turtleBobY = Math.sin(elapsed * 3.2) * 0.04;
  if (isSwimming && ridingTurtle) {
    // Lower body so pelvis (y=1.10) lands at y=0.84 directly ON TOP of the turtle shell (top=0.79)
    // and straddle thighs outward around the shell sides!
    targetBodyRotX = 0.08;
    targetBodyRotZ = 0;
    targetBodyY = -0.25 + turtleBobY;
    targetUpperX = 0.24;
    targetUpperY = 0;
    targetUpperZ = 0;
    targetHeadX = -0.22;
    targetHeadY = 0;
    targetHeadZ = 0;
    targetRightArmX = -0.88;
    targetRightArmZ = -0.16;
    targetLeftArmX = -0.88;
    targetLeftArmZ = 0.16;
    targetLeftLegX = -0.92;
    targetRightLegX = -0.92;
    targetLeftLegZ = 0.62;
    targetRightLegZ = -0.62;
  }

  if (carPose?.seated) {
    const steer = THREE.MathUtils.clamp(carPose.steerAngle, -0.7, 0.7);
    const engineVib = Math.sin(elapsed * 26) * 0.008 * (0.35 + Math.abs(carPose.speedRatio));
    targetBodyRotX = 0;
    targetBodyRotZ = 0;
    targetBodyY = -0.32 + engineVib;
    targetUpperX = 0.05;
    targetUpperY = 0;
    targetUpperZ = -steer * 0.09;
    targetHeadX = -0.02;
    targetHeadY = steer * 0.24;
    targetHeadZ = 0;
    targetLeftLegX = -1.42;
    targetRightLegX = -1.42;
    targetLeftLegZ = 0.06;
    targetRightLegZ = -0.06;
    targetLeftArmX = -1.18 + steer * 0.22;
    targetRightArmX = -1.18 - steer * 0.22;
    targetLeftArmY = -0.18;
    targetRightArmY = 0.18;
    targetLeftArmZ = -0.16;
    targetRightArmZ = 0.16;
  }

  const showSwimSuitLook = Boolean(wearingSwimsuit && isSwimming);
  const showMask = showScuba || showSwimSuitLook || divingGear.includes('snorkel');
  const showTank = showScuba || divingGear.includes('wetsuit_tank');
  const showWetsuit = showTank || showSwimSuitLook;
  const showTorch = showScuba || divingGear.includes('fins_torch');
  const showFins = showTorch || showSwimSuitLook;

  rig.scubaMask.visible = showMask;
  rig.scubaTanks.visible = showTank;
  for (const acc of rig.wetsuitAccents) {
    acc.visible = showWetsuit;
  }
  rig.scubaTorch.visible = showTorch;
  if (rig.hootShowcaseSword) {
    rig.hootShowcaseSword.visible =
      rig.activePresetId === 'hoot_emerald' &&
      !rig.weaponGroup.visible &&
      !showTorch &&
      !isSwimming &&
      !carPose?.seated;
  }
  if (rig.ariaShowcaseSword) {
    const ariaSlashing =
      aimAlpha > 0.18 ||
      recoil > 0.02 ||
      (idleBlend > 0.12 && idle.action === 'aria_sword_kata' && idle.t < 0.68);
    rig.ariaShowcaseSword.visible =
      rig.activePresetId === 'aria_sky' &&
      ariaSlashing &&
      !rig.weaponGroup.visible &&
      !showTorch &&
      !isSwimming &&
      !carPose?.seated;
  }
  if (rig.karsaShowcaseAxe) {
    const karsaSmashing =
      aimAlpha > 0.18 ||
      recoil > 0.02 ||
      (idleBlend > 0.12 && idle.action === 'brawler_smash' && idle.t < 0.68);
    rig.karsaShowcaseAxe.visible =
      rig.activePresetId === 'karsa_crimson' &&
      karsaSmashing &&
      !rig.weaponGroup.visible &&
      !showTorch &&
      !isSwimming &&
      !carPose?.seated;
  }
  if (rig.rakaShowcaseSpear) {
    const rakaStriking =
      aimAlpha > 0.18 ||
      recoil > 0.02 ||
      (idleBlend > 0.12 && idle.action === 'spear_kata' && idle.t < 0.68);
    rig.rakaShowcaseSpear.visible =
      rig.activePresetId === 'raka_gold' &&
      rakaStriking &&
      !rig.weaponGroup.visible &&
      !showTorch &&
      !isSwimming &&
      !carPose?.seated;
  }
  {
    const lunaArchery =
      aimAlpha > 0.18 ||
      recoil > 0.02 ||
      (idleBlend > 0.12 && idle.action === 'bow_kata' && idle.t < 0.68);
    const lunaArmedClean =
      rig.activePresetId === 'luna_violet' &&
      !rig.weaponGroup.visible &&
      !showTorch &&
      !isSwimming &&
      !carPose?.seated;
    if (rig.lunaShowcaseBow) {
      rig.lunaShowcaseBow.visible = lunaArmedClean && lunaArchery;
    }
    if (rig.lunaShowcaseArrow) {
      rig.lunaShowcaseArrow.visible = lunaArmedClean && lunaArchery;
    }
    if (rig.lunaFlashlightProp) {
      rig.lunaFlashlightProp.visible = lunaArmedClean && !lunaArchery;
    }
  }
  if (rig.nusaShowcaseSabre) {
    const bimaSlashing =
      aimAlpha > 0.18 ||
      recoil > 0.02 ||
      (idleBlend > 0.12 && idle.action === 'sabre_kata' && idle.t < 0.68);
    rig.nusaShowcaseSabre.visible =
      rig.activePresetId === 'nusa_teal' &&
      bimaSlashing &&
      !rig.weaponGroup.visible &&
      !showTorch &&
      !isSwimming &&
      !carPose?.seated;
  }
  for (const fin of rig.flippers) {
    fin.visible = showFins;
  }
  rig.turtleMount.visible = ridingTurtle && isSwimming;
  if (rig.turtleMount.visible) {
    rig.turtleMount.rotation.y = rig.body.rotation.y;
    rig.turtleMount.rotation.x = 0.08;
    rig.turtleMount.position.y = turtleBobY;
    const flaps = rig.turtleMount.userData.flaps as THREE.Mesh[] | undefined;
    if (flaps) {
      const f = Math.sin(elapsed * 4.2) * 0.34;
      if (flaps[0]) flaps[0].rotation.z = f;
      if (flaps[1]) flaps[1].rotation.z = -f;
      if (flaps[2]) flaps[2].rotation.z = -f * 0.65;
      if (flaps[3]) flaps[3].rotation.z = f * 0.65;
    }
  }

  if (!activeJumpTrick) {
    // Normalize wrapped rotations cleanly after 360° flips so returning to swim/stand never unwinds backward
    if (Math.abs(rig.body.rotation.x) > Math.PI) {
      rig.body.rotation.x = THREE.MathUtils.euclideanModulo(rig.body.rotation.x + Math.PI, Math.PI * 2) - Math.PI;
    }
    if (Math.abs(rig.body.rotation.z) > Math.PI) {
      rig.body.rotation.z = THREE.MathUtils.euclideanModulo(rig.body.rotation.z + Math.PI, Math.PI * 2) - Math.PI;
    }
  }
  const bodyRotDamp = activeJumpTrick ? 28 : 14;
  rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, targetBodyRotX, bodyRotDamp, dt);
  rig.body.rotation.z = THREE.MathUtils.damp(rig.body.rotation.z, targetBodyRotZ, bodyRotDamp, dt);
  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, targetLeftLegX, dampRate, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, targetRightLegX, dampRate, dt);
  rig.leftLeg.rotation.z = THREE.MathUtils.damp(rig.leftLeg.rotation.z, targetLeftLegZ, dampRate, dt);
  rig.rightLeg.rotation.z = THREE.MathUtils.damp(rig.rightLeg.rotation.z, targetRightLegZ, dampRate, dt);
  rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, targetBodyY, dampRate, dt);

  rig.upperBody.rotation.x = THREE.MathUtils.damp(rig.upperBody.rotation.x, targetUpperX, dampRate, dt);
  rig.upperBody.rotation.y = THREE.MathUtils.damp(rig.upperBody.rotation.y, targetUpperY, dampRate, dt);
  rig.upperBody.rotation.z = THREE.MathUtils.damp(rig.upperBody.rotation.z, targetUpperZ, dampRate, dt);
  rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, targetHeadX, dampRate, dt);
  rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, targetHeadY, dampRate, dt);
  rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, targetHeadZ, dampRate, dt);

  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRightArmX, 24, dt);
  rig.rightArm.rotation.y = THREE.MathUtils.damp(rig.rightArm.rotation.y, targetRightArmY, 24, dt);
  rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, targetRightArmZ, 24, dt);

  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLeftArmX, 24, dt);
  rig.leftArm.rotation.y = THREE.MathUtils.damp(rig.leftArm.rotation.y, targetLeftArmY, 24, dt);
  rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, targetLeftArmZ, 24, dt);

  rig.weaponGroup.position.y = THREE.MathUtils.damp(rig.weaponGroup.position.y, targetWeaponPosY, dampRate, dt);
  rig.weaponGroup.position.z = THREE.MathUtils.damp(rig.weaponGroup.position.z, targetWeaponPosZ, dampRate, dt);
  rig.weaponGroup.rotation.y = THREE.MathUtils.damp(rig.weaponGroup.rotation.y, targetWeaponRotY, dampRate, dt);
  rig.weaponGroup.rotation.z = THREE.MathUtils.damp(rig.weaponGroup.rotation.z, targetWeaponRotZ, dampRate, dt);
}

// 2. Flying 3D Owl Messenger for Opening Story
export function createOwlMessengerRig(palette: MaterialPalette): OwlMessengerRig {
  const root = new THREE.Group();
  const brown = palette.getMat(0x92400e, 'matte');
  const cream = palette.getMat(0xfef3c7, 'matte');
  const gold = palette.getMat(0xfacc15, 'emissive');
  const dark = palette.getMat(0x0f172a, 'gloss');

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.1, 0.85), brown);
  body.castShadow = true;
  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.2), cream);
  belly.position.set(0, -0.05, 0.4);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 4), gold);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.16, 0.54);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.08), dark);
  eyeL.position.set(-0.22, 0.28, 0.44);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.08), dark);
  eyeR.position.set(0.22, 0.28, 0.44);
  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.18), brown);
  earL.position.set(-0.34, 0.62, 0.1);
  const earR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.18), brown);
  earR.position.set(0.34, 0.62, 0.1);
  root.add(body, belly, beak, eyeL, eyeR, earL, earR);

  const leftWing = new THREE.Group();
  leftWing.position.set(-0.48, 0.18, 0);
  const lwMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.62), brown);
  lwMesh.position.set(-0.58, 0, 0);
  leftWing.add(lwMesh);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.48, 0.18, 0);
  const rwMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.62), brown);
  rwMesh.position.set(0.58, 0, 0);
  rightWing.add(rwMesh);
  root.add(leftWing, rightWing);

  const envelope = new THREE.Group();
  envelope.position.set(0, -0.75, 0.18);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.12), cream);
  const seal = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.15), palette.getMat(0xef4444, 'emissive'));
  envelope.add(paper, seal);
  root.add(envelope);

  return { root, leftWing, rightWing, leftEye: eyeL, rightEye: eyeR, envelope };
}

// 3. Starter Weapon Pickup in Hutan Kata Grass
export function createStarterWeaponPickup(palette: MaterialPalette): THREE.Group {
  const group = new THREE.Group();
  const basePad = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.25, 2.1),
    palette.getMat(0x334155, 'matte'),
  );
  basePad.position.y = 0.125;

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.48, 24),
    palette.getMat(0xfacc15, 'emissive'),
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.27;
  baseRing.userData.animRing = true;

  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.52, 13, 12, 1, true), beaconMat);
  beacon.position.y = 6.7;
  beacon.userData.animBeacon = true;

  const orb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 0),
    palette.getMat(0x4fd8ff, 'emissive'),
  );
  orb.position.y = 1.08;
  orb.userData.animOrb = true;

  const gun = createWeaponMesh('ketapel', palette, 1.55);
  gun.position.set(0, 1.78, 0);
  gun.rotation.set(0.16, 0.6, 0.12);
  gun.userData.animOrb = true;

  const topDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    palette.getMat(0xfacc15, 'emissive'),
  );
  topDiamond.position.y = 3.2;
  topDiamond.userData.animOrb = true;

  group.add(basePad, baseRing, beacon, orb, gun, topDiamond);
  return group;
}

// 3b. Swimsuit (Pakaian Renang) Pickup near Desa Sapaan
export function createSwimSuitPickup(palette: MaterialPalette): THREE.Group {
  const group = new THREE.Group();
  const basePad = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.25, 2.1),
    palette.getMat(0x0f172a, 'matte'),
  );
  basePad.position.y = 0.125;

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.48, 24),
    palette.getMat(0x22d3ee, 'emissive'),
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.27;
  baseRing.userData.animRing = true;

  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.52, 13, 12, 1, true), beaconMat);
  beacon.position.y = 6.7;
  beacon.userData.animBeacon = true;

  const orb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.5, 0),
    palette.getMat(0x38bdf8, 'emissive'),
  );
  orb.position.y = 1.02;
  orb.userData.animOrb = true;

  // Voxel Swimsuit Ensemble (Wetsuit torso + sleeves + goggles + snorkel + flippers)
  const suitGroup = new THREE.Group();
  suitGroup.position.set(0, 1.85, 0);
  suitGroup.userData.animOrb = true;

  const navyMat = palette.getMat(0x0f172a, 'matte');
  const tealMat = palette.getMat(0x14b8a6, 'emissive');
  const skyMat = palette.getMat(0x38bdf8, 'emissive');
  const goldMat = palette.getMat(0xfacc15, 'emissive');

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.84, 0.42), navyMat);
  const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.46), tealMat);
  stripeL.position.x = -0.26;
  const stripeR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.46), tealMat);
  stripeR.position.x = 0.26;
  const sleeveL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.55, 0.28), tealMat);
  sleeveL.position.set(-0.5, 0.14, 0);
  sleeveL.rotation.z = 0.24;
  const sleeveR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.55, 0.28), tealMat);
  sleeveR.position.set(0.5, 0.14, 0);
  sleeveR.rotation.z = -0.24;

  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.22, 0.18), skyMat);
  goggles.position.set(0, 0.62, 0.12);
  const snorkel = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.52, 0.09), goldMat);
  snorkel.position.set(0.38, 0.72, 0.08);

  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.44), tealMat);
  finL.position.set(-0.2, -0.58, 0.08);
  const finR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.44), tealMat);
  finR.position.set(0.2, -0.58, 0.08);

  suitGroup.add(chest, stripeL, stripeR, sleeveL, sleeveR, goggles, snorkel, finL, finR);

  const topDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    palette.getMat(0x22d3ee, 'emissive'),
  );
  topDiamond.position.y = 3.2;
  topDiamond.userData.animOrb = true;

  group.add(basePad, baseRing, beacon, orb, suitGroup, topDiamond);
  return group;
}

export interface ZoneNpcRig {
  bodyPivot: THREE.Group;
  upperBody: THREE.Group;
  headGroup: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  tailPivot?: THREE.Group;
  propSpin?: THREE.Object3D;
  baseRightArmX: number;
  baseLeftArmX: number;
  baseRightArmZ?: number;
  baseLeftArmZ?: number;
  baseScaleXZ?: number;
  baseScaleY?: number;
  archetype?: NpcArchetypeId;
}



export interface ShooterAnimRig {
  bodyPivot: THREE.Group;
  upperBody: THREE.Group;
  headGroup: THREE.Group;
  visor: THREE.Mesh;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponGroup: THREE.Group;
}

export interface CaptiveAnimRig {
  bodyPivot: THREE.Group;
  headGroup?: THREE.Group;
  leftEye?: THREE.Mesh;
  rightEye?: THREE.Mesh;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  leftLeg?: THREE.Mesh;
  rightLeg?: THREE.Mesh;
  tailPivot?: THREE.Group;
  halo?: THREE.Object3D;
  sadGroup?: THREE.Group;
  sparkleGroup?: THREE.Group;
  sparkleL?: THREE.Mesh;
  sparkleR?: THREE.Mesh;
  sparkleMiniL?: THREE.Mesh;
  sparkleMiniR?: THREE.Mesh;
  tearDropL?: THREE.Mesh;
  tearDropR?: THREE.Mesh;
  tearTrailL?: THREE.Mesh;
  tearTrailR?: THREE.Mesh;
  mouthSad?: THREE.Mesh;
  injuryArmBandage?: THREE.Group;
  tearOriginY?: number;
}

// 4. All Distinct Zone, Story, and Academy Examiner 3D NPCs (20 Diverse World NPCs Sheet)
export function createZoneNpc(
  npcId: string,
  palette: MaterialPalette,
  variant?: NpcAppearanceVariant,
): THREE.Group {
  const archetype = resolveNpcArchetype(npcId);
  const rig = buildDiverseNpcRig(archetype, palette, false, variant);
  addShadow(rig.root, palette, rig.baseScaleXZ);

  const npcRig: ZoneNpcRig = {
    bodyPivot: rig.bodyPivot,
    upperBody: rig.upperBody,
    headGroup: rig.headGroup,
    leftEye: rig.leftEye,
    rightEye: rig.rightEye,
    leftArm: rig.leftArm,
    rightArm: rig.rightArm,
    leftLeg: rig.leftLeg,
    rightLeg: rig.rightLeg,
    propSpin: rig.propSpin,
    baseRightArmX: rig.baseRightArmX,
    baseLeftArmX: rig.baseLeftArmX,
    baseRightArmZ: rig.baseRightArmZ,
    baseLeftArmZ: rig.baseLeftArmZ,
    baseScaleXZ: rig.baseScaleXZ,
    baseScaleY: rig.baseScaleY,
    archetype: rig.archetype,
  };
  rig.root.userData.npcRig = npcRig;
  return rig.root;
}

export function animateZoneNpc(
  mesh: THREE.Object3D,
  elapsed: number,
  phase: number,
  isNearHero = false,
  dt = 0.016,
  poseMode: 'stand' | 'walk' = 'stand',
): void {
  const rig = mesh.userData.npcRig as ZoneNpcRig | undefined;
  if (!rig) return;

  const baseXZ = rig.baseScaleXZ ?? 1;
  const baseY = rig.baseScaleY ?? 1;
  const restRightZ = rig.baseRightArmZ ?? 0;
  const restLeftZ = rig.baseLeftArmZ ?? 0;

  // Stand / Walk upright posture (guardians never sleep!)
  rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 14, dt);
  rig.bodyPivot.position.z = THREE.MathUtils.damp(rig.bodyPivot.position.z, 0, 14, dt);

  // Living breathing squash-and-stretch (volume preserving, feet stay flush at y=0!)
  const breath = Math.sin(elapsed * 2.4 + phase);
  const sy = 1 + breath * 0.036;
  const sxz = 1 / Math.sqrt(sy);
  rig.bodyPivot.scale.set(baseXZ * sxz, baseY * sy, baseXZ * sxz);

  const blinkY = computeBlinkScale(elapsed, phase + 0.8);
  rig.leftEye.scale.y = blinkY;
  rig.rightEye.scale.y = blinkY;

  if (poseMode === 'walk') {
    const stride = elapsed * 8.5 + phase;
    const swing = Math.sin(stride) * 0.56;
    const bounce = Math.abs(Math.sin(stride)) * 0.08;
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, bounce, 16, dt);
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.upperBody.rotation.z = Math.sin(stride) * 0.04;
    rig.upperBody.rotation.x = THREE.MathUtils.damp(rig.upperBody.rotation.x, 0.08, 10, dt);
    rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, 0, 8, dt);
    rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, 0, 8, dt);
    const keepHeldArm =
      rig.archetype === 'pastry_chef' ||
      rig.archetype === 'ranger_guide' ||
      rig.archetype === 'crystal_scholar' ||
      rig.archetype === 'night_chef' ||
      rig.archetype === 'night_astronomer' ||
      rig.archetype === 'night_scholar';
    const armAmp = keepHeldArm ? 0.1 : 0.45;
    rig.rightArm.rotation.x = THREE.MathUtils.damp(
      rig.rightArm.rotation.x,
      rig.baseRightArmX + swing * armAmp,
      12,
      dt,
    );
    rig.leftArm.rotation.x = THREE.MathUtils.damp(
      rig.leftArm.rotation.x,
      rig.baseLeftArmX - swing * armAmp,
      12,
      dt,
    );
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, restRightZ, 10, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, restLeftZ + 0.04, 10, dt);
  } else {
    const idle = computeIdleBehavior(elapsed, phase + 1.1);
    const sway = Math.sin(elapsed * 1.4 + phase) * 0.035;
    let targetUpperZ = sway * 0.5;
    let targetUpperX = isNearHero
      ? 0.08
      : Math.sin(elapsed * 2.4 + phase) * 0.03 - idle.deepBreath * 0.04;
    let targetHeadY = Math.sin(elapsed * 0.95 + phase * 1.7) * (isNearHero ? 0.14 : 0.24);
    let targetHeadX = isNearHero
      ? -0.06 + Math.sin(elapsed * 3.8 + phase) * 0.06
      : Math.sin(elapsed * 1.7 + phase) * 0.04 + idle.swallowNod;
    let targetHeadZ = 0;

    let targetRightX = isNearHero
      ? rig.baseRightArmX - 0.35 + Math.sin(elapsed * 5.2) * 0.18
      : rig.baseRightArmX + Math.sin(elapsed * 2.1 + phase) * 0.08;
    let targetLeftX = isNearHero
      ? rig.baseLeftArmX - 0.3 + Math.sin(elapsed * 5.2) * 0.14
      : rig.baseLeftArmX - Math.sin(elapsed * 2.1 + phase) * 0.06;
    let targetLeftZ = isNearHero ? restLeftZ + 0.18 : restLeftZ + 0.04;
    let targetRightZ = restRightZ;
    let targetLeftLegX = 0;
    let targetRightLegX = 0;

    // Distinct profession habits during standing duty
    if (!isNearHero) {
      if (rig.archetype === 'clockmaker' || rig.archetype === 'night_astronomer') {
        const inspect = Math.max(0, Math.sin(elapsed * 1.15 + phase));
        targetRightX = rig.baseRightArmX - 0.32 * inspect;
        targetHeadX += 0.16 * inspect;
      } else if (rig.archetype === 'pastry_chef' || rig.archetype === 'night_chef') {
        targetRightX = rig.baseRightArmX + Math.sin(elapsed * 1.8) * 0.04;
        targetLeftX = rig.baseLeftArmX + Math.sin(elapsed * 1.8) * 0.04;
      } else if (rig.archetype === 'ranger_guide' || rig.archetype === 'night_ranger') {
        const scan = Math.max(0, Math.sin(elapsed * 0.85 + phase));
        targetRightX = rig.baseRightArmX - 0.34 * scan;
        targetLeftX = rig.baseLeftArmX - 0.34 * scan;
        targetHeadY = Math.sin(elapsed * 1.4 + phase) * (0.28 + 0.2 * scan);
      } else if (rig.archetype === 'city_policeman' || rig.archetype === 'night_officer') {
        const signal = Math.max(0, Math.sin(elapsed * 1.5 + phase));
        targetRightX = rig.baseRightArmX - 0.28 * signal;
        targetLeftX = rig.baseLeftArmX - 0.18 * Math.sin(elapsed * 2.2);
      } else if (
        rig.archetype === 'crystal_scholar' ||
        rig.archetype === 'school_teacher' ||
        rig.archetype === 'night_scholar'
      ) {
        targetHeadX += 0.12 + Math.sin(elapsed * 1.9 + phase) * 0.06;
        targetRightX = rig.baseRightArmX + Math.sin(elapsed * 1.6) * 0.05;
        targetLeftX = rig.baseLeftArmX + Math.sin(elapsed * 1.6) * 0.05;
      } else if (
        rig.archetype === 'village_elder' ||
        rig.archetype === 'ielts_dean' ||
        rig.archetype === 'night_watchman'
      ) {
        targetHeadX += Math.sin(elapsed * 1.5 + phase) * 0.06;
      }
    }

    if (!isNearHero && idle.env > 0.01) {
      const e = idle.env;
      targetLeftZ += idle.twitch * 0.5;
      if (idle.action === 'scan') {
        targetHeadY += Math.sin(idle.t * Math.PI * 2) * 0.42 * idle.side * e;
        targetUpperZ += Math.sin(idle.t * Math.PI * 2) * 0.03 * idle.side * e;
      } else if (idle.action === 'scratch') {
        const rub = Math.sin(idle.t * Math.PI * 7) * 0.14;
        if (Math.abs(rig.baseLeftArmX) < 0.35) {
          targetLeftX = THREE.MathUtils.lerp(targetLeftX, -1.95 + rub, e);
          targetLeftZ = THREE.MathUtils.lerp(targetLeftZ, -0.32, e);
        }
        targetHeadZ += -0.14 * e;
        targetHeadY += 0.15 * e;
      } else if (idle.action === 'yawn_stretch') {
        targetHeadX += -0.22 * e;
        targetUpperX += -0.07 * e;
      } else if (idle.action === 'posture_shift') {
        targetUpperZ += 0.065 * idle.side * e;
        targetHeadZ += -0.05 * idle.side * e;
        if (idle.side > 0) targetLeftLegX = 0.12 * e;
        else targetRightLegX = 0.12 * e;
      } else if (idle.action === 'leg_bounce') {
        const tap = Math.abs(Math.sin(idle.t * Math.PI * 6)) * 0.22;
        if (idle.side > 0) targetRightLegX = -tap * e;
        else targetLeftLegX = -tap * e;
      } else if (idle.action === 'chin_daydream') {
        targetHeadX += -0.18 * e;
        targetHeadZ += 0.09 * idle.side * e;
      }
    }

    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, 0, 14, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, targetLeftLegX, 14, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, targetRightLegX, 14, dt);
    rig.upperBody.rotation.z = THREE.MathUtils.damp(rig.upperBody.rotation.z, targetUpperZ, 10, dt);
    rig.upperBody.rotation.x = THREE.MathUtils.damp(rig.upperBody.rotation.x, targetUpperX, 10, dt);
    rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, targetHeadY, 8, dt);
    rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, targetHeadX, 8, dt);
    rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, targetHeadZ, 8, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRightX, 10, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, targetRightZ, 10, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLeftX, 10, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, targetLeftZ, 10, dt);
  }

  if (rig.tailPivot) {
    rig.tailPivot.rotation.y = Math.sin(elapsed * 6.2 + phase) * 0.35;
  }
  if (rig.propSpin) {
    rig.propSpin.rotation.y += dt * 2.2;
  }
}

// 5. 20 Distinct 3D Dangerous Land Monsters (Small to Giant) with Living Articulated Rigs
export function createMonsterMesh(
  type: MonsterType,
  palette: MaterialPalette,
  scale?: number,
): THREE.Group {
  return buildMonsterRig(type, palette, scale);
}

export interface MonsterAnimInput {
  mode:
    | 'idle'
    | 'patrol'
    | 'windup'
    | 'attack'
    | 'shoot'
    | 'hit'
    | 'ko'
    | 'celebrate'
    | 'laugh'
    | 'taunt'
    | 'menace'
    | 'shock'
    | 'angry'
    | 'remorse';
  speed?: number;
  walkPhase?: number;
  elapsed: number;
  phase?: number;
  attackProgress?: number; // 0..1
  dt?: number;
}

export function animateMonsterRig(mesh: THREE.Object3D, input: MonsterAnimInput): void {
  const rig = mesh.userData.monsterRig as MonsterAnimRig | undefined;
  if (!rig) return;

  const { mode, speed = 0, walkPhase = 0, elapsed, phase = 0, attackProgress = 0, dt = 0.016 } = input;
  const damp = 16;

  const monsterIdle = mode === 'idle' && speed <= 0.25 ? computeIdleBehavior(elapsed, phase + 2.3) : null;

  // Volume-preserving living squash-and-stretch target!
  const breath = Math.sin(elapsed * 3.1 + phase);
  let targetScaleY = 1 + breath * 0.048 + (monsterIdle ? monsterIdle.deepBreath * 0.045 : 0);
  let targetBodyX = 0;
  let targetBodyZ = 0;
  let targetUpperX = breath * 0.04;
  let targetHeadY = Math.sin(elapsed * 1.4 + phase) * 0.16;
  let targetHeadX = monsterIdle ? monsterIdle.swallowNod : 0;
  let targetRightArmX = -0.28 + Math.sin(elapsed * 2.5 + phase) * 0.14;
  let targetLeftArmX = -0.22 - Math.sin(elapsed * 2.5 + phase) * 0.14;
  let targetRightArmZ = -0.1;
  let targetLeftArmZ = 0.1;

  const swing = speed > 0.25 ? Math.sin(walkPhase) * 0.56 : Math.sin(elapsed * 3.2 + phase) * 0.12;
  const strideBounce = speed > 0.25 ? Math.abs(Math.sin(walkPhase)) : 0;

  if (mode === 'idle' && monsterIdle && monsterIdle.env > 0.01) {
    const e = monsterIdle.env;
    targetLeftArmZ += monsterIdle.twitch * 0.8;
    if (monsterIdle.action === 'scan') {
      targetHeadY += Math.sin(monsterIdle.t * Math.PI * 2) * 0.44 * monsterIdle.side * e;
      targetBodyZ += Math.sin(monsterIdle.t * Math.PI * 2) * 0.04 * monsterIdle.side * e;
    } else if (monsterIdle.action === 'scratch') {
      const rub = Math.sin(monsterIdle.t * Math.PI * 7) * 0.16;
      targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -1.85 + rub, e);
      targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, -0.34, e);
    } else if (monsterIdle.action === 'yawn_stretch') {
      targetHeadX += -0.25 * e;
      targetUpperX += -0.12 * e;
      targetRightArmX = THREE.MathUtils.lerp(targetRightArmX, -1.15, e);
      targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -1.15, e);
      targetRightArmZ = THREE.MathUtils.lerp(targetRightArmZ, -0.35, e);
      targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, 0.35, e);
    } else if (monsterIdle.action === 'posture_shift') {
      targetBodyZ += 0.065 * monsterIdle.side * e;
    } else if (monsterIdle.action === 'chin_daydream') {
      targetHeadX += -0.18 * e;
      targetHeadY += 0.24 * monsterIdle.side * e;
    }
  } else if (mode === 'patrol') {
    targetScaleY = 1 + breath * 0.045 + strideBounce * 0.065;
    targetBodyZ = Math.sin(walkPhase * 0.5) * 0.05;
    if (rig.weaponGroup) {
      targetRightArmX = -0.68 + swing * 0.18;
      targetLeftArmX = -0.58 - swing * 0.14;
    } else {
      targetRightArmX = -0.3 + swing * 0.62;
      targetLeftArmX = -0.3 - swing * 0.62;
    }
  } else if (mode === 'windup') {
    // Deep crouch squash before pounce / fire!
    targetScaleY = 0.8 + Math.sin(elapsed * 28) * 0.035;
    targetUpperX = -0.24;
    targetRightArmX = rig.weaponGroup ? -1.45 : -1.95;
    targetLeftArmX = rig.weaponGroup ? -1.35 : -1.75;
    targetRightArmZ = -0.22;
    targetLeftArmZ = 0.42;
  } else if (mode === 'attack' || mode === 'shoot') {
    // Explosive stretch forward + weapon aim / slash recoil!
    const punch = Math.sin(Math.min(1, attackProgress) * Math.PI);
    targetScaleY = 1.15 - punch * 0.08;
    targetBodyX = mode === 'attack' ? 0.22 * punch : -0.1 * punch;
    targetUpperX = mode === 'shoot' ? -0.14 * punch : 0.26 * punch;
    if (rig.weaponGroup) {
      targetRightArmX = -1.56 - punch * 0.34;
      targetRightArmZ = -0.22;
      targetLeftArmX = -1.42 - punch * 0.2;
      targetLeftArmZ = 0.48;
    } else {
      targetRightArmX = -1.75 * punch;
      targetLeftArmX = -1.65 * punch;
    }
  } else if (mode === 'hit') {
    targetScaleY = 0.82;
    targetBodyX = -0.22;
    targetRightArmX = 0.45;
    targetLeftArmX = 0.45;
  } else if (mode === 'ko') {
    targetScaleY = 0.72;
    targetRightArmX = 0.25;
    targetLeftArmX = 0.25;
  } else if (mode === 'celebrate') {
    targetScaleY = 1 + Math.abs(Math.sin(elapsed * 8.5)) * 0.12;
    targetRightArmX = -2.25 + Math.sin(elapsed * 10) * 0.3;
    targetLeftArmX = -2.15 - Math.sin(elapsed * 10) * 0.3;
  } else if (mode === 'laugh') {
    const cackle = Math.sin(elapsed * 11.5 + phase);
    const bellyBounce = Math.abs(cackle);
    targetScaleY = 0.98 + bellyBounce * 0.12;
    targetBodyX = -0.14 + cackle * 0.08;
    targetUpperX = -0.2 + cackle * 0.11;
    targetHeadX = -0.24 + Math.sin(elapsed * 14.5 + phase) * 0.14;
    targetHeadY = Math.sin(elapsed * 4.2 + phase) * 0.16;
    targetRightArmX = -1.78 + Math.sin(elapsed * 10.5) * 0.28;
    targetLeftArmX = -1.48 - Math.sin(elapsed * 10.5) * 0.28;
    targetRightArmZ = -0.34;
    targetLeftArmZ = 0.34;
  } else if (mode === 'taunt') {
    targetScaleY = 1.03 + Math.sin(elapsed * 5.2 + phase) * 0.05;
    targetUpperX = 0.12;
    targetHeadY = Math.sin(elapsed * 3.8 + phase) * 0.18;
    targetHeadX = 0.08 + Math.sin(elapsed * 9.0) * 0.05;
    targetRightArmX = -1.52 + Math.sin(elapsed * 6.5) * 0.16;
    targetLeftArmX = -0.52 + Math.cos(elapsed * 4.2) * 0.12;
    targetRightArmZ = -0.14;
    targetLeftArmZ = 0.32;
  } else if (mode === 'menace') {
    targetScaleY = 1.04 + Math.sin(elapsed * 4.0 + phase) * 0.045;
    targetUpperX = 0.15;
    targetHeadX = 0.12;
    targetHeadY = Math.sin(elapsed * 2.1 + phase) * 0.1;
    targetRightArmX = -0.94 + Math.sin(elapsed * 3.4) * 0.1;
    targetLeftArmX = -0.94 - Math.sin(elapsed * 3.4) * 0.1;
    targetRightArmZ = -0.24;
    targetLeftArmZ = 0.24;
  } else if (mode === 'shock') {
    targetScaleY = 1.13 + Math.sin(elapsed * 18 + phase) * 0.035;
    targetBodyX = -0.24;
    targetUpperX = -0.3;
    targetHeadX = -0.26;
    targetHeadY = Math.sin(elapsed * 16 + phase) * 0.14;
    targetRightArmX = -2.02 + Math.sin(elapsed * 15) * 0.08;
    targetLeftArmX = -2.02 - Math.sin(elapsed * 15) * 0.08;
    targetRightArmZ = -0.56;
    targetLeftArmZ = 0.56;
  } else if (mode === 'angry') {
    const rageTremble = Math.sin(elapsed * 28 + phase);
    targetScaleY = 0.94 + Math.abs(Math.sin(elapsed * 13 + phase)) * 0.09;
    targetBodyX = 0.14 + rageTremble * 0.03;
    targetBodyZ = rageTremble * 0.035;
    targetUpperX = 0.22;
    targetHeadX = 0.14;
    targetHeadY = Math.sin(elapsed * 15 + phase) * 0.11;
    targetRightArmX = -1.68 + Math.sin(elapsed * 18) * 0.26;
    targetLeftArmX = -1.68 - Math.sin(elapsed * 18) * 0.26;
    targetRightArmZ = -0.32;
    targetLeftArmZ = 0.32;
  } else if (mode === 'remorse') {
    const shiver = Math.sin(elapsed * 20 + phase) * 0.016;
    targetScaleY = 0.88 + Math.sin(elapsed * 3.6 + phase) * 0.025;
    targetBodyX = 0.24 + shiver;
    targetBodyZ = shiver * 1.1;
    targetUpperX = 0.22;
    targetHeadX = 0.28 + Math.sin(elapsed * 4.5) * 0.03;
    targetHeadY = Math.sin(elapsed * 2.0 + phase) * 0.09;
    targetRightArmX = 0.16;
    targetLeftArmX = 0.16;
    targetRightArmZ = 0.18;
    targetLeftArmZ = -0.18;
  }

  const curSy = THREE.MathUtils.damp(rig.bodyPivot.scale.y, targetScaleY, damp, dt);
  const safeSy = Math.max(0.55, curSy);
  const sXZ = 1 / Math.sqrt(safeSy);
  rig.bodyPivot.scale.set(sXZ, safeSy, sXZ);
  rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, targetBodyX, damp, dt);
  rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, targetBodyZ, damp, dt);

  if (rig.upperBody) {
    rig.upperBody.rotation.x = THREE.MathUtils.damp(rig.upperBody.rotation.x, targetUpperX, damp, dt);
  }
  if (rig.headGroup) {
    rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, targetHeadY, 10, dt);
    rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, targetHeadX, 10, dt);
  }
  if (rig.extraHeads) {
    rig.extraHeads.forEach((eh, idx) => {
      const sign = idx === 0 ? 1 : -1;
      const sway = Math.sin(elapsed * 2.4 + phase + idx * 1.9) * 0.22;
      eh.rotation.y = sign * 0.26 + sway;
      eh.rotation.x = targetHeadX + Math.cos(elapsed * 1.9 + idx * 2.3) * 0.1;
    });
  }
  if (rig.tailPivot) {
    rig.tailPivot.rotation.y = Math.sin(elapsed * (speed > 0.25 ? 7.5 : 3.2) + phase) * 0.26;
    rig.tailPivot.rotation.x = mode === 'attack' || mode === 'shoot' ? 0.35 : 0;
  }
  if (rig.rightArm) {
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRightArmX, 22, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, targetRightArmZ, 18, dt);
  }
  if (rig.leftArm) {
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLeftArmX, 22, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, targetLeftArmZ, 18, dt);
  }
  if (rig.legs) {
    const legCount = rig.legs.length;
    rig.legs.forEach((leg, idx) => {
      let sign = idx % 2 === 0 ? 1 : -1;
      if (legCount === 4) {
        // Quadruped diagonal gait: [FL, FR, BL, BR]
        sign = idx === 0 || idx === 3 ? 1 : -1;
      } else if (legCount >= 6) {
        // Insect / arachnid tripod wave gait
        sign = ((Math.floor(idx / 2) + (idx % 2)) % 2 === 0) ? 1 : -1;
      }
      let targetLegX = mode === 'ko' ? 0 : swing * sign;
      if (mode === 'idle' && monsterIdle?.action === 'leg_bounce' && monsterIdle.env > 0.01 && idx === 0) {
        targetLegX = -Math.abs(Math.sin(monsterIdle.t * Math.PI * 6)) * 0.22 * monsterIdle.env;
      }
      leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x, targetLegX, 18, dt);
    });
  }
  if (rig.leftWing && rig.rightWing) {
    const isRay = rig.type === 'spiny_mega_stingray' || rig.type === 'giant_phantom';
    const isHornet = rig.type === 'blight_hornet';
    const isHeavyFlyer =
      rig.type === 'obsidian_hydra' ||
      rig.type === 'giga_wyvern' ||
      rig.type === 'ice_shard_griffin' ||
      rig.type === 'toxic_chimera';
    const flapSpeed = isHornet ? 34 : isRay ? 4.8 : isHeavyFlyer ? 10.5 : 15.5;
    const flapAmp = isHornet ? 0.38 : isRay ? 0.28 : isHeavyFlyer ? 0.46 : 0.62;
    const flap = Math.sin(elapsed * flapSpeed + phase) * flapAmp;
    rig.leftWing.rotation.z = flap;
    rig.rightWing.rotation.z = -flap;
  }
  if (rig.type === 'guardian_sentinel' && rig.upperBody) {
    rig.upperBody.position.y = 1.18 + Math.sin(elapsed * 3.4 + phase) * 0.14;
  }
  if (rig.jawPivot) {
    const snapCycle =
      mode === 'attack' || mode === 'shoot'
        ? 0.06 + Math.sin(Math.min(1, attackProgress) * Math.PI) * 0.56
        : mode === 'laugh'
        ? 0.38 + Math.abs(Math.sin(elapsed * 15)) * 0.44
        : mode === 'taunt'
        ? 0.22 + Math.abs(Math.sin(elapsed * 9.5)) * 0.3
        : mode === 'shock'
        ? 0.62 + Math.sin(elapsed * 18) * 0.06
        : mode === 'angry'
        ? 0.36 + Math.abs(Math.sin(elapsed * 16)) * 0.34
        : mode === 'remorse'
        ? 0.06 + Math.abs(Math.sin(elapsed * 8)) * 0.12
        : mode === 'windup' || mode === 'menace'
        ? 0.42 + Math.sin(elapsed * 14) * 0.08
        : 0.16 + Math.sin(elapsed * 3.2 + phase) * 0.11;
    rig.jawPivot.rotation.x = THREE.MathUtils.damp(rig.jawPivot.rotation.x, snapCycle, 16, dt);
  }
  if (rig.tentacles) {
    const tSpd = mode === 'attack' || mode === 'shoot' ? 6.4 : 3.2;
    rig.tentacles.forEach((tent, idx) => {
      const wave = Math.sin(elapsed * tSpd + phase + idx * 0.85);
      tent.rotation.x = wave * (rig.type === 'venomous_box_jelly' ? 0.22 : 0.28);
      tent.rotation.z = Math.cos(elapsed * (tSpd * 0.82) + idx * 1.1) * 0.18;
    });
  }
  if (rig.segments) {
    const sSpd = speed > 0.25 ? 7.2 : 3.6;
    rig.segments.forEach((seg, idx) => {
      const sWave = Math.sin(elapsed * sSpd + phase - idx * 0.65);
      seg.rotation.y = sWave * 0.26;
      seg.position.y += Math.sin(elapsed * 2.4 + idx) * 0.0015;
    });
  }
  if (rig.vortexRing) {
    rig.vortexRing.rotation.y += dt * (mode === 'windup' || mode === 'attack' ? 3.8 : 1.75);
  }
  if (rig.type === 'shadow_angler' && rig.weaponGroup) {
    rig.weaponGroup.rotation.x = Math.sin(elapsed * 3.4 + phase) * 0.16;
    rig.weaponGroup.rotation.z = Math.cos(elapsed * 2.3 + phase) * 0.14;
  }
  if (rig.extraSpin && rig.extraSpin !== rig.vortexRing) {
    rig.extraSpin.rotation.y += dt * 2.4;
  }
  if (rig.eyes) {
    const blinkY =
      mode === 'ko'
        ? 0.14
        : mode === 'shock'
        ? 1.48
        : mode === 'angry'
        ? 0.72
        : mode === 'remorse'
        ? 0.48
        : computeBlinkScale(elapsed, phase + 1.4);
    for (let i = 0; i < rig.eyes.length; i++) {
      rig.eyes[i].scale.y = blinkY;
    }
  }
}

export interface BossCutsceneTraits {
  crownGroup: THREE.Group;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouthGroup: THREE.Group;
}

export function attachBossCutsceneTraits(
  mesh: THREE.Object3D,
  monsterType: MonsterType,
  palette: MaterialPalette,
): BossCutsceneTraits | null {
  if (mesh.userData.bossCutsceneTraits) {
    return mesh.userData.bossCutsceneTraits as BossCutsceneTraits;
  }
  const rig = mesh.userData.monsterRig as MonsterAnimRig | undefined;
  if (!rig) return null;

  const crownBandMat = palette.getMat(0x991b1b, 'metal');
  const crownSpikeMat = palette.getMat(0xf59e0b, 'emissive');
  const browMat = palette.getMat(0x1f0a14, 'matte');
  const mouthVoidMat = palette.getMat(0x09040d, 'matte');
  const toothMat = palette.getMat(0xf8fafc, 'matte');

  const crownGroup = new THREE.Group();
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), crownBandMat);
  crownGroup.add(band);
  for (const sx of [-0.22, 0, 0.22]) {
    const spikeH = sx === 0 ? 0.34 : 0.24;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.085, spikeH, 4), crownSpikeMat);
    spike.position.set(sx, 0.06 + spikeH * 0.5, 0.22);
    crownGroup.add(spike);
  }

  const rightBrow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 0.06), browMat);
  const leftBrow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 0.06), browMat);
  rightBrow.rotation.z = -0.32;
  leftBrow.rotation.z = 0.32;

  const mouthGroup = new THREE.Group();
  const mouthVoid = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.05), mouthVoidMat);
  const toothL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.055), toothMat);
  toothL.position.set(-0.1, 0.04, 0.008);
  const toothR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.055), toothMat);
  toothR.position.set(0.1, 0.04, 0.008);
  mouthGroup.add(mouthVoid, toothL, toothR);

  let crownParent: THREE.Object3D = rig.headGroup || rig.upperBody || rig.bodyPivot;
  let faceParent: THREE.Object3D = rig.headGroup || rig.upperBody || rig.bodyPivot;

  if (monsterType === 'forest_slime') {
    crownParent = rig.bodyPivot;
    faceParent = rig.bodyPivot;
    crownGroup.position.set(0, 1.42, 0);
    rightBrow.position.set(-0.26, 0.79, 0.69);
    leftBrow.position.set(0.26, 0.79, 0.69);
    mouthGroup.position.set(0, 0.4, 0.69);
  } else if (monsterType === 'sand_scorpion') {
    crownParent = rig.bodyPivot;
    faceParent = rig.bodyPivot;
    crownGroup.position.set(0, 0.92, 0.1);
    rightBrow.position.set(-0.22, 0.68, 0.64);
    leftBrow.position.set(0.22, 0.68, 0.64);
    mouthGroup.position.set(0, 0.36, 0.64);
  } else if (monsterType === 'ancient_treant') {
    crownParent = rig.headGroup || rig.upperBody || rig.bodyPivot;
    faceParent = rig.upperBody || rig.bodyPivot;
    crownGroup.position.set(0, 1.24, 0);
    rightBrow.position.set(-0.24, 1.18, 0.5);
    leftBrow.position.set(0.24, 1.18, 0.5);
    mouthGroup.position.set(0, 0.74, 0.49);
  } else if (monsterType === 'iron_juggernaut') {
    crownGroup.position.set(0, 0.68, 0);
    rightBrow.position.set(-0.18, 0.47, 0.38);
    leftBrow.position.set(0.18, 0.47, 0.38);
    mouthGroup.position.set(0, 0.16, 0.38);
  } else if (monsterType === 'titan_colossus') {
    crownGroup.position.set(0, 0.86, 0);
    rightBrow.position.set(-0.18, 0.51, 0.4);
    leftBrow.position.set(0.18, 0.51, 0.4);
    mouthGroup.position.set(0, 0.17, 0.4);
  } else if (monsterType === 'obsidian_hydra') {
    crownGroup.position.set(0, 0.96, 0.22);
    rightBrow.position.set(-0.15, 0.86, 0.6);
    leftBrow.position.set(0.15, 0.86, 0.6);
    mouthGroup.position.set(0, 0.58, 0.6);
  } else {
    crownGroup.position.set(0, 0.85, 0);
    rightBrow.position.set(-0.2, 0.5, 0.45);
    leftBrow.position.set(0.2, 0.5, 0.45);
    mouthGroup.position.set(0, 0.24, 0.45);
  }

  crownParent.add(crownGroup);
  faceParent.add(rightBrow, leftBrow, mouthGroup);

  const traits: BossCutsceneTraits = {
    crownGroup,
    leftBrow,
    rightBrow,
    mouthGroup,
  };
  mesh.userData.bossCutsceneTraits = traits;
  return traits;
}

export function animateBossCutsceneTraits(
  mesh: THREE.Object3D,
  mode: 'laugh' | 'menace' | 'taunt' | 'shock' | 'angry' | 'remorse' | 'idle',
  elapsed: number,
  isSpeaking: boolean,
): void {
  const traits = mesh.userData.bossCutsceneTraits as BossCutsceneTraits | undefined;
  if (!traits) return;

  if (mode === 'shock') {
    const jiggle = Math.sin(elapsed * 22) * 0.05;
    traits.rightBrow.rotation.z = 0.24 + jiggle;
    traits.leftBrow.rotation.z = -0.24 - jiggle;
    traits.mouthGroup.scale.set(0.88, isSpeaking ? 1.55 + Math.abs(Math.sin(elapsed * 14)) * 0.5 : 1.75, 1);
    traits.crownGroup.scale.setScalar(1.06 + Math.sin(elapsed * 18) * 0.04);
    return;
  }

  if (mode === 'remorse') {
    const quiver = Math.sin(elapsed * 16) * 0.03;
    traits.rightBrow.rotation.z = 0.26 + quiver;
    traits.leftBrow.rotation.z = -0.26 - quiver;
    const sy = isSpeaking ? 0.45 + Math.abs(Math.sin(elapsed * 9)) * 0.52 : 0.24;
    traits.mouthGroup.scale.set(0.76, sy, 1);
    traits.crownGroup.scale.setScalar(0.92);
    return;
  }

  const browFurrow =
    mode === 'angry'
      ? 0.54 + Math.sin(elapsed * 20) * 0.05
      : mode === 'laugh'
      ? 0.26 + Math.sin(elapsed * 12) * 0.06
      : mode === 'taunt' || mode === 'menace'
      ? 0.38
      : 0.24;
  traits.rightBrow.rotation.z = -browFurrow;
  traits.leftBrow.rotation.z = browFurrow;

  if (mode === 'laugh') {
    const sy = 1.15 + Math.abs(Math.sin(elapsed * 14.5)) * 1.15;
    traits.mouthGroup.scale.set(1.18, sy, 1);
  } else if (mode === 'angry') {
    const sy = isSpeaking ? 0.88 + Math.abs(Math.sin(elapsed * 16)) * 1.1 : 0.72 + Math.sin(elapsed * 14) * 0.14;
    traits.mouthGroup.scale.set(1.24, sy, 1);
  } else if (isSpeaking) {
    const sy = 0.72 + Math.abs(Math.sin(elapsed * 14)) * 1.1;
    traits.mouthGroup.scale.set(1.06, sy, 1);
  } else if (mode === 'menace' || mode === 'taunt') {
    traits.mouthGroup.scale.set(1.12, 0.55 + Math.sin(elapsed * 4.5) * 0.12, 1);
  } else {
    traits.mouthGroup.scale.set(0.95, 0.48, 1);
  }

  const crownPulse = 1 + Math.sin(elapsed * 5.5) * 0.045;
  traits.crownGroup.scale.setScalar(crownPulse);
}

export interface DarkCloudPortalRig {
  root: THREE.Group;
  coreSphere: THREE.Mesh;
  outerHalo: THREE.Mesh;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  puffs: Array<{
    sprite: THREE.Sprite;
    angle: number;
    radius: number;
    height: number;
    speed: number;
    baseScale: number;
    phase: number;
  }>;
  bolts: THREE.Mesh[];
  motes: THREE.Group;
  light: THREE.PointLight;
  disposables: Array<{ dispose: () => void }>;
}

function createDarkSmokeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(8, 10, 18, 0.96)');
    grad.addColorStop(0.45, 'rgba(17, 16, 36, 0.85)');
    grad.addColorStop(0.75, 'rgba(30, 20, 48, 0.42)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDarkCloudPortalRig(palette: MaterialPalette): DarkCloudPortalRig {
  const root = new THREE.Group();
  root.userData.isMapHidden = true;
  const disposables: Array<{ dispose: () => void }> = [];

  const smokeTex = createDarkSmokeTexture();
  disposables.push(smokeTex);

  const coreGeo = new THREE.SphereGeometry(1.55, 16, 14);
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0x05030a,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });
  const coreSphere = new THREE.Mesh(coreGeo, coreMat);
  coreSphere.position.set(0, 2.35, 0);
  root.add(coreSphere);
  disposables.push(coreGeo, coreMat);

  const haloGeo = new THREE.SphereGeometry(2.35, 16, 14);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x3b0764,
    transparent: true,
    opacity: 0.42,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const outerHalo = new THREE.Mesh(haloGeo, haloMat);
  outerHalo.position.set(0, 2.35, 0);
  root.add(outerHalo);
  disposables.push(haloGeo, haloMat);

  const ringAGeo = new THREE.TorusGeometry(2.4, 0.14, 8, 28);
  const ringAMat = new THREE.MeshBasicMaterial({
    color: 0x1e1b4b,
    transparent: true,
    opacity: 0.86,
  });
  const ringA = new THREE.Mesh(ringAGeo, ringAMat);
  ringA.position.set(0, 2.35, 0);
  root.add(ringA);
  disposables.push(ringAGeo, ringAMat);

  const ringBGeo = new THREE.TorusGeometry(2.9, 0.1, 8, 28);
  const ringBMat = new THREE.MeshBasicMaterial({
    color: 0x991b1b,
    transparent: true,
    opacity: 0.72,
  });
  const ringB = new THREE.Mesh(ringBGeo, ringBMat);
  ringB.position.set(0, 2.35, 0);
  ringB.rotation.x = Math.PI * 0.42;
  root.add(ringB);
  disposables.push(ringBGeo, ringBMat);

  const puffs: DarkCloudPortalRig['puffs'] = [];
  const puffTints = [0x090b12, 0x111827, 0x1e1b4b, 0x2e1065, 0x18181b];
  for (let i = 0; i < 18; i++) {
    const pMat = new THREE.SpriteMaterial({
      map: smokeTex,
      color: puffTints[i % puffTints.length],
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    disposables.push(pMat);
    const sprite = new THREE.Sprite(pMat);
    const angle = (i / 18) * Math.PI * 2;
    const radius = i < 6 ? 0.55 + (i % 3) * 0.35 : 1.35 + (i % 4) * 0.48;
    const height = 0.9 + ((i * 7) % 10) * 0.34;
    const speed = (i % 2 === 0 ? 1 : -1) * (1.2 + (i % 5) * 0.32);
    const baseScale = i < 6 ? 3.5 : 2.35 + (i % 3) * 0.65;
    sprite.scale.setScalar(baseScale);
    sprite.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius * 0.8);
    root.add(sprite);
    puffs.push({ sprite, angle, radius, height, speed, baseScale, phase: i * 1.17 });
  }

  const bolts: THREE.Mesh[] = [];
  const boltGeo = new THREE.BoxGeometry(0.11, 1.85, 0.11);
  disposables.push(boltGeo);
  const boltMat = palette.getMat(0xe879f9, 'emissive');
  const boltRedMat = palette.getMat(0xf43f5e, 'emissive');
  for (let i = 0; i < 4; i++) {
    const bolt = new THREE.Mesh(boltGeo, i % 2 === 0 ? boltMat : boltRedMat);
    const a = (i / 4) * Math.PI * 2;
    bolt.position.set(Math.cos(a) * 1.75, 2.35, Math.sin(a) * 1.5);
    bolt.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.42;
    root.add(bolt);
    bolts.push(bolt);
  }

  const motes = new THREE.Group();
  motes.position.set(0, 2.2, 0);
  const moteGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  const moteMat = palette.getMat(0xc084fc, 'emissive');
  disposables.push(moteGeo);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(moteGeo, moteMat);
    const a = (i / 12) * Math.PI * 2;
    const r = 1.9 + (i % 3) * 0.65;
    m.position.set(Math.cos(a) * r, ((i % 5) - 2) * 0.65, Math.sin(a) * r);
    motes.add(m);
  }
  root.add(motes);

  const light = new THREE.PointLight(0xa855f7, 0, 15, 1.5);
  light.position.set(0, 2.6, 0.4);
  root.add(light);

  root.traverse((obj) => {
    obj.userData.isMapHidden = true;
  });

  return {
    root,
    coreSphere,
    outerHalo,
    ringA,
    ringB,
    puffs,
    bolts,
    motes,
    light,
    disposables,
  };
}

export function updateDarkCloudPortal(
  rig: DarkCloudPortalRig,
  elapsed: number,
  dt: number,
  openScale: number,
  surgeIntensity: number,
): void {
  const s = Math.max(0.001, openScale);
  rig.root.scale.setScalar(s);
  rig.root.visible = openScale > 0.01;

  const corePulse = 1 + Math.sin(elapsed * 7.2) * 0.08 + surgeIntensity * 0.18;
  rig.coreSphere.scale.setScalar(corePulse);
  rig.outerHalo.scale.setScalar(1.02 + Math.cos(elapsed * 5.4) * 0.09 + surgeIntensity * 0.24);

  const spinMult = 1 + surgeIntensity * 1.9;
  rig.ringA.rotation.z += dt * 2.4 * spinMult;
  rig.ringA.rotation.y += dt * 1.3 * spinMult;
  rig.ringB.rotation.z -= dt * 3.1 * spinMult;
  rig.ringB.rotation.x = Math.PI * 0.42 + Math.sin(elapsed * 2.6) * 0.28;
  rig.motes.rotation.y += dt * 2.6 * spinMult;

  for (let i = 0; i < rig.puffs.length; i++) {
    const p = rig.puffs[i];
    const ang = p.angle + elapsed * p.speed * spinMult;
    const rad = p.radius * (0.9 + Math.sin(elapsed * 2.8 + p.phase) * 0.14);
    const yOff = Math.sin(elapsed * 2.4 + p.phase) * 0.26;
    p.sprite.position.set(Math.cos(ang) * rad, p.height + yOff, Math.sin(ang) * rad * 0.78);
    const ps = p.baseScale * (0.9 + Math.sin(elapsed * 4.5 + p.phase) * 0.15 + surgeIntensity * 0.18);
    p.sprite.scale.setScalar(ps);
  }

  for (let i = 0; i < rig.bolts.length; i++) {
    const bolt = rig.bolts[i];
    const flash = Math.sin(elapsed * (23 + i * 7) + i * 2.1);
    bolt.visible = flash > 0.55 - surgeIntensity * 0.35;
    bolt.rotation.y += dt * (4.5 + i);
  }

  rig.light.intensity =
    Math.min(1, openScale) * (3.2 + Math.sin(elapsed * 9.5) * 1.1 + surgeIntensity * 4.2);
}

// 3D Armed Raider Shooter Enemy (Articulated Limbs, Roblox-Style Blaster & Aim/Recoil Stance)
export function createShooterMesh(palette: MaterialPalette): THREE.Group {
  const root = new THREE.Group();
  addShadow(root, palette, 0.95);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const darkArmor = palette.getMat(0x1e293b, 'metal');
  const slateArmor = palette.getMat(0x334155, 'metal');
  const redTrim = palette.getMat(0x991b1b, 'metal');
  const redGlow = palette.getMat(0xf43f5e, 'emissive');

  const makeLeg = (lx: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(lx, 0.86, 0);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.56, 0.36), slateArmor);
    shin.position.y = -0.28;
    shin.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.46), darkArmor);
    boot.position.set(0, -0.7, 0.04);
    boot.castShadow = true;
    leg.add(shin, boot);
    return leg;
  };
  const leftLeg = makeLeg(-0.23);
  const rightLeg = makeLeg(0.23);
  bodyPivot.add(leftLeg, rightLeg);

  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.88, 0);
  bodyPivot.add(upperBody);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.98, 0.62), darkArmor);
  torso.position.y = 0.5;
  torso.castShadow = true;
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.14), redTrim);
  chestPlate.position.set(0, 0.58, 0.3);
  const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), redGlow);
  coreGem.position.set(0, 0.58, 0.4);
  upperBody.add(torso, chestPlate, coreGem);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.02, 0);
  upperBody.add(headGroup);

  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.74, 0.8), slateArmor);
  helm.position.y = 0.38;
  helm.castShadow = true;
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.68), redTrim);
  crest.position.y = 0.8;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.1), redGlow);
  visor.position.set(0, 0.4, 0.42);
  headGroup.add(helm, crest, visor);

  const weaponGroup = new THREE.Group();
  const makeShooterArm = (ax: number, withBlaster: boolean): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(ax, 0.86, 0);
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.38), redTrim);
    pauldron.position.y = -0.14;
    pauldron.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.5, 0.3), slateArmor);
    forearm.position.y = -0.46;
    forearm.castShadow = true;
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.28), darkArmor);
    glove.position.y = -0.74;
    arm.add(pauldron, forearm, glove);
    if (withBlaster) {
      weaponGroup.position.set(0, -0.74, 0.08);
      weaponGroup.rotation.x = Math.PI / 2;
      weaponGroup.add(createEnemyBlasterMesh(palette, 'raider', 0.98));
      arm.add(weaponGroup);
    }
    return arm;
  };
  const leftArm = makeShooterArm(-0.62, false);
  const rightArm = makeShooterArm(0.62, true);
  upperBody.add(leftArm, rightArm);

  const shooterRig: ShooterAnimRig = {
    bodyPivot,
    upperBody,
    headGroup,
    visor,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponGroup,
  };
  root.userData.shooterRig = shooterRig;
  return root;
}

export interface ShooterAnimInput {
  speed: number;
  walkPhase: number;
  aimAlpha: number; // 0 = patrol ready, 1 = full aiming telegraph
  recoil: number; // 0..1 barrel kickback impulse
  hitSquash: number; // 0..1 hit impact squash
  elapsed: number;
  phase: number;
  dt: number;
}

export function animateShooterRig(mesh: THREE.Object3D, input: ShooterAnimInput): void {
  const rig = mesh.userData.shooterRig as ShooterAnimRig | undefined;
  if (!rig) return;

  const { speed, walkPhase, aimAlpha, recoil, hitSquash, elapsed, phase, dt } = input;
  const moving = speed > 0.25;
  const swing = moving ? Math.sin(walkPhase) * 0.58 : 0;
  const breath = Math.sin(elapsed * 2.8 + phase);
  const shooterIdle = !moving && aimAlpha < 0.08 ? computeIdleBehavior(elapsed, phase + 3.1) : null;

  // Volume-preserving living breathing + windup/hit squash-and-stretch!
  const stepBounce = moving ? Math.abs(Math.sin(walkPhase)) * 0.05 : 0;
  const targetSy =
    1 +
    breath * 0.04 +
    (shooterIdle ? shooterIdle.deepBreath * 0.036 : 0) +
    stepBounce -
    aimAlpha * 0.07 +
    recoil * 0.09 -
    hitSquash * 0.16;
  const curSy = THREE.MathUtils.damp(rig.bodyPivot.scale.y, targetSy, 18, dt);
  const safeSy = Math.max(0.65, curSy);
  const sXZ = 1 / Math.sqrt(safeSy);
  rig.bodyPivot.scale.set(sXZ, safeSy, sXZ);

  // Legs stride (with occasional bored leg bounce when idle)
  const idleTap =
    shooterIdle && shooterIdle.action === 'leg_bounce' && shooterIdle.env > 0.01
      ? -Math.abs(Math.sin(shooterIdle.t * Math.PI * 6)) * 0.2 * shooterIdle.env
      : 0;
  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, swing + idleTap, 18, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -swing, 18, dt);

  // Torso twists into two-handed rifle aim stance + kicks back on recoil!
  const scanYaw =
    shooterIdle && shooterIdle.action === 'scan' && shooterIdle.env > 0.01
      ? Math.sin(shooterIdle.t * Math.PI * 2) * 0.34 * shooterIdle.side * shooterIdle.env
      : 0;
  const targetUpperY = THREE.MathUtils.lerp(-0.18, -0.38, aimAlpha) + scanYaw * 0.3;
  const targetUpperX =
    THREE.MathUtils.lerp(0.03, 0.08 - recoil * 0.16, aimAlpha) - hitSquash * 0.2;
  rig.upperBody.rotation.y = THREE.MathUtils.damp(rig.upperBody.rotation.y, targetUpperY, 16, dt);
  rig.upperBody.rotation.x = THREE.MathUtils.damp(rig.upperBody.rotation.x, targetUpperX, 18, dt);

  // Head counter-rotates to lock eyes on target or scans surroundings when idle!
  rig.headGroup.rotation.y = THREE.MathUtils.damp(
    rig.headGroup.rotation.y,
    -targetUpperY * 0.92 + scanYaw,
    14,
    dt,
  );
  rig.headGroup.rotation.x = THREE.MathUtils.damp(
    rig.headGroup.rotation.x,
    aimAlpha * 0.06 - recoil * 0.1 + (shooterIdle ? shooterIdle.swallowNod : 0),
    16,
    dt,
  );

  // Right arm (trigger + blaster) & Left arm (foregrip support)
  const targetRightArmX = THREE.MathUtils.lerp(-0.78 + swing * 0.14, -1.52 - recoil * 0.34, aimAlpha);
  const targetRightArmZ = THREE.MathUtils.lerp(-0.18, -0.24, aimAlpha);
  const targetRightArmY = THREE.MathUtils.lerp(0.14, 0.2, aimAlpha);

  const targetLeftArmX = THREE.MathUtils.lerp(-0.9 - swing * 0.1, -1.44 - recoil * 0.22, aimAlpha);
  const targetLeftArmZ = THREE.MathUtils.lerp(0.44, 0.56, aimAlpha);
  const targetLeftArmY = -0.14;

  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRightArmX, 24, dt);
  rig.rightArm.rotation.y = THREE.MathUtils.damp(rig.rightArm.rotation.y, targetRightArmY, 20, dt);
  rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, targetRightArmZ, 20, dt);

  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLeftArmX, 24, dt);
  rig.leftArm.rotation.y = THREE.MathUtils.damp(rig.leftArm.rotation.y, targetLeftArmY, 20, dt);
  rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, targetLeftArmZ, 20, dt);

  rig.weaponGroup.rotation.y = THREE.MathUtils.damp(
    rig.weaponGroup.rotation.y,
    THREE.MathUtils.lerp(0.22, 0.3, aimAlpha),
    20,
    dt,
  );
  rig.weaponGroup.position.z = THREE.MathUtils.damp(
    rig.weaponGroup.position.z,
    0.08 - recoil * 0.07,
    24,
    dt,
  );
  rig.visor.scale.y = computeBlinkScale(elapsed, phase + 2.1);
}

// 6. Swirling Stone Portal to Istana IELTS ("Portal Kerajaan")
export function createPortalArch(palette: MaterialPalette): PortalArchRig {
  const root = new THREE.Group();
  const stone = palette.getPixelMat('cobble', 0x94a3b8);
  const darkStone = palette.getPixelMat('cobble', 0x475569);

  const base = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.75, 4.4), darkStone);
  base.position.y = 0.375;
  base.receiveShadow = true;
  root.add(base);

  const step = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.38, 5.2), stone);
  step.position.y = 0.19;
  step.receiveShadow = true;
  root.add(step);

  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(2.0, 7.2, 2.2), stone);
  pillarL.position.set(-3.9, 3.8, 0);
  pillarL.castShadow = true;
  const pillarR = new THREE.Mesh(new THREE.BoxGeometry(2.0, 7.2, 2.2), stone);
  pillarR.position.set(3.9, 3.8, 0);
  pillarR.castShadow = true;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.8, 2.5), darkStone);
  lintel.position.set(0, 7.8, 0);
  lintel.castShadow = true;
  root.add(pillarL, pillarR, lintel);

  const torchL = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), palette.getMat(0xf59e0b, 'emissive'));
  torchL.position.set(-4.2, 1.8, 1.5);
  const torchR = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), palette.getMat(0xf59e0b, 'emissive'));
  torchR.position.set(4.2, 1.8, 1.5);
  root.add(torchL, torchR);

  const ringOuter = new THREE.Mesh(
    new THREE.TorusGeometry(2.75, 0.25, 10, 28),
    palette.getMat(0xa855f7, 'emissive'),
  );
  ringOuter.position.set(0, 4.1, 0);

  const ringInner = new THREE.Mesh(
    new THREE.TorusGeometry(1.9, 0.2, 8, 24),
    palette.getMat(0x22d3ee, 'emissive'),
  );
  ringInner.position.set(0, 4.1, 0.08);

  const coreDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.65, 24),
    new THREE.MeshBasicMaterial({
      color: 0x7e22ce,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    }),
  );
  coreDisc.position.set(0, 4.1, -0.05);
  root.add(ringOuter, ringInner, coreDisc);

  return { root, ringOuter, ringInner, coreDisc };
}

export function createIslandRibbonPedestal(
  zoneId: ZoneId,
  accentHex: number,
  palette: MaterialPalette,
  disposables: Array<{ dispose: () => void }> = [],
): IslandRibbonPedestalRig {
  const root = new THREE.Group();
  root.userData.islandRibbonZone = zoneId;

  const stoneBaseMat = palette.getPixelMat('cobble', 0x94a3b8);
  const stoneTrimMat = palette.getMat(0x475569, 'matte');
  const ribbonMat = palette.getMat(0xe11d48, 'gloss');
  const ribbonGlowMat = palette.getMat(0xfb7185, 'emissive');
  const goldMat = palette.getMat(0xfbbf24, 'metal');

  const plinthStep = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 1.75), stoneTrimMat);
  plinthStep.position.y = 0.12;
  plinthStep.castShadow = true;
  plinthStep.receiveShadow = true;

  const plinthCol = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.08, 1.12), stoneBaseMat);
  plinthCol.position.y = 0.78;
  plinthCol.castShadow = true;
  plinthCol.receiveShadow = true;

  const plinthCap = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.22, 1.38), stoneTrimMat);
  plinthCap.position.y = 1.43;
  plinthCap.castShadow = true;

  const emblemTile = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.08), goldMat);
  emblemTile.position.set(0, 0.85, 0.58);
  emblemTile.rotation.z = Math.PI / 4;

  const beaconRingGeo = new THREE.RingGeometry(1.18, 1.54, 24);
  const beaconRingMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const beaconRing = new THREE.Mesh(beaconRingGeo, beaconRingMat);
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = 0.06;

  // 3D Crimson Ribbon Bow ("Pita Merah 3D") floating above the stone pedestal
  const ribbonPivot = new THREE.Group();
  ribbonPivot.position.y = 2.15;

  const knot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.26), ribbonGlowMat);
  const loopL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.2), ribbonMat);
  loopL.position.set(-0.36, 0.08, 0);
  loopL.rotation.z = 0.34;
  const loopR = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.2), ribbonMat);
  loopR.position.set(0.36, 0.08, 0);
  loopR.rotation.z = -0.34;

  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.14), ribbonMat);
  tailL.position.set(-0.2, -0.36, 0.02);
  tailL.rotation.z = 0.26;
  const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.14), ribbonMat);
  tailR.position.set(0.2, -0.36, 0.02);
  tailR.rotation.z = -0.26;

  const goldBand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.3), goldMat);
  ribbonPivot.add(knot, loopL, loopR, tailL, tailR, goldBand);

  // Translucent Seal Dome + Lock Collar shown before that island's cave mission is cleared
  const lockCollarGeo = new THREE.TorusGeometry(0.78, 0.09, 8, 20);
  const lockCollarMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.95,
    roughness: 0.3,
    metalness: 0.35,
  });
  const lockCollar = new THREE.Mesh(lockCollarGeo, lockCollarMat);
  lockCollar.rotation.x = Math.PI / 2;
  lockCollar.position.y = 1.56;

  const lockDomeGeo = new THREE.IcosahedronGeometry(0.95, 1);
  const lockDomeMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.26,
    wireframe: true,
    depthWrite: false,
  });
  const lockDome = new THREE.Mesh(lockDomeGeo, lockDomeMat);
  lockDome.position.y = 2.15;
  lockDome.add(lockCollar);
  lockCollar.position.y = -0.56;

  disposables.push(beaconRingGeo, beaconRingMat, lockCollarGeo, lockCollarMat, lockDomeGeo, lockDomeMat);
  root.add(plinthStep, plinthCol, plinthCap, emblemTile, beaconRing, ribbonPivot, lockDome);

  return {
    zoneId,
    root,
    ribbonPivot,
    lockDome,
    beaconRingMat,
    lockCollarMat,
  };
}

// 7. 6 Atmospheric Area Mists across Islands (lift dramatically when Zone Boss & island monsters are beaten!)
export function createAreaMists(): Map<ZoneId, THREE.Mesh> {
  const mists = new Map<ZoneId, THREE.Mesh>();
  const zones = Object.keys(ZONE_INFO) as ZoneId[];
  for (const zId of zones) {
    const info = ZONE_INFO[zId];
    const disk = ISLAND_DISKS.find((d) => d.id === zId);
    const cx = disk?.cx ?? info.x;
    const cz = disk?.cz ?? info.z;
    const gy = getArchipelagoGroundY(cx, cz);
    const rTop = (disk?.radius ?? 56) * 0.86;
    const rBot = (disk?.radius ?? 56) * 0.96;
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x334155),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 14.5, 32, 1, true), mat);
    ring.position.set(cx, gy + 5.8, cz);
    mists.set(zId, ring);
  }
  return mists;
}

// 8. Minecraft-Styled RPG Desa Sapaan Cottages on Archipelago Island
export function createZoneLandmarks(palette: MaterialPalette): THREE.Group {
  const group = new THREE.Group();

  // Desa Sapaan 12m x 10m Village Houses placed cleanly on stepped terraces
  const c1 = createMinecraftHouse(palette, {
    x: -13.5,
    z: 84.0,
    rotY: 0.35,
    width: 12.0,
    depth: 10.0,
    wallHeight: 5.2,
    roofTint: 0xd97706,
    flowerBox: true,
  });
  c1.position.y = getArchipelagoGroundY(-13.5, 84.0);

  const c2 = createMinecraftHouse(palette, {
    x: -20.0,
    z: 118.0,
    rotY: 1.15,
    width: 12.0,
    depth: 10.0,
    wallHeight: 5.2,
    roofTint: 0xea580c,
    flowerBox: true,
  });
  c2.position.y = getArchipelagoGroundY(-20.0, 118.0);

  group.add(c1, c2);
  return group;
}

export function getZoneForPosition(x: number, z: number): ZoneId {
  return getArchipelagoZoneForPosition(x, z);
}

function drawDoorSignPlaque(
  ctx: CanvasRenderingContext2D,
  def: DoorDef,
  status: 'locked' | 'open' | 'cleared',
): void {
  ctx.clearRect(0, 0, 512, 128);

  const bgFill =
    status === 'cleared'
      ? 'rgba(6, 78, 59, 0.94)'
      : status === 'locked'
      ? 'rgba(15, 23, 42, 0.94)'
      : 'rgba(15, 23, 42, 0.92)';
  const strokeMain =
    status === 'cleared'
      ? '#10b981'
      : status === 'locked'
      ? '#ef4444'
      : def.index === 4
      ? '#f43f5e'
      : '#f59e0b';
  const strokeInner =
    status === 'cleared'
      ? 'rgba(167, 243, 208, 0.58)'
      : status === 'locked'
      ? 'rgba(252, 165, 165, 0.35)'
      : 'rgba(253, 230, 138, 0.45)';

  ctx.fillStyle = bgFill;
  ctx.beginPath();
  ctx.roundRect(10, 10, 492, 108, 22);
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = strokeMain;
  ctx.beginPath();
  ctx.roundRect(10, 10, 492, 108, 22);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.strokeStyle = strokeInner;
  ctx.beginPath();
  ctx.roundRect(18, 18, 476, 92, 16);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const prefix = status === 'cleared' ? '✓ ' : status === 'locked' ? '🔒 ' : '';
  ctx.font = 'bold 33px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = status === 'cleared' ? '#ecfdf5' : status === 'locked' ? '#e2e8f0' : '#fef3c7';
  ctx.fillText(`${prefix}${def.index + 1}. ${def.name}`, 256, 48);

  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  if (status === 'cleared') {
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText(`SUDAH DIJAWAB ✓ · ${def.modeLabel}`, 256, 88);
  } else if (status === 'locked') {
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('TERKUNCI · Selesaikan 4 Pintu & Monster', 256, 88);
  } else {
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(def.modeLabel, 256, 88);
  }
}

function createDoorSignSprite(
  def: DoorDef,
  disposables: Array<{ dispose: () => void }>,
): {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  drawDoorSignPlaque(ctx, def, 'open');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  disposables.push(tex, mat);

  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.1, 1.02, 1);
  // Ignore raycasts on text billboard so clicks/camera pass cleanly to solid meshes
  sprite.raycast = () => {};
  return { sprite, canvas, ctx, tex };
}

function createClearedCheckCrest(palette: MaterialPalette): THREE.Group {
  const crest = new THREE.Group();
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 1.18, 0.22),
    palette.getMat(0x064e3b, 'matte'),
  );
  const border = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 1.32, 0.14),
    palette.getMat(0x10b981, 'emissive'),
  );
  border.position.z = -0.02;

  const tickMat = palette.getMat(0x6ee7b7, 'emissive');
  const shortLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.46, 0.14), tickMat);
  shortLeg.position.set(-0.2, -0.08, 0.12);
  shortLeg.rotation.z = 0.72;

  const longLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.82, 0.14), tickMat);
  longLeg.position.set(0.14, 0.06, 0.12);
  longLeg.rotation.z = -0.68;

  crest.add(border, backing, shortLeg, longLeg);
  crest.visible = false;
  return crest;
}

// 9. Distinct 3D Mission Landmarks inside Zone Dungeons (Pool, Tunnel, Echo Shrine, Bridge, Boss Gate)
export function createDungeonDoorRig(
  def: DoorDef,
  palette: MaterialPalette,
  disposables: Array<{ dispose: () => void }> = [],
  zoneId?: ZoneId,
): DungeonDoorRig {
  const group = new THREE.Group();
  group.position.set(def.x, def.y ?? 0, def.z);
  group.userData.doorIndex = def.index;
  // Face specified rotY or inward toward arena center
  group.rotation.y = def.rotY ?? Math.atan2(-def.x, -def.z);

  const frameMat = palette.createSurfaceMat({
    color: 0x78350f,
    roughness: 0.62,
    metalness: 0.18,
  });
  const orbMat = palette.createSurfaceMat({
    color: 0xc084fc,
    emissive: 0xa855f7,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const runeMat = palette.createSurfaceMat({
    color: 0xc084fc,
    emissive: 0xa855f7,
    emissiveIntensity: 1.0,
    roughness: 0.22,
  });
  disposables.push(frameMat, orbMat, runeMat);

  const stoneDark = palette.getMat(0x1f2430, 'matte');
  const stoneMid = palette.getMat(0x363d4a, 'matte');
  const stoneLight = palette.getMat(0x525c6e, 'matte');
  const woodDark = palette.getMat(0x452814, 'matte');
  const woodWarm = palette.getMat(0x6b3e1f, 'matte');
  const mossGreen = palette.getMat(0x3f6212, 'matte');
  const lanternGlow = palette.getMat(0xfbbf24, 'emissive');
  const emberGlow = palette.getMat(0xf97316, 'emissive');

  let orbBaseY = 4.2;
  let crestY = 4.95;
  let crestZ = 0.72;

  const buildRunicMagicDoor45m = (lx: number, ly: number, lz: number, rotY = 0) => {
    const dGrp = new THREE.Group();
    dGrp.position.set(lx, ly, lz);
    dGrp.rotation.y = rotY;
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 1.8), stoneDark);
    step1.position.set(0, 0.125, 0.6);
    step1.receiveShadow = true;
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.9, 1.1), stoneMid);
    pL.position.set(-1.7, 2.45, 0);
    pL.castShadow = true;
    const pR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.9, 1.1), stoneMid);
    pR.position.set(1.7, 2.45, 0);
    pR.castShadow = true;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.92, 1.25), stoneLight);
    lintel.position.set(0, 4.95, 0);
    const carveStoneBand = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.34, 1.32), stoneDark);
    carveStoneBand.position.set(0, 4.95, 0.02);
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 1.38), frameMat);
    keystone.position.set(0, 4.95, 0.04);

    // 4.5m tall recessed dark timber double doors
    const leafL = new THREE.Mesh(new THREE.BoxGeometry(1.22, 4.5, 0.3), woodDark);
    leafL.position.set(-0.62, 2.25, -0.05);
    const leafR = new THREE.Mesh(new THREE.BoxGeometry(1.22, 4.5, 0.3), woodDark);
    leafR.position.set(0.62, 2.25, -0.05);
    const ironBandTop = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.2, 0.34), stoneDark);
    ironBandTop.position.set(0, 4.1, 0.02);
    const ironBandMid = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.18, 0.34), stoneDark);
    ironBandMid.position.set(0, 1.5, 0.02);

    // Glowing arcane runes (purple when open, crimson when locked, emerald when cleared)
    const runeCenter = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.12), runeMat);
    runeCenter.position.set(0, 2.78, 0.14);
    runeCenter.rotation.z = Math.PI / 4;
    const runeGlyphL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.45, 0.1), runeMat);
    runeGlyphL.position.set(-0.68, 2.75, 0.12);
    const runeGlyphR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.45, 0.1), runeMat);
    runeGlyphR.position.set(0.68, 2.75, 0.12);

    // Twin warm voxel wall torch sconces beside the 4.5m door
    [-2.25, 2.25].forEach((tx) => {
      const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), woodDark);
      sconce.position.set(tx, 2.1, 0.52);
      const ember = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.26), emberGlow);
      ember.position.set(tx, 2.52, 0.52);
      const flame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.2), lanternGlow);
      flame.position.set(tx, 2.72, 0.52);
      dGrp.add(sconce, ember, flame);
    });

    dGrp.add(
      step1,
      pL,
      pR,
      lintel,
      carveStoneBand,
      keystone,
      leafL,
      leafR,
      ironBandTop,
      ironBandMid,
      runeCenter,
      runeGlyphL,
      runeGlyphR,
    );
    return dGrp;
  };

  if (zoneId === 'desa_sapaan' && def.index === 0) {
    // Door 0: Sumur Tua — Open Standing Weathered Mossy Runic Stone Archway beside the Stone Well
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 1.85), stoneDark);
    plinth.position.set(0, 0.12, 0);
    plinth.receiveShadow = true;
    const thresholdRune = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 0.45), runeMat);
    thresholdRune.position.set(0, 0.25, 0);
    const colL = new THREE.Mesh(new THREE.BoxGeometry(0.98, 4.4, 1.02), stoneMid);
    colL.position.set(-1.55, 2.32, 0);
    colL.castShadow = true;
    colL.receiveShadow = true;
    const colR = colL.clone();
    colR.position.x = 1.55;
    const baseL = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.45, 1.28), stoneDark);
    baseL.position.set(-1.55, 0.35, 0);
    const baseR = baseL.clone();
    baseR.position.x = 1.55;
    const archLint = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.85, 1.12), stoneLight);
    archLint.position.set(0, 4.72, 0);
    const archTopStep = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.45, 1.12), stoneMid);
    archTopStep.position.set(0, 5.32, 0);
    const mossTop = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.24, 1.16), mossGreen);
    mossTop.position.set(0, 5.62, 0);
    const runeL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 0.16), runeMat);
    runeL.position.set(-1.1, 2.42, 0.52);
    const runeR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 0.16), runeMat);
    runeR.position.set(1.1, 2.42, 0.52);
    group.add(
      plinth,
      thresholdRune,
      baseL,
      baseR,
      colL,
      colR,
      archLint,
      archTopStep,
      mossTop,
      runeL,
      runeR,
    );
    crestY = 5.65;
    crestZ = 0.3;
    orbBaseY = 6.25;
  } else if (zoneId === 'desa_sapaan' && def.index === 1) {
    // Door 1: Jembatan Batu — Glowing Cyan-Blue Runic Cliff Portal right across the Arched Stone Bridge
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.4, 2.4), stoneMid);
    ledge.position.set(0, 0.2, -0.35);
    ledge.receiveShadow = true;
    const magicDoor = buildRunicMagicDoor45m(0, 0.4, -0.55, 0);
    group.add(ledge, magicDoor);
    crestY = 5.4;
    crestZ = 0.25;
    orbBaseY = 6.15;
  } else if (zoneId === 'desa_sapaan' && def.index === 2) {
    // Door 2: Lumbung — Warm Torch-Lit Timber Guardhouse Double Doors inside East Labyrinth
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.32, 2.2), stoneMid);
    ledge.position.set(0, 0.16, -0.25);
    const magicDoor = buildRunicMagicDoor45m(0, 0.32, -0.45, 0);
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.9, 0.95), woodWarm);
    crate1.position.set(-2.3, 0.77, 0.45);
    const barrel1 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.95, 10), woodDark);
    barrel1.position.set(2.35, 0.79, 0.45);
    group.add(ledge, magicDoor, crate1, barrel1);
    crestY = 5.35;
    crestZ = 0.25;
    orbBaseY = 6.1;
  } else if (zoneId === 'desa_sapaan' && def.index === 3) {
    // Door 3: Parit — Glowing Blue-Rune Cliff Tunnel Archway directly behind Exit Portal Terrace
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.35, 2.2), stoneMid);
    ledge.position.set(0, 0.175, -0.3);
    const magicDoor = buildRunicMagicDoor45m(0, 0.35, -0.5, 0);
    group.add(ledge, magicDoor);
    crestY = 5.35;
    crestZ = 0.25;
    orbBaseY = 6.1;
  } else if (zoneId === 'desa_sapaan' && def.index === 4) {
    // Door 4: Sel Tebing Rani — Colossal Towering Carved Runic Double Gate at High Boss Courtyard!
    const terrace1 = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.45, 3.6), stoneDark);
    terrace1.position.set(0, 0.225, -0.35);
    terrace1.receiveShadow = true;
    const stairS = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 1.6), stoneMid);
    stairS.position.set(0, 0.12, 1.85);
    const magicDoor = buildRunicMagicDoor45m(0, 0.45, -0.75, 0);
    magicDoor.scale.set(1.55, 1.55, 1.3);
    // Grand stepped rounded/arched carved stone pediment overhead (~9.5m total height!)
    const pediment1 = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.75, 1.7), stoneLight);
    pediment1.position.set(0, 8.65, -0.75);
    const pediment2 = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.7, 1.75), stoneMid);
    pediment2.position.set(0, 9.35, -0.75);
    const pediment3 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.55, 1.8), frameMat);
    pediment3.position.set(0, 9.95, -0.75);
    [-4.3, 4.3].forEach((bx) => {
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.4, 0.95), stoneMid);
      ped.position.set(bx, 1.4, 1.25);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.55), lanternGlow);
      lamp.position.set(bx, 2.9, 1.25);
      group.add(ped, lamp);
    });
    group.add(terrace1, stairS, magicDoor, pediment1, pediment2, pediment3);
    crestY = 8.4;
    crestZ = 0.45;
    orbBaseY = 10.6;
  } else if (def.mode === 'cards') {
    const outerRim = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.48, 8), stoneMid);
    outerRim.position.y = 0.24;
    outerRim.castShadow = true;
    outerRim.receiveShadow = true;

    const stoneCurb = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.24, 6, 8), frameMat);
    stoneCurb.rotation.x = Math.PI / 2;
    stoneCurb.rotation.z = Math.PI / 8;
    stoneCurb.position.y = 0.52;

    const waterMat = palette.createSurfaceMat({
      color: 0x0284c7,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.72,
      roughness: 0.15,
      metalness: 0.15,
    });
    disposables.push(waterMat);
    const waterPool = new THREE.Mesh(new THREE.CylinderGeometry(1.88, 1.88, 0.14, 16), waterMat);
    waterPool.position.y = 0.46;

    const poolRuneMat = palette.getMat(0xa7f3d0, 'emissive');
    [
      [-0.7, 0.56, 0.4],
      [0.65, 0.56, -0.5],
      [0.15, 0.56, 0.75],
    ].forEach(([rx, ry, rz]) => {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.45), poolRuneMat);
      tile.position.set(rx, ry, rz);
      tile.rotation.y = rx;
      group.add(tile);
    });

    const postOffsets: Array<[number, number]> = [
      [-1.55, -1.55],
      [1.55, -1.55],
      [-1.55, 1.55],
      [1.55, 1.55],
    ];
    postOffsets.forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.25, 0.28), woodDark);
      post.position.set(px, 1.45, pz);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.4), frameMat);
      cap.position.set(px, 2.55, pz);
      group.add(post, cap);
    });

    const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 3.4), woodWarm);
    canopyFrame.position.y = 2.68;
    const canopyPeak = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.65, 2.3), frameMat);
    canopyPeak.position.y = 3.12;

    group.add(outerRim, stoneCurb, waterPool, canopyFrame, canopyPeak);
    crestY = 3.55;
    crestZ = 1.35;
    orbBaseY = 4.15;
  } else if (def.mode === 'duel') {
    const floorRunner = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.18, 3.8), stoneDark);
    floorRunner.position.y = 0.09;
    floorRunner.receiveShadow = true;

    const duelCarpet = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.06, 3.6),
      palette.getMat(0xbe123c, 'matte'),
    );
    duelCarpet.position.y = 0.2;

    [-1.25, 0, 1.25].forEach((az) => {
      const archL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.0, 0.5), stoneMid);
      archL.position.set(-1.32, 1.5, az);
      archL.castShadow = true;
      const archR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.0, 0.5), stoneMid);
      archR.position.set(1.32, 1.5, az);
      archR.castShadow = true;
      const archTop = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.55, 0.56), frameMat);
      archTop.position.set(0, 3.15, az);
      group.add(archL, archR, archTop);
    });

    const sideBeamL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.35, 3.3), woodWarm);
    sideBeamL.position.set(-1.32, 2.85, 0);
    const sideBeamR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.35, 3.3), woodWarm);
    sideBeamR.position.set(1.32, 2.85, 0);

    [-1.78, 1.78].forEach((cx, i) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.45, 0.48), runeMat);
      pillar.position.set(cx, 0.95, 1.45);
      pillar.rotation.z = i === 0 ? 0.14 : -0.14;
      group.add(pillar);
    });

    group.add(floorRunner, duelCarpet, sideBeamL, sideBeamR);
    crestY = 3.25;
    crestZ = 1.6;
    orbBaseY = 4.1;
  } else if (def.mode === 'listen') {
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.28, 12), stoneDark);
    stage.position.y = 0.14;
    stage.receiveShadow = true;

    const shellOffsets: Array<[number, number, number]> = [
      [-1.45, -0.55, 0.45],
      [-0.78, -1.22, 0.22],
      [0, -1.42, 0],
      [0.78, -1.22, -0.22],
      [1.45, -0.55, -0.45],
    ];
    shellOffsets.forEach(([sx, sz, rot]) => {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.3, 0.45), stoneMid);
      rib.position.set(sx, 1.65, sz);
      rib.rotation.y = rot;
      rib.castShadow = true;
      group.add(rib);
    });

    const bellBeam = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.38, 0.55), frameMat);
    bellBeam.position.set(0, 3.35, -0.3);
    const bellBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.68, 0.95, 12),
      palette.getMat(0xfbbf24, 'metal'),
    );
    bellBody.position.set(0, 2.55, -0.2);
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), runeMat);
    clapper.position.set(0, 2.0, -0.2);

    const waveMat = palette.getMat(0x22d3ee, 'emissive');
    const waveInner = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 24), waveMat);
    waveInner.position.set(0, 2.15, 0.45);
    const waveOuter = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.08, 8, 28), waveMat);
    waveOuter.position.set(0, 2.15, 0.72);

    group.add(stage, bellBeam, bellBody, clapper, waveInner, waveOuter);
    crestY = 3.45;
    crestZ = 0.25;
    orbBaseY = 4.25;
  } else if (def.mode === 'type') {
    const streamMat = palette.createSurfaceMat({
      color: 0x0369a1,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.75,
      roughness: 0.18,
    });
    disposables.push(streamMat);

    const streamBed = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.1, 2.3), streamMat);
    streamBed.position.set(0, 0.05, 0);

    const bankN = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.28, 0.45), stoneLight);
    bankN.position.set(0, 0.14, -1.32);
    const bankS = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.28, 0.45), stoneLight);
    bankS.position.set(0, 0.14, 1.32);

    const rampFront = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 1.05), woodWarm);
    rampFront.position.set(0, 0.35, 1.05);
    rampFront.rotation.x = 0.24;
    const bridgeCrest = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.26, 1.35), woodWarm);
    bridgeCrest.position.set(0, 0.64, 0);
    bridgeCrest.castShadow = true;
    const rampBack = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 1.05), woodWarm);
    rampBack.position.set(0, 0.35, -1.05);
    rampBack.rotation.x = -0.24;

    [-0.65, 0, 0.65].forEach((rx) => {
      const rune = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), runeMat);
      rune.position.set(rx, 0.8, 0);
      group.add(rune);
    });

    [-1.15, 1.15].forEach((px) => {
      [-1.15, 0, 1.15].forEach((pz) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.45, 0.22), frameMat);
        post.position.set(px, pz === 0 ? 1.3 : 1.0, pz);
        group.add(post);
      });
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 2.75), woodDark);
      rail.position.set(px, 1.72, 0);
      group.add(rail);
    });

    const spanTop = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.32, 0.38), frameMat);
    spanTop.position.set(0, 2.45, 0);

    group.add(streamBed, bankN, bankS, rampFront, bridgeCrest, rampBack, spanTop);
    crestY = 2.55;
    crestZ = 0.28;
    orbBaseY = 3.45;
  } else {
    const dais = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.34, 2.5), stoneDark);
    dais.position.y = 0.17;
    dais.receiveShadow = true;

    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 4.1, 0.85), stoneMid);
    pL.position.set(-1.6, 2.15, 0);
    pL.castShadow = true;
    const pR = new THREE.Mesh(new THREE.BoxGeometry(0.85, 4.1, 0.85), stoneMid);
    pR.position.set(1.6, 2.15, 0);
    pR.castShadow = true;

    const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.4, 0.95), frameMat);
    trimL.position.set(-1.6, 4.25, 0);
    const trimR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.4, 0.95), frameMat);
    trimR.position.set(1.6, 4.25, 0);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.72, 1.05), frameMat);
    lintel.position.set(0, 4.45, 0);

    const doorLeft = new THREE.Mesh(new THREE.BoxGeometry(1.12, 3.6, 0.24), woodDark);
    doorLeft.position.set(-0.58, 2.1, 0);
    const doorRight = new THREE.Mesh(new THREE.BoxGeometry(1.12, 3.6, 0.24), woodDark);
    doorRight.position.set(0.58, 2.1, 0);

    const lockRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.12, 8, 20), runeMat);
    lockRing.position.set(0, 2.15, 0.18);

    [-2.05, 2.05].forEach((bx) => {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.22, 0.55, 8), stoneMid);
      bowl.position.set(bx, 0.55, 0.9);
      const flame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.32), lanternGlow);
      flame.position.set(bx, 1.0, 0.9);
      group.add(bowl, flame);
    });

    group.add(dais, pL, pR, trimL, trimR, lintel, doorLeft, doorRight, lockRing);
    crestY = 4.55;
    crestZ = 0.62;
    orbBaseY = 5.4;
  }

  // Hidden dummy orbMesh kept for interface compatibility (eliminates all floating yellow triangles!)
  const orbMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), orbMat);
  orbMesh.visible = false;
  orbMesh.position.set(0, orbBaseY, 0);
  orbMesh.userData.baseY = orbBaseY;

  const clearedCrestGroup = createClearedCheckCrest(palette);
  clearedCrestGroup.position.set(0, crestY, crestZ);
  group.add(clearedCrestGroup);

  const { sprite: signSprite, canvas: signCanvas, ctx: signCtx, tex: signTex } =
    createDoorSignSprite(def, disposables);
  signSprite.position.set(0, orbBaseY + 0.65, 0);
  group.add(signSprite);

  return {
    index: def.index,
    def,
    group,
    orbMesh,
    frameMat,
    orbMat,
    runeMat,
    clearedCrestGroup,
    signCanvas,
    signCtx,
    signTex,
    signSprite,
  };
}

export function updateDoorRigVisual(
  rig: DungeonDoorRig,
  status: 'locked' | 'open' | 'cleared',
): void {
  if (status === 'cleared') {
    rig.frameMat.color.setHex(0x10b981);
    rig.orbMat.color.setHex(0x34d399);
    rig.orbMat.emissive.setHex(0x10b981);
    if (rig.runeMat) {
      rig.runeMat.color.setHex(0x34d399);
      rig.runeMat.emissive.setHex(0x10b981);
    }
  } else if (status === 'locked') {
    rig.frameMat.color.setHex(0x475569);
    rig.orbMat.color.setHex(0xef4444);
    rig.orbMat.emissive.setHex(0xdc2626);
    if (rig.runeMat) {
      rig.runeMat.color.setHex(0xef4444);
      rig.runeMat.emissive.setHex(0xdc2626);
    }
  } else {
    rig.frameMat.color.setHex(0x78350f);
    rig.orbMat.color.setHex(0xc084fc);
    rig.orbMat.emissive.setHex(0xa855f7);
    if (rig.runeMat) {
      rig.runeMat.color.setHex(0xc084fc);
      rig.runeMat.emissive.setHex(0xa855f7);
    }
  }
  if (rig.clearedCrestGroup) {
    rig.clearedCrestGroup.visible = status === 'cleared';
  }
  if (rig.group.userData.lastDoorStatus !== status) {
    rig.group.userData.lastDoorStatus = status;
    if (rig.signCtx && rig.signTex) {
      drawDoorSignPlaque(rig.signCtx, rig.def, status);
      rig.signTex.needsUpdate = true;
    }
  }
}

export function createPixelVoxelTexture(
  baseHex: string,
  darkHex: string,
  lightHex: string,
  speckHex?: string,
  pattern:
    | 'stone'
    | 'moss'
    | 'ore'
    | 'obsidian'
    | 'shield'
    | 'cobblestone'
    | 'mossy_cobble'
    | 'dark_timber'
    | 'shingle'
    | 'amethyst_ore'
    | 'cyan_ore'
    | 'wood_crate' = 'stone',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 16, 16);

  if (pattern === 'wood_crate') {
    // Square wooden crate planks with framed dark-timber border and diagonal cross-brace
    for (let y = 0; y < 16; y++) {
      ctx.fillStyle = y % 4 === 0 ? darkHex : y % 4 === 1 ? lightHex : baseHex;
      ctx.fillRect(0, y, 16, 1);
    }
    ctx.fillStyle = darkHex;
    ctx.fillRect(0, 0, 16, 2);
    ctx.fillRect(0, 14, 16, 2);
    ctx.fillRect(0, 0, 2, 16);
    ctx.fillRect(14, 0, 2, 16);
    for (let i = 2; i < 14; i++) {
      ctx.fillRect(i, i, 2, 2);
      ctx.fillRect(14 - i, i, 2, 2);
    }
    ctx.fillStyle = speckHex || '#292524';
    ctx.fillRect(1, 1, 1, 1);
    ctx.fillRect(14, 1, 1, 1);
    ctx.fillRect(1, 14, 1, 1);
    ctx.fillRect(14, 14, 1, 1);
  } else if (pattern === 'cobblestone' || pattern === 'mossy_cobble') {
    const grout = darkHex;
    const stoneBlocks: Array<[number, number, number, number, string]> = [
      [0, 0, 7, 5, lightHex],
      [8, 0, 7, 4, baseHex],
      [1, 6, 5, 4, baseHex],
      [7, 5, 8, 5, lightHex],
      [0, 11, 8, 4, lightHex],
      [9, 11, 6, 4, baseHex],
    ];
    ctx.fillStyle = grout;
    ctx.fillRect(0, 0, 16, 16);
    stoneBlocks.forEach(([sx, sy, sw, sh, col], idx) => {
      ctx.fillStyle = col;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = idx % 2 === 0 ? baseHex : lightHex;
      ctx.fillRect(sx + 1, sy + 1, Math.max(1, sw - 2), Math.max(1, sh - 2));
    });
    if (pattern === 'mossy_cobble') {
      ctx.fillStyle = speckHex || '#4d7c0f';
      [
        [2, 3, 3, 2],
        [10, 2, 2, 2],
        [5, 8, 3, 2],
        [12, 12, 3, 2],
      ].forEach(([mx, my, mw, mh]) => ctx.fillRect(mx, my, mw, mh));
    }
  } else if (pattern === 'dark_timber') {
    for (let y = 0; y < 16; y++) {
      ctx.fillStyle = y % 4 === 0 ? darkHex : y % 4 === 2 ? lightHex : baseHex;
      ctx.fillRect(0, y, 16, 1);
    }
    ctx.fillStyle = darkHex;
    ctx.fillRect(0, 0, 1, 16);
    ctx.fillRect(8, 0, 1, 16);
  } else if (pattern === 'shingle') {
    ctx.fillStyle = darkHex;
    ctx.fillRect(0, 0, 16, 16);
    for (let row = 0; row < 4; row++) {
      const y = row * 4;
      const shift = (row % 2) * 2;
      for (let col = 0; col < 4; col++) {
        const x = (col * 4 + shift) % 16;
        ctx.fillStyle = (row + col) % 2 === 0 ? baseHex : lightHex;
        ctx.fillRect(x, y, 3, 3);
      }
    }
  } else if (pattern === 'amethyst_ore' || pattern === 'cyan_ore') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const h = (x * 37 + y * 91 + x * y * 13) % 19;
        if (h < 5) {
          ctx.fillStyle = darkHex;
          ctx.fillRect(x, y, 1, 1);
        } else if (h > 14) {
          ctx.fillStyle = lightHex;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    const gem = speckHex || (pattern === 'cyan_ore' ? '#22d3ee' : '#f472b6');
    const core = pattern === 'cyan_ore' ? '#a5f3fc' : '#fbcfe8';
    [
      [3, 3, 3, 3],
      [10, 4, 3, 3],
      [5, 10, 3, 3],
      [11, 11, 2, 2],
    ].forEach(([gx, gy, gw, gh]) => {
      ctx.fillStyle = gem;
      ctx.fillRect(gx, gy, gw, gh);
      ctx.fillStyle = core;
      ctx.fillRect(gx + 1, gy + 1, 1, 1);
    });
  } else {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const h = (x * 37 + y * 91 + x * y * 13) % 19;
        if (h < 4) {
          ctx.fillStyle = darkHex;
          ctx.fillRect(x, y, 1, 1);
        } else if (h > 14) {
          ctx.fillStyle = lightHex;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    if (pattern === 'moss') {
      ctx.fillStyle = speckHex || '#22c55e';
      for (let x = 0; x < 16; x++) {
        const drop = 2 + ((x * 5) % 4);
        ctx.fillRect(x, 0, 1, drop);
      }
    } else if (pattern === 'ore' && speckHex) {
      ctx.fillStyle = speckHex;
      const spots = [
        [3, 3, 2, 2],
        [10, 4, 3, 2],
        [5, 10, 3, 2],
        [11, 11, 2, 3],
        [2, 12, 2, 2],
      ];
      spots.forEach(([sx, sy, sw, sh]) => ctx.fillRect(sx, sy, sw, sh));
    } else if (pattern === 'obsidian' && speckHex) {
      ctx.fillStyle = speckHex;
      ctx.fillRect(2, 2, 12, 1);
      ctx.fillRect(2, 13, 12, 1);
      ctx.fillRect(2, 2, 1, 12);
      ctx.fillRect(13, 2, 1, 12);
      ctx.fillRect(6, 5, 4, 2);
      ctx.fillRect(5, 9, 6, 2);
    } else if (pattern === 'shield' && speckHex) {
      ctx.fillStyle = darkHex;
      ctx.fillRect(0, 0, 16, 2);
      ctx.fillRect(0, 14, 16, 2);
      ctx.fillRect(0, 0, 2, 16);
      ctx.fillRect(14, 0, 2, 16);
      ctx.fillStyle = speckHex;
      ctx.fillRect(7, 4, 2, 8);
      ctx.fillRect(4, 7, 8, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

export function createCaveTorchMesh(palette: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.95, 0.18),
    palette.getMat(0x78350f, 'matte'),
  );
  handle.position.y = 0.475;
  handle.castShadow = true;

  const collar = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.14, 0.24),
    palette.getMat(0x334155, 'metal'),
  );
  collar.position.y = 0.88;

  const ember = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.18, 0.22),
    palette.getMat(0xf97316, 'emissive'),
  );
  ember.position.y = 1.04;

  const flame = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.26, 0.18),
    palette.getMat(0xfef08a, 'emissive'),
  );
  flame.position.y = 1.24;
  flame.userData.isFlame = true;

  g.add(handle, collar, ember, flame);
  return g;
}

export function createCaveTntMesh(palette: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const redMat = palette.getMat(0xdc2626, 'matte');
  const bandMat = palette.getMat(0xf8fafc, 'matte');
  const topCap = palette.getMat(0x991b1b, 'matte');
  const core = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.35, 1.35), redMat);
  core.position.y = 0.68;
  core.castShadow = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.39, 0.42, 1.39), bandMat);
  band.position.y = 0.68;
  const fuse = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.22), topCap);
  fuse.position.y = 1.44;
  const spark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    palette.getMat(0xfacc15, 'emissive'),
  );
  spark.position.y = 1.66;
  spark.userData.isTntSpark = true;
  g.add(core, band, fuse, spark);
  return g;
}

function createCrackOverlayTextures(): THREE.CanvasTexture[] {
  const segments: Array<Array<[number, number, number, number]>> = [
    [
      [7, 7, 2, 2],
      [6, 5, 1, 2],
      [9, 8, 2, 1],
    ],
    [
      [5, 3, 1, 3],
      [10, 9, 2, 2],
      [3, 8, 3, 1],
    ],
    [
      [2, 2, 3, 2],
      [11, 2, 2, 4],
      [12, 11, 2, 3],
      [3, 12, 3, 2],
    ],
    [
      [1, 5, 4, 2],
      [8, 1, 2, 5],
      [8, 10, 2, 5],
      [1, 13, 5, 2],
      [11, 7, 4, 2],
    ],
  ];

  const textures: THREE.CanvasTexture[] = [];
  for (let stage = 0; stage < 4; stage++) {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 16, 16);
    for (let s = 0; s <= stage; s++) {
      ctx.fillStyle = s >= 2 ? 'rgba(9, 13, 22, 0.9)' : 'rgba(15, 23, 42, 0.72)';
      for (const [rx, ry, rw, rh] of segments[s]) {
        ctx.fillRect(rx, ry, rw, rh);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    textures.push(tex);
  }
  return textures;
}

export function createCaptiveMesh(
  kind: 'girl' | 'mother' | 'fox_kit' | 'student' | 'spirit',
  colorHex: number,
  palette: MaterialPalette,
  opts?: { hairColor?: number; scale?: number; hideRibbon?: boolean },
): THREE.Group {
  const root = new THREE.Group();
  addShadow(root, palette, 0.72);
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skin = palette.getMat(0xfed7aa, 'matte');
  const outfit = palette.getMat(colorHex, 'matte');
  const darkEye = palette.getMat(0x0f172a, 'matte');
  const sparkleMat = palette.getMat(0xffffff, 'emissive');
  const sparkleCyanMat = palette.getMat(0xbae6fd, 'emissive');
  const tearDropMat = palette.getMat(0xe0f2fe, 'emissive');
  const tearTrailMat = palette.getMat(0x38bdf8, 'emissive');
  const bandageMat = palette.getMat(0xf8fafc, 'matte');
  const woundMat = palette.getMat(0xf43f5e, 'matte');
  const sadBrowMat = palette.getMat(0x451a03, 'matte');
  const rig: CaptiveAnimRig = { bodyPivot };

  const attachEyeSadVisuals = (
    parent: THREE.Group,
    eyeX: number,
    eyeY: number,
    faceZ: number,
    bandageY: number,
    hasMouth = true,
  ) => {
    const sparkleGroup = new THREE.Group();
    const sGeo = new THREE.BoxGeometry(0.044, 0.044, 0.024);
    const smGeo = new THREE.BoxGeometry(0.026, 0.026, 0.024);
    const sparkleL = new THREE.Mesh(sGeo, sparkleMat);
    sparkleL.position.set(-eyeX - 0.022, eyeY + 0.026, faceZ + 0.032);
    const sparkleR = new THREE.Mesh(sGeo, sparkleMat);
    sparkleR.position.set(eyeX - 0.022, eyeY + 0.026, faceZ + 0.032);
    const sparkleMiniL = new THREE.Mesh(smGeo, sparkleCyanMat);
    sparkleMiniL.position.set(-eyeX + 0.026, eyeY - 0.024, faceZ + 0.032);
    const sparkleMiniR = new THREE.Mesh(smGeo, sparkleCyanMat);
    sparkleMiniR.position.set(eyeX + 0.026, eyeY - 0.024, faceZ + 0.032);
    sparkleGroup.add(sparkleL, sparkleR, sparkleMiniL, sparkleMiniR);
    sparkleGroup.visible = false;
    parent.add(sparkleGroup);

    const sadGroup = new THREE.Group();
    const trailGeo = new THREE.BoxGeometry(0.036, 0.13, 0.022);
    const tearTrailL = new THREE.Mesh(trailGeo, tearTrailMat);
    tearTrailL.position.set(-eyeX, eyeY - 0.1, faceZ + 0.015);
    const tearTrailR = new THREE.Mesh(trailGeo, tearTrailMat);
    tearTrailR.position.set(eyeX, eyeY - 0.1, faceZ + 0.015);

    const dropGeo = new THREE.BoxGeometry(0.056, 0.072, 0.036);
    const tearOriginY = eyeY - 0.045;
    const tearDropL = new THREE.Mesh(dropGeo, tearDropMat);
    tearDropL.position.set(-eyeX, tearOriginY, faceZ + 0.028);
    const tearDropR = new THREE.Mesh(dropGeo, tearDropMat);
    tearDropR.position.set(eyeX, tearOriginY, faceZ + 0.028);

    const browGeo = new THREE.BoxGeometry(0.13, 0.03, 0.028);
    const browL = new THREE.Mesh(browGeo, sadBrowMat);
    browL.position.set(-eyeX - 0.005, eyeY + 0.098, faceZ + 0.016);
    browL.rotation.z = 0.34;
    const browR = new THREE.Mesh(browGeo, sadBrowMat);
    browR.position.set(eyeX + 0.005, eyeY + 0.098, faceZ + 0.016);
    browR.rotation.z = -0.34;

    const bandStrip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.028), bandageMat);
    bandStrip.position.set(0.12, bandageY, faceZ + 0.014);
    bandStrip.rotation.z = -0.18;
    const bandCross = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.048, 0.032), woundMat);
    bandCross.position.copy(bandStrip.position);
    bandCross.rotation.z = -0.18;

    const cheekBruise = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.02), woundMat);
    cheekBruise.position.set(-eyeX - 0.045, eyeY - 0.11, faceZ + 0.01);

    sadGroup.add(
      tearTrailL,
      tearTrailR,
      tearDropL,
      tearDropR,
      browL,
      browR,
      bandStrip,
      bandCross,
      cheekBruise,
    );

    if (hasMouth) {
      const mouthSad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.024), woundMat);
      mouthSad.position.set(0, eyeY - 0.185, faceZ + 0.014);
      sadGroup.add(mouthSad);
      rig.mouthSad = mouthSad;
    }

    sadGroup.visible = false;
    parent.add(sadGroup);

    rig.sparkleGroup = sparkleGroup;
    rig.sparkleL = sparkleL;
    rig.sparkleR = sparkleR;
    rig.sparkleMiniL = sparkleMiniL;
    rig.sparkleMiniR = sparkleMiniR;
    rig.sadGroup = sadGroup;
    rig.tearDropL = tearDropL;
    rig.tearDropR = tearDropR;
    rig.tearTrailL = tearTrailL;
    rig.tearTrailR = tearTrailR;
    rig.tearOriginY = tearOriginY;
  };

  if (kind === 'fox_kit') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.85), outfit);
    body.position.y = 0.56;
    body.castShadow = true;
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.15, 0.16);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.6, 0.68), outfit);
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.14), outfit);
    earL.position.set(-0.2, 0.42, -0.04);
    const earR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.14), outfit);
    earR.position.set(0.2, 0.42, -0.04);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.06), darkEye);
    eyeL.position.set(-0.15, 0.04, 0.36);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.06), darkEye);
    eyeR.position.set(0.15, 0.04, 0.36);
    headGroup.add(head, earL, earR, eyeL, eyeR);
    attachEyeSadVisuals(headGroup, 0.15, 0.04, 0.36, 0.2, false);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.58, -0.38);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.62), palette.getMat(0xf8fafc, 'matte'));
    tail.position.set(0, 0.06, -0.26);
    tailPivot.add(tail);

    bodyPivot.add(body, headGroup, tailPivot);
    rig.headGroup = headGroup;
    rig.leftEye = eyeL;
    rig.rightEye = eyeR;
    rig.tailPivot = tailPivot;
    root.userData.captiveRig = rig;
    return root;
  }

  if (kind === 'spirit') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), palette.getMat(colorHex, 'emissive'));
    core.position.y = 1.45;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.08, 6, 18), palette.getMat(0xfef08a, 'emissive'));
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 1.45;
    const baseOrb = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 6), palette.getMat(0x7c3aed, 'gloss'));
    baseOrb.position.y = 0.65;
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.45, 0);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.095, 0.05), darkEye);
    eyeL.position.set(-0.14, 0.03, 0.36);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.095, 0.05), darkEye);
    eyeR.position.set(0.14, 0.03, 0.36);
    headGroup.add(eyeL, eyeR);
    attachEyeSadVisuals(headGroup, 0.14, 0.03, 0.36, 0.18, false);
    bodyPivot.add(baseOrb, core, halo, headGroup);
    rig.headGroup = headGroup;
    rig.leftEye = eyeL;
    rig.rightEye = eyeR;
    rig.halo = halo;
    root.userData.captiveRig = rig;
    return root;
  }

  const heightScale = opts?.scale ?? (kind === 'girl' ? 0.86 : 0.98);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.88, 0.46), outfit);
  torso.position.y = 0.88;
  torso.castShadow = true;

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.38, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.64, 0.64), skin);
  head.position.y = 0.32;
  head.castShadow = true;
  const hair = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.24, 0.68),
    palette.getMat(opts?.hairColor ?? (kind === 'mother' ? 0x57534e : 0x3b2008), 'matte'),
  );
  hair.position.y = 0.62;
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.06), darkEye);
  eyeL.position.set(-0.15, 0.32, 0.33);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.06), darkEye);
  eyeR.position.set(0.15, 0.32, 0.33);
  headGroup.add(head, hair, eyeL, eyeR);
  attachEyeSadVisuals(headGroup, 0.15, 0.32, 0.33, 0.49, true);
  if (kind === 'girl' && !opts?.hideRibbon) {
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.14), palette.getMat(0xe11d48, 'matte'));
    ribbon.position.set(0.24, 0.72, 0.12);
    headGroup.add(ribbon);
  }

  const makeCaptiveArm = (ax: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(ax, 1.24, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.26), outfit);
    sleeve.position.y = -0.14;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.22), skin);
    hand.position.y = -0.44;
    arm.add(sleeve, hand);
    return arm;
  };
  const leftArm = makeCaptiveArm(-0.48);
  const rightArm = makeCaptiveArm(0.48);
  const injuryArmBandage = new THREE.Group();
  injuryArmBandage.position.set(0, -0.34, 0);
  const armBandWrap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.14, 0.27), bandageMat);
  const armBandSpot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.285), woundMat);
  injuryArmBandage.add(armBandWrap, armBandSpot);
  injuryArmBandage.visible = false;
  rightArm.add(injuryArmBandage);

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.45, 0.26), palette.getMat(0x1e293b, 'matte'));
  legL.position.set(-0.18, 0.24, 0);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.45, 0.26), palette.getMat(0x1e293b, 'matte'));
  legR.position.set(0.18, 0.24, 0);

  bodyPivot.add(legL, legR, torso, headGroup, leftArm, rightArm);
  rig.headGroup = headGroup;
  rig.leftEye = eyeL;
  rig.rightEye = eyeR;
  rig.leftArm = leftArm;
  rig.rightArm = rightArm;
  rig.leftLeg = legL;
  rig.rightLeg = legR;
  rig.injuryArmBandage = injuryArmBandage;
  root.userData.captiveRig = rig;
  root.scale.setScalar(heightScale);
  return root;
}

export function animateCaptiveMesh(
  mesh: THREE.Object3D,
  elapsed: number,
  mood: boolean | 'happy' | 'sad_injured' | 'neutral' | 'celebrate_hug' = false,
  moving = false,
): void {
  const rig = mesh.userData.captiveRig as CaptiveAnimRig | undefined;
  if (!rig) return;
  const isSadInjured = mood === 'sad_injured';
  const isCelebrateHug = mood === 'celebrate_hug';
  const happy = mood === true || mood === 'happy' || isCelebrateHug;

  const breath = Math.sin(elapsed * (happy ? 5.8 : isSadInjured ? 6.4 : 2.8));
  const sy = 1 + breath * (happy ? 0.08 : isSadInjured ? 0.06 : 0.045);
  const sXZ = 1 / Math.sqrt(sy);
  rig.bodyPivot.scale.set(sXZ, sy, sXZ);

  if (isSadInjured) {
    // Hunched, trembling in pain while sobbing
    rig.bodyPivot.rotation.x = 0.14 + Math.sin(elapsed * 4.4) * 0.035;
    rig.bodyPivot.position.x = Math.sin(elapsed * 24) * 0.015;
    rig.bodyPivot.position.y = Math.abs(Math.sin(elapsed * 6.4)) * -0.025;
  } else if (isCelebrateHug) {
    rig.bodyPivot.rotation.x = Math.sin(elapsed * 4.8) > 0 ? 0.08 : -0.04;
    rig.bodyPivot.position.x = 0;
    rig.bodyPivot.position.y = 0;
  } else {
    rig.bodyPivot.rotation.x = 0;
    rig.bodyPivot.position.x = 0;
    rig.bodyPivot.position.y = 0;
  }

  if (rig.headGroup) {
    if (isSadInjured) {
      rig.headGroup.rotation.y = Math.sin(elapsed * 2.1) * 0.16;
      rig.headGroup.rotation.x = 0.18 + Math.sin(elapsed * 6.2) * 0.055;
      rig.headGroup.rotation.z = Math.sin(elapsed * 2.9) * 0.085;
    } else if (isCelebrateHug) {
      rig.headGroup.rotation.y = Math.sin(elapsed * 4.2) * 0.24;
      rig.headGroup.rotation.x = -0.08 + Math.sin(elapsed * 8.4) * 0.06;
      rig.headGroup.rotation.z = Math.sin(elapsed * 3.8) * 0.08;
    } else {
      rig.headGroup.rotation.y = Math.sin(elapsed * 2.2) * 0.2;
      rig.headGroup.rotation.x = 0;
      rig.headGroup.rotation.z = 0;
    }
  }

  if (rig.leftEye && rig.rightEye) {
    const blinkY = isSadInjured ? Math.max(0.72, computeBlinkScale(elapsed, 2.7)) : computeBlinkScale(elapsed, 3.3);
    rig.leftEye.scale.y = blinkY;
    rig.rightEye.scale.y = blinkY;
  }

  if (rig.sparkleGroup) {
    rig.sparkleGroup.visible = isSadInjured || happy;
    if (rig.sparkleL && rig.sparkleR) {
      const shimmer = isSadInjured
        ? 0.95 + Math.sin(elapsed * 9.5) * 0.35
        : isCelebrateHug
        ? 1.05 + Math.sin(elapsed * 8.5) * 0.32
        : 0.72 + Math.sin(elapsed * 4.5) * 0.15;
      rig.sparkleL.scale.setScalar(shimmer);
      rig.sparkleR.scale.setScalar(shimmer);
    }
    if (rig.sparkleMiniL && rig.sparkleMiniR) {
      const shimmer2 = isSadInjured
        ? 0.9 + Math.cos(elapsed * 11.2) * 0.38
        : isCelebrateHug
        ? 1.0 + Math.cos(elapsed * 9.5) * 0.3
        : 0.7;
      rig.sparkleMiniL.scale.setScalar(shimmer2);
      rig.sparkleMiniR.scale.setScalar(shimmer2);
    }
  }

  if (rig.sadGroup) {
    rig.sadGroup.visible = isSadInjured;
    if (isSadInjured) {
      const originY = rig.tearOriginY ?? 0.275;
      const dropPhaseL = (elapsed * 1.35) % 1;
      const dropPhaseR = (elapsed * 1.35 + 0.48) % 1;
      if (rig.tearDropL) {
        rig.tearDropL.position.y = originY - dropPhaseL * 0.21;
        const sL = Math.sin(dropPhaseL * Math.PI);
        rig.tearDropL.scale.set(0.75 + sL * 0.45, 0.8 + sL * 0.55, 1);
      }
      if (rig.tearDropR) {
        rig.tearDropR.position.y = originY - dropPhaseR * 0.21;
        const sR = Math.sin(dropPhaseR * Math.PI);
        rig.tearDropR.scale.set(0.75 + sR * 0.45, 0.8 + sR * 0.55, 1);
      }
      if (rig.tearTrailL && rig.tearTrailR) {
        const trailPulse = 0.85 + Math.sin(elapsed * 7.5) * 0.22;
        rig.tearTrailL.scale.x = trailPulse;
        rig.tearTrailR.scale.x = trailPulse;
      }
      if (rig.mouthSad) {
        rig.mouthSad.scale.y = 0.85 + Math.abs(Math.sin(elapsed * 8.5)) * 0.45;
      }
    }
  }

  if (rig.injuryArmBandage) {
    rig.injuryArmBandage.visible = isSadInjured;
  }

  if (rig.leftLeg && rig.rightLeg) {
    if (moving) {
      const legSwing = Math.sin(elapsed * 9) * 0.48;
      rig.leftLeg.rotation.x = legSwing;
      rig.rightLeg.rotation.x = -legSwing;
    } else {
      rig.leftLeg.rotation.x = 0;
      rig.rightLeg.rotation.x = 0;
    }
  }
  if (rig.leftArm && rig.rightArm) {
    if (moving) {
      rig.leftArm.rotation.x = Math.sin(elapsed * 9) * 0.52;
      rig.rightArm.rotation.x = -Math.sin(elapsed * 9) * 0.52;
      rig.leftArm.rotation.z = 0;
      rig.rightArm.rotation.z = 0;
    } else if (isSadInjured) {
      // Left hand wipes sparkling tears near face; right hurt arm cradled cautiously
      rig.leftArm.rotation.x = -1.25 + Math.sin(elapsed * 5.2) * 0.16;
      rig.leftArm.rotation.z = -0.34;
      rig.rightArm.rotation.x = -0.72 + Math.sin(elapsed * 4.2) * 0.07;
      rig.rightArm.rotation.z = 0.26;
    } else if (isCelebrateHug) {
      // Alternates between excited high cheering waves & warm hugging embrace!
      const hugPhase = Math.sin(elapsed * 2.3);
      if (hugPhase > 0.1) {
        rig.leftArm.rotation.x = -1.32 + Math.sin(elapsed * 6) * 0.12;
        rig.rightArm.rotation.x = -1.32 - Math.sin(elapsed * 6) * 0.12;
        rig.leftArm.rotation.z = -0.48;
        rig.rightArm.rotation.z = 0.48;
      } else {
        rig.leftArm.rotation.x = -2.38 + Math.sin(elapsed * 12) * 0.35;
        rig.rightArm.rotation.x = -2.38 - Math.sin(elapsed * 12) * 0.35;
        rig.leftArm.rotation.z = 0.22;
        rig.rightArm.rotation.z = -0.22;
      }
    } else if (happy) {
      rig.leftArm.rotation.x = -2.1 + Math.sin(elapsed * 10) * 0.35;
      rig.rightArm.rotation.x = -2.1 - Math.sin(elapsed * 10) * 0.35;
      rig.leftArm.rotation.z = 0;
      rig.rightArm.rotation.z = 0;
    } else {
      rig.leftArm.rotation.x = -0.35 + Math.sin(elapsed * 4.5) * 0.2;
      rig.rightArm.rotation.x = -0.35 - Math.sin(elapsed * 4.5) * 0.2;
      rig.leftArm.rotation.z = 0;
      rig.rightArm.rotation.z = 0;
    }
  }
  if (rig.tailPivot) {
    if (isSadInjured) {
      rig.tailPivot.rotation.x = -0.38;
      rig.tailPivot.rotation.y = Math.sin(elapsed * 14) * 0.09;
    } else {
      rig.tailPivot.rotation.x = 0;
      rig.tailPivot.rotation.y = Math.sin(elapsed * 7) * 0.38;
    }
  }
  if (rig.halo) {
    rig.halo.rotation.z = elapsed * (isSadInjured ? 0.9 : 2.4);
    rig.halo.rotation.x = isSadInjured ? Math.PI / 2 + Math.sin(elapsed * 4) * 0.2 : Math.PI / 2;
  }
}

export function createPrisonKeyMesh(palette: MaterialPalette): THREE.Group {
  const root = new THREE.Group();
  const goldMat = palette.getMat(0xfacc15, 'metal');
  const glowMat = palette.getMat(0xfef08a, 'emissive');

  const beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.55, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    }),
  );
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = 0.06;

  const keyPivot = new THREE.Group();
  keyPivot.position.y = 1.45;
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.1, 8, 16), goldMat);
  bow.position.x = -0.38;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 0.14), goldMat);
  shaft.position.x = 0.2;
  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.14), goldMat);
  tooth1.position.set(0.48, -0.14, 0);
  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.14), goldMat);
  tooth2.position.set(0.28, -0.11, 0);
  const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowMat);
  coreGem.position.set(-0.38, 0, 0);
  keyPivot.add(bow, shaft, tooth1, tooth2, coreGem);
  keyPivot.userData.animKind = 'bob';
  keyPivot.userData.baseY = 1.45;
  keyPivot.userData.phase = 0.2;

  root.add(beaconRing, keyPivot);
  root.userData.keyPivot = keyPivot;
  return root;
}

function createGoldenSquareSigilTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 18;
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 10;
  ctx.strokeRect(44, 44, 424, 424);

  ctx.lineWidth = 5;
  ctx.strokeStyle = '#f59e0b';
  ctx.strokeRect(70, 70, 372, 372);

  // Corner brackets & rune notches
  ctx.fillStyle = '#fef08a';
  const corners: Array<[number, number]> = [
    [36, 36],
    [452, 36],
    [36, 452],
    [452, 452],
  ];
  corners.forEach(([cx, cy]) => ctx.fillRect(cx, cy, 24, 24));

  for (let i = 0; i < 6; i++) {
    const pos = 110 + i * 56;
    ctx.fillRect(pos, 52, 18, 10);
    ctx.fillRect(pos, 450, 18, 10);
    ctx.fillRect(52, pos, 10, 18);
    ctx.fillRect(450, pos, 10, 18);
  }

  // Rotated inner arcane square
  ctx.save();
  ctx.translate(256, 256);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 7;
  ctx.strokeRect(-118, -118, 236, 236);
  ctx.restore();

  // Inner geometric glyph
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(205, 224);
  ctx.lineTo(256, 188);
  ctx.lineTo(307, 224);
  ctx.lineTo(256, 316);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(228, 246);
  ctx.lineTo(284, 246);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMistWispTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(226,232,240,0.85)');
  grad.addColorStop(0.5, 'rgba(148,163,184,0.38)');
  grad.addColorStop(1, 'rgba(15,23,42,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface CaveGardenTreeSpec {
  x: number;
  y: number;
  z: number;
  scale?: number;
  blossomHex?: number;
}

export interface CaveGardenPatchSpec {
  x: number;
  y: number;
  z: number;
  radius: number;
  flowerCount?: number;
}

export interface CaveGardenResult {
  gardenGroup: THREE.Group;
  gardenBlooms: THREE.Object3D[];
  butterflies: CaveButterflyEntry[];
}

export function setCaveFrontDoorOpenProgress(
  doorRig: DungeonFrontDoorRig | undefined,
  progress: number,
): void {
  if (!doorRig) return;
  const clamped = Math.max(0, Math.min(1, progress));
  doorRig.openProgress = clamped;
  const angle = clamped * 1.62;
  doorRig.leftLeafPivot.rotation.y = -angle;
  doorRig.rightLeafPivot.rotation.y = angle;
}

export function createCaveFrontDoorRig(
  palette: MaterialPalette,
  disposables: Array<{ dispose: () => void }>,
  options: {
    pos: THREE.Vector3;
    rotY?: number;
    accentHex?: number;
    addPortalRing?: boolean;
    animatables?: THREE.Object3D[];
    cameraOccluders?: THREE.Object3D[];
    caveColliders?: CaveStaticCollider[];
  },
): DungeonFrontDoorRig {
  const group = new THREE.Group();
  group.position.copy(options.pos);
  group.rotation.y = options.rotY ?? 0;
  group.userData.dungeonExit = true;
  group.userData.exitPad = true;

  const stoneDarkMat = palette.getMat(0x334155, 'matte');
  const stoneMidMat = palette.getMat(0x475569, 'matte');
  const mossCapMat = palette.getMat(0x4d7c0f, 'matte');
  const woodLeafMat = palette.getMat(0x78350f, 'matte');
  const woodTrimMat = palette.getMat(0x92400e, 'matte');
  const brassMat = palette.getMat(0xfbbf24, 'metal');
  const glowPortalMat = palette.getMat(options.accentHex ?? 0x22d3ee, 'emissive');
  const lanternGlowMat = palette.getMat(0xfde047, 'emissive');

  // Stone Threshold Step + Glowing Exit Pad Core
  const stepSlab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 3.2), stoneDarkMat);
  stepSlab.position.set(0, 0.09, 0.25);
  stepSlab.receiveShadow = true;

  const padGeo = new THREE.CylinderGeometry(2.05, 2.25, 0.16, 20);
  const padMesh = new THREE.Mesh(padGeo, glowPortalMat);
  padMesh.position.set(0, 0.19, 0);

  // Carved Stone Arch Pillars & Lintel Framing the Hinged Double Doors
  const pillarGeo = new THREE.BoxGeometry(0.92, 4.7, 0.98);
  const pillarL = new THREE.Mesh(pillarGeo, stoneMidMat);
  pillarL.position.set(-2.32, 2.35, 0);
  pillarL.castShadow = true;
  pillarL.receiveShadow = true;
  const pillarR = new THREE.Mesh(pillarGeo, stoneMidMat);
  pillarR.position.set(2.32, 2.35, 0);
  pillarR.castShadow = true;
  pillarR.receiveShadow = true;

  const capGeo = new THREE.BoxGeometry(1.16, 0.42, 1.18);
  const capL = new THREE.Mesh(capGeo, stoneDarkMat);
  capL.position.set(-2.32, 4.72, 0);
  const capR = new THREE.Mesh(capGeo, stoneDarkMat);
  capR.position.set(2.32, 4.72, 0);

  const lintelGeo = new THREE.BoxGeometry(6.1, 1.0, 1.18);
  const lintel = new THREE.Mesh(lintelGeo, stoneDarkMat);
  lintel.position.set(0, 5.15, 0);
  lintel.castShadow = true;

  const mossTopGeo = new THREE.BoxGeometry(6.25, 0.26, 1.26);
  const mossTop = new THREE.Mesh(mossTopGeo, mossCapMat);
  mossTop.position.set(0, 5.75, 0);

  const keystoneGeo = new THREE.BoxGeometry(1.15, 0.85, 1.32);
  const keystone = new THREE.Mesh(keystoneGeo, palette.getMat(0x94a3b8, 'matte'));
  keystone.position.set(0, 5.15, 0);
  const keystoneGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), glowPortalMat);
  keystoneGem.position.set(0, 5.15, 0.72);

  // Warm Glowing Hanging Lanterns on Front Pillars
  [-2.32, 2.32].forEach((lx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.65), stoneDarkMat);
    arm.position.set(lx, 3.65, 0.72);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.34), lanternGlowMat);
    lantern.position.set(lx, 3.3, 0.96);
    group.add(arm, lantern);
  });

  // Hinged Double Oak & Brass Front Doors (`leftLeafPivot` & `rightLeafPivot`)
  const leafW = 1.84;
  const leafH = 4.35;
  const leafGeo = new THREE.BoxGeometry(leafW, leafH, 0.22);
  const bandGeo = new THREE.BoxGeometry(leafW * 0.94, 0.16, 0.27);
  const trimGeo = new THREE.BoxGeometry(0.16, leafH * 0.92, 0.26);
  const handleGeo = new THREE.TorusGeometry(0.16, 0.045, 6, 14);
  const crestGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.26, 12);

  const buildLeaf = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.86, 0.2, 0);
    const centerShiftX = -side * (leafW * 0.5);

    const plank = new THREE.Mesh(leafGeo, woodLeafMat);
    plank.position.set(centerShiftX, leafH * 0.5, 0);
    plank.castShadow = true;
    plank.receiveShadow = true;

    const topBand = new THREE.Mesh(bandGeo, brassMat);
    topBand.position.set(centerShiftX, leafH * 0.82, 0);
    const midBand = new THREE.Mesh(bandGeo, brassMat);
    midBand.position.set(centerShiftX, leafH * 0.48, 0);
    const botBand = new THREE.Mesh(bandGeo, brassMat);
    botBand.position.set(centerShiftX, leafH * 0.14, 0);

    const innerTrim = new THREE.Mesh(trimGeo, woodTrimMat);
    innerTrim.position.set(centerShiftX - side * (leafW * 0.44), leafH * 0.5, 0);

    const handleFront = new THREE.Mesh(handleGeo, brassMat);
    handleFront.position.set(centerShiftX - side * (leafW * 0.32), 1.85, 0.16);
    const handleBack = new THREE.Mesh(handleGeo, brassMat);
    handleBack.position.set(centerShiftX - side * (leafW * 0.32), 1.85, -0.16);

    const crest = new THREE.Mesh(crestGeo, glowPortalMat);
    crest.rotation.x = Math.PI / 2;
    crest.position.set(centerShiftX, 2.95, 0);

    pivot.add(plank, topBand, midBand, botBand, innerTrim, handleFront, handleBack, crest);
    return pivot;
  };

  const leftLeafPivot = buildLeaf(-1);
  const rightLeafPivot = buildLeaf(1);

  group.add(
    stepSlab,
    padMesh,
    pillarL,
    pillarR,
    capL,
    capR,
    lintel,
    mossTop,
    keystone,
    keystoneGem,
    leftLeafPivot,
    rightLeafPivot,
  );

  if (options.addPortalRing) {
    const exitRingGeo = new THREE.TorusGeometry(1.55, 0.15, 8, 22);
    const exitRing = new THREE.Mesh(exitRingGeo, glowPortalMat);
    exitRing.position.set(0, 2.45, -0.35);
    exitRing.userData.animKind = 'spinZ';
    options.animatables?.push(exitRing);
    group.add(exitRing);
    disposables.push(exitRingGeo);
  }

  if (options.cameraOccluders) {
    options.cameraOccluders.push(pillarL, pillarR, lintel);
  }

  if (options.caveColliders) {
    const rotY = options.rotY ?? 0;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    [-2.32, 2.32].forEach((lx) => {
      options.caveColliders!.push({
        x: options.pos.x + lx * cos,
        z: options.pos.z - lx * sin,
        halfW: 0.52,
        halfD: 0.54,
        rotY,
        minY: options.pos.y,
        maxY: options.pos.y + 5.6,
      });
    });
  }

  group.traverse((child) => {
    child.userData.dungeonExit = true;
    child.userData.exitPad = true;
  });

  disposables.push(
    padGeo,
    pillarGeo,
    capGeo,
    lintelGeo,
    mossTopGeo,
    keystoneGeo,
    leafGeo,
    bandGeo,
    trimGeo,
    handleGeo,
    crestGeo,
  );

  return {
    group,
    leftLeafPivot,
    rightLeafPivot,
    openProgress: 0,
  };
}

export function createCaveGardenRig(
  palette: MaterialPalette,
  disposables: Array<{ dispose: () => void }>,
  specs: {
    trees: CaveGardenTreeSpec[];
    patches: CaveGardenPatchSpec[];
    butterflyCenters: Array<{ x: number; y: number; z: number; rx?: number; rz?: number }>;
  },
): CaveGardenResult {
  const gardenGroup = new THREE.Group();
  const gardenBlooms: THREE.Object3D[] = [];
  const butterflies: CaveButterflyEntry[] = [];

  const trunkMat = palette.getMat(0x78350f, 'matte');
  const barkDarkMat = palette.getMat(0x5c2d0c, 'matte');
  const leafMainMat = palette.getMat(0x22c55e, 'matte');
  const leafLightMat = palette.getMat(0x4ade80, 'matte');
  const leafDeepMat = palette.getMat(0x16a34a, 'matte');
  const grassMat = palette.getMat(0x4ade80, 'matte');
  const grassRimMat = palette.getMat(0x65a30d, 'matte');
  const stemMat = palette.getMat(0x15803d, 'matte');
  const butterflyBodyMat = palette.getMat(0x1e293b, 'matte');
  const goldCenterMat = palette.getMat(0xfef08a, 'emissive');

  const petalPalette = [
    palette.getMat(0xf43f5e, 'gloss'),
    palette.getMat(0xfacc15, 'gloss'),
    palette.getMat(0x38bdf8, 'gloss'),
    palette.getMat(0xc084fc, 'gloss'),
    palette.getMat(0xfb923c, 'gloss'),
    palette.getMat(0xf472b6, 'gloss'),
  ];
  const butterflyWingMats = [
    palette.createSurfaceMat({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.25, side: THREE.DoubleSide }),
    palette.createSurfaceMat({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.25, side: THREE.DoubleSide }),
    palette.createSurfaceMat({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.25, side: THREE.DoubleSide }),
    palette.createSurfaceMat({ color: 0xc084fc, emissive: 0xa855f7, emissiveIntensity: 0.25, side: THREE.DoubleSide }),
    palette.createSurfaceMat({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.25, side: THREE.DoubleSide }),
    palette.createSurfaceMat({ color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: 0.25, side: THREE.DoubleSide }),
  ];

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 2.35, 8);
  const rootGeo = new THREE.CylinderGeometry(0.42, 0.62, 0.45, 7);
  const canopyMainGeo = new THREE.IcosahedronGeometry(1.45, 1);
  const canopySideGeo = new THREE.IcosahedronGeometry(1.05, 1);
  const canopyTopGeo = new THREE.IcosahedronGeometry(0.95, 1);
  const blossomDotGeo = new THREE.SphereGeometry(0.2, 6, 6);
  const flowerHeadGeo = new THREE.DodecahedronGeometry(0.24, 0);
  const flowerCenterGeo = new THREE.SphereGeometry(0.11, 6, 6);
  const stemGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.42, 5);
  const bfBodyGeo = new THREE.BoxGeometry(0.08, 0.08, 0.34);
  const bfWingGeo = new THREE.PlaneGeometry(0.32, 0.24);
  const patchDiscGeo = new THREE.CylinderGeometry(1, 1.06, 0.14, 16);
  const patchRimGeo = new THREE.TorusGeometry(1.02, 0.07, 5, 16);

  disposables.push(
    trunkGeo,
    rootGeo,
    canopyMainGeo,
    canopySideGeo,
    canopyTopGeo,
    blossomDotGeo,
    flowerHeadGeo,
    flowerCenterGeo,
    stemGeo,
    bfBodyGeo,
    bfWingGeo,
    patchDiscGeo,
    patchRimGeo,
    ...butterflyWingMats,
  );

  // 1. Lush Garden Lawn & Flowerbeds (`taman-taman`)
  specs.patches.forEach((p, idx) => {
    const patch = new THREE.Group();
    patch.position.set(p.x, p.y + 0.02, p.z);

    const lawn = new THREE.Mesh(patchDiscGeo, grassMat);
    lawn.scale.set(p.radius, 1, p.radius);
    lawn.position.y = 0.06;
    lawn.receiveShadow = true;

    const rim = new THREE.Mesh(patchRimGeo, grassRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(p.radius, p.radius, 1);
    rim.position.y = 0.08;

    patch.add(lawn, rim);

    const fCount = p.flowerCount ?? Math.max(6, Math.round(p.radius * 3.5));
    for (let i = 0; i < fCount; i++) {
      const ang = (i / fCount) * Math.PI * 2 + idx * 0.45;
      const dist = (0.28 + ((i * 37) % 62) / 100) * p.radius;
      const fx = Math.cos(ang) * dist;
      const fz = Math.sin(ang) * dist;
      const fGroup = new THREE.Group();
      fGroup.position.set(fx, 0.12, fz);

      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = 0.2;
      const petalMat = petalPalette[(idx + i) % petalPalette.length];
      const head = new THREE.Mesh(flowerHeadGeo, petalMat);
      head.position.y = 0.44;
      const center = new THREE.Mesh(flowerCenterGeo, goldCenterMat);
      center.position.y = 0.49;
      fGroup.add(stem, head, center);
      patch.add(fGroup);
    }

    gardenGroup.add(patch);
    gardenBlooms.push(patch);
  });

  // 2. Beautiful Multi-Part 3D Trees (`pohon indah`)
  specs.trees.forEach((t, idx) => {
    const tree = new THREE.Group();
    tree.position.set(t.x, t.y, t.z);
    const sc = t.scale ?? 1.0;
    tree.userData.targetScale = sc;

    const root = new THREE.Mesh(rootGeo, barkDarkMat);
    root.position.y = 0.22;
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.35;
    trunk.castShadow = true;

    const cMain = new THREE.Mesh(canopyMainGeo, leafMainMat);
    cMain.position.set(0, 3.1, 0);
    cMain.castShadow = true;

    const cLeft = new THREE.Mesh(canopySideGeo, leafLightMat);
    cLeft.position.set(-0.92, 2.75, 0.45);
    cLeft.castShadow = true;

    const cRight = new THREE.Mesh(canopySideGeo, leafDeepMat);
    cRight.position.set(0.95, 2.8, -0.38);
    cRight.castShadow = true;

    const cTop = new THREE.Mesh(canopyTopGeo, leafLightMat);
    cTop.position.set(0.08, 4.15, 0.1);
    cTop.castShadow = true;

    tree.add(root, trunk, cMain, cLeft, cRight, cTop);

    const bMat =
      t.blossomHex !== undefined
        ? palette.getMat(t.blossomHex, 'gloss')
        : petalPalette[idx % petalPalette.length];
    const blossomOffsets: Array<[number, number, number]> = [
      [-1.15, 3.05, 0.95],
      [1.15, 3.15, 0.72],
      [0.15, 4.45, 0.68],
      [-0.55, 3.65, -0.95],
      [0.85, 2.65, -1.0],
    ];
    blossomOffsets.forEach(([bx, by, bz]) => {
      const dot = new THREE.Mesh(blossomDotGeo, bMat);
      dot.position.set(bx, by, bz);
      tree.add(dot);
    });

    tree.scale.setScalar(sc);
    gardenGroup.add(tree);
    gardenBlooms.push(tree);
  });

  // 3. Fluttering Composite 3D Butterflies (`kupu-kupu berterbangan`)
  specs.butterflyCenters.forEach((bc, idx) => {
    const bfGroup = new THREE.Group();
    const wingMat = butterflyWingMats[idx % butterflyWingMats.length];

    const body = new THREE.Mesh(bfBodyGeo, butterflyBodyMat);
    const leftWing = new THREE.Group();
    const rightWing = new THREE.Group();

    const wMeshL = new THREE.Mesh(bfWingGeo, wingMat);
    wMeshL.rotation.x = -Math.PI / 2;
    wMeshL.position.set(-0.18, 0, 0);
    leftWing.add(wMeshL);

    const wMeshR = new THREE.Mesh(bfWingGeo, wingMat);
    wMeshR.rotation.x = -Math.PI / 2;
    wMeshR.position.set(0.18, 0, 0);
    rightWing.add(wMeshR);

    bfGroup.add(body, leftWing, rightWing);
    bfGroup.position.set(bc.x, bc.y, bc.z);
    gardenGroup.add(bfGroup);

    butterflies.push({
      group: bfGroup,
      leftWing,
      rightWing,
      center: new THREE.Vector3(bc.x, bc.y, bc.z),
      radiusX: bc.rx ?? 2.6 + (idx % 3) * 0.75,
      radiusZ: bc.rz ?? 2.3 + ((idx + 1) % 3) * 0.7,
      baseY: bc.y,
      speed: 0.85 + (idx % 4) * 0.22,
      phase: idx * 1.15,
      flapSpeed: 13.5 + (idx % 3) * 2.4,
    });
  });

  gardenGroup.visible = false;
  return { gardenGroup, gardenBlooms, butterflies };
}

export function animateCaveButterflies(
  butterflies: CaveButterflyEntry[] | undefined,
  elapsed: number,
): void {
  if (!butterflies || butterflies.length === 0) return;
  for (let i = 0; i < butterflies.length; i++) {
    const bf = butterflies[i];
    const ang = elapsed * bf.speed + bf.phase;
    const nx = bf.center.x + Math.sin(ang) * bf.radiusX;
    const nz = bf.center.z + Math.sin(ang * 2.0 + 0.5) * bf.radiusZ * 0.68;
    const ny = bf.baseY + Math.sin(elapsed * 2.4 + bf.phase) * 0.42;
    const vx = Math.cos(ang) * bf.radiusX * bf.speed;
    const vz = Math.cos(ang * 2.0 + 0.5) * bf.radiusZ * 0.68 * 2.0 * bf.speed;
    bf.group.position.set(nx, ny, nz);
    bf.group.rotation.y = Math.atan2(vx, vz);
    const flap = Math.sin(elapsed * bf.flapSpeed + bf.phase) * 0.88;
    bf.leftWing.rotation.z = flap;
    bf.rightWing.rotation.z = -flap;
  }
}

// 10. Minecraft-Style 3D Voxel Cave Arena (with Roof, Stalactites, Mineable Blocks & 5 Mission Doors!)
export function createDungeonEnvironment(
  zoneId: ZoneId,
  palette: MaterialPalette,
): DungeonArenaRig {
  const group = new THREE.Group();
  const animatables: THREE.Object3D[] = [];
  const caveBlocks: CaveBlockDef[] = [];
  const caveColliders: CaveStaticCollider[] = [];
  const cameraOccluders: THREE.Object3D[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const exitPadPos = new THREE.Vector3(0, 0, 17);
  const isDesaSapaan = zoneId === 'desa_sapaan';
  const hasInsideGuardian = !isDesaSapaan;

  const zoneStoneColors: Record<ZoneId, [string, string, string]> = {
    desa_sapaan: ['#3b404e', '#1e222b', '#565d70'],
    pasar_rasa: ['#9a3412', '#7c2d12', '#c2410c'],
    hutan_satwa: ['#3f6212', '#365314', '#65a30d'],
    gerbang_kota: ['#475569', '#334155', '#64748b'],
    menara_waktu: ['#312e81', '#1e1b4b', '#4338ca'],
    gua_portal: ['#3f3cbb', '#1e1b4b', '#6366f1'],
  };
  const [stBase, stDark, stLight] = zoneStoneColors[zoneId];

  const stoneTex = createPixelVoxelTexture(
    stBase,
    stDark,
    stLight,
    undefined,
    isDesaSapaan ? 'cobblestone' : 'stone',
  );
  const floorTex = isDesaSapaan
    ? createPixelVoxelTexture('#2d323e', '#171a22', '#474e5e', '#365314', 'mossy_cobble')
    : createPixelVoxelTexture(stDark, '#0f172a', stBase, undefined, 'stone');
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(isDesaSapaan ? 20 : 18, isDesaSapaan ? 20 : 18);

  const mossTex = createPixelVoxelTexture('#78350f', '#451a03', '#92400e', '#22c55e', 'moss');
  const diamondOreTex = createPixelVoxelTexture('#475569', '#1e293b', '#64748b', '#22d3ee', 'ore');
  const heartOreTex = createPixelVoxelTexture('#475569', '#1e293b', '#64748b', '#fb7185', 'ore');
  const wordSealTex = createPixelVoxelTexture('#1e1b4b', '#090d16', '#312e81', '#c084fc', 'obsidian');
  const shieldBlockTex = createPixelVoxelTexture('#b45309', '#78350f', '#d97706', '#38bdf8', 'shield');
  const woodCrateTex = createPixelVoxelTexture('#b45309', '#78350f', '#d97706', '#292524', 'wood_crate');
  disposables.push(
    stoneTex,
    floorTex,
    mossTex,
    diamondOreTex,
    heartOreTex,
    wordSealTex,
    shieldBlockTex,
    woodCrateTex,
  );

  const wallMat = palette.createSurfaceMat({ map: stoneTex, roughness: 0.9, metalness: 0.05 });
  const floorMat = palette.createSurfaceMat({ map: floorTex, roughness: 0.92, metalness: 0.04 });
  const roofMat = palette.createSurfaceMat({ map: floorTex, roughness: 0.95, metalness: 0.02 });
  const stoneBlockMat = palette.createSurfaceMat({ map: stoneTex, roughness: 0.85, metalness: 0.08 });
  const mossBlockMat = palette.createSurfaceMat({ map: mossTex, roughness: 0.9, metalness: 0.02 });
  const diamondOreMat = palette.createSurfaceMat({
    map: diamondOreTex,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.28,
    roughness: 0.55,
    metalness: 0.35,
  });
  const heartOreMat = palette.createSurfaceMat({
    map: heartOreTex,
    emissive: 0xf43f5e,
    emissiveIntensity: 0.28,
    roughness: 0.55,
    metalness: 0.25,
  });
  const wordSealMat = palette.createSurfaceMat({
    map: wordSealTex,
    emissive: 0xa855f7,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.4,
  });
  const shieldBlockMat = palette.createSurfaceMat({
    map: shieldBlockTex,
    emissive: 0x0284c7,
    emissiveIntensity: 0.14,
    roughness: 0.7,
    metalness: 0.2,
  });
  const woodCrateMat = palette.createSurfaceMat({
    map: woodCrateTex,
    roughness: 0.78,
    metalness: 0.08,
  });
  disposables.push(
    wallMat,
    floorMat,
    roofMat,
    stoneBlockMat,
    mossBlockMat,
    diamondOreMat,
    heartOreMat,
    wordSealMat,
    shieldBlockMat,
    woodCrateMat,
  );

  if (isDesaSapaan) {
    const caveStoryDesa = ZONE_CAVE_STORIES[zoneId];
    const blockGeoDesa = new THREE.BoxGeometry(2.0, 2.2, 2.0);
    const crateGeoDesa = new THREE.BoxGeometry(1.9, 1.9, 1.9);
    const crackTexturesDesa = createCrackOverlayTextures();
    const crackMaterialsDesa = crackTexturesDesa.map((tex) => {
      disposables.push(tex);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      disposables.push(mat);
      return mat;
    });
    const crackGeoDesa = new THREE.BoxGeometry(2.04, 2.24, 2.04);
    const edgesGeoDesa = new THREE.EdgesGeometry(new THREE.BoxGeometry(2.08, 2.28, 2.08));
    const edgesMatDesa = new THREE.LineBasicMaterial({ color: 0xfef08a });
    const blockHighlightDesa = new THREE.LineSegments(edgesGeoDesa, edgesMatDesa);
    blockHighlightDesa.visible = false;
    const placeEdgesGeoDesa = new THREE.EdgesGeometry(new THREE.BoxGeometry(2.02, 2.22, 2.02));
    const placeEdgesMatDesa = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    const blockPlacePreviewDesa = new THREE.LineSegments(placeEdgesGeoDesa, placeEdgesMatDesa);
    blockPlacePreviewDesa.visible = false;
    const torchPreviewDesa = createCaveTorchMesh(palette);
    torchPreviewDesa.scale.setScalar(0.95);
    torchPreviewDesa.visible = false;

    const doorsDesa: DungeonDoorRig[] = ZONE_DOORS[zoneId].map((def) =>
      createDungeonDoorRig(def, palette, disposables, zoneId),
    );
    const guardianMeshDesa = createZoneNpc(caveStoryDesa.guardianId, palette);
    const guardianAuraMatDesa = new THREE.MeshBasicMaterial({
      color: new THREE.Color(caveStoryDesa.accentColor),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const prisonBarsDesa = new THREE.Group();
    const barMatDesa = palette.getMat(0x64748b, 'metal');
    const prisonLockMatDesa = palette.createSurfaceMat({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.9,
      roughness: 0.35,
      metalness: 0.4,
    });
    [-1.4, -0.7, 0, 0.7, 1.4].forEach((bz) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 0.16), barMatDesa);
      bar.position.set(-1.75, 1.75, bz);
      bar.castShadow = true;
      prisonBarsDesa.add(bar);
    });
    const crossBarDesa = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 3.6), barMatDesa);
    crossBarDesa.position.set(-1.75, 3.05, 0);
    const padlockDesa = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.65, 0.55), prisonLockMatDesa);
    padlockDesa.position.set(-1.86, 1.7, 0);
    prisonBarsDesa.add(crossBarDesa, padlockDesa);

    const captiveMeshDesa = createCaptiveMesh(caveStoryDesa.captiveKind, caveStoryDesa.captiveColor, palette);
    const prisonKeyGroupDesa = createPrisonKeyMesh(palette);
    prisonKeyGroupDesa.visible = false;
    prisonKeyGroupDesa.userData.prisonKey = true;
    if (prisonKeyGroupDesa.userData.keyPivot) {
      animatables.push(prisonKeyGroupDesa.userData.keyPivot as THREE.Object3D);
    }

    const ribbonGroupDesa = new THREE.Group();
    ribbonGroupDesa.visible = false;
    ribbonGroupDesa.userData.caveRibbon = true;
    const ribbonTileGeo = new THREE.BoxGeometry(1.45, 0.14, 1.45);
    const ribbonTile = new THREE.Mesh(ribbonTileGeo, palette.getMat(0x334155, 'matte'));
    ribbonTile.position.y = 0.07;
    const ribbonRingGeo = new THREE.RingGeometry(1.05, 1.42, 24);
    const ribbonRingMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const ribbonRing = new THREE.Mesh(ribbonRingGeo, ribbonRingMat);
    ribbonRing.rotation.x = -Math.PI / 2;
    ribbonRing.position.y = 0.16;
    const ribbonPivot = new THREE.Group();
    ribbonPivot.position.y = 1.35;
    const ribbonMat = palette.getMat(0xe11d48, 'gloss');
    const ribbonGlowMat = palette.getMat(0xfb7185, 'emissive');
    const goldRibbonBandMat = palette.getMat(0xfbbf24, 'metal');
    const rKnotGeo = new THREE.BoxGeometry(0.28, 0.28, 0.26);
    const rLoopGeo = new THREE.BoxGeometry(0.56, 0.38, 0.2);
    const rTailGeo = new THREE.BoxGeometry(0.2, 0.62, 0.14);
    const rBandGeo = new THREE.BoxGeometry(0.32, 0.16, 0.3);
    const rKnot = new THREE.Mesh(rKnotGeo, ribbonGlowMat);
    const rLoopL = new THREE.Mesh(rLoopGeo, ribbonMat);
    rLoopL.position.set(-0.36, 0.08, 0);
    rLoopL.rotation.z = 0.34;
    const rLoopR = new THREE.Mesh(rLoopGeo, ribbonMat);
    rLoopR.position.set(0.36, 0.08, 0);
    rLoopR.rotation.z = -0.34;
    const rTailL = new THREE.Mesh(rTailGeo, ribbonMat);
    rTailL.position.set(-0.2, -0.36, 0.02);
    rTailL.rotation.z = 0.26;
    const rTailR = new THREE.Mesh(rTailGeo, ribbonMat);
    rTailR.position.set(0.2, -0.36, 0.02);
    rTailR.rotation.z = -0.26;
    const rGoldBand = new THREE.Mesh(rBandGeo, goldRibbonBandMat);
    ribbonPivot.add(rKnot, rLoopL, rLoopR, rTailL, rTailR, rGoldBand);
    ribbonGroupDesa.add(ribbonTile, ribbonRing, ribbonPivot);
    ribbonGroupDesa.traverse((child) => {
      child.userData.caveRibbon = true;
    });

    disposables.push(
      blockGeoDesa,
      crateGeoDesa,
      crackGeoDesa,
      edgesGeoDesa,
      edgesMatDesa,
      placeEdgesGeoDesa,
      placeEdgesMatDesa,
      guardianAuraMatDesa,
      prisonLockMatDesa,
      ribbonTileGeo,
      ribbonRingGeo,
      ribbonRingMat,
      rKnotGeo,
      rLoopGeo,
      rTailGeo,
      rBandGeo,
    );

    const desaRig = createDesaCaveEnvironment(palette, doorsDesa, {
      blockHighlight: blockHighlightDesa,
      blockPlacePreview: blockPlacePreviewDesa,
      torchPreview: torchPreviewDesa,
      shieldBlockMat,
      blockGeo: blockGeoDesa,
      crateGeo: crateGeoDesa,
      crackMaterials: crackMaterialsDesa,
      crackGeo: crackGeoDesa,
      stoneBlockMat,
      mossBlockMat,
      diamondOreMat,
      heartOreMat,
      wordSealMat,
      woodCrateMat,
      guardianMesh: guardianMeshDesa,
      guardianAuraMat: guardianAuraMatDesa,
      prisonBars: prisonBarsDesa,
      prisonLockMat: prisonLockMatDesa,
      captiveMesh: captiveMeshDesa,
      prisonKeyGroup: prisonKeyGroupDesa,
      ribbonGroup: ribbonGroupDesa,
      ribbonPivot,
      ribbonRingMat,
    });
    desaRig.animatables.push(...animatables);
    desaRig.disposables.push(...disposables);
    return desaRig;
  }

  // Cave Floor Slab (2m voxel-tiled surface)
  const arenaFloor = new THREE.Mesh(new THREE.BoxGeometry(44, 0.5, 44), floorMat);
  arenaFloor.position.y = -0.25;
  arenaFloor.receiveShadow = true;
  group.add(arenaFloor);

  const caveCeilingY = 10.0;

  // Voxel Cave Ceiling Slab
  const ceilingSlab = new THREE.Mesh(new THREE.BoxGeometry(45, 0.8, 45), roofMat);
  ceilingSlab.position.y = caveCeilingY;
  ceilingSlab.userData.isMapHidden = true;
  group.add(ceilingSlab);
  cameraOccluders.push(ceilingSlab);

  const ringHex =
    zoneId === 'gua_portal'
      ? 0xa855f7
      : zoneId === 'menara_waktu'
      ? 0xfacc15
      : zoneId === 'hutan_satwa'
      ? 0x34d399
      : zoneId === 'pasar_rasa'
      ? 0xf97316
      : zoneId === 'gerbang_kota'
      ? 0x38bdf8
      : 0xfbbf24;

  if (!isDesaSapaan) {
    const centerRune = new THREE.Mesh(
      new THREE.RingGeometry(4.0, 4.7, 28),
      palette.getMat(ringHex, 'emissive'),
    );
    centerRune.rotation.x = -Math.PI / 2;
    centerRune.position.y = 0.03;
    group.add(centerRune);

    // Sunken glowing subterranean crystal water pool (habitat for cave aquatic monsters)
    const poolRadius = 2.65;
    const poolX = 0;
    const poolZ = 7.4;
    const poolGroup = new THREE.Group();
    poolGroup.position.set(poolX, 0.02, poolZ);
    const poolRimGeo = new THREE.RingGeometry(poolRadius - 0.1, poolRadius + 0.35, 24);
    const poolRimMat = palette.getMat(0x334155, 'matte');
    const poolRim = new THREE.Mesh(poolRimGeo, poolRimMat);
    poolRim.rotation.x = -Math.PI / 2;
    poolRim.position.y = 0.02;
    const poolBedGeo = new THREE.CircleGeometry(poolRadius, 24);
    const poolBedMat = palette.getMat(0x0c4a6e, 'matte');
    const poolBed = new THREE.Mesh(poolBedGeo, poolBedMat);
    poolBed.rotation.x = -Math.PI / 2;
    poolBed.position.y = 0.015;
    const poolWaterGeo = new THREE.CircleGeometry(poolRadius - 0.05, 24);
    const poolWaterMat = palette.createSurfaceMat({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
      roughness: 0.12,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    });
    const poolWater = new THREE.Mesh(poolWaterGeo, poolWaterMat);
    poolWater.rotation.x = -Math.PI / 2;
    poolWater.position.y = 0.05;
    poolWater.userData.animKind = 'waterfallSplash';
    animatables.push(poolWater);
    poolGroup.add(poolBed, poolWater, poolRim);
    group.add(poolGroup);
    disposables.push(poolRimGeo, poolBedGeo, poolWaterGeo, poolWaterMat);
  }

  // Tall Voxel Cave Perimeter Walls (enclosed 20m dark cobblestone cavern in Desa Sapaan!)
  const wallHeight = isDesaSapaan ? 20.0 : 10;
  const addWall = (x: number, z: number, w: number, h: number, d: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    m.position.set(x, h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    cameraOccluders.push(m);
  };
  addWall(0, -21.5, 45, wallHeight, 2);
  addWall(-21.5, 0, 2, wallHeight, 45);
  addWall(21.5, 0, 2, wallHeight, 45);
  addWall(-13.5, 21.5, 17, wallHeight, 2);
  addWall(13.5, 21.5, 17, wallHeight, 2);
  addWall(0, 21.5, 10, isDesaSapaan ? 14.0 : 4.5, 2);
  group.children[group.children.length - 1].position.y = isDesaSapaan ? 13.0 : 7.75;

  // Hanging Voxel Stalactites from Ceiling
  const stalactiteCoords: Array<[number, number, number, boolean]> = isDesaSapaan
    ? [
        [-16, -15, 5.4, true],
        [-7, -14, 4.8, false],
        [0, -13, 5.1, false],
        [7, -14, 5.2, true],
        [16, -15, 5.6, false],
        [-12, -3, 4.9, false],
        [-3, -7, 4.5, false],
        [3, -6, 4.4, true],
        [12, -3, 4.8, false],
        [-16, 4, 5.2, true],
        [16, 4, 5.0, true],
        [-8, 10, 4.2, false],
        [8, 10, 4.2, false],
        [-16, 15, 4.6, false],
        [16, 15, 4.6, false],
      ]
    : [
        [-16, -15, 2.4, true],
        [-6, -14, 2.1, false],
        [6, -14, 2.3, true],
        [16, -15, 2.5, false],
        [-12, -3, 2.2, false],
        [0, -7, 1.9, true],
        [12, -3, 2.2, false],
        [-16, 4, 2.4, true],
        [16, 4, 2.3, true],
        [-8, 10, 2.0, false],
        [8, 10, 2.0, false],
        [-16, 15, 2.2, true],
        [16, 15, 2.2, false],
      ];
  const crystalMat = palette.getMat(isDesaSapaan ? 0x67e8f9 : ringHex, 'emissive');
  const stalactiteBaseY = caveCeilingY - 0.4;
  stalactiteCoords.forEach(([sx, sz, len, glow]) => {
    const topBlk = new THREE.Mesh(new THREE.BoxGeometry(1.7, len * 0.55, 1.7), wallMat);
    topBlk.position.set(sx, stalactiteBaseY - len * 0.275, sz);
    topBlk.userData.isMapHidden = true;
    const tipBlk = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, len * 0.55, 0.9),
      glow ? crystalMat : wallMat,
    );
    tipBlk.position.set(sx, stalactiteBaseY - len * 0.8, sz);
    tipBlk.userData.isMapHidden = true;
    group.add(topBlk, tipBlk);
  });

  // Natural Voxel Cave Pillars (open central courtyard in Desa Sapaan!)
  const pillarCoords: Array<[number, number]> = isDesaSapaan
    ? []
    : [
        [-10, 10],
        [-10, 2],
        [10, 10],
        [10, 2],
        [-4, -4],
        [4, -4],
        [-11, -14],
        [11, -14],
      ];
  pillarCoords.forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2, 9.8, 2), wallMat);
    pillar.position.set(px, 4.9, pz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);
    cameraOccluders.push(pillar);
    caveColliders.push({ x: px, z: pz, halfW: 1.0, halfD: 1.0, minY: 0, maxY: 9.8 });
  });

  const caveStory = ZONE_CAVE_STORIES[zoneId];
  const prisonX = isDesaSapaan ? 16.4 : caveStory.prisonCorner === 'nw' ? -17.4 : 17.4;
  const prisonZ = isDesaSapaan ? -12.5 : -17.4;

  // Mineable Minecraft-style Voxel Blocks
  const blockLayout: Array<[number, number, CaveBlockKind]> = isDesaSapaan
    ? [
        // Perimeter ore pockets & flank rubble around east prison alcove (keeps front entrance visible!)
        [-17.2, 10.2, 'moss_dirt'],
        [-17.2, 8.2, 'heart_ore'],
        [-17.2, -1.2, 'diamond_ore'],
        [-11.2, -15.6, 'moss_dirt'],
        [11.2, -15.6, 'diamond_ore'],
        [13.8, -15.4, 'stone'],
        [13.8, -9.6, 'moss_dirt'],
        [17.2, 11.4, 'heart_ore'],
        [17.2, 9.4, 'diamond_ore'],
      ]
    : [
        [-10, 8, 'moss_dirt'],
        [-10, 6, 'stone'],
        [-10, 4, 'moss_dirt'],
        [-18, 1, 'diamond_ore'],
        [-18, -1, 'stone'],
        [-16, 13, 'moss_dirt'],
        [-18, 13, 'heart_ore'],
        [10, 8, 'moss_dirt'],
        [10, 6, 'stone'],
        [10, 4, 'moss_dirt'],
        [18, 1, 'heart_ore'],
        [18, -1, 'stone'],
        [16, 13, 'moss_dirt'],
        [18, 13, 'diamond_ore'],
        [-2, -4, 'stone'],
        [0, -4, 'word_seal'],
        [2, -4, 'stone'],
        ...(caveStory.prisonCorner === 'nw'
          ? ([
              [-14.6, -17.2, 'stone'],
              [-17.2, -14.6, 'moss_dirt'],
              [18, -16, 'diamond_ore'],
              [16, -18, 'moss_dirt'],
            ] as Array<[number, number, CaveBlockKind]>)
          : ([
              [-18, -16, 'diamond_ore'],
              [-16, -18, 'moss_dirt'],
              [14.6, -17.2, 'stone'],
              [17.2, -14.6, 'moss_dirt'],
            ] as Array<[number, number, CaveBlockKind]>)),
        [-9, -16, 'word_seal'],
        [9, -16, 'word_seal'],
        [-18, -12, 'heart_ore'],
        [18, -12, 'stone'],
        [-4, 5, 'moss_dirt'],
        [4, 5, 'moss_dirt'],
      ];

  const blockMeta: Record<CaveBlockKind, { label: string; hp: number; mat: THREE.Material }> = {
    stone: { label: 'Batu Gua', hp: 2, mat: stoneBlockMat },
    moss_dirt: { label: 'Tanah Berlumut', hp: 1, mat: mossBlockMat },
    diamond_ore: { label: 'Bijih Berlian', hp: 3, mat: diamondOreMat },
    heart_ore: { label: 'Kristal Hati', hp: 2, mat: heartOreMat },
    word_seal: { label: 'Obsidian Segel Kata', hp: 5, mat: wordSealMat },
    player_shield: { label: 'Blok Pelindung', hp: 4, mat: shieldBlockMat },
    wood_crate: { label: 'Kotak Kayu Persegi', hp: 2, mat: woodCrateMat },
  };

  const blockGeo = new THREE.BoxGeometry(2.0, 2.2, 2.0);
  const crateGeo = new THREE.BoxGeometry(1.9, 1.9, 1.9);
  disposables.push(blockGeo, crateGeo);

  const crackTextures = createCrackOverlayTextures();
  const crackMaterials = crackTextures.map((tex) => {
    disposables.push(tex);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    disposables.push(mat);
    return mat;
  });
  const crackGeo = new THREE.BoxGeometry(2.04, 2.24, 2.04);
  disposables.push(crackGeo);

  // Walkable Platforms (including Desa Sapaan carved stone bridge over crystal stream & door terraces!)
  const platforms: CaveCliffPlatform[] = isDesaSapaan
    ? [
        { id: 'bridge_center', x: 5.0, z: 1.6, halfW: 2.0, halfD: 1.25, topY: 0.62 },
        { id: 'bridge_ramp_w', x: 2.7, z: 1.6, halfW: 0.85, halfD: 1.25, topY: 0.32 },
        { id: 'bridge_ramp_e', x: 7.3, z: 1.6, halfW: 0.85, halfD: 1.25, topY: 0.32 },
        { id: 'bridge_east_terrace', x: 9.2, z: 1.6, halfW: 1.5, halfD: 1.9, topY: 0.42 },
        { id: 'door1_ledge', x: -12.0, z: -7.1, halfW: 2.0, halfD: 1.8, topY: 0.42 },
        { id: 'door4_terrace', x: 0, z: -14.8, halfW: 3.4, halfD: 1.5, topY: 0.45 },
      ]
    : [
        { id: 'cliff_sw', x: -17, z: 14, halfW: 2.2, halfD: 2.2, topY: 1.65 },
        { id: 'step_sw', x: -13.6, z: 14, halfW: 1.2, halfD: 1.2, topY: 0.85 },
        { id: 'cliff_se', x: 17, z: 14, halfW: 2.2, halfD: 2.2, topY: 1.65 },
        { id: 'step_se', x: 13.6, z: 14, halfW: 1.2, halfD: 1.2, topY: 0.85 },
      ];
  if (!isDesaSapaan) {
    platforms.forEach((p) => {
      const platMesh = new THREE.Mesh(
        new THREE.BoxGeometry(p.halfW * 2, p.topY, p.halfD * 2),
        wallMat,
      );
      platMesh.position.set(p.x, p.topY / 2, p.z);
      platMesh.castShadow = true;
      platMesh.receiveShadow = true;
      group.add(platMesh);
    });
  }

  // Molten Lava Chasm Trenches (omitted in Desa Sapaan, which uses the Cyan Crystal Stream!)
  const chasms: CaveLavaChasm[] = [];
  const chasmCoords: Array<[string, number, number]> = isDesaSapaan
    ? []
    : [
        ['chasm_nw', -15.5, -10.5],
        ['chasm_ne', 15.5, -10.5],
      ];
  const chasmRimGeoX = new THREE.BoxGeometry(5.3, 0.22, 0.25);
  const chasmRimGeoZ = new THREE.BoxGeometry(0.25, 0.22, 3.3);
  const chasmLavaGeo = new THREE.BoxGeometry(4.8, 0.08, 2.8);
  disposables.push(chasmRimGeoX, chasmRimGeoZ, chasmLavaGeo);

  chasmCoords.forEach(([cid, cx, cz]) => {
    const cGroup = new THREE.Group();
    cGroup.position.set(cx, 0, cz);
    const rimN = new THREE.Mesh(chasmRimGeoX, wallMat);
    rimN.position.set(0, 0.1, -1.52);
    const rimS = new THREE.Mesh(chasmRimGeoX, wallMat);
    rimS.position.set(0, 0.1, 1.52);
    const rimW = new THREE.Mesh(chasmRimGeoZ, wallMat);
    rimW.position.set(-2.52, 0.1, 0);
    const rimE = new THREE.Mesh(chasmRimGeoZ, wallMat);
    rimE.position.set(2.52, 0.1, 0);
    const lavaMat = palette.createSurfaceMat({
      color: 0xea580c,
      emissive: 0xf97316,
      emissiveIntensity: 1.35,
      roughness: 0.3,
      metalness: 0.1,
    });
    disposables.push(lavaMat);
    const lavaBed = new THREE.Mesh(chasmLavaGeo, lavaMat);
    lavaBed.position.y = 0.02;
    cGroup.add(rimN, rimS, rimW, rimE, lavaBed);
    group.add(cGroup);
    chasms.push({ id: cid, x: cx, z: cz, halfW: 2.35, halfD: 1.35, lavaMat });
  });

  // Composite Voxel Crafting Bench & Furnace Station near Cave Entrance!
  const craftingTablePos = isDesaSapaan
    ? new THREE.Vector3(-7.2, 0, 13.8)
    : new THREE.Vector3(-4.5, 0, 11.5);
  const craftStation = new THREE.Group();
  craftStation.position.copy(craftingTablePos);
  craftStation.userData.craftingTable = true;
  const tableBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.1, 1.4),
    palette.getMat(0x78350f, 'matte'),
  );
  tableBase.position.set(-0.4, 0.55, 0);
  tableBase.castShadow = true;
  const tableTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.22, 1.52),
    palette.getMat(0xd97706, 'matte'),
  );
  tableTop.position.set(-0.4, 1.18, 0);
  const furnaceBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 1.25, 1.2),
    palette.getMat(0x475569, 'matte'),
  );
  furnaceBody.position.set(0.85, 0.625, 0);
  furnaceBody.castShadow = true;
  const furnaceMouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.45, 0.14),
    palette.getMat(0xf97316, 'emissive'),
  );
  furnaceMouth.position.set(0.85, 0.45, 0.62);
  const craftOrb = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.42, 0.42),
    palette.getMat(0x38bdf8, 'emissive'),
  );
  craftOrb.position.set(0.2, 2.05, 0);
  craftOrb.rotation.set(0.5, 0.6, 0.4);
  craftOrb.userData.animKind = 'bob';
  craftOrb.userData.baseY = 2.05;
  craftOrb.userData.phase = 1.1;
  animatables.push(craftOrb);
  craftStation.add(tableBase, tableTop, furnaceBody, furnaceMouth, craftOrb);
  group.add(craftStation);
  cameraOccluders.push(tableBase, furnaceBody);
  caveColliders.push({
    x: craftingTablePos.x + 0.15,
    z: craftingTablePos.z,
    halfW: 1.45,
    halfD: 0.95,
    minY: 0,
    maxY: 2.2,
  });

  blockLayout.forEach(([bx, bz, kind], idx) => {
    const info = blockMeta[kind];
    const id = `cb_${zoneId}_${idx}`;
    let basePlatformY = 0;
    for (const p of platforms) {
      if (Math.abs(bx - p.x) <= p.halfW && Math.abs(bz - p.z) <= p.halfD) {
        basePlatformY = Math.max(basePlatformY, p.topY);
      }
    }
    const blockY = basePlatformY + 1.1;
    const mesh = new THREE.Mesh(blockGeo, info.mat);
    mesh.position.set(bx, blockY, bz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.caveBlockId = id;
    group.add(mesh);

    caveBlocks.push({
      id,
      kind,
      label: info.label,
      x: bx,
      y: blockY,
      z: bz,
      halfW: 1.0,
      hp: info.hp,
      maxHp: info.hp,
      mesh,
      alive: true,
      hasAmbush: false,
    });
  });

  // Breakable Stacked Square Wooden Crates hiding the 3D Red Ribbon at the cave corner!
  if (!isDesaSapaan) {
    const crateBaseX = caveStory.prisonCorner === 'nw' ? 14.0 : -14.0;
    const crateBaseZ = -16.2;
    const crateInwardSign = crateBaseX > 0 ? -1 : 1;
    const crateStackSpecs: Array<{
      x: number;
      y: number;
      z: number;
      isRibbonCrate?: boolean;
    }> = [
      { x: crateBaseX, y: 0.95, z: crateBaseZ, isRibbonCrate: true },
      { x: crateBaseX + crateInwardSign * 2.0, y: 0.95, z: crateBaseZ },
      { x: crateBaseX, y: 0.95, z: crateBaseZ + 2.0 },
      { x: crateBaseX + crateInwardSign * 0.9, y: 2.85, z: crateBaseZ + 0.9 },
    ];
    crateStackSpecs.forEach((cSpec, cIdx) => {
      const cId = `cb_${zoneId}_crate_${cIdx}`;
      const cMesh = new THREE.Mesh(crateGeo, woodCrateMat);
      cMesh.position.set(cSpec.x, cSpec.y, cSpec.z);
      cMesh.castShadow = true;
      cMesh.receiveShadow = true;
      cMesh.userData.caveBlockId = cId;
      group.add(cMesh);
      caveBlocks.push({
        id: cId,
        kind: 'wood_crate',
        label: blockMeta.wood_crate.label,
        x: cSpec.x,
        y: cSpec.y,
        z: cSpec.z,
        halfW: 0.95,
        halfH: 0.95,
        isRibbonCrate: cSpec.isRibbonCrate,
        hp: blockMeta.wood_crate.hp,
        maxHp: blockMeta.wood_crate.hp,
        mesh: cMesh,
        alive: true,
        hasAmbush: false,
      });
    });
  }

  // Randomly hide Mine Ambush Guardians inside 2 mineable cave blocks per run!
  const ambushCandidates = caveBlocks.filter(
    (b) => b.kind === 'stone' || b.kind === 'moss_dirt' || b.kind === 'diamond_ore',
  );
  for (let i = ambushCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = ambushCandidates[i];
    ambushCandidates[i] = ambushCandidates[j];
    ambushCandidates[j] = tmp;
  }
  ambushCandidates.slice(0, 2).forEach((b) => {
    b.hasAmbush = true;
  });

  // Alternating Minecraft-style Voxel Environmental Floor Traps (omitted from Desa Sapaan village plaza!)
  const traps: CaveTrapRig[] = [];
  const trapLayout: Array<[number, number, 'lava' | 'spikes', number]> = isDesaSapaan
    ? []
    : [
        [-6, 8, 'lava', 0],
        [6, 8, 'spikes', Math.PI],
        [-14, 1, 'spikes', Math.PI],
        [14, 1, 'lava', 0],
        [-5, -12, 'lava', 0],
        [5, -12, 'spikes', Math.PI],
      ];
  const trapFrameMat = palette.getMat(0x1e293b, 'matte');
  const trapSpikeMat = palette.getMat(0xe11d48, 'metal');
  const trapFrameXGeo = new THREE.BoxGeometry(2.3, 0.14, 0.2);
  const trapFrameZGeo = new THREE.BoxGeometry(0.2, 0.14, 2.3);
  const trapCoreGeo = new THREE.BoxGeometry(1.9, 0.08, 1.9);
  const spikeConeGeo = new THREE.ConeGeometry(0.22, 0.72, 4);
  disposables.push(trapFrameXGeo, trapFrameZGeo, trapCoreGeo, spikeConeGeo);

  trapLayout.forEach(([tx, tz, kind, phaseOffset], idx) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0.02, tz);

    const frameN = new THREE.Mesh(trapFrameXGeo, trapFrameMat);
    frameN.position.set(0, 0.05, -1.05);
    const frameS = new THREE.Mesh(trapFrameXGeo, trapFrameMat);
    frameS.position.set(0, 0.05, 1.05);
    const frameW = new THREE.Mesh(trapFrameZGeo, trapFrameMat);
    frameW.position.set(-1.05, 0.05, 0);
    const frameE = new THREE.Mesh(trapFrameZGeo, trapFrameMat);
    frameE.position.set(1.05, 0.05, 0);
    tGroup.add(frameN, frameS, frameW, frameE);

    const coreMat = palette.createSurfaceMat({
      color: kind === 'lava' ? 0x7c2d12 : 0x334155,
      emissive: kind === 'lava' ? 0xea580c : 0x991b1b,
      emissiveIntensity: 0.25,
      roughness: kind === 'lava' ? 0.35 : 0.75,
      metalness: kind === 'lava' ? 0.1 : 0.4,
    });
    disposables.push(coreMat);

    const coreMesh = new THREE.Mesh(trapCoreGeo, coreMat);
    coreMesh.position.y = 0.03;
    tGroup.add(coreMesh);

    let spikesGroup: THREE.Group | undefined;
    if (kind === 'spikes') {
      spikesGroup = new THREE.Group();
      const offsets: Array<[number, number]> = [
        [-0.48, -0.48],
        [0.48, -0.48],
        [-0.48, 0.48],
        [0.48, 0.48],
      ];
      offsets.forEach(([sx, sz]) => {
        const sp = new THREE.Mesh(spikeConeGeo, trapSpikeMat);
        sp.position.set(sx, 0, sz);
        sp.rotation.y = Math.PI / 4;
        spikesGroup!.add(sp);
      });
      spikesGroup.position.y = -0.42;
      tGroup.add(spikesGroup);
    }

    group.add(tGroup);
    traps.push({
      id: `ctrap_${zoneId}_${idx}`,
      kind,
      x: tx,
      z: tz,
      halfW: 1.0,
      phaseOffset,
      group: tGroup,
      coreMat,
      spikesGroup,
      active: false,
    });
  });

  // Zone-specific ambient cave accents
  if (zoneId === 'menara_waktu') {
    const goldMat = palette.getMat(0xfbbf24, 'metal');
    const glowMat = palette.getMat(0x38bdf8, 'emissive');
    const gearGroup = new THREE.Group();
    gearGroup.position.set(0, 6.2, -19.5);
    const gearRing = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.36, 8, 24), goldMat);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.22, 8, 18), glowMat);
    gearGroup.add(gearRing, innerRing);
    gearGroup.userData.animKind = 'spinZ';
    group.add(gearGroup);
    animatables.push(gearGroup);
  }

  // Add the 5 Zone Mission Doors!
  const doorDefs = ZONE_DOORS[zoneId];
  const doors: DungeonDoorRig[] = doorDefs.map((def) => {
    const dRig = createDungeonDoorRig(def, palette, disposables, zoneId);
    group.add(dRig.group);
    cameraOccluders.push(dRig.group);
    return dRig;
  });

  // Exit Portal Front Door Gate at South Center (0, 0, 17)
  const frontDoor = createCaveFrontDoorRig(palette, disposables, {
    pos: exitPadPos,
    rotY: Math.PI,
    accentHex: 0x22d3ee,
    addPortalRing: !isDesaSapaan,
    animatables,
    cameraOccluders,
    caveColliders,
  });
  const exitGate = frontDoor.group;
  group.add(exitGate);

  // Drifting Cavern Mist Wisps (cleared upon garden transformation!)
  const mistGroup = new THREE.Group();
  mistGroup.userData.isMapHidden = true;
  if (!isDesaSapaan) {
    const mistTex = createMistWispTexture();
    disposables.push(mistTex);
    const mistCoords: Array<[number, number, number, number]> = [
      [-9, 0.25, -4, 0.2],
      [9, 0.25, -4, 0.2],
      [0, 0.28, -11, 0.22],
      [-7, 0.22, 10, 0.18],
      [7, 0.22, 10, 0.18],
    ];
    mistCoords.forEach(([mx, my, mz, op], idx) => {
      const mGeo = new THREE.PlaneGeometry(12, 12);
      const mMat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: ringHex,
        transparent: true,
        opacity: op,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mPlane = new THREE.Mesh(mGeo, mMat);
      mPlane.rotation.x = -Math.PI / 2;
      mPlane.position.set(mx, my, mz);
      mPlane.userData.isMapHidden = true;
      mPlane.userData.animKind = 'mist';
      mPlane.userData.baseX = mx;
      mPlane.userData.baseZ = mz;
      mPlane.userData.baseOpacity = op;
      mPlane.userData.phase = idx * 1.3;
      animatables.push(mPlane);
      disposables.push(mGeo, mMat);
      mistGroup.add(mPlane);
    });
  }
  group.add(mistGroup);

  // Minecraft-style Block Selection Wireframe Highlight
  const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(2.08, 2.28, 2.08));
  const edgesMat = new THREE.LineBasicMaterial({ color: 0xfef08a });
  const blockHighlight = new THREE.LineSegments(edgesGeo, edgesMat);
  blockHighlight.visible = false;
  group.add(blockHighlight);
  disposables.push(edgesGeo, edgesMat);

  // Ghost Block Placement Preview (when holding Blok Pelindung)
  const placeEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(2.02, 2.22, 2.02));
  const placeEdgesMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
  const blockPlacePreview = new THREE.LineSegments(placeEdgesGeo, placeEdgesMat);
  blockPlacePreview.visible = false;
  group.add(blockPlacePreview);
  disposables.push(placeEdgesGeo, placeEdgesMat);

  // Ghost Torch Placement Preview
  const torchPreview = createCaveTorchMesh(palette);
  torchPreview.scale.setScalar(0.95);
  torchPreview.visible = false;
  group.add(torchPreview);

  // Random Hidden Cave Weapon Chest (kept cleanly on walkable floor away from stream/barn/prison!)
  const safeChestSpots: Array<[number, number]> = isDesaSapaan
    ? [
        [-14.8, 12.8],
        [-11.2, 10.6],
        [9.4, 12.6],
        [11.6, -1.2],
        [-7.8, -13.5],
      ]
    : [
        [-17, 15],
        [17, 15],
        [-17, -2],
        [17, -2],
        caveStory.prisonCorner === 'nw' ? [17, -17] : [-17, -17],
        [-14, 11],
        [14, 11],
      ];
  const [chestX, chestZ] = safeChestSpots[Math.floor(Math.random() * safeChestSpots.length)];
  let chestY = 0;
  for (const p of platforms) {
    if (Math.abs(chestX - p.x) <= p.halfW && Math.abs(chestZ - p.z) <= p.halfD) {
      chestY = Math.max(chestY, p.topY);
    }
  }
  const chestGroup = new THREE.Group();
  chestGroup.position.set(chestX, chestY, chestZ);
  chestGroup.userData.caveWeaponChest = true;

  const chestBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.95, 1.15),
    palette.getMat(0x92400e, 'matte'),
  );
  chestBase.position.y = 0.475;
  chestBase.castShadow = true;
  const chestBand = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.2, 1.22),
    palette.getMat(0xfbbf24, 'metal'),
  );
  chestBand.position.y = 0.88;
  const chestOrb = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.45, 0.45),
    palette.getMat(0x38bdf8, 'emissive'),
  );
  chestOrb.position.set(0, 2.38, 0);
  chestOrb.rotation.set(0.4, 0.6, 0.3);
  chestOrb.userData.animKind = 'bob';
  chestOrb.userData.baseY = 2.38;
  chestOrb.userData.phase = 0.4;
  animatables.push(chestOrb);

  const chestGun = createWeaponMesh('kerikil', palette, 1.25);
  chestGun.position.set(0, 1.56, 0);
  chestGun.rotation.set(0.18, 0.4, 0.1);
  chestGun.userData.animKind = 'spin';
  animatables.push(chestGun);

  chestGroup.add(chestBase, chestBand, chestOrb, chestGun);
  group.add(chestGroup);
  caveColliders.push({ x: chestX, z: chestZ, halfW: 0.85, halfD: 0.72, minY: chestY, maxY: chestY + 1.4 });

  const weaponChest: CaveWeaponChestRig = {
    x: chestX,
    y: chestY,
    z: chestZ,
    group: chestGroup,
    orb: chestOrb,
    collected: false,
  };

  // Sea Harpoon Shrine beside the sunken Crystal Pool (searchable weapon for killing submerged sea monsters!)
  const seaChestX = -3.45;
  const seaChestY = 0;
  const seaChestZ = 7.2;
  const seaChestGroup = new THREE.Group();
  seaChestGroup.position.set(seaChestX, seaChestY, seaChestZ);
  seaChestGroup.userData.caveSeaWeaponChest = true;

  const seaPedestal = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.9, 1.25),
    palette.getMat(0x0f172a, 'matte'),
  );
  seaPedestal.position.y = 0.45;
  seaPedestal.castShadow = true;
  const seaCyanBand = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.22, 1.32),
    palette.getMat(0x22d3ee, 'emissive'),
  );
  seaCyanBand.position.y = 0.84;
  const seaOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.34, 0),
    palette.getMat(0x67e8f9, 'emissive'),
  );
  seaOrb.position.set(0, 2.38, 0);
  seaOrb.userData.animKind = 'bob';
  seaOrb.userData.baseY = 2.38;
  seaOrb.userData.phase = 1.1;
  animatables.push(seaOrb);

  const seaHarpoon = createWeaponMesh('harpun', palette, 1.28);
  seaHarpoon.position.set(0, 1.56, 0);
  seaHarpoon.rotation.set(0.18, 0.4, 0.1);
  seaHarpoon.userData.animKind = 'spin';
  animatables.push(seaHarpoon);

  seaChestGroup.add(seaPedestal, seaCyanBand, seaOrb, seaHarpoon);
  group.add(seaChestGroup);
  caveColliders.push({
    x: seaChestX,
    z: seaChestZ,
    halfW: 0.85,
    halfD: 0.74,
    minY: seaChestY,
    maxY: seaChestY + 1.5,
  });

  const seaWeaponChest: CaveWeaponChestRig = {
    x: seaChestX,
    y: seaChestY,
    z: seaChestZ,
    group: seaChestGroup,
    orb: seaOrb,
    collected: false,
  };

  // Cave Guardian NPC (ONLY spawned in caves where guardian wasn't already placed outside — omitted in Desa Sapaan!)
  const guardianPos = new THREE.Vector3(4.8, 0, 11.8);
  const guardianMesh = createZoneNpc(caveStory.guardianId, palette);
  guardianMesh.position.copy(guardianPos);
  guardianMesh.rotation.y = -0.65;
  guardianMesh.userData.caveGuardian = true;
  const guardianAuraMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(caveStory.accentColor),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
  });
  const guardianRingGeo = new THREE.RingGeometry(1.1, 1.42, 22);
  const guardianAura = new THREE.Mesh(guardianRingGeo, guardianAuraMat);
  guardianAura.rotation.x = -Math.PI / 2;
  guardianAura.position.y = 0.07;
  guardianMesh.add(guardianAura);
  disposables.push(guardianAuraMat, guardianRingGeo);
  if (hasInsideGuardian) {
    group.add(guardianMesh);
  }

  // Hidden Prison Cell with Captive Character inside!
  const prisonPos = new THREE.Vector3(prisonX, 0, prisonZ);
  const prisonGroup = new THREE.Group();
  prisonGroup.position.copy(prisonPos);
  prisonGroup.userData.hiddenPrison = true;

  const cellPad = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.22, 3.6),
    palette.getMat(0x334155, 'matte'),
  );
  cellPad.position.y = 0.11;
  cellPad.receiveShadow = true;
  prisonGroup.add(cellPad);

  const prisonBars = new THREE.Group();
  const barMat = palette.getMat(0x64748b, 'metal');
  const prisonLockMat = palette.createSurfaceMat({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    metalness: 0.4,
  });
  disposables.push(prisonLockMat);

  if (isDesaSapaan) {
    // Recessed stone cliff prison cell opening West (-X) with vertical iron bars & glowing padlock
    const frameLint = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.4, 3.8), wallMat);
    frameLint.position.set(0, 3.8, 0);
    prisonGroup.add(frameLint);

    [-1.4, -0.7, 0, 0.7, 1.4].forEach((bz) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.0, 0.16), barMat);
      bar.position.set(-1.6, 1.65, bz);
      bar.castShadow = true;
      prisonBars.add(bar);
    });
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 3.4), barMat);
    crossBar.position.set(-1.6, 2.9, 0);
    const padlock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.65, 0.55), prisonLockMat);
    padlock.position.set(-1.72, 1.65, 0);
    prisonBars.add(crossBar, padlock);
  } else {
    const cageH = 3.2;
    const barCoords: Array<[number, number]> = [
      [-1.55, -1.55], [-0.55, -1.55], [0.55, -1.55], [1.55, -1.55],
      [-1.55, 1.55], [-0.55, 1.55], [0.55, 1.55], [1.55, 1.55],
      [-1.55, -0.55], [-1.55, 0.55],
      [1.55, -0.55], [1.55, 0.55],
    ];
    barCoords.forEach(([bx, bz]) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, cageH, 0.16), barMat);
      bar.position.set(bx, cageH * 0.5 + 0.12, bz);
      bar.castShadow = true;
      prisonBars.add(bar);
    });
    const cageTop = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.24, 3.5), barMat);
    cageTop.position.y = cageH + 0.1;
    const padlock = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.72, 0.35), prisonLockMat);
    padlock.position.set(0, cageH * 0.55, 1.62);
    prisonBars.add(cageTop, padlock);
  }
  prisonGroup.add(prisonBars);

  const captiveMesh = createCaptiveMesh(caveStory.captiveKind, caveStory.captiveColor, palette);
  captiveMesh.position.set(0, 0.22, 0);
  captiveMesh.rotation.y = isDesaSapaan
    ? -Math.PI / 2
    : caveStory.prisonCorner === 'nw'
    ? 0.75
    : -0.75;
  prisonGroup.add(captiveMesh);
  group.add(prisonGroup);

  // Golden Prison Key (dropped in center boss arena upon boss defeat)
  const prisonKeyGroup = createPrisonKeyMesh(palette);
  prisonKeyGroup.position.set(0, 0, -9);
  prisonKeyGroup.visible = false;
  prisonKeyGroup.userData.prisonKey = true;
  if (prisonKeyGroup.userData.keyPivot) {
    animatables.push(prisonKeyGroup.userData.keyPivot as THREE.Object3D);
  }
  group.add(prisonKeyGroup);

  // Hidden 3D Red Ribbon ("Pita Merah 3D") revealed inside cave ONLY after captive is rescued
  const ribbonX = isDesaSapaan
    ? -14.6
    : caveStory.prisonCorner === 'nw'
    ? 14.0
    : -14.0;
  const ribbonZ = isDesaSapaan ? -15.6 : -16.2;
  const ribbonPos = new THREE.Vector3(ribbonX, 0, ribbonZ);
  const ribbonGroup = new THREE.Group();
  ribbonGroup.position.copy(ribbonPos);
  ribbonGroup.visible = false;
  ribbonGroup.userData.caveRibbon = true;

  const ribbonTileGeo = new THREE.BoxGeometry(1.45, 0.14, 1.45);
  const ribbonTileMat = palette.getMat(0x334155, 'matte');
  const ribbonTile = new THREE.Mesh(ribbonTileGeo, ribbonTileMat);
  ribbonTile.position.y = 0.07;
  ribbonTile.receiveShadow = true;

  const ribbonRingGeo = new THREE.RingGeometry(1.05, 1.42, 24);
  const ribbonRingMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const ribbonRing = new THREE.Mesh(ribbonRingGeo, ribbonRingMat);
  ribbonRing.rotation.x = -Math.PI / 2;
  ribbonRing.position.y = 0.16;

  const ribbonPivot = new THREE.Group();
  ribbonPivot.position.y = 1.35;
  const ribbonMat = palette.getMat(0xe11d48, 'gloss');
  const ribbonGlowMat = palette.getMat(0xfb7185, 'emissive');
  const goldRibbonBandMat = palette.getMat(0xfbbf24, 'metal');

  const rKnotGeo = new THREE.BoxGeometry(0.28, 0.28, 0.26);
  const rLoopGeo = new THREE.BoxGeometry(0.56, 0.38, 0.2);
  const rTailGeo = new THREE.BoxGeometry(0.2, 0.62, 0.14);
  const rBandGeo = new THREE.BoxGeometry(0.32, 0.16, 0.3);

  const rKnot = new THREE.Mesh(rKnotGeo, ribbonGlowMat);
  const rLoopL = new THREE.Mesh(rLoopGeo, ribbonMat);
  rLoopL.position.set(-0.36, 0.08, 0);
  rLoopL.rotation.z = 0.34;
  const rLoopR = new THREE.Mesh(rLoopGeo, ribbonMat);
  rLoopR.position.set(0.36, 0.08, 0);
  rLoopR.rotation.z = -0.34;
  const rTailL = new THREE.Mesh(rTailGeo, ribbonMat);
  rTailL.position.set(-0.2, -0.36, 0.02);
  rTailL.rotation.z = 0.26;
  const rTailR = new THREE.Mesh(rTailGeo, ribbonMat);
  rTailR.position.set(0.2, -0.36, 0.02);
  rTailR.rotation.z = -0.26;
  const rGoldBand = new THREE.Mesh(rBandGeo, goldRibbonBandMat);

  ribbonPivot.add(rKnot, rLoopL, rLoopR, rTailL, rTailR, rGoldBand);
  ribbonGroup.add(ribbonTile, ribbonRing, ribbonPivot);
  ribbonGroup.traverse((child) => {
    child.userData.caveRibbon = true;
  });
  disposables.push(
    ribbonTileGeo,
    ribbonRingGeo,
    ribbonRingMat,
    rKnotGeo,
    rLoopGeo,
    rTailGeo,
    rBandGeo,
  );
  group.add(ribbonGroup);

  const gardenSetup = createCaveGardenRig(palette, disposables, {
    trees: [
      { x: prisonPos.x, y: 0, z: prisonPos.z, scale: 1.15, blossomHex: 0xf472b6 },
      { x: -13.5, y: 0, z: 4.5, scale: 0.95, blossomHex: 0xfacc15 },
      { x: 13.5, y: 0, z: 4.5, scale: 0.95, blossomHex: 0x38bdf8 },
      { x: -7.5, y: 0, z: -13.5, scale: 1.05, blossomHex: 0xc084fc },
      { x: 7.5, y: 0, z: -13.5, scale: 1.05, blossomHex: 0xfb7185 },
      { x: -15.5, y: 0, z: -7.5, scale: 0.9, blossomHex: 0x34d399 },
      { x: 15.5, y: 0, z: -7.5, scale: 0.9, blossomHex: 0xfacc15 },
    ],
    patches: [
      { x: prisonPos.x, y: 0, z: prisonPos.z, radius: 3.1, flowerCount: 14 },
      { x: 0, y: 0, z: -1.5, radius: 3.6, flowerCount: 16 },
      { x: -8.2, y: 0, z: 9.5, radius: 2.5, flowerCount: 10 },
      { x: 8.2, y: 0, z: 9.5, radius: 2.5, flowerCount: 10 },
      { x: -12.5, y: 0, z: -8.5, radius: 2.4, flowerCount: 10 },
      { x: 12.5, y: 0, z: -8.5, radius: 2.4, flowerCount: 10 },
    ],
    butterflyCenters: [
      { x: prisonPos.x, y: 2.2, z: prisonPos.z },
      { x: 0, y: 2.1, z: -1.5 },
      { x: -7.5, y: 2.3, z: 8.5 },
      { x: 7.5, y: 2.3, z: 8.5 },
      { x: -10.0, y: 2.5, z: -11.0 },
      { x: 10.0, y: 2.5, z: -11.0 },
      { x: 0, y: 2.6, z: 11.5 },
      { x: -4.5, y: 2.2, z: 2.5 },
      { x: 4.5, y: 2.2, z: 2.5 },
      { x: 0, y: 2.8, z: -14.0 },
    ],
  });
  group.add(gardenSetup.gardenGroup);

  return {
    group,
    animatables,
    doors,
    exitPadPos,
    exitClickable: exitGate,
    frontDoor,
    mistGroup,
    gardenGroup: gardenSetup.gardenGroup,
    gardenBlooms: gardenSetup.gardenBlooms,
    butterflies: gardenSetup.butterflies,
    craftingTablePos,
    caveBlocks,
    caveColliders,
    platforms,
    chasms,
    traps,
    blockHighlight,
    blockPlacePreview,
    torchPreview,
    shieldBlockMat,
    shieldBlockGeo: blockGeo,
    crackMaterials,
    crackGeo,
    weaponChest,
    seaWeaponChest,
    hasInsideGuardian,
    guardianPos,
    guardianMesh,
    guardianAuraMat,
    prisonPos,
    prisonGroup,
    prisonBars,
    prisonLockMat,
    captiveMesh,
    prisonKeyGroup,
    ribbonPos,
    ribbonGroup,
    ribbonPivot,
    ribbonRingMat,
    cameraOccluders,
    disposables,
    halfBound: 18.5,
    ceilingY: caveCeilingY,
    spawnPos: new THREE.Vector3(0, 0, 13),
    bossSpawnPos: new THREE.Vector3(0, 0, -9),
    bossGuardCoords: [
      [-12, -8],
      [12, -8],
    ],
    monsterSpawns: {
      quizCoords: [
        [-9, -1],
        [0, -11],
        [9, -1],
      ],
      brawlerCoords: [
        [-7, -9],
        [7, -9],
      ],
      creeperSpots: [
        [-11, 2],
        [11, -3],
      ],
      batSpots: [
        [-6, -5],
        [6, 3],
      ],
      shooterCoords: [
        [-10, -10],
        [10, -10],
      ],
      riverSpots: [
        [0.0, 7.4],
        [-1.1, 7.0],
        [1.1, 7.8],
        [0.0, 8.6],
        [-1.2, 8.2],
        [1.2, 6.6],
      ],
      extraSkySpots: [
        [-13, -1],
        [13, -1],
        [-9, 11],
        [9, 11],
        [-4, -14],
        [4, -14],
      ],
      extraGroundSpots: [
        [-15, 3],
        [15, 3],
        [-13, -12],
        [13, -12],
        [-8, 14],
        [8, 14],
      ],
      waterPoolCenters: [{ x: 0, z: 7.4, radius: 2.35 }],
    },
  };
}

// 11. Grand 3D Istana IELTS / Akademi Ujian Hall (Interior #8)
export function createAcademyHallEnvironment(palette: MaterialPalette): AcademyHallRig {
  const group = new THREE.Group();
  const animatables: THREE.Object3D[] = [];
  const cameraOccluders: THREE.Object3D[] = [];
  const exitPadPos = new THREE.Vector3(0, 0, 16);

  const outerFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    palette.getMat(0x1e1b4b, 'matte'),
  );
  outerFloor.rotation.x = -Math.PI / 2;
  outerFloor.position.y = -0.05;
  group.add(outerFloor);

  // Royal Marble Floor
  const marbleFloor = new THREE.Mesh(
    new THREE.BoxGeometry(44, 0.4, 44),
    palette.getMat(0xf8fafc, 'gloss'),
  );
  marbleFloor.position.y = -0.2;
  marbleFloor.receiveShadow = true;
  group.add(marbleFloor);

  // Royal Purple Carpet Runner
  const carpet = new THREE.Mesh(
    new THREE.BoxGeometry(6.5, 0.08, 34),
    palette.getMat(0x6d28d9, 'matte'),
  );
  carpet.position.set(0, 0.04, 1);
  const goldTrim = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.05, 34.4),
    palette.getMat(0xfbbf24, 'metal'),
  );
  goldTrim.position.set(0, 0.02, 1);
  group.add(goldTrim, carpet);

  // Royal Golden Throne Platform at North (Raja Penguji)
  const dais = new THREE.Mesh(
    new THREE.BoxGeometry(9.5, 0.65, 6.2),
    palette.getMat(0xfbbf24, 'metal'),
  );
  dais.position.set(0, 0.32, -14.5);
  group.add(dais);

  // Perimeter Palace Columns
  const pillarMat = palette.getMat(0xe2e8f0, 'matte');
  const goldMat = palette.getMat(0xfbbf24, 'metal');
  const crystalMat = palette.getMat(0xa855f7, 'emissive');
  const colPositions: Array<[number, number]> = [
    [-19, -18],
    [-19, -6],
    [-19, 6],
    [-19, 18],
    [19, -18],
    [19, -6],
    [19, 6],
    [19, 18],
  ];
  colPositions.forEach(([px, pz], idx) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 8.2, 12), pillarMat);
    col.position.set(px, 4.1, pz);
    col.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 2.4), goldMat);
    cap.position.set(px, 8.3, pz);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), crystalMat);
    orb.position.set(px, 9.4, pz);
    orb.userData.animKind = 'bob';
    orb.userData.baseY = 9.4;
    orb.userData.phase = idx * 0.7;
    animatables.push(orb);
    group.add(col, cap, orb);
    cameraOccluders.push(col, cap);
  });

  // Back Royal Wall
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(44, 6.5, 1.5),
    palette.getMat(0x312e81, 'matte'),
  );
  backWall.position.set(0, 3.25, -21.5);
  group.add(backWall);
  cameraOccluders.push(backWall, dais);

  // Exit Portal back to Hutan Kata
  const exitGate = new THREE.Group();
  exitGate.position.copy(exitPadPos);
  exitGate.userData.academyExit = true;
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 2.8, 0.25, 20),
    palette.getMat(0x06b6d4, 'emissive'),
  );
  pad.position.y = 0.12;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.7, 0.18, 8, 24),
    palette.getMat(0x38bdf8, 'emissive'),
  );
  ring.position.set(0, 2.3, 0);
  ring.userData.animKind = 'spinZ';
  animatables.push(ring);
  exitGate.add(pad, ring);
  group.add(exitGate);

  const colliders: AcademyHallRig['colliders'] = [
    { x: 0, z: -21.5, halfW: 22.0, halfD: 0.9, maxY: 6.8 },
    { x: 0, z: -14.5, halfW: 4.75, halfD: 3.1, maxY: 0.65 },
  ];
  colPositions.forEach(([px, pz]) => {
    colliders.push({ x: px, z: pz, halfW: 1.05, halfD: 1.05, maxY: 8.6 });
  });

  return { group, animatables, exitPadPos, exitClickable: exitGate, cameraOccluders, colliders };
}

// 12. First-Person Hand & Held Item Viewmodel (Minecraft-style bottom-right viewmodel)
export interface FirstPersonViewRig {
  root: THREE.Group;
  handPivot: THREE.Group;
  weaponGroup: THREE.Group;
  weaponMeshes: Record<WeaponId, THREE.Group>;
  weaponTipMat: SurfaceMaterial;
  pickaxeGroup: THREE.Group;
  pickaxeHeadMat: SurfaceMaterial;
  torchGroup: THREE.Group;
  shieldBlockGroup: THREE.Group;
  tntGroup: THREE.Group;
}

export function createFirstPersonViewRig(palette: MaterialPalette): FirstPersonViewRig {
  const root = new THREE.Group();
  const handPivot = new THREE.Group();
  handPivot.position.set(0.42, -0.36, -0.68);
  handPivot.rotation.set(0.28, -0.34, 0.14);
  root.add(handPivot);

  const skin = palette.getMat(0xfed7aa, 'matte');
  const tunic = palette.getMat(0x16a34a, 'matte');

  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.34), tunic);
  sleeve.position.set(0, -0.05, 0.18);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.38), skin);
  arm.position.set(0, 0, -0.08);
  handPivot.add(sleeve, arm);

  // 1) Stylized Roblox-grade 3D Blaster / Weapon Viewmodels
  const weaponTipMat = palette.createSurfaceMat({
    color: 0x4fd8ff,
    emissive: 0x4fd8ff,
    emissiveIntensity: 1.3,
    roughness: 0.2,
  });
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(-0.04, 0.13, -0.26);
  // Rotate PI on Y so +Z barrel from createWeaponMesh points forward (-Z in camera space)
  weaponGroup.rotation.y = Math.PI;
  const weaponMeshes = {} as Record<WeaponId, THREE.Group>;
  WEAPON_ORDER.forEach((wId) => {
    const wMesh = createWeaponMesh(wId, palette, 0.62);
    wMesh.visible = wId === 'ketapel';
    weaponMeshes[wId] = wMesh;
    weaponGroup.add(wMesh);
  });
  handPivot.add(weaponGroup);

  // 2) Voxel Pickaxe viewmodel (color shifts with Pickaxe Tier!)
  const pickaxeGroup = new THREE.Group();
  pickaxeGroup.position.set(-0.06, 0.18, -0.25);
  pickaxeGroup.rotation.set(-0.4, 0.15, 0.2);
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.48, 0.055),
    palette.getMat(0x92400e, 'matte'),
  );
  const pickaxeHeadMat = palette.createSurfaceMat({
    color: 0x94a3b8,
    roughness: 0.45,
    metalness: 0.65,
  });
  const headMain = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.07), pickaxeHeadMat);
  headMain.position.set(0, 0.22, 0);
  const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.065), pickaxeHeadMat);
  tipL.position.set(-0.2, 0.17, 0);
  const tipR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.065), pickaxeHeadMat);
  tipR.position.set(0.2, 0.17, 0);
  pickaxeGroup.add(shaft, headMain, tipL, tipR);
  pickaxeGroup.visible = false;
  handPivot.add(pickaxeGroup);

  // 3) Voxel Torch viewmodel
  const torchGroup = new THREE.Group();
  torchGroup.position.set(-0.04, 0.16, -0.24);
  torchGroup.rotation.set(-0.2, 0, 0.08);
  const stick = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.42, 0.075),
    palette.getMat(0x78350f, 'matte'),
  );
  const flame = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.13, 0.11),
    palette.getMat(0xfacc15, 'emissive'),
  );
  flame.position.set(0, 0.26, 0);
  torchGroup.add(stick, flame);
  torchGroup.visible = false;
  handPivot.add(torchGroup);

  // 4) Held Voxel Shield Block viewmodel (Place Block)
  const shieldBlockGroup = new THREE.Group();
  shieldBlockGroup.position.set(-0.05, 0.14, -0.26);
  shieldBlockGroup.rotation.set(0.12, 0.35, 0);
  const shieldCube = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.24, 0.24),
    palette.getMat(0xd97706, 'matte'),
  );
  const shieldCore = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.08, 0.08),
    palette.getMat(0x38bdf8, 'emissive'),
  );
  shieldBlockGroup.add(shieldCube, shieldCore);
  shieldBlockGroup.visible = false;
  handPivot.add(shieldBlockGroup);

  // 5) Held Voxel TNT Block viewmodel
  const tntGroup = new THREE.Group();
  tntGroup.position.set(-0.05, 0.14, -0.26);
  tntGroup.rotation.set(0.12, 0.35, 0);
  const tntCube = new THREE.Mesh(
    new THREE.BoxGeometry(0.23, 0.23, 0.23),
    palette.getMat(0xdc2626, 'matte'),
  );
  const tntBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.08, 0.24),
    palette.getMat(0xf8fafc, 'matte'),
  );
  tntGroup.add(tntCube, tntBand);
  tntGroup.visible = false;
  handPivot.add(tntGroup);

  return {
    root,
    handPivot,
    weaponGroup,
    weaponMeshes,
    weaponTipMat,
    pickaxeGroup,
    pickaxeHeadMat,
    torchGroup,
    shieldBlockGroup,
    tntGroup,
  };
}

export function setFirstPersonHeldVisual(
  rig: FirstPersonViewRig,
  mode: 'bare' | 'weapon' | 'pickaxe' | 'torch' | 'shield_block' | 'tnt',
  weaponOrColorHex: WeaponId | number = 'ketapel',
  pickaxeTier: 1 | 2 | 3 = 1,
): void {
  rig.weaponGroup.visible = mode === 'weapon';
  rig.pickaxeGroup.visible = mode === 'pickaxe';
  rig.torchGroup.visible = mode === 'torch';
  rig.shieldBlockGroup.visible = mode === 'shield_block';
  rig.tntGroup.visible = mode === 'tnt';
  if (typeof weaponOrColorHex === 'string') {
    WEAPON_ORDER.forEach((id) => {
      const m = rig.weaponMeshes[id];
      if (m) m.visible = id === weaponOrColorHex;
    });
  } else {
    rig.weaponTipMat.color.setHex(weaponOrColorHex);
    rig.weaponTipMat.emissive.setHex(weaponOrColorHex);
  }
  const tierHex = pickaxeTier === 3 ? 0x22d3ee : pickaxeTier === 2 ? 0xe2e8f0 : 0x94a3b8;
  rig.pickaxeHeadMat.color.setHex(tierHex);
}

// 13. Blocky Minecraft-style Voxel Sky Clouds (high altitude well above Title camera & mountain peaks)
export function createVoxelClouds(count = 36, useLiteShader = false): THREE.InstancedMesh {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = useLiteShader
    ? new THREE.MeshLambertMaterial({
        color: 0xffffff,
        emissive: 0xe2e8f0,
        emissiveIntensity: 0.18,
        transparent: true,
        opacity: 0.88,
      })
    : new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.95,
        metalness: 0.0,
        transparent: true,
        opacity: 0.88,
      });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const x = ((i * 73) % 470) - 235;
    const z = ((i * 97) % 470) - 235;
    const y = 86 + (i % 4) * 5.0;
    const sx = 11 + (i % 4) * 5.5;
    const sz = 7 + ((i * 3) % 4) * 3.8;
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, 1.5, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

