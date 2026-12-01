import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getCharacterPreset } from '../data/characterPresets';
import { createMaterialPalette, SurfaceMaterial } from '../three/materials';
import {
  applyHeroAppearance,
  computeBlinkScale,
  createHeroAvatar,
  HeroAvatarRig,
  setHeroFacialExpression,
  setHeroWeaponVisual,
} from '../three/rpgModels';
import { CharacterPresetId } from '../types/game';
import { getDevicePerfProfile } from '../utils/devicePerf';

interface HeroPreviewCanvasProps {
  characterId: CharacterPresetId;
  className?: string;
}

interface PedestalTheme {
  baseHex: number;
  capHex: number;
  accentHex: number;
}

const PEDESTAL_THEMES: Record<CharacterPresetId, PedestalTheme> = {
  hoot_emerald: { baseHex: 0x6b7c15, capHex: 0x8ea31f, accentHex: 0x54bfff },
  aria_sky: { baseHex: 0x6b7c15, capHex: 0x8ea31f, accentHex: 0x34d399 },
  karsa_crimson: { baseHex: 0x6b7c15, capHex: 0x8ea31f, accentHex: 0xf59e0b },
  raka_gold: { baseHex: 0x6b7c15, capHex: 0x8ea31f, accentHex: 0xf2be22 },
  luna_violet: { baseHex: 0x6b7c15, capHex: 0x8ea31f, accentHex: 0xe0488e },
  nusa_teal: { baseHex: 0x6b7c15, capHex: 0x8ea31f, accentHex: 0xd62828 },
};

interface PreviewVfxState {
  slash1Opacity: number;
  slash1RotZ: number;
  slash1Scale: number;
  slash2Opacity: number;
  slash2RotZ: number;
  slash2Scale: number;
  spinHaloOpacity: number;
  spinHaloRotY: number;
  slamRingOpacity: number;
  slamRingScale: number;
  emitSlamSparks: boolean;
}

const SMOOTH_ZERO_VFX: PreviewVfxState = {
  slash1Opacity: 0,
  slash1RotZ: 0,
  slash1Scale: 1,
  slash2Opacity: 0,
  slash2RotZ: 0,
  slash2Scale: 1,
  spinHaloOpacity: 0,
  spinHaloRotY: 0,
  slamRingOpacity: 0,
  slamRingScale: 0.5,
  emitSlamSparks: false,
};

function smooth01(x: number): number {
  const c = THREE.MathUtils.clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
}

function applyCharacterShowcasePose(
  rig: HeroAvatarRig,
  charId: CharacterPresetId,
  sTime: number,
  totalTime: number,
  dt: number,
  vfxOut: PreviewVfxState,
): void {
  Object.assign(vfxOut, SMOOTH_ZERO_VFX);

  const intro = sTime < 1.75 ? Math.sin((sTime / 1.75) * Math.PI) : 0;
  const loopT = Math.max(0, sTime - 1.75);
  const cyclePos = (loopT % 4.6) / 4.6;
  const flourish =
    cyclePos >= 0.15 && cyclePos <= 0.62
      ? Math.sin(((cyclePos - 0.15) / 0.47) * Math.PI)
      : 0;
  const act = Math.max(intro, flourish * 0.88);

  // Subtle entrance accent ring burst on pedestal
  const ringMat = rig.dashRing.material as THREE.MeshBasicMaterial;
  if (sTime < 0.72) {
    const p = sTime / 0.72;
    ringMat.color.setHex(PEDESTAL_THEMES[charId].accentHex);
    ringMat.opacity = (1 - p) * 0.62;
    const ringScale = 0.72 + p * 0.65;
    rig.dashRing.scale.set(ringScale, ringScale, 1);
  } else {
    ringMat.opacity = 0;
  }

  let targetBodyY = 0;
  let targetBodyRotY = 0;
  let targetBodyRotZ = 0;
  let squashOffset = 0;
  let targetUpperX = 0;
  let targetUpperY = 0;
  let targetUpperZ = 0;
  let targetHeadX = 0;
  let targetHeadY = 0;
  let targetHeadZ = 0;
  let targetLeftArmX = 0;
  let targetLeftArmY = 0;
  let targetLeftArmZ = 0.04;
  let targetRightArmX = 0;
  let targetRightArmY = 0;
  let targetRightArmZ = -0.04;
  let targetLeftLegX = 0;
  let targetLeftLegZ = 0.04;
  let targetRightLegX = 0;
  let targetRightLegZ = -0.04;
  let exprMode: 'neutral' | 'tense' | 'fierce' = 'neutral';
  let spinWrapNeeded = false;

  if (rig.nusaShowcaseSabre && charId !== 'nusa_teal') {
    rig.nusaShowcaseSabre.visible = false;
  }

  if (charId === 'hoot_emerald') {
    // Hoot Action Combat Showcase Reel (6.8s):
    // Jump-Down Drop -> Combat Guard/Taunt -> Diagonal Cleave -> Backhand Cut -> Capoeira Crescent Kick -> 360° Spin Slam -> Victory Pose
    const COMBO_DUR = 6.8;
    const t = sTime % COMBO_DUR;

    if (t < 0.65) {
      // Phase 1: Jump-Down Combat Entry & Athletic Landing Crouch
      if (t < 0.26) {
        const p = smooth01(t / 0.26);
        targetBodyY = THREE.MathUtils.lerp(0.52, -0.08, p);
        targetUpperX = THREE.MathUtils.lerp(-0.08, 0.28, p);
        targetLeftArmX = THREE.MathUtils.lerp(-1.45, -0.92, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.65, 0.44, p);
        targetRightArmX = THREE.MathUtils.lerp(-1.35, 0.32, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.55, -0.44, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.48, -0.26, p);
        targetRightLegX = THREE.MathUtils.lerp(0.35, 0.22, p);
        targetLeftLegZ = 0.14;
        targetRightLegZ = -0.14;
      } else {
        const p = smooth01((t - 0.26) / 0.39);
        squashOffset = -Math.sin(p * Math.PI) * 0.14;
        targetBodyY = THREE.MathUtils.lerp(-0.14, 0, p);
        targetUpperX = THREE.MathUtils.lerp(0.3, 0.08, p);
        targetLeftArmX = THREE.MathUtils.lerp(-0.92, -0.78, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.44, 0.24, p);
        targetRightArmX = THREE.MathUtils.lerp(0.32, -0.88, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.44, -0.24, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.26, -0.18, p);
        targetRightLegX = THREE.MathUtils.lerp(0.22, 0.18, p);
        targetLeftLegZ = 0.12;
        targetRightLegZ = -0.12;
        if (t < 0.5) {
          const rp = (t - 0.26) / 0.24;
          vfxOut.slamRingOpacity = (1 - rp) * 0.55;
          vfxOut.slamRingScale = 0.45 + rp * 0.85;
        }
      }
      exprMode = 'tense';
    } else if (t < 1.2) {
      // Phase 2: Martial Guard & "Bring It On" Beckon Taunt
      const p = smooth01((t - 0.65) / 0.55);
      const beckon = Math.sin(t * 24) * 0.16;
      targetBodyRotY = -0.24;
      targetBodyY = Math.abs(Math.sin(t * 10)) * 0.02;
      targetUpperY = 0.16;
      targetUpperX = 0.06;
      targetHeadY = 0.12;
      targetLeftArmX = -1.32 + beckon * Math.sin(p * Math.PI);
      targetLeftArmY = 0.24;
      targetLeftArmZ = 0.16;
      targetRightArmX = -0.92;
      targetRightArmY = -0.16;
      targetRightArmZ = -0.26;
      targetLeftLegX = -0.2;
      targetRightLegX = 0.22;
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      exprMode = 'fierce';
    } else if (t < 1.85) {
      // Phase 3: Slash #1 — Heavy Diagonal Power Cleave
      if (t < 1.38) {
        const p = smooth01((t - 1.2) / 0.18);
        targetBodyRotY = THREE.MathUtils.lerp(-0.24, -0.35, p);
        targetUpperY = THREE.MathUtils.lerp(0.16, -0.64, p);
        targetUpperX = THREE.MathUtils.lerp(0.06, -0.12, p);
        targetHeadY = 0.34 * p;
        targetRightArmX = THREE.MathUtils.lerp(-0.92, -2.28, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.26, -0.52, p);
        targetLeftArmX = THREE.MathUtils.lerp(-1.32, -0.68, p);
        targetLeftArmZ = 0.38;
        targetLeftLegX = -0.14;
        targetRightLegX = 0.18;
      } else {
        const p = smooth01((t - 1.38) / 0.47);
        const snap = Math.min(1, p * 2.2);
        targetBodyRotY = THREE.MathUtils.lerp(-0.35, 0.24, snap);
        targetBodyY = -0.06 * Math.sin(snap * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(-0.64, 0.66, snap);
        targetUpperX = THREE.MathUtils.lerp(-0.12, 0.26, snap);
        targetHeadY = -0.28 * snap;
        targetRightArmX = THREE.MathUtils.lerp(-2.28, -0.18, snap);
        targetRightArmY = 0.36 * snap;
        targetRightArmZ = THREE.MathUtils.lerp(-0.52, 0.58, snap);
        targetLeftArmX = THREE.MathUtils.lerp(-0.68, 0.44, snap);
        targetLeftArmZ = 0.44;
        targetLeftLegX = -0.44 * snap;
        targetRightLegX = 0.44 * snap;
        if (t >= 1.39 && t < 1.67) {
          const sp = (t - 1.39) / 0.28;
          vfxOut.slash1Opacity = Math.sin(sp * Math.PI) * 0.92;
          vfxOut.slash1RotZ = THREE.MathUtils.lerp(-0.65, 0.85, sp);
          vfxOut.slash1Scale = 0.88 + sp * 0.26;
        }
      }
      targetLeftLegZ = 0.11;
      targetRightLegZ = -0.11;
      exprMode = 'fierce';
    } else if (t < 2.5) {
      // Phase 4: Slash #2 — Lightning Rising Backhand Cross-Cut
      const p = smooth01((t - 1.85) / 0.65);
      const snap = Math.min(1, p * 2.1);
      targetBodyRotY = THREE.MathUtils.lerp(0.24, -0.28, snap);
      targetBodyY = Math.sin(snap * Math.PI) * 0.08;
      targetUpperY = THREE.MathUtils.lerp(0.66, -0.72, snap);
      targetUpperX = THREE.MathUtils.lerp(0.26, -0.08, snap);
      targetHeadY = 0.32 * snap;
      targetRightArmX = THREE.MathUtils.lerp(-0.18, -1.62, snap);
      targetRightArmY = THREE.MathUtils.lerp(0.36, -0.48, snap);
      targetRightArmZ = THREE.MathUtils.lerp(0.58, -0.74, snap);
      targetLeftArmX = THREE.MathUtils.lerp(0.44, 0.56, snap);
      targetLeftArmZ = 0.52;
      targetLeftLegX = THREE.MathUtils.lerp(-0.44, 0.36, snap);
      targetRightLegX = THREE.MathUtils.lerp(0.44, -0.4, snap);
      targetLeftLegZ = 0.11;
      targetRightLegZ = -0.11;
      if (t >= 1.9 && t < 2.2) {
        const sp = (t - 1.9) / 0.3;
        vfxOut.slash2Opacity = Math.sin(sp * Math.PI) * 0.92;
        vfxOut.slash2RotZ = THREE.MathUtils.lerp(0.75, -0.82, sp);
        vfxOut.slash2Scale = 0.88 + sp * 0.28;
      }
      exprMode = 'fierce';
    } else if (t < 3.3) {
      // Phase 5: Capoeira Agile Side-Dodge & High Crescent Kick
      const p = smooth01((t - 2.5) / 0.8);
      const kickEnv = Math.sin(p * Math.PI);
      targetBodyRotY = THREE.MathUtils.lerp(-0.28, -0.62, kickEnv);
      targetBodyRotZ = -0.16 * kickEnv;
      targetBodyY = 0.08 * kickEnv;
      targetUpperZ = -0.2 * kickEnv;
      targetUpperX = 0.18 * kickEnv;
      targetHeadY = 0.38 * kickEnv;
      targetHeadZ = 0.16 * kickEnv;
      targetLeftLegX = THREE.MathUtils.lerp(0.18, -1.32, kickEnv);
      targetLeftLegZ = 0.44 * kickEnv + 0.08;
      targetRightLegX = 0.2 * kickEnv;
      targetRightLegZ = -0.1;
      targetRightArmX = THREE.MathUtils.lerp(-0.75, 0.38, kickEnv);
      targetRightArmZ = -0.68 * kickEnv - 0.24;
      targetLeftArmX = THREE.MathUtils.lerp(-0.6, -1.36, kickEnv);
      targetLeftArmZ = THREE.MathUtils.lerp(0.28, -0.26, kickEnv);
      exprMode = 'fierce';
    } else if (t < 4.35) {
      // Phase 6: Aerial 360° Hurricane Spin Cleave & Ground Slam Shockwave
      if (t < 3.9) {
        const p = (t - 3.3) / 0.6;
        const arc = Math.sin(p * Math.PI);
        targetBodyY = arc * 0.44;
        targetBodyRotY = p * Math.PI * 2;
        targetUpperX = 0.14;
        targetUpperY = 0.35 * arc;
        targetRightArmX = -1.48;
        targetRightArmZ = -0.96;
        targetLeftArmX = -1.12;
        targetLeftArmZ = 0.72;
        targetLeftLegX = -0.34 * arc;
        targetRightLegX = 0.4 * arc;
        targetLeftLegZ = 0.14;
        targetRightLegZ = -0.14;
        vfxOut.spinHaloOpacity = arc * 0.85;
        vfxOut.spinHaloRotY = -p * Math.PI * 4;
      } else {
        spinWrapNeeded = true;
        const p = smooth01((t - 3.9) / 0.45);
        const impact = Math.sin(p * Math.PI);
        squashOffset = -impact * 0.18;
        targetBodyY = -0.13 * impact;
        targetBodyRotY = 0.12;
        targetUpperX = 0.4 * (1 - p * 0.45);
        targetUpperY = 0.25 * (1 - p);
        targetRightArmX = THREE.MathUtils.lerp(-0.42, -0.68, p);
        targetRightArmZ = THREE.MathUtils.lerp(0.16, -0.2, p);
        targetLeftArmX = THREE.MathUtils.lerp(0.25, -0.5, p);
        targetLeftArmZ = 0.46;
        targetLeftLegX = -0.28 * (1 - p * 0.5);
        targetRightLegX = 0.28 * (1 - p * 0.5);
        targetLeftLegZ = 0.14;
        targetRightLegZ = -0.14;
        const sp = (t - 3.9) / 0.45;
        vfxOut.slamRingOpacity = (1 - sp) * 0.92;
        vfxOut.slamRingScale = 0.4 + sp * 1.45;
        if (t < 3.98) {
          vfxOut.emitSlamSparks = true;
        }
      }
      exprMode = 'fierce';
    } else if (t < 5.55) {
      // Phase 7: Heroic Victory Shoulder-Sword Rest & Confident Grin
      spinWrapNeeded = true;
      targetBodyY = Math.sin(totalTime * 2.6) * 0.015;
      targetBodyRotY = 0.16;
      targetUpperX = -0.04;
      targetUpperY = -0.14;
      targetHeadX = -0.04;
      targetHeadY = 0.16;
      targetHeadZ = 0.05;
      targetRightArmX = -2.26;
      targetRightArmY = 0.16;
      targetRightArmZ = -0.34;
      targetLeftArmX = 0.18;
      targetLeftArmZ = 0.5;
      targetLeftLegX = -0.06;
      targetRightLegX = 0.08;
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      exprMode = 'neutral';
    } else {
      // Phase 8: Athletic Combat Ready Bounce
      spinWrapNeeded = true;
      targetBodyY = Math.abs(Math.sin(totalTime * 4.8)) * 0.028;
      targetBodyRotY = Math.sin(totalTime * 1.4) * 0.08;
      targetUpperX = 0.04;
      targetUpperY = -0.08 + Math.sin(totalTime * 2.2) * 0.06;
      targetHeadX = -0.02;
      targetHeadY = 0.08 + Math.sin(totalTime * 1.6) * 0.1;
      targetLeftArmX = -0.68 + Math.sin(totalTime * 4.8) * 0.06;
      targetLeftArmY = 0.14;
      targetLeftArmZ = 0.28;
      targetRightArmX = -0.52 + Math.cos(totalTime * 4.8) * 0.06;
      targetRightArmY = -0.14;
      targetRightArmZ = -0.34;
      targetLeftLegX = -0.1;
      targetRightLegX = 0.1;
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      exprMode = 'tense';
    }
  } else if (charId === 'aria_sky') {
    // Aria Agile Ranger Shortsword Showcase Reel (6.8s):
    // Sky-Step Drop -> Draw Steel Shortsword -> Emerald Diagonal Slash -> Golden Backhand Cut -> Crescent Kick -> 360° Blade Nova Slam -> Signature Smile
    const COMBO_DUR = 6.8;
    const t = sTime % COMBO_DUR;
    if (rig.ariaShowcaseSword) {
      rig.ariaShowcaseSword.visible = t >= 0.65 && t < 4.7;
    }

    if (t < 0.65) {
      // Phase 1: Graceful Sky-Step Landing
      if (t < 0.28) {
        const p = smooth01(t / 0.28);
        targetBodyY = THREE.MathUtils.lerp(0.48, -0.06, p);
        targetUpperX = THREE.MathUtils.lerp(-0.08, 0.22, p);
        targetLeftArmX = THREE.MathUtils.lerp(-1.25, -0.68, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.68, 0.34, p);
        targetRightArmX = THREE.MathUtils.lerp(-1.25, -0.68, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.68, -0.34, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.38, -0.2, p);
        targetRightLegX = THREE.MathUtils.lerp(0.3, 0.2, p);
      } else {
        const p = smooth01((t - 0.28) / 0.37);
        squashOffset = -Math.sin(p * Math.PI) * 0.12;
        targetBodyY = THREE.MathUtils.lerp(-0.1, 0, p);
        targetUpperX = THREE.MathUtils.lerp(0.22, 0.04, p);
        targetLeftArmX = THREE.MathUtils.lerp(-0.68, -0.52, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.34, 0.18, p);
        targetRightArmX = THREE.MathUtils.lerp(-0.68, -0.52, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.34, -0.18, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.2, -0.1, p);
        targetRightLegX = THREE.MathUtils.lerp(0.2, 0.1, p);
        if (t < 0.54) {
          const rp = (t - 0.28) / 0.26;
          vfxOut.slamRingOpacity = (1 - rp) * 0.52;
          vfxOut.slamRingScale = 0.42 + rp * 0.85;
        }
      }
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      exprMode = 'tense';
    } else if (t < 1.3) {
      // Phase 2: Draw Steel Shortsword & Ranger Guard Stance
      const p = smooth01((t - 0.65) / 0.65);
      targetBodyRotY = -0.26 * p;
      targetBodyY = Math.sin(t * 9) * 0.015;
      targetUpperY = -0.36 * p;
      targetUpperX = 0.04;
      targetHeadY = 0.26 * p;
      targetLeftArmX = THREE.MathUtils.lerp(-0.52, -0.92, p);
      targetLeftArmY = 0.22 * p;
      targetLeftArmZ = THREE.MathUtils.lerp(0.18, 0.32, p);
      targetRightArmX = THREE.MathUtils.lerp(-0.52, -2.02, p);
      targetRightArmY = -0.16 * p;
      targetRightArmZ = THREE.MathUtils.lerp(-0.18, -0.38, p);
      targetLeftLegX = -0.16;
      targetRightLegX = 0.18;
      targetLeftLegZ = 0.09;
      targetRightLegZ = -0.09;
      exprMode = 'tense';
    } else if (t < 2.05) {
      // Phase 3: Shortsword Strike #1 — Swift Emerald Diagonal Slash
      const p = smooth01((t - 1.3) / 0.75);
      const snap = Math.min(1, p * 2.25);
      targetBodyRotY = THREE.MathUtils.lerp(-0.26, 0.24, snap);
      targetBodyY = -0.05 * Math.sin(snap * Math.PI);
      targetUpperY = THREE.MathUtils.lerp(-0.36, 0.6, snap);
      targetUpperX = 0.22 * snap;
      targetHeadY = -0.26 * snap;
      targetLeftArmX = THREE.MathUtils.lerp(-0.92, 0.32, snap);
      targetLeftArmZ = 0.38;
      targetRightArmX = THREE.MathUtils.lerp(-2.02, -0.22, snap);
      targetRightArmY = THREE.MathUtils.lerp(-0.16, 0.32, snap);
      targetRightArmZ = THREE.MathUtils.lerp(-0.38, 0.52, snap);
      targetLeftLegX = -0.36 * snap;
      targetRightLegX = 0.36 * snap;
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      if (t >= 1.35 && t < 1.7) {
        const sp = (t - 1.35) / 0.35;
        vfxOut.slash1Opacity = Math.sin(sp * Math.PI) * 0.92;
        vfxOut.slash1RotZ = THREE.MathUtils.lerp(-0.55, 0.82, sp);
        vfxOut.slash1Scale = 0.88 + sp * 0.28;
      }
      exprMode = 'fierce';
    } else if (t < 2.8) {
      // Phase 4: Shortsword Strike #2 — Lightning Backhand Cross-Cut
      const p = smooth01((t - 2.05) / 0.75);
      const snap = Math.min(1, p * 2.15);
      targetBodyRotY = THREE.MathUtils.lerp(0.24, -0.32, snap);
      targetBodyY = Math.sin(snap * Math.PI) * 0.08;
      targetUpperY = THREE.MathUtils.lerp(0.6, -0.66, snap);
      targetUpperX = THREE.MathUtils.lerp(0.22, -0.06, snap);
      targetHeadY = 0.3 * snap;
      targetLeftArmX = THREE.MathUtils.lerp(0.32, -1.04, snap);
      targetLeftArmY = 0.22;
      targetLeftArmZ = 0.34;
      targetRightArmX = THREE.MathUtils.lerp(-0.22, -1.54, snap);
      targetRightArmY = THREE.MathUtils.lerp(0.32, -0.44, snap);
      targetRightArmZ = THREE.MathUtils.lerp(0.52, -0.7, snap);
      targetLeftLegX = THREE.MathUtils.lerp(-0.36, 0.32, snap);
      targetRightLegX = THREE.MathUtils.lerp(0.36, -0.34, snap);
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      if (t >= 2.12 && t < 2.46) {
        const sp = (t - 2.12) / 0.34;
        vfxOut.slash2Opacity = Math.sin(sp * Math.PI) * 0.92;
        vfxOut.slash2RotZ = THREE.MathUtils.lerp(0.72, -0.8, sp);
        vfxOut.slash2Scale = 0.9 + sp * 0.28;
      }
      exprMode = 'fierce';
    } else if (t < 3.6) {
      // Phase 5: Agile Side-Step & Martial High Crescent Kick
      const p = smooth01((t - 2.8) / 0.8);
      const kickEnv = Math.sin(p * Math.PI);
      targetBodyRotY = THREE.MathUtils.lerp(-0.32, 0.58, kickEnv);
      targetBodyRotZ = 0.14 * kickEnv;
      targetBodyY = 0.08 * kickEnv;
      targetUpperZ = 0.18 * kickEnv;
      targetUpperX = 0.14 * kickEnv;
      targetHeadY = -0.32 * kickEnv;
      targetHeadZ = -0.12 * kickEnv;
      targetRightLegX = THREE.MathUtils.lerp(0.18, -1.28, kickEnv);
      targetRightLegZ = -0.42 * kickEnv - 0.08;
      targetLeftLegX = 0.18 * kickEnv;
      targetLeftLegZ = 0.1;
      targetLeftArmX = THREE.MathUtils.lerp(-0.96, -1.32, kickEnv);
      targetLeftArmZ = 0.42 * kickEnv;
      targetRightArmX = THREE.MathUtils.lerp(-0.34, 0.42, kickEnv);
      targetRightArmZ = -0.58 * kickEnv - 0.18;
      exprMode = 'fierce';
    } else if (t < 4.7) {
      // Phase 6: 360° Grand Translator Ascension & Rune Nova Slam
      if (t < 4.22) {
        const p = (t - 3.6) / 0.62;
        const arc = Math.sin(p * Math.PI);
        targetBodyY = arc * 0.46;
        targetBodyRotY = p * Math.PI * 2;
        targetUpperX = -0.06;
        targetLeftArmX = -1.72;
        targetLeftArmZ = 0.64;
        targetRightArmX = -1.72;
        targetRightArmZ = -0.64;
        targetLeftLegX = -0.26 * arc;
        targetRightLegX = 0.3 * arc;
        targetLeftLegZ = 0.12;
        targetRightLegZ = -0.12;
        vfxOut.spinHaloOpacity = arc * 0.88;
        vfxOut.spinHaloRotY = -p * Math.PI * 4;
      } else {
        spinWrapNeeded = true;
        const p = smooth01((t - 4.22) / 0.48);
        const impact = Math.sin(p * Math.PI);
        squashOffset = -impact * 0.16;
        targetBodyY = -0.11 * impact;
        targetBodyRotY = -0.1;
        targetUpperX = 0.28 * (1 - p * 0.5);
        targetLeftArmX = THREE.MathUtils.lerp(-0.9, -0.5, p);
        targetLeftArmZ = 0.48 * (1 - p * 0.4);
        targetRightArmX = THREE.MathUtils.lerp(-0.9, -0.5, p);
        targetRightArmZ = -0.48 * (1 - p * 0.4);
        targetLeftLegX = -0.22 * (1 - p * 0.5);
        targetRightLegX = 0.22 * (1 - p * 0.5);
        targetLeftLegZ = 0.12;
        targetRightLegZ = -0.12;
        const sp = (t - 4.22) / 0.48;
        vfxOut.slamRingOpacity = (1 - sp) * 0.92;
        vfxOut.slamRingScale = 0.4 + sp * 1.48;
        if (t < 4.3) {
          vfxOut.emitSlamSparks = true;
        }
      }
      exprMode = 'fierce';
    } else if (t < 5.9) {
      // Phase 7: Charming Signature Heroine Pose (100% matching reference silhouette)
      spinWrapNeeded = true;
      targetBodyY = Math.sin(totalTime * 2.4) * 0.014;
      targetBodyRotY = -0.12;
      targetUpperX = -0.02;
      targetUpperY = 0.08;
      targetHeadX = -0.02;
      targetHeadY = -0.08;
      targetHeadZ = 0.03;
      targetLeftArmX = -0.16 + Math.sin(totalTime * 2.4) * 0.04;
      targetLeftArmZ = 0.14;
      targetRightArmX = -0.16 + Math.cos(totalTime * 2.4) * 0.04;
      targetRightArmZ = -0.14;
      targetLeftLegX = -0.04;
      targetRightLegX = 0.04;
      targetLeftLegZ = 0.06;
      targetRightLegZ = -0.06;
      exprMode = 'neutral';
    } else {
      // Phase 8: Nimble Ranger Ready Bounce
      spinWrapNeeded = true;
      targetBodyY = Math.abs(Math.sin(totalTime * 4.4)) * 0.024;
      targetBodyRotY = Math.sin(totalTime * 1.3) * 0.08;
      targetUpperX = 0.03;
      targetUpperY = Math.sin(totalTime * 2.0) * 0.06;
      targetHeadY = -Math.sin(totalTime * 1.5) * 0.08;
      targetLeftArmX = -0.42 + Math.sin(totalTime * 4.4) * 0.06;
      targetLeftArmZ = 0.22;
      targetRightArmX = -0.42 + Math.cos(totalTime * 4.4) * 0.06;
      targetRightArmZ = -0.22;
      targetLeftLegX = -0.08;
      targetRightLegX = 0.08;
      targetLeftLegZ = 0.08;
      targetRightLegZ = -0.08;
      exprMode = 'tense';
    }
  } else if (charId === 'karsa_crimson') {
    // Karsa Vanguard Brawler & Steel Battle Axe Showcase Reel (6.8s):
    // Meteor Stomp Drop -> Gauntlet Clash Taunt -> Overhead Battle Axe Cleave -> Shield-Breaker Sweep -> Shoulder Ram & High Knee -> 360° Tornado Slam -> Signature Reference Pose
    const COMBO_DUR = 6.8;
    const t = sTime % COMBO_DUR;
    if (rig.karsaShowcaseAxe) {
      rig.karsaShowcaseAxe.visible = t >= 1.22 && t < 4.55;
    }

    if (t < 0.65) {
      // Phase 1: Heavy Meteor Stomp Landing
      if (t < 0.27) {
        const p = smooth01(t / 0.27);
        targetBodyY = THREE.MathUtils.lerp(0.54, -0.09, p);
        targetUpperX = THREE.MathUtils.lerp(-0.1, 0.28, p);
        targetLeftArmX = THREE.MathUtils.lerp(-1.38, -0.82, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.68, 0.46, p);
        targetRightArmX = THREE.MathUtils.lerp(-1.38, -0.82, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.68, -0.46, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.42, -0.24, p);
        targetRightLegX = THREE.MathUtils.lerp(0.34, 0.22, p);
      } else {
        const p = smooth01((t - 0.27) / 0.38);
        squashOffset = -Math.sin(p * Math.PI) * 0.17;
        targetBodyY = THREE.MathUtils.lerp(-0.14, 0, p);
        targetUpperX = THREE.MathUtils.lerp(0.3, 0.08, p);
        targetLeftArmX = THREE.MathUtils.lerp(-0.82, -0.96, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.46, 0.24, p);
        targetRightArmX = THREE.MathUtils.lerp(-0.82, -0.96, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.46, -0.24, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.24, -0.18, p);
        targetRightLegX = THREE.MathUtils.lerp(0.22, 0.18, p);
        if (t < 0.52) {
          const rp = (t - 0.27) / 0.25;
          vfxOut.slamRingOpacity = (1 - rp) * 0.62;
          vfxOut.slamRingScale = 0.45 + rp * 0.92;
        }
      }
      targetLeftLegZ = 0.14;
      targetRightLegZ = -0.14;
      exprMode = 'tense';
    } else if (t < 1.22) {
      // Phase 2: Armored Gauntlet Clash & Brawler Taunt
      const p = smooth01((t - 0.65) / 0.57);
      const clash = Math.sin(p * Math.PI * 3) * 0.18;
      targetBodyRotY = -0.18 * p;
      targetBodyY = Math.abs(Math.sin(t * 11)) * 0.024;
      targetUpperX = 0.08;
      targetUpperY = 0.14;
      targetHeadY = 0.1;
      targetLeftArmX = -1.18;
      targetLeftArmY = 0.28 + clash * 0.4;
      targetLeftArmZ = -0.18 + Math.abs(clash) * 0.25;
      targetRightArmX = -1.18;
      targetRightArmY = -0.28 - clash * 0.4;
      targetRightArmZ = 0.18 - Math.abs(clash) * 0.25;
      targetLeftLegX = -0.2;
      targetRightLegX = 0.2;
      targetLeftLegZ = 0.13;
      targetRightLegZ = -0.13;
      exprMode = 'fierce';
    } else if (t < 1.95) {
      // Phase 3: Summon Mining Pickaxe & Heavy Overhead Cleave
      if (t < 1.44) {
        const p = smooth01((t - 1.22) / 0.22);
        targetBodyRotY = THREE.MathUtils.lerp(-0.18, -0.32, p);
        targetUpperY = THREE.MathUtils.lerp(0.14, -0.58, p);
        targetUpperX = THREE.MathUtils.lerp(0.08, -0.16, p);
        targetHeadY = 0.3 * p;
        targetRightArmX = THREE.MathUtils.lerp(-1.18, -2.42, p);
        targetRightArmZ = THREE.MathUtils.lerp(0.18, -0.44, p);
        targetLeftArmX = THREE.MathUtils.lerp(-1.18, -0.78, p);
        targetLeftArmZ = 0.36;
        targetLeftLegX = -0.14;
        targetRightLegX = 0.2;
      } else {
        const p = smooth01((t - 1.44) / 0.51);
        const snap = Math.min(1, p * 2.25);
        targetBodyRotY = THREE.MathUtils.lerp(-0.32, 0.26, snap);
        targetBodyY = -0.07 * Math.sin(snap * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(-0.58, 0.64, snap);
        targetUpperX = THREE.MathUtils.lerp(-0.16, 0.28, snap);
        targetHeadY = -0.26 * snap;
        targetRightArmX = THREE.MathUtils.lerp(-2.42, -0.16, snap);
        targetRightArmY = 0.32 * snap;
        targetRightArmZ = THREE.MathUtils.lerp(-0.44, 0.54, snap);
        targetLeftArmX = THREE.MathUtils.lerp(-0.78, 0.38, snap);
        targetLeftArmZ = 0.44;
        targetLeftLegX = -0.42 * snap;
        targetRightLegX = 0.42 * snap;
        if (t >= 1.46 && t < 1.78) {
          const sp = (t - 1.46) / 0.32;
          vfxOut.slash1Opacity = Math.sin(sp * Math.PI) * 0.94;
          vfxOut.slash1RotZ = THREE.MathUtils.lerp(-0.58, 0.86, sp);
          vfxOut.slash1Scale = 0.9 + sp * 0.3;
        }
      }
      targetLeftLegZ = 0.13;
      targetRightLegZ = -0.13;
      exprMode = 'fierce';
    } else if (t < 2.65) {
      // Phase 4: Cross-Body Shield-Breaker Pickaxe Sweep
      const p = smooth01((t - 1.95) / 0.7);
      const snap = Math.min(1, p * 2.15);
      targetBodyRotY = THREE.MathUtils.lerp(0.26, -0.34, snap);
      targetBodyY = Math.sin(snap * Math.PI) * 0.08;
      targetUpperY = THREE.MathUtils.lerp(0.64, -0.7, snap);
      targetUpperX = THREE.MathUtils.lerp(0.28, -0.06, snap);
      targetHeadY = 0.32 * snap;
      targetRightArmX = THREE.MathUtils.lerp(-0.16, -1.56, snap);
      targetRightArmY = THREE.MathUtils.lerp(0.32, -0.46, snap);
      targetRightArmZ = THREE.MathUtils.lerp(0.54, -0.74, snap);
      targetLeftArmX = THREE.MathUtils.lerp(0.38, 0.48, snap);
      targetLeftArmZ = 0.52;
      targetLeftLegX = THREE.MathUtils.lerp(-0.42, 0.34, snap);
      targetRightLegX = THREE.MathUtils.lerp(0.42, -0.38, snap);
      targetLeftLegZ = 0.13;
      targetRightLegZ = -0.13;
      if (t >= 2.02 && t < 2.36) {
        const sp = (t - 2.02) / 0.34;
        vfxOut.slash2Opacity = Math.sin(sp * Math.PI) * 0.92;
        vfxOut.slash2RotZ = THREE.MathUtils.lerp(0.76, -0.82, sp);
        vfxOut.slash2Scale = 0.92 + sp * 0.28;
      }
      exprMode = 'fierce';
    } else if (t < 3.45) {
      // Phase 5: Armored Shoulder Ram & Rising Knee Guard Strike
      const p = smooth01((t - 2.65) / 0.8);
      const strikeEnv = Math.sin(p * Math.PI);
      targetBodyRotY = THREE.MathUtils.lerp(-0.34, 0.56, strikeEnv);
      targetBodyRotZ = 0.12 * strikeEnv;
      targetBodyY = 0.1 * strikeEnv;
      targetUpperX = 0.2 * strikeEnv;
      targetUpperY = -0.28 * strikeEnv;
      targetHeadY = -0.28 * strikeEnv;
      targetRightLegX = THREE.MathUtils.lerp(0.2, -1.24, strikeEnv);
      targetRightLegZ = -0.22 * strikeEnv - 0.1;
      targetLeftLegX = 0.2 * strikeEnv;
      targetLeftLegZ = 0.12;
      targetLeftArmX = THREE.MathUtils.lerp(-0.6, -1.42, strikeEnv);
      targetLeftArmZ = 0.34 * strikeEnv + 0.14;
      targetRightArmX = THREE.MathUtils.lerp(-1.56, 0.35, strikeEnv);
      targetRightArmZ = -0.58 * strikeEnv - 0.2;
      exprMode = 'fierce';
    } else if (t < 4.55) {
      // Phase 6: 360° Whirlwind Pickaxe Tornado & Seismic Earthshatter Slam
      if (t < 4.05) {
        const p = (t - 3.45) / 0.6;
        const arc = Math.sin(p * Math.PI);
        targetBodyY = arc * 0.42;
        targetBodyRotY = p * Math.PI * 2;
        targetUpperX = 0.16;
        targetUpperY = 0.36 * arc;
        targetRightArmX = -1.46;
        targetRightArmZ = -0.96;
        targetLeftArmX = -1.16;
        targetLeftArmZ = 0.72;
        targetLeftLegX = -0.32 * arc;
        targetRightLegX = 0.36 * arc;
        targetLeftLegZ = 0.14;
        targetRightLegZ = -0.14;
        vfxOut.spinHaloOpacity = arc * 0.88;
        vfxOut.spinHaloRotY = -p * Math.PI * 4;
      } else {
        spinWrapNeeded = true;
        const p = smooth01((t - 4.05) / 0.5);
        const impact = Math.sin(p * Math.PI);
        squashOffset = -impact * 0.19;
        targetBodyY = -0.14 * impact;
        targetBodyRotY = 0.12;
        targetUpperX = 0.44 * (1 - p * 0.45);
        targetUpperY = 0.24 * (1 - p);
        targetRightArmX = THREE.MathUtils.lerp(-0.38, -0.74, p);
        targetRightArmZ = THREE.MathUtils.lerp(0.16, -0.22, p);
        targetLeftArmX = THREE.MathUtils.lerp(0.28, -0.58, p);
        targetLeftArmZ = 0.46;
        targetLeftLegX = -0.28 * (1 - p * 0.5);
        targetRightLegX = 0.28 * (1 - p * 0.5);
        targetLeftLegZ = 0.15;
        targetRightLegZ = -0.15;
        const sp = (t - 4.05) / 0.5;
        vfxOut.slamRingOpacity = (1 - sp) * 0.94;
        vfxOut.slamRingScale = 0.4 + sp * 1.55;
        if (t < 4.14) {
          vfxOut.emitSlamSparks = true;
        }
      }
      exprMode = 'fierce';
    } else if (t < 5.85) {
      // Phase 7: Signature Character #2 Reference Pose (Empty-handed proud stance w/ right arm raised)
      spinWrapNeeded = true;
      targetBodyY = Math.sin(totalTime * 2.4) * 0.015;
      targetBodyRotY = 0.14;
      targetUpperX = -0.02;
      targetUpperY = -0.08;
      targetHeadX = -0.02;
      targetHeadY = 0.08;
      targetHeadZ = 0.02;
      targetRightArmX = -1.16 + Math.sin(totalTime * 2.4) * 0.04;
      targetRightArmY = 0.12;
      targetRightArmZ = -0.24;
      targetLeftArmX = -0.08 + Math.cos(totalTime * 2.4) * 0.04;
      targetLeftArmZ = 0.14;
      targetLeftLegX = -0.05;
      targetRightLegX = 0.05;
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      exprMode = 'neutral';
    } else {
      // Phase 8: Heavy Vanguard Guard Ready Bounce
      spinWrapNeeded = true;
      targetBodyY = Math.abs(Math.sin(totalTime * 4.2)) * 0.024;
      targetBodyRotY = Math.sin(totalTime * 1.3) * 0.08;
      targetUpperX = 0.05;
      targetUpperY = -0.08 + Math.sin(totalTime * 2.0) * 0.06;
      targetHeadY = 0.08 + Math.sin(totalTime * 1.5) * 0.08;
      targetLeftArmX = -0.82 + Math.sin(totalTime * 4.2) * 0.06;
      targetLeftArmY = 0.14;
      targetLeftArmZ = 0.24;
      targetRightArmX = -0.96 + Math.cos(totalTime * 4.2) * 0.06;
      targetRightArmY = -0.14;
      targetRightArmZ = -0.24;
      targetLeftLegX = -0.12;
      targetRightLegX = 0.12;
      targetLeftLegZ = 0.12;
      targetRightLegZ = -0.12;
      exprMode = 'tense';
    }
  } else if (charId === 'raka_gold') {
    // Raka Scholar-Lancer & Hardwood-Steel Spear Showcase Reel (6.8s):
    // Agile Drop -> Book Tactics Focus -> Spear Piercing Lunge -> Wide Polearm Sweep -> Vault Kick -> 360° Helicopter Spear Spin & Slam -> Signature Reference Pose
    const COMBO_DUR = 6.8;
    const t = sTime % COMBO_DUR;
    if (rig.rakaShowcaseSpear) {
      rig.rakaShowcaseSpear.visible = t >= 1.25 && t < 4.65;
    }

    if (t < 0.65) {
      // Phase 1: Nimble Scholar Drop Landing
      if (t < 0.27) {
        const p = smooth01(t / 0.27);
        targetBodyY = THREE.MathUtils.lerp(0.48, -0.06, p);
        targetUpperX = THREE.MathUtils.lerp(-0.08, 0.22, p);
        targetLeftArmX = THREE.MathUtils.lerp(-1.15, -0.65, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.62, 0.34, p);
        targetRightArmX = THREE.MathUtils.lerp(-1.15, -0.65, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.62, -0.34, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.36, -0.18, p);
        targetRightLegX = THREE.MathUtils.lerp(0.28, 0.18, p);
      } else {
        const p = smooth01((t - 0.27) / 0.38);
        squashOffset = -Math.sin(p * Math.PI) * 0.12;
        targetBodyY = THREE.MathUtils.lerp(-0.1, 0, p);
        targetUpperX = THREE.MathUtils.lerp(0.22, 0.04, p);
        targetLeftArmX = THREE.MathUtils.lerp(-0.65, -0.52, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.34, 0.18, p);
        targetRightArmX = THREE.MathUtils.lerp(-0.65, -0.52, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.34, -0.18, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.18, -0.1, p);
        targetRightLegX = THREE.MathUtils.lerp(0.18, 0.1, p);
        if (t < 0.52) {
          const rp = (t - 0.27) / 0.25;
          vfxOut.slamRingOpacity = (1 - rp) * 0.54;
          vfxOut.slamRingScale = 0.42 + rp * 0.85;
        }
      }
      targetLeftLegZ = 0.09;
      targetRightLegZ = -0.09;
      exprMode = 'tense';
    } else if (t < 1.25) {
      // Phase 2: Leather Book Tactical Inspection & Ready Stance
      const p = smooth01((t - 0.65) / 0.6);
      targetBodyRotY = 0.18 * p;
      targetBodyY = Math.sin(t * 8.5) * 0.015;
      targetUpperY = -0.14 * p;
      targetUpperX = 0.05;
      targetHeadY = 0.16 * p;
      targetHeadX = 0.09 * p;
      targetLeftArmX = THREE.MathUtils.lerp(-0.52, -0.96, p);
      targetLeftArmY = -0.22 * p;
      targetLeftArmZ = THREE.MathUtils.lerp(0.18, -0.18, p);
      targetRightArmX = THREE.MathUtils.lerp(-0.52, -0.82, p);
      targetRightArmZ = THREE.MathUtils.lerp(-0.18, -0.32, p);
      targetLeftLegX = -0.14;
      targetRightLegX = 0.16;
      targetLeftLegZ = 0.09;
      targetRightLegZ = -0.09;
      exprMode = 'tense';
    } else if (t < 1.95) {
      // Phase 3: Spear Strike #1 — Lightning Piercing Lunge
      if (t < 1.44) {
        const p = smooth01((t - 1.25) / 0.19);
        targetBodyRotY = THREE.MathUtils.lerp(0.18, 0.34, p);
        targetUpperY = THREE.MathUtils.lerp(-0.14, 0.46, p);
        targetUpperX = -0.08 * p;
        targetHeadY = -0.28 * p;
        targetRightArmX = THREE.MathUtils.lerp(-0.82, -0.38, p);
        targetRightArmZ = -0.34;
        targetLeftArmX = -0.68;
        targetLeftArmZ = 0.24;
        targetLeftLegX = 0.18;
        targetRightLegX = -0.22;
      } else {
        const p = smooth01((t - 1.44) / 0.51);
        const snap = Math.min(1, p * 2.25);
        targetBodyRotY = THREE.MathUtils.lerp(0.34, -0.26, snap);
        targetBodyY = -0.06 * Math.sin(snap * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(0.46, -0.58, snap);
        targetUpperX = 0.24 * snap;
        targetHeadY = 0.32 * snap;
        targetRightArmX = THREE.MathUtils.lerp(-0.38, -1.68, snap);
        targetRightArmY = THREE.MathUtils.lerp(0.12, -0.24, snap);
        targetRightArmZ = THREE.MathUtils.lerp(-0.34, 0.22, snap);
        targetLeftArmX = THREE.MathUtils.lerp(-0.68, -0.42, snap);
        targetLeftArmZ = 0.28;
        targetLeftLegX = -0.44 * snap;
        targetRightLegX = 0.42 * snap;
        if (t >= 1.46 && t < 1.78) {
          const sp = (t - 1.46) / 0.32;
          vfxOut.slash1Opacity = Math.sin(sp * Math.PI) * 0.92;
          vfxOut.slash1RotZ = THREE.MathUtils.lerp(-0.32, 0.55, sp);
          vfxOut.slash1Scale = 0.9 + sp * 0.32;
        }
      }
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      exprMode = 'fierce';
    } else if (t < 2.68) {
      // Phase 4: Spear Strike #2 — Wide Sweeping Polearm Arc Cut
      const p = smooth01((t - 1.95) / 0.73);
      const snap = Math.min(1, p * 2.15);
      targetBodyRotY = THREE.MathUtils.lerp(-0.26, 0.32, snap);
      targetBodyY = Math.sin(snap * Math.PI) * 0.08;
      targetUpperY = THREE.MathUtils.lerp(-0.58, 0.64, snap);
      targetUpperX = THREE.MathUtils.lerp(0.24, -0.04, snap);
      targetHeadY = -0.34 * snap;
      targetRightArmX = THREE.MathUtils.lerp(-1.68, -0.58, snap);
      targetRightArmY = THREE.MathUtils.lerp(-0.24, 0.42, snap);
      targetRightArmZ = THREE.MathUtils.lerp(0.22, -0.68, snap);
      targetLeftArmX = -0.46;
      targetLeftArmZ = 0.34;
      targetLeftLegX = THREE.MathUtils.lerp(-0.44, 0.34, snap);
      targetRightLegX = THREE.MathUtils.lerp(0.42, -0.36, snap);
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      if (t >= 2.02 && t < 2.38) {
        const sp = (t - 2.02) / 0.36;
        vfxOut.slash2Opacity = Math.sin(sp * Math.PI) * 0.92;
        vfxOut.slash2RotZ = THREE.MathUtils.lerp(0.75, -0.82, sp);
        vfxOut.slash2Scale = 0.92 + sp * 0.3;
      }
      exprMode = 'fierce';
    } else if (t < 3.48) {
      // Phase 5: Agile Polearm Vault & High Crescent Kick
      const p = smooth01((t - 2.68) / 0.8);
      const kickEnv = Math.sin(p * Math.PI);
      targetBodyRotY = THREE.MathUtils.lerp(0.32, -0.54, kickEnv);
      targetBodyRotZ = -0.14 * kickEnv;
      targetBodyY = 0.1 * kickEnv;
      targetUpperZ = -0.18 * kickEnv;
      targetUpperX = 0.14 * kickEnv;
      targetHeadY = 0.32 * kickEnv;
      targetHeadZ = 0.12 * kickEnv;
      targetLeftLegX = THREE.MathUtils.lerp(0.18, -1.26, kickEnv);
      targetLeftLegZ = 0.4 * kickEnv + 0.08;
      targetRightLegX = 0.18 * kickEnv;
      targetRightLegZ = -0.1;
      targetRightArmX = THREE.MathUtils.lerp(-0.58, -1.35, kickEnv);
      targetRightArmZ = -0.64 * kickEnv - 0.18;
      targetLeftArmX = THREE.MathUtils.lerp(-0.46, -1.12, kickEnv);
      targetLeftArmZ = 0.38 * kickEnv + 0.16;
      exprMode = 'fierce';
    } else if (t < 4.65) {
      // Phase 6: 360° Helicopter Spear Tornado Spin & Ground Slam
      if (t < 4.15) {
        const p = (t - 3.48) / 0.67;
        const arc = Math.sin(p * Math.PI);
        targetBodyY = arc * 0.44;
        targetBodyRotY = p * Math.PI * 2;
        targetUpperX = 0.12;
        targetUpperY = 0.34 * arc;
        targetRightArmX = -1.46;
        targetRightArmZ = -0.94;
        targetLeftArmX = -0.92;
        targetLeftArmZ = 0.68;
        targetLeftLegX = -0.28 * arc;
        targetRightLegX = 0.34 * arc;
        targetLeftLegZ = 0.12;
        targetRightLegZ = -0.12;
        vfxOut.spinHaloOpacity = arc * 0.88;
        vfxOut.spinHaloRotY = -p * Math.PI * 4;
      } else {
        spinWrapNeeded = true;
        const p = smooth01((t - 4.15) / 0.5);
        const impact = Math.sin(p * Math.PI);
        squashOffset = -impact * 0.16;
        targetBodyY = -0.12 * impact;
        targetBodyRotY = 0.1;
        targetUpperX = 0.34 * (1 - p * 0.45);
        targetUpperY = 0.22 * (1 - p);
        targetRightArmX = THREE.MathUtils.lerp(-0.46, -0.78, p);
        targetRightArmZ = THREE.MathUtils.lerp(0.14, -0.2, p);
        targetLeftArmX = THREE.MathUtils.lerp(-0.35, -0.42, p);
        targetLeftArmZ = 0.26;
        targetLeftLegX = -0.24 * (1 - p * 0.5);
        targetRightLegX = 0.24 * (1 - p * 0.5);
        targetLeftLegZ = 0.12;
        targetRightLegZ = -0.12;
        const sp = (t - 4.15) / 0.5;
        vfxOut.slamRingOpacity = (1 - sp) * 0.92;
        vfxOut.slamRingScale = 0.4 + sp * 1.48;
        if (t < 4.24) {
          vfxOut.emitSlamSparks = true;
        }
      }
      exprMode = 'fierce';
    } else if (t < 5.9) {
      // Phase 7: Signature Character #3 Reference Pose (Book in left hand, relaxed upright stance)
      spinWrapNeeded = true;
      targetBodyY = Math.sin(totalTime * 2.3) * 0.014;
      targetBodyRotY = -0.1;
      targetUpperX = -0.02;
      targetUpperY = 0.06;
      targetHeadX = -0.02;
      targetHeadY = -0.06;
      targetHeadZ = 0.02;
      targetLeftArmX = -0.12 + Math.sin(totalTime * 2.3) * 0.04;
      targetLeftArmZ = 0.12;
      targetRightArmX = -0.12 + Math.cos(totalTime * 2.3) * 0.04;
      targetRightArmZ = -0.12;
      targetLeftLegX = -0.04;
      targetRightLegX = 0.04;
      targetLeftLegZ = 0.06;
      targetRightLegZ = -0.06;
      exprMode = 'neutral';
    } else {
      // Phase 8: Tactician Guard Ready Bounce
      spinWrapNeeded = true;
      targetBodyY = Math.abs(Math.sin(totalTime * 4.4)) * 0.024;
      targetBodyRotY = Math.sin(totalTime * 1.3) * 0.08;
      targetUpperX = 0.04;
      targetUpperY = Math.sin(totalTime * 2.0) * 0.06;
      targetHeadY = -Math.sin(totalTime * 1.5) * 0.08;
      targetLeftArmX = -0.46 + Math.sin(totalTime * 4.4) * 0.05;
      targetLeftArmZ = 0.2;
      targetRightArmX = -0.46 + Math.cos(totalTime * 4.4) * 0.05;
      targetRightArmZ = -0.2;
      targetLeftLegX = -0.08;
      targetRightLegX = 0.08;
      targetLeftLegZ = 0.08;
      targetRightLegZ = -0.08;
      exprMode = 'tense';
    }
  } else if (charId === 'luna_violet') {
    // Luna Explorer Scout & Hardwood Recurve Bow Showcase Reel (6.8s):
    // Explorer Drop w/ Flashlight -> Draw Bow & Nock Arrow -> Snap Shot #1 -> Jump-Strafe Shot #2 -> Acrobatic Kick -> 360° Aerial Volley & Slam -> Signature Reference Pose w/ Flashlight
    const COMBO_DUR = 6.8;
    const t = sTime % COMBO_DUR;
    const showBowCombat = t >= 0.65 && t < 4.65;
    if (rig.lunaShowcaseBow) {
      rig.lunaShowcaseBow.visible = showBowCombat;
    }
    if (rig.lunaShowcaseArrow) {
      rig.lunaShowcaseArrow.visible = showBowCombat;
    }
    if (rig.lunaFlashlightProp) {
      rig.lunaFlashlightProp.visible = !showBowCombat;
    }

    if (t < 0.65) {
      // Phase 1: Nimble Explorer Drop Landing w/ Flashlight
      if (t < 0.27) {
        const p = smooth01(t / 0.27);
        targetBodyY = THREE.MathUtils.lerp(0.5, -0.06, p);
        targetUpperX = THREE.MathUtils.lerp(-0.08, 0.22, p);
        targetLeftArmX = THREE.MathUtils.lerp(-1.2, -0.62, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.62, 0.34, p);
        targetRightArmX = THREE.MathUtils.lerp(-1.2, -0.58, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.62, -0.34, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.36, -0.18, p);
        targetRightLegX = THREE.MathUtils.lerp(0.3, 0.18, p);
      } else {
        const p = smooth01((t - 0.27) / 0.38);
        squashOffset = -Math.sin(p * Math.PI) * 0.12;
        targetBodyY = THREE.MathUtils.lerp(-0.1, 0, p);
        targetUpperX = THREE.MathUtils.lerp(0.22, 0.04, p);
        targetLeftArmX = THREE.MathUtils.lerp(-0.62, -0.42, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.34, 0.18, p);
        targetRightArmX = THREE.MathUtils.lerp(-0.58, -0.42, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.34, -0.18, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.18, -0.1, p);
        targetRightLegX = THREE.MathUtils.lerp(0.18, 0.1, p);
        if (t < 0.52) {
          const rp = (t - 0.27) / 0.25;
          vfxOut.slamRingOpacity = (1 - rp) * 0.54;
          vfxOut.slamRingScale = 0.42 + rp * 0.85;
        }
      }
      targetLeftLegZ = 0.09;
      targetRightLegZ = -0.09;
      exprMode = 'tense';
    } else if (t < 1.32) {
      // Phase 2: Draw Hardwood Recurve Bow & Nock Steel-Tipped Arrow
      const p = smooth01((t - 0.65) / 0.67);
      targetBodyRotY = 0.24 * p;
      targetBodyY = Math.sin(t * 9) * 0.014;
      targetUpperY = 0.44 * p;
      targetUpperX = 0.05;
      targetHeadY = -0.38 * p;
      targetLeftArmX = THREE.MathUtils.lerp(-0.42, -1.46, p);
      targetLeftArmY = -0.22 * p;
      targetLeftArmZ = THREE.MathUtils.lerp(0.18, 0.16, p);
      targetRightArmX = THREE.MathUtils.lerp(-0.42, -1.42, p);
      targetRightArmY = -0.42 * p;
      targetRightArmZ = THREE.MathUtils.lerp(-0.18, 0.34, p);
      targetLeftLegX = -0.22 * p;
      targetRightLegX = 0.22 * p;
      targetLeftLegZ = 0.09;
      targetRightLegZ = -0.09;
      exprMode = 'tense';
    } else if (t < 2.02) {
      // Phase 3: Snap Shot #1 — Full Draw & Piercing Arrow Release
      const p = smooth01((t - 1.32) / 0.7);
      const snap = Math.min(1, p * 2.1);
      targetBodyRotY = THREE.MathUtils.lerp(0.24, 0.34, snap);
      targetBodyY = -0.04 * Math.sin(snap * Math.PI);
      targetUpperY = THREE.MathUtils.lerp(0.44, 0.56, snap);
      targetUpperX = 0.08 * snap;
      targetHeadY = -0.46 * snap;
      targetLeftArmX = -1.48;
      targetLeftArmY = -0.24;
      targetLeftArmZ = 0.14;
      targetRightArmX = THREE.MathUtils.lerp(-1.42, -1.04, snap);
      targetRightArmY = THREE.MathUtils.lerp(-0.42, -0.64, snap);
      targetRightArmZ = THREE.MathUtils.lerp(0.34, 0.56, snap);
      targetLeftLegX = -0.34 * snap;
      targetRightLegX = 0.34 * snap;
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      if (t >= 1.44 && t < 1.8) {
        const sp = (t - 1.44) / 0.36;
        vfxOut.slash1Opacity = Math.sin(sp * Math.PI) * 0.92;
        vfxOut.slash1RotZ = THREE.MathUtils.lerp(-0.22, 0.34, sp);
        vfxOut.slash1Scale = 0.88 + sp * 0.32;
      }
      exprMode = 'fierce';
    } else if (t < 2.75) {
      // Phase 4: Agile Jump-Strafe Side Shot #2
      const p = smooth01((t - 2.02) / 0.73);
      const jumpArc = Math.sin(p * Math.PI);
      const snap = Math.min(1, p * 2.0);
      targetBodyRotY = THREE.MathUtils.lerp(0.34, -0.24, snap);
      targetBodyY = jumpArc * 0.14;
      targetUpperY = THREE.MathUtils.lerp(0.56, 0.36, snap);
      targetHeadY = THREE.MathUtils.lerp(-0.46, -0.24, snap);
      targetLeftArmX = -1.42;
      targetLeftArmY = -0.18;
      targetLeftArmZ = 0.22;
      targetRightArmX = THREE.MathUtils.lerp(-1.44, -1.08, snap);
      targetRightArmY = THREE.MathUtils.lerp(-0.38, -0.58, snap);
      targetRightArmZ = THREE.MathUtils.lerp(0.3, 0.5, snap);
      targetLeftLegX = THREE.MathUtils.lerp(-0.34, 0.26, snap);
      targetRightLegX = THREE.MathUtils.lerp(0.34, -0.28, snap);
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      if (t >= 2.15 && t < 2.52) {
        const sp = (t - 2.15) / 0.37;
        vfxOut.slash2Opacity = Math.sin(sp * Math.PI) * 0.92;
        vfxOut.slash2RotZ = THREE.MathUtils.lerp(0.55, -0.62, sp);
        vfxOut.slash2Scale = 0.9 + sp * 0.3;
      }
      exprMode = 'fierce';
    } else if (t < 3.55) {
      // Phase 5: Acrobatic Side-Vault High Crescent Kick
      const p = smooth01((t - 2.75) / 0.8);
      const kickEnv = Math.sin(p * Math.PI);
      targetBodyRotY = THREE.MathUtils.lerp(-0.24, -0.58, kickEnv);
      targetBodyRotZ = -0.15 * kickEnv;
      targetBodyY = 0.1 * kickEnv;
      targetUpperZ = -0.18 * kickEnv;
      targetUpperX = 0.14 * kickEnv;
      targetHeadY = 0.34 * kickEnv;
      targetHeadZ = 0.14 * kickEnv;
      targetLeftLegX = THREE.MathUtils.lerp(0.18, -1.3, kickEnv);
      targetLeftLegZ = 0.42 * kickEnv + 0.08;
      targetRightLegX = 0.18 * kickEnv;
      targetRightLegZ = -0.1;
      targetLeftArmX = THREE.MathUtils.lerp(-0.92, -1.36, kickEnv);
      targetLeftArmZ = 0.44 * kickEnv + 0.14;
      targetRightArmX = THREE.MathUtils.lerp(-0.68, 0.38, kickEnv);
      targetRightArmZ = -0.62 * kickEnv - 0.18;
      exprMode = 'fierce';
    } else if (t < 4.65) {
      // Phase 6: 360° Aerial Arrow-Volley Spin & Ground Slam
      if (t < 4.15) {
        const p = (t - 3.55) / 0.6;
        const arc = Math.sin(p * Math.PI);
        targetBodyY = arc * 0.46;
        targetBodyRotY = p * Math.PI * 2;
        targetUpperX = 0.1;
        targetUpperY = 0.32 * arc;
        targetLeftArmX = -1.48;
        targetLeftArmZ = 0.72;
        targetRightArmX = -1.48;
        targetRightArmZ = -0.72;
        targetLeftLegX = -0.28 * arc;
        targetRightLegX = 0.32 * arc;
        targetLeftLegZ = 0.12;
        targetRightLegZ = -0.12;
        vfxOut.spinHaloOpacity = arc * 0.88;
        vfxOut.spinHaloRotY = -p * Math.PI * 4;
      } else {
        spinWrapNeeded = true;
        const p = smooth01((t - 4.15) / 0.5);
        const impact = Math.sin(p * Math.PI);
        squashOffset = -impact * 0.16;
        targetBodyY = -0.11 * impact;
        targetBodyRotY = 0.12;
        targetUpperX = 0.3 * (1 - p * 0.5);
        targetLeftArmX = THREE.MathUtils.lerp(-0.88, -0.42, p);
        targetLeftArmZ = 0.42 * (1 - p * 0.4);
        targetRightArmX = THREE.MathUtils.lerp(-0.88, -0.42, p);
        targetRightArmZ = -0.42 * (1 - p * 0.4);
        targetLeftLegX = -0.22 * (1 - p * 0.5);
        targetRightLegX = 0.22 * (1 - p * 0.5);
        targetLeftLegZ = 0.11;
        targetRightLegZ = -0.11;
        const sp = (t - 4.15) / 0.5;
        vfxOut.slamRingOpacity = (1 - sp) * 0.92;
        vfxOut.slamRingScale = 0.4 + sp * 1.48;
        if (t < 4.24) {
          vfxOut.emitSlamSparks = true;
        }
      }
      exprMode = 'fierce';
    } else if (t < 5.9) {
      // Phase 7: Signature Character #6 Reference Pose (Flashlight in left hand, warm confident smile)
      spinWrapNeeded = true;
      targetBodyY = Math.sin(totalTime * 2.4) * 0.014;
      targetBodyRotY = -0.12;
      targetUpperX = -0.02;
      targetUpperY = 0.08;
      targetHeadX = -0.02;
      targetHeadY = -0.08;
      targetHeadZ = 0.02;
      targetLeftArmX = -0.34 + Math.sin(totalTime * 2.4) * 0.04;
      targetLeftArmZ = 0.16;
      targetRightArmX = -0.12 + Math.cos(totalTime * 2.4) * 0.04;
      targetRightArmZ = -0.14;
      targetLeftLegX = -0.04;
      targetRightLegX = 0.04;
      targetLeftLegZ = 0.06;
      targetRightLegZ = -0.06;
      exprMode = 'neutral';
    } else {
      // Phase 8: Explorer Scout Ready Bounce w/ Flashlight
      spinWrapNeeded = true;
      targetBodyY = Math.abs(Math.sin(totalTime * 4.4)) * 0.024;
      targetBodyRotY = Math.sin(totalTime * 1.3) * 0.08;
      targetUpperX = 0.04;
      targetUpperY = Math.sin(totalTime * 2.0) * 0.06;
      targetHeadY = -Math.sin(totalTime * 1.5) * 0.08;
      targetLeftArmX = -0.48 + Math.sin(totalTime * 4.4) * 0.05;
      targetLeftArmZ = 0.2;
      targetRightArmX = -0.36 + Math.cos(totalTime * 4.4) * 0.05;
      targetRightArmZ = -0.2;
      targetLeftLegX = -0.08;
      targetRightLegX = 0.08;
      targetLeftLegZ = 0.08;
      targetRightLegZ = -0.08;
      exprMode = 'tense';
    }
  } else {
    // Bima (Character #5): Agile Explorer Scout & Forged-Steel Sabre Showcase Reel (6.8s):
    // Parkour Drop Landing -> Ready Taunt -> Draw Sabre & Diagonal Slash #1 -> Rising Cross-Cut #2 -> Parkour Crescent Kick -> 360° Whirlwind Sabre Spin & Slam -> Character #5 Reference Pose
    const COMBO_DUR = 6.8;
    const t = sTime % COMBO_DUR;
    if (rig.nusaShowcaseSabre) {
      rig.nusaShowcaseSabre.visible = t >= 1.24 && t < 4.65;
    }

    if (t < 0.65) {
      // Phase 1: Nimble Parkour Drop Landing & Crouch
      if (t < 0.27) {
        const p = smooth01(t / 0.27);
        targetBodyY = THREE.MathUtils.lerp(0.54, -0.07, p);
        targetUpperX = THREE.MathUtils.lerp(-0.08, 0.25, p);
        targetLeftArmX = THREE.MathUtils.lerp(-1.32, -0.78, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.62, 0.38, p);
        targetRightArmX = THREE.MathUtils.lerp(-1.26, -0.62, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.62, -0.38, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.42, -0.22, p);
        targetRightLegX = THREE.MathUtils.lerp(0.32, 0.22, p);
      } else {
        const p = smooth01((t - 0.27) / 0.38);
        squashOffset = -Math.sin(p * Math.PI) * 0.13;
        targetBodyY = THREE.MathUtils.lerp(-0.12, 0, p);
        targetUpperX = THREE.MathUtils.lerp(0.25, 0.06, p);
        targetLeftArmX = THREE.MathUtils.lerp(-0.78, -0.58, p);
        targetLeftArmZ = THREE.MathUtils.lerp(0.38, 0.2, p);
        targetRightArmX = THREE.MathUtils.lerp(-0.62, -0.52, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.38, -0.2, p);
        targetLeftLegX = THREE.MathUtils.lerp(-0.22, -0.14, p);
        targetRightLegX = THREE.MathUtils.lerp(0.22, 0.14, p);
        if (t < 0.51) {
          const rp = (t - 0.27) / 0.24;
          vfxOut.slamRingOpacity = (1 - rp) * 0.56;
          vfxOut.slamRingScale = 0.44 + rp * 0.86;
        }
      }
      targetLeftLegZ = 0.11;
      targetRightLegZ = -0.11;
      exprMode = 'tense';
    } else if (t < 1.24) {
      // Phase 2: Parkour Ready Taunt & Stance
      const p = smooth01((t - 0.65) / 0.59);
      const beckon = Math.sin(t * 24) * 0.16;
      targetBodyRotY = -0.22;
      targetBodyY = Math.abs(Math.sin(t * 10)) * 0.02;
      targetUpperY = 0.14;
      targetUpperX = 0.05;
      targetHeadY = 0.12;
      targetLeftArmX = -1.24 + beckon * Math.sin(p * Math.PI);
      targetLeftArmY = 0.22;
      targetLeftArmZ = 0.18;
      targetRightArmX = -0.78;
      targetRightArmY = -0.14;
      targetRightArmZ = -0.24;
      targetLeftLegX = -0.18;
      targetRightLegX = 0.18;
      targetLeftLegZ = 0.1;
      targetRightLegZ = -0.1;
      exprMode = 'fierce';
    } else if (t < 1.95) {
      // Phase 3: Draw Forged-Steel Explorer Sabre & Diagonal Power Slash #1
      if (t < 1.44) {
        const p = smooth01((t - 1.24) / 0.2);
        targetBodyRotY = THREE.MathUtils.lerp(-0.22, -0.34, p);
        targetUpperY = THREE.MathUtils.lerp(0.14, -0.62, p);
        targetUpperX = THREE.MathUtils.lerp(0.05, -0.12, p);
        targetHeadY = 0.32 * p;
        targetRightArmX = THREE.MathUtils.lerp(-0.78, -2.24, p);
        targetRightArmZ = THREE.MathUtils.lerp(-0.24, -0.5, p);
        targetLeftArmX = THREE.MathUtils.lerp(-1.24, -0.66, p);
        targetLeftArmZ = 0.36;
        targetLeftLegX = -0.14;
        targetRightLegX = 0.16;
      } else {
        const p = smooth01((t - 1.44) / 0.51);
        const snap = Math.min(1, p * 2.2);
        targetBodyRotY = THREE.MathUtils.lerp(-0.34, 0.26, snap);
        targetBodyY = -0.05 * Math.sin(snap * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(-0.62, 0.68, snap);
        targetUpperX = THREE.MathUtils.lerp(-0.12, 0.24, snap);
        targetHeadY = -0.28 * snap;
        targetRightArmX = THREE.MathUtils.lerp(-2.24, -0.16, snap);
        targetRightArmY = 0.36 * snap;
        targetRightArmZ = THREE.MathUtils.lerp(-0.5, 0.58, snap);
        targetLeftArmX = THREE.MathUtils.lerp(-0.66, 0.42, snap);
        targetLeftArmZ = 0.34;
        targetLeftLegX = -0.34 * snap;
        targetRightLegX = 0.34 * snap;
        if (t < 1.8) {
          const sp = (t - 1.44) / 0.36;
          vfxOut.slash1Opacity = Math.sin(sp * Math.PI) * 0.94;
          vfxOut.slash1RotZ = THREE.MathUtils.lerp(0.75, -0.78, sp);
          vfxOut.slash1Scale = 0.9 + sp * 0.34;
        }
      }
      targetLeftLegZ = 0.11;
      targetRightLegZ = -0.11;
      exprMode = 'fierce';
    } else if (t < 2.68) {
      // Phase 4: Rising Backhand Cross-Cut #2
      if (t < 2.15) {
        const p = smooth01((t - 1.95) / 0.2);
        targetBodyRotY = THREE.MathUtils.lerp(0.26, 0.38, p);
        targetUpperY = THREE.MathUtils.lerp(0.68, 0.72, p);
        targetUpperX = 0.18;
        targetRightArmX = THREE.MathUtils.lerp(-0.16, 0.36, p);
        targetRightArmY = THREE.MathUtils.lerp(0.36, 0.54, p);
        targetRightArmZ = THREE.MathUtils.lerp(0.58, 0.66, p);
        targetLeftArmX = -0.58;
        targetLeftArmZ = 0.32;
        targetLeftLegX = -0.24;
        targetRightLegX = 0.24;
      } else {
        const p = smooth01((t - 2.15) / 0.53);
        const snap = Math.min(1, p * 2.1);
        targetBodyRotY = THREE.MathUtils.lerp(0.38, -0.22, snap);
        targetBodyY = 0.08 * Math.sin(snap * Math.PI);
        targetUpperY = THREE.MathUtils.lerp(0.72, -0.58, snap);
        targetUpperX = THREE.MathUtils.lerp(0.18, -0.08, snap);
        targetHeadY = 0.26 * snap;
        targetRightArmX = THREE.MathUtils.lerp(0.36, -1.78, snap);
        targetRightArmY = THREE.MathUtils.lerp(0.54, -0.34, snap);
        targetRightArmZ = THREE.MathUtils.lerp(0.66, -0.64, snap);
        targetLeftArmX = THREE.MathUtils.lerp(-0.58, 0.34, snap);
        targetLeftArmZ = 0.3;
        targetLeftLegX = 0.28 * snap;
        targetRightLegX = -0.28 * snap;
        if (t < 2.52) {
          const sp = (t - 2.15) / 0.37;
          vfxOut.slash2Opacity = Math.sin(sp * Math.PI) * 0.94;
          vfxOut.slash2RotZ = THREE.MathUtils.lerp(-0.78, 0.72, sp);
          vfxOut.slash2Scale = 0.92 + sp * 0.32;
        }
      }
      targetLeftLegZ = 0.11;
      targetRightLegZ = -0.11;
      exprMode = 'fierce';
    } else if (t < 3.5) {
      // Phase 5: Agile Parkour High Crescent Kick
      const p = smooth01((t - 2.68) / 0.82);
      const kickEnv = Math.sin(p * Math.PI);
      targetBodyRotY = THREE.MathUtils.lerp(-0.22, -0.56, kickEnv);
      targetBodyRotZ = -0.16 * kickEnv;
      targetBodyY = 0.12 * kickEnv;
      targetUpperZ = -0.18 * kickEnv;
      targetUpperX = 0.14 * kickEnv;
      targetHeadY = 0.34 * kickEnv;
      targetHeadZ = 0.14 * kickEnv;
      targetLeftLegX = THREE.MathUtils.lerp(0.18, -1.32, kickEnv);
      targetLeftLegZ = 0.44 * kickEnv + 0.08;
      targetRightLegX = 0.18 * kickEnv;
      targetRightLegZ = -0.1;
      targetLeftArmX = THREE.MathUtils.lerp(-0.92, -1.36, kickEnv);
      targetLeftArmZ = 0.44 * kickEnv + 0.14;
      targetRightArmX = THREE.MathUtils.lerp(-0.68, 0.38, kickEnv);
      targetRightArmZ = -0.62 * kickEnv - 0.18;
      exprMode = 'fierce';
    } else if (t < 4.65) {
      // Phase 6: 360° Whirlwind Sabre Spin & Ground Slam
      if (t < 4.14) {
        const p = (t - 3.5) / 0.64;
        const arc = Math.sin(p * Math.PI);
        targetBodyY = arc * 0.48;
        targetBodyRotY = p * Math.PI * 2;
        targetUpperX = 0.12;
        targetUpperY = 0.34 * arc;
        targetLeftArmX = -1.48;
        targetLeftArmZ = 0.72;
        targetRightArmX = -1.48;
        targetRightArmZ = -0.72;
        targetLeftLegX = -0.28 * arc;
        targetRightLegX = 0.32 * arc;
        targetLeftLegZ = 0.12;
        targetRightLegZ = -0.12;
        vfxOut.spinHaloOpacity = arc * 0.9;
        vfxOut.spinHaloRotY = -p * Math.PI * 4;
      } else {
        spinWrapNeeded = true;
        const p = smooth01((t - 4.14) / 0.51);
        const impact = Math.sin(p * Math.PI);
        squashOffset = -impact * 0.16;
        targetBodyY = -0.11 * impact;
        targetBodyRotY = 0.14;
        targetUpperX = 0.32 * (1 - p * 0.5);
        targetLeftArmX = THREE.MathUtils.lerp(-0.88, -0.44, p);
        targetLeftArmZ = 0.42 * (1 - p * 0.4);
        targetRightArmX = THREE.MathUtils.lerp(-0.88, -0.36, p);
        targetRightArmZ = -0.42 * (1 - p * 0.4);
        targetLeftLegX = -0.22 * (1 - p * 0.5);
        targetRightLegX = 0.22 * (1 - p * 0.5);
        targetLeftLegZ = 0.11;
        targetRightLegZ = -0.11;
        const sp = (t - 4.14) / 0.51;
        vfxOut.slamRingOpacity = (1 - sp) * 0.92;
        vfxOut.slamRingScale = 0.42 + sp * 1.5;
        if (t < 4.24) {
          vfxOut.emitSlamSparks = true;
        }
      }
      exprMode = 'fierce';
    } else if (t < 5.9) {
      // Phase 7: Signature Character #5 Reference Pose (Backwards red cap, green vest, relaxed upright explorer stance)
      spinWrapNeeded = true;
      targetBodyY = Math.sin(totalTime * 2.4) * 0.014;
      targetBodyRotY = -0.12;
      targetUpperX = -0.02;
      targetUpperY = 0.06;
      targetHeadX = -0.02;
      targetHeadY = -0.06;
      targetHeadZ = 0.02;
      targetLeftArmX = -0.08 + Math.sin(totalTime * 2.4) * 0.04;
      targetLeftArmZ = 0.14;
      targetRightArmX = -0.1 + Math.cos(totalTime * 2.4) * 0.04;
      targetRightArmZ = -0.14;
      targetLeftLegX = -0.04;
      targetRightLegX = 0.04;
      targetLeftLegZ = 0.06;
      targetRightLegZ = -0.06;
      exprMode = 'neutral';
    } else {
      // Phase 8: Agile Scout Ready Bounce
      spinWrapNeeded = true;
      targetBodyY = Math.abs(Math.sin(totalTime * 4.5)) * 0.026;
      targetBodyRotY = Math.sin(totalTime * 1.4) * 0.08;
      targetUpperX = 0.04;
      targetUpperY = Math.sin(totalTime * 2.1) * 0.06;
      targetHeadY = -Math.sin(totalTime * 1.5) * 0.08;
      targetLeftArmX = -0.44 + Math.sin(totalTime * 4.5) * 0.05;
      targetLeftArmZ = 0.2;
      targetRightArmX = -0.44 + Math.cos(totalTime * 4.5) * 0.05;
      targetRightArmZ = -0.2;
      targetLeftLegX = -0.08;
      targetRightLegX = 0.08;
      targetLeftLegZ = 0.08;
      targetRightLegZ = -0.08;
      exprMode = 'tense';
    }
  }

  // Volume-preserving breathing + squash/stretch
  const targetBodySy = 1 + Math.sin(totalTime * 2.6) * 0.036 + squashOffset;
  const curBodySy = THREE.MathUtils.damp(rig.body.scale.y, targetBodySy, 16, dt);
  const safeBodySy = Math.max(0.76, curBodySy);
  const bodySxz = 1 / Math.sqrt(safeBodySy);
  rig.body.scale.set(bodySxz, safeBodySy, bodySxz);

  // Natural blinking + expressive brows/mouth
  const blinkY = computeBlinkScale(totalTime, 0.25);
  rig.leftEye.scale.y = blinkY;
  rig.rightEye.scale.y = blinkY;
  setHeroFacialExpression(rig, exprMode, totalTime, false);

  const isActionReelChar =
    charId === 'hoot_emerald' ||
    charId === 'aria_sky' ||
    charId === 'karsa_crimson' ||
    charId === 'raka_gold' ||
    charId === 'luna_violet' ||
    charId === 'nusa_teal';
  const dampRate = isActionReelChar ? 20 : 12;
  if (spinWrapNeeded && Math.abs(rig.body.rotation.y) > Math.PI) {
    rig.body.rotation.y =
      THREE.MathUtils.euclideanModulo(rig.body.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
  }
  const bodyYawDamp = isActionReelChar && !spinWrapNeeded ? 28 : dampRate;
  rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, targetBodyY, dampRate, dt);
  rig.body.rotation.y = THREE.MathUtils.damp(rig.body.rotation.y, targetBodyRotY, bodyYawDamp, dt);
  rig.body.rotation.z = THREE.MathUtils.damp(rig.body.rotation.z, targetBodyRotZ, dampRate, dt);
  rig.upperBody.rotation.x = THREE.MathUtils.damp(rig.upperBody.rotation.x, targetUpperX, dampRate, dt);
  rig.upperBody.rotation.y = THREE.MathUtils.damp(rig.upperBody.rotation.y, targetUpperY, dampRate, dt);
  rig.upperBody.rotation.z = THREE.MathUtils.damp(rig.upperBody.rotation.z, targetUpperZ, dampRate, dt);
  rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, targetHeadX, dampRate, dt);
  rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, targetHeadY, dampRate, dt);
  rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, targetHeadZ, dampRate, dt);
  const armDamp = isActionReelChar ? 24 : 15;
  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLeftArmX, armDamp, dt);
  rig.leftArm.rotation.y = THREE.MathUtils.damp(rig.leftArm.rotation.y, targetLeftArmY, armDamp, dt);
  rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, targetLeftArmZ, armDamp, dt);
  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRightArmX, armDamp, dt);
  rig.rightArm.rotation.y = THREE.MathUtils.damp(rig.rightArm.rotation.y, targetRightArmY, armDamp, dt);
  rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, targetRightArmZ, armDamp, dt);
  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, targetLeftLegX, dampRate, dt);
  rig.leftLeg.rotation.z = THREE.MathUtils.damp(rig.leftLeg.rotation.z, targetLeftLegZ, dampRate, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, targetRightLegX, dampRate, dt);
  rig.rightLeg.rotation.z = THREE.MathUtils.damp(rig.rightLeg.rotation.z, targetRightLegZ, dampRate, dt);
}

export const HeroPreviewCanvas: React.FC<HeroPreviewCanvasProps> = ({
  characterId,
  className = 'h-56 sm:h-64',
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const initialCharacterRef = useRef<CharacterPresetId>(characterId);
  const activeCharacterRef = useRef<CharacterPresetId>(characterId);
  const showcaseTimeRef = useRef<number>(0);
  const rigRef = useRef<HeroAvatarRig | null>(null);
  const pedestalGroupsRef = useRef<{
    square: THREE.Group;
    grassDisc: THREE.Group;
  } | null>(null);
  const pedestalMatsRef = useRef<{
    base: SurfaceMaterial;
    cap: SurfaceMaterial;
    accent: SurfaceMaterial;
    ring: SurfaceMaterial;
  } | null>(null);
  const vfxMatsRef = useRef<{
    slash1: THREE.MeshBasicMaterial;
    spinHalo: THREE.MeshBasicMaterial;
    sparkAccent: THREE.MeshBasicMaterial;
  } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const initCharId = initialCharacterRef.current;
    const initPreset = getCharacterPreset(initCharId);
    const initTheme = PEDESTAL_THEMES[initCharId];

    const perf = getDevicePerfProfile();
    const softGl = perf.isSoftwareGl;
    const isMobile = perf.isMobile;
    const isLowEnd = perf.isLowEnd;
    const isUltraLow = perf.isUltraLowEnd;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !softGl && !isLowEnd,
      powerPreference: isMobile ? 'default' : 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(
      softGl
        ? 1
        : Math.min(
            window.devicePixelRatio || 1,
            isUltraLow ? 0.9 : isLowEnd ? 1.05 : isMobile ? 1.25 : 1.75,
          ),
    );
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    let envTex: THREE.Texture | null = null;
    if (!softGl && !isLowEnd) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();
    }

    const camera = new THREE.PerspectiveCamera(33, 1.1, 0.1, 35);
    camera.position.set(1.75, 2.45, 5.75);

    const hemi = new THREE.HemisphereLight(0xfffbeb, 0x1e293b, isLowEnd || softGl ? 1.45 : 1.05);
    const key = new THREE.DirectionalLight(0xfff7ed, 2.15);
    key.position.set(3.5, 6, 4.5);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.3);
    rim.position.set(-4, 2.8, -3.5);
    scene.add(hemi, key, rim);

    const palette = createMaterialPalette(renderer, softGl, softGl || isUltraLow);

    // Voxel Diorama Pedestal matching the 6 Character Design Sheets
    const pedestalGroup = new THREE.Group();
    const pedBaseMat = palette.createSurfaceMat({
      color: initTheme.baseHex,
      roughness: 0.85,
      metalness: 0.08,
    });
    const pedCapMat = palette.createSurfaceMat({
      color: initTheme.capHex,
      roughness: 0.78,
      metalness: 0.06,
    });
    const pedAccentMat = palette.createSurfaceMat({
      color: initTheme.accentHex,
      emissive: initTheme.accentHex,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.25,
    });
    const pedRingMat = palette.createSurfaceMat({
      color: initTheme.accentHex,
      emissive: initTheme.accentHex,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });

    const baseBlock = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.38, 2.35), pedBaseMat);
    baseBlock.position.y = -0.24;
    const capBlock = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.14, 2.44), pedCapMat);
    capBlock.position.y = 0.01;
    const accentTrim = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.06, 2.5), pedAccentMat);
    accentTrim.position.y = -0.07;
    const glowDisc = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.06, 32), pedRingMat);
    glowDisc.rotation.x = -Math.PI / 2;
    glowDisc.position.y = 0.09;

    const initUseGrassDisc =
      initCharId === 'hoot_emerald' ||
      initCharId === 'aria_sky' ||
      initCharId === 'karsa_crimson' ||
      initCharId === 'raka_gold' ||
      initCharId === 'luna_violet' ||
      initCharId === 'nusa_teal';
    const squarePedestal = new THREE.Group();
    squarePedestal.add(baseBlock, capBlock, accentTrim, glowDisc);
    squarePedestal.visible = !initUseGrassDisc;

    // Round Olive-Green Grass Disc Pedestal for Blocky Adventurers
    const grassDiscGroup = new THREE.Group();
    const grassDiscRimMat = palette.createSurfaceMat({ color: 0x6b7c15, roughness: 0.85, metalness: 0.05 });
    const grassDiscTopMat = palette.createSurfaceMat({ color: 0x90a622, roughness: 0.8, metalness: 0.04 });
    const grassBladeMat = palette.createSurfaceMat({ color: 0x76b02a, roughness: 0.78, metalness: 0.04 });
    const discBase = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.22, 0.12, 32), grassDiscRimMat);
    discBase.position.y = -0.02;
    const discTop = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.06, 32), grassDiscTopMat);
    discTop.position.y = 0.05;
    grassDiscGroup.add(discBase, discTop);
    const tuftSpots: Array<[number, number, number]> = [
      [-0.78, 0.45, 0.25],
      [0.82, 0.38, -0.3],
      [-0.58, -0.62, 0.15],
      [0.64, -0.58, -0.2],
    ];
    for (const [tx, tz, rot] of tuftSpots) {
      const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), grassBladeMat);
      tuft.position.set(tx, 0.14, tz);
      tuft.rotation.z = rot;
      const tuftSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.06), grassBladeMat);
      tuftSide.position.set(tx + 0.06, 0.12, tz + 0.03);
      tuftSide.rotation.z = -rot - 0.28;
      grassDiscGroup.add(tuft, tuftSide);
    }
    grassDiscGroup.visible = initUseGrassDisc;

    pedestalGroup.add(squarePedestal, grassDiscGroup);
    pedestalGroup.position.y = -1.15;
    scene.add(pedestalGroup);
    pedestalGroupsRef.current = {
      square: squarePedestal,
      grassDisc: grassDiscGroup,
    };
    pedestalMatsRef.current = {
      base: pedBaseMat,
      cap: pedCapMat,
      accent: pedAccentMat,
      ring: pedRingMat,
    };

    const pivot = new THREE.Group();
    pivot.position.y = -1.07;
    const rig = createHeroAvatar(palette, initPreset.colors, initCharId);
    setHeroWeaponVisual(rig, 'ketapel', false);
    rig.root.rotation.y = 0.24;
    pivot.add(rig.root);

    // Pre-allocated Combat Showcase VFX (Sword Slash Arcs, Tornado Halo, Ground Slam Ring & Sparks)
    const initAccentColor =
      initCharId === 'aria_sky'
        ? 0x34d399
        : initCharId === 'karsa_crimson'
          ? 0xf59e0b
          : initCharId === 'raka_gold'
            ? 0xfacc15
            : initCharId === 'luna_violet'
              ? 0xe0488e
              : initCharId === 'nusa_teal'
                ? 0xd62828
                : 0x38bdf8;
    const initHaloColor =
      initCharId === 'aria_sky'
        ? 0x2dd4bf
        : initCharId === 'karsa_crimson'
          ? 0xfbbf24
          : initCharId === 'raka_gold'
            ? 0x60a5fa
            : initCharId === 'luna_violet'
              ? 0x7dd3fc
              : initCharId === 'nusa_teal'
                ? 0x4ade80
                : 0x67e8f9;
    const slash1Mat = new THREE.MeshBasicMaterial({
      color: initAccentColor,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slash1Mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.56, 24, 1, -0.45, Math.PI * 1.15),
      slash1Mat,
    );
    slash1Mesh.position.set(0, 1.5, 0.45);
    slash1Mesh.rotation.set(0.38, -0.15, 0);
    slash1Mesh.visible = false;

    const slash2Mat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slash2Mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.54, 24, 1, -0.35, Math.PI * 1.15),
      slash2Mat,
    );
    slash2Mesh.position.set(0, 1.55, 0.45);
    slash2Mesh.rotation.set(-0.42, 0.2, 0);
    slash2Mesh.visible = false;

    const spinHaloMat = new THREE.MeshBasicMaterial({
      color: initHaloColor,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const spinHaloMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.66, 28, 1, 0, Math.PI * 1.55),
      spinHaloMat,
    );
    spinHaloMesh.rotation.x = -Math.PI / 2;
    spinHaloMesh.position.set(0, 1.48, 0);
    spinHaloMesh.visible = false;

    const slamRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slamRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.05, 32), slamRingMat);
    slamRingMesh.rotation.x = -Math.PI / 2;
    slamRingMesh.position.set(0, 0.14, 0);
    slamRingMesh.visible = false;

    const sparkGeo = new THREE.OctahedronGeometry(0.065, 0);
    const sparkCyanMat = new THREE.MeshBasicMaterial({ color: initAccentColor });
    const sparkGoldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    vfxMatsRef.current = {
      slash1: slash1Mat,
      spinHalo: spinHaloMat,
      sparkAccent: sparkCyanMat,
    };
    const sparkPool: Array<{
      mesh: THREE.Mesh;
      vx: number;
      vy: number;
      vz: number;
      life: number;
      maxLife: number;
      active: boolean;
    }> = [];
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(sparkGeo, i % 2 === 0 ? sparkGoldMat : sparkCyanMat);
      m.visible = false;
      pivot.add(m);
      sparkPool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.45, active: false });
    }
    let slamSparkCooldown = 0;

    pivot.add(slash1Mesh, slash2Mesh, spinHaloMesh, slamRingMesh);
    scene.add(pivot);
    rigRef.current = rig;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 3.8;
    controls.maxDistance = 7.4;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.minPolarAngle = Math.PI * 0.22;
    controls.enableDamping = !softGl;
    controls.target.set(0, 0.56, 0);
    controls.update();

    let userInteracting = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist < 6) {
        if (activeCharacterRef.current === 'hoot_emerald') {
          showcaseTimeRef.current = 1.15;
        } else if (activeCharacterRef.current === 'aria_sky') {
          showcaseTimeRef.current = 1.28;
        } else if (activeCharacterRef.current === 'karsa_crimson') {
          showcaseTimeRef.current = 1.22;
        } else if (activeCharacterRef.current === 'raka_gold') {
          showcaseTimeRef.current = 1.25;
        } else if (activeCharacterRef.current === 'luna_violet') {
          showcaseTimeRef.current = 1.32;
        } else if (activeCharacterRef.current === 'nusa_teal') {
          showcaseTimeRef.current = 1.24;
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onStart = () => {
      userInteracting = true;
    };
    const onEnd = () => {
      userInteracting = false;
    };
    controls.addEventListener('start', onStart);
    controls.addEventListener('end', onEnd);

    const syncSize = () => {
      const w = Math.max(120, host.clientWidth);
      const h = Math.max(120, host.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(host);

    let disposed = false;
    let inViewport = true;
    let frameId = 0;
    let timerId = 0;
    let lastMs = performance.now();
    let totalTime = 0;
    const minFrameMs = isUltraLow ? 42 : isLowEnd ? 36 : isMobile ? 33 : 20;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
    };

    const schedule = () => {
      if (disposed || document.hidden || !inViewport) return;
      if (softGl) {
        afterDraw(tick);
      } else if (minFrameMs >= 30) {
        timerId = window.setTimeout(() => {
          if (!disposed && !document.hidden && inViewport) {
            frameId = window.requestAnimationFrame(tick);
          }
        }, minFrameMs - 4);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const vfxFrame: PreviewVfxState = { ...SMOOTH_ZERO_VFX };

    const tick = () => {
      if (disposed || document.hidden || !inViewport) return;
      const now = performance.now();
      const dt = Math.min(0.06, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;
      totalTime += dt;
      showcaseTimeRef.current += dt;
      slamSparkCooldown = Math.max(0, slamSparkCooldown - dt);

      if (!userInteracting) {
        const turntableAmp =
          activeCharacterRef.current === 'hoot_emerald' ||
          activeCharacterRef.current === 'aria_sky' ||
          activeCharacterRef.current === 'karsa_crimson' ||
          activeCharacterRef.current === 'raka_gold' ||
          activeCharacterRef.current === 'luna_violet' ||
          activeCharacterRef.current === 'nusa_teal'
            ? 0.14
            : 0.24;
        pivot.rotation.y = Math.sin(totalTime * 0.52) * turntableAmp;
        pedestalGroup.rotation.y = pivot.rotation.y;
      }

      applyCharacterShowcasePose(
        rig,
        activeCharacterRef.current,
        showcaseTimeRef.current,
        totalTime,
        dt,
        vfxFrame,
      );

      slash1Mesh.visible = vfxFrame.slash1Opacity > 0.02;
      if (slash1Mesh.visible) {
        slash1Mat.opacity = vfxFrame.slash1Opacity;
        slash1Mesh.rotation.z = vfxFrame.slash1RotZ;
        slash1Mesh.scale.setScalar(vfxFrame.slash1Scale);
      }

      slash2Mesh.visible = vfxFrame.slash2Opacity > 0.02;
      if (slash2Mesh.visible) {
        slash2Mat.opacity = vfxFrame.slash2Opacity;
        slash2Mesh.rotation.z = vfxFrame.slash2RotZ;
        slash2Mesh.scale.setScalar(vfxFrame.slash2Scale);
      }

      spinHaloMesh.visible = vfxFrame.spinHaloOpacity > 0.02;
      if (spinHaloMesh.visible) {
        spinHaloMat.opacity = vfxFrame.spinHaloOpacity;
        spinHaloMesh.rotation.z = vfxFrame.spinHaloRotY;
      }

      slamRingMesh.visible = vfxFrame.slamRingOpacity > 0.02;
      if (slamRingMesh.visible) {
        slamRingMat.opacity = vfxFrame.slamRingOpacity;
        slamRingMesh.scale.setScalar(vfxFrame.slamRingScale);
      }

      if (vfxFrame.emitSlamSparks && slamSparkCooldown <= 0) {
        slamSparkCooldown = 0.4;
        for (let i = 0; i < sparkPool.length; i++) {
          const s = sparkPool[i];
          const angle = (i / sparkPool.length) * Math.PI * 2;
          const speed = 1.6 + (i % 3) * 0.55;
          s.active = true;
          s.life = 0;
          s.maxLife = 0.48;
          s.vx = Math.cos(angle) * speed;
          s.vy = 2.1 + (i % 2) * 0.9;
          s.vz = Math.sin(angle) * speed;
          s.mesh.position.set(Math.cos(angle) * 0.32, 0.16, Math.sin(angle) * 0.32);
          s.mesh.scale.setScalar(1);
          s.mesh.visible = true;
        }
      }

      for (let i = 0; i < sparkPool.length; i++) {
        const s = sparkPool[i];
        if (!s.active) continue;
        s.life += dt;
        if (s.life >= s.maxLife) {
          s.active = false;
          s.mesh.visible = false;
          continue;
        }
        s.vy -= 7.8 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y = Math.max(0.08, s.mesh.position.y + s.vy * dt);
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.y += dt * 10;
        const sc = Math.max(0.05, 1 - s.life / s.maxLife);
        s.mesh.scale.setScalar(sc);
      }

      controls.update();
      renderer.render(scene, camera);
      schedule();
    };

    const onVisibility = () => {
      if (!document.hidden && inViewport && !disposed) {
        lastMs = performance.now();
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(timerId);
        if (softGl) tick();
        else frameId = window.requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting);
          if (visible !== inViewport) {
            inViewport = visible;
            if (visible && !document.hidden && !disposed) {
              lastMs = performance.now();
              window.cancelAnimationFrame(frameId);
              window.clearTimeout(timerId);
              if (softGl) tick();
              else frameId = window.requestAnimationFrame(tick);
            }
          }
        },
        { threshold: 0.01 },
      );
      io.observe(host);
    }

    if (softGl) {
      tick();
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      rigRef.current = null;
      pedestalGroupsRef.current = null;
      pedestalMatsRef.current = null;
      vfxMatsRef.current = null;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
      io?.disconnect();
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('end', onEnd);
      controls.dispose();
      slash1Mat.dispose();
      slash2Mat.dispose();
      spinHaloMat.dispose();
      slamRingMat.dispose();
      sparkCyanMat.dispose();
      sparkGoldMat.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
      palette.dispose();
      envTex?.dispose();
      const gl = renderer.getContext();
      renderer.dispose();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      if (renderer.domElement.parentElement === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    if (activeCharacterRef.current !== characterId) {
      activeCharacterRef.current = characterId;
      showcaseTimeRef.current = 0;
    }
    const rig = rigRef.current;
    if (rig) {
      applyHeroAppearance(rig, getCharacterPreset(characterId).colors, characterId);
    }
    const pGroups = pedestalGroupsRef.current;
    if (pGroups) {
      const useGrassDisc =
        characterId === 'hoot_emerald' ||
        characterId === 'aria_sky' ||
        characterId === 'karsa_crimson' ||
        characterId === 'raka_gold' ||
        characterId === 'luna_violet' ||
        characterId === 'nusa_teal';
      pGroups.grassDisc.visible = useGrassDisc;
      pGroups.square.visible = !useGrassDisc;
    }
    const vfxMats = vfxMatsRef.current;
    if (vfxMats) {
      const accentHex =
        characterId === 'aria_sky'
          ? 0x34d399
          : characterId === 'karsa_crimson'
            ? 0xf59e0b
            : characterId === 'raka_gold'
              ? 0xfacc15
              : characterId === 'luna_violet'
                ? 0xe0488e
                : characterId === 'nusa_teal'
                  ? 0xd62828
                  : 0x38bdf8;
      const haloHex =
        characterId === 'aria_sky'
          ? 0x2dd4bf
          : characterId === 'karsa_crimson'
            ? 0xfbbf24
            : characterId === 'raka_gold'
              ? 0x60a5fa
              : characterId === 'luna_violet'
                ? 0x7dd3fc
                : characterId === 'nusa_teal'
                  ? 0x4ade80
                  : 0x67e8f9;
      vfxMats.slash1.color.setHex(accentHex);
      vfxMats.spinHalo.color.setHex(haloHex);
      vfxMats.sparkAccent.color.setHex(accentHex);
    }
    const mats = pedestalMatsRef.current;
    if (mats) {
      const theme = PEDESTAL_THEMES[characterId];
      mats.base.color.setHex(theme.baseHex);
      mats.cap.color.setHex(theme.capHex);
      mats.accent.color.setHex(theme.accentHex);
      mats.accent.emissive.setHex(theme.accentHex);
      mats.ring.color.setHex(theme.accentHex);
      mats.ring.emissive.setHex(theme.accentHex);
    }
  }, [characterId]);

  return (
    <div
      ref={hostRef}
      title="Seret untuk memutar model 3D"
      className={`w-full cursor-grab active:cursor-grabbing ${className}`}
    />
  );
};
