import { DivingGearId, OceanMaterials, ZoneId } from '../types/game';

export const IELTS_TEMPORARILY_LOCKED = true;

export const OVERWORLD_ANCHORS = {
  hub: { x: -8.0, y: 6.0, z: -5.0 },
  desaSpawn: { x: -6.0, y: 2.6, z: 126.0, yaw: Math.PI * 0.85 },
  starterWeapon: { x: -12.5, y: 2.6, z: 123.0 },
  swimSuit: { x: -4.5, y: 2.6, z: 140.0 },
  portal: { x: 2.0, y: 14.0, z: -185.0 },
  istanaFloating: { x: 254, y: 38, z: -188 },
  zones: {
    desa_sapaan: { x: -2.0, y: 2.6, z: 112.0 },
    pasar_rasa: { x: -102.0, y: 2.0, z: 52.0 },
    hutan_satwa: { x: 102, y: 3.4, z: 52 },
    gerbang_kota: { x: -119.0, y: 12.0, z: -86.0 },
    menara_waktu: { x: 118.0, y: 10.0, z: -72.0 },
    gua_portal: { x: 9.0, y: 14.0, z: -171.0 },
  } as Record<ZoneId, { x: number; y: number; z: number }>,
  npcs: {
    npc_tetua: { x: 25.0, z: 118.0, rotY: -1.57 },
    npc_koki: { x: -122.5, z: 48.0, rotY: 1.57 },
    npc_rubah: { x: 137.8, z: 42.8, rotY: -1.35 },
    npc_penjaga: { x: -119.0, z: -98.5, rotY: 0.0 },
    npc_penyihir: { x: 114.2, z: -88.5, rotY: 1.57 },
    npc_portal: { x: 19.2, z: -183.5, rotY: 0.34 },
  } as Record<string, { x: number; z: number; rotY: number }>,
  offDutySpots: {
    desa_sapaan: { x: 11.5, z: 109.0, rotY: -0.9 },
    pasar_rasa: { x: -85.5, z: 41.0, rotY: -0.8 },
    hutan_satwa: { x: 83.5, z: 36.5, rotY: 0.75 },
    gerbang_kota: { x: -102.0, z: -95.5, rotY: -0.95 },
    menara_waktu: { x: 117.5, z: -80.5, rotY: 0.35 },
    gua_portal: { x: -1.0, z: -172.0, rotY: 0.78 },
  } as Record<ZoneId, { x: number; z: number; rotY: number }>,
} as const;

export const DESA_SCHOOL_ANCHOR = {
  buildingX: 3.5,
  buildingZ: 151.5,
  teacherX: -1.4,
  teacherZ: 151.5,
  rotY: -Math.PI / 2,
} as const;

export const OVERWORLD_ZONE_DOORS: Record<
  ZoneId,
  { x: number; y: number; z: number; npcId: string; label: string }
> = {
  desa_sapaan: { x: 27.5, y: 3.2, z: 118.0, npcId: 'npc_tetua', label: 'Mulut Gua Hutan Kata' },
  pasar_rasa: { x: -126.5, y: 2.0, z: 48.0, npcId: 'npc_koki', label: 'Gua Dapur Rempah' },
  hutan_satwa: { x: 141.0, y: 3.4, z: 42.5, npcId: 'npc_rubah', label: 'Gua Kepala Harimau' },
  gerbang_kota: { x: -119.0, y: 16.5, z: -101.5, npcId: 'npc_penjaga', label: 'Gerbang Kota' },
  menara_waktu: { x: 112.4, y: 10.0, z: -88.5, npcId: 'npc_penyihir', label: 'Pintu Penjaga Waktu' },
  gua_portal: { x: 21.0, y: 16.6, z: -186.5, npcId: 'npc_portal', label: 'Mulut Gua Portal' },
};

export interface DivingGearDef {
  id: DivingGearId;
  name: string;
  subtitle: string;
  maxOxygenBonus: number;
  drainMultiplier: number;
  speedBonus: number;
  torchPower: number;
  craftCost: Partial<OceanMaterials>;
  diamondCost: number;
  color: string;
}

export const DIVING_GEAR_DEFS: Record<DivingGearId, DivingGearDef> = {
  snorkel: {
    id: 'snorkel',
    name: 'Kacamata & Snorkel Karang',
    subtitle: '+45 O₂ · Penglihatan jernih & hemat napas dangkal',
    maxOxygenBonus: 45,
    drainMultiplier: 0.65,
    speedBonus: 0.08,
    torchPower: 0.4,
    craftCost: { fiber: 3, calcium: 2 },
    diamondCost: 3,
    color: '#38bdf8',
  },
  wetsuit_tank: {
    id: 'wetsuit_tank',
    name: 'Baju Selam & Tabung O₂',
    subtitle: '+140 O₂ · Tahan tekanan Palung Abyssal (-80% boros O₂)',
    maxOxygenBonus: 140,
    drainMultiplier: 0.22,
    speedBonus: 0.14,
    torchPower: 0.8,
    craftCost: { fiber: 4, calcium: 3, pearl: 2 },
    diamondCost: 6,
    color: '#22d3ee',
  },
  fins_torch: {
    id: 'fins_torch',
    name: 'Sirip Cepat & Senter Abyssal',
    subtitle: '+38% Kecepatan Renang & Sinar Senter Terang di Palung',
    maxOxygenBonus: 35,
    drainMultiplier: 0.85,
    speedBonus: 0.38,
    torchPower: 2.8,
    craftCost: { pearl: 2, shell: 2, fiber: 3 },
    diamondCost: 5,
    color: '#facc15',
  },
};
