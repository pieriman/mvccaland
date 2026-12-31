import * as THREE from 'three';
import { ThemeStyle } from '../types/config';
import { RISO_HEX, addInkEdges } from './materials';

export const UFO_PROXIMITY_RANGE_M = 28;
export const UFO_PROXIMITY_INITIAL_COOLDOWN_S = 18;
export const UFO_PROXIMITY_MIN_INTERVAL_S = 60;
export const UFO_PROXIMITY_MAX_INTERVAL_S = 90;
export const UFO_BUMP_PROBABILITY = 0.4;

export const UFO_DESCEND_DURATION_S = 1.4;
export const UFO_LIFT_DURATION_S = 3.6; // Total descend+lift = 5.0s
export const UFO_DEPART_DURATION_S = 1.2; // Total lock = 6.2s (~6s)
export const UFO_RETURN_WAIT_MIN_S = 20;
export const UFO_RETURN_WAIT_MAX_S = 30;
export const UFO_RETURN_DROP_DURATION_S = 2.4;
export const UFO_RETURN_DEPART_DURATION_S = 1.4;

export const UFO_BEAM_COLOR_HEX = 0xf4ff00;

export const UFO_RETURNED_COW_SCALE = 3.0;
export const UFO_MUTATED_ORANGE_HEX = '#FF5A00';
export const UFO_MUTATED_SPOT_PURPLE_HEX = '#8B00FF';

export const UFO_MUTATION_COLORS = {
  purple: '#A020F0',
  orange: UFO_MUTATED_ORANGE_HEX,
} as const;

export type UfoMutationColorHex =
  | typeof UFO_MUTATION_COLORS.purple
  | typeof UFO_MUTATION_COLORS.orange;

export type UfoPhase =
  | 'idle'
  | 'abduct_descend'
  | 'abduct_lift'
  | 'abduct_depart'
  | 'wait_return'
  | 'return_descend'
  | 'return_depart'
  | 'completed';

export interface UfoTriggerEligibilityContext {
  phase: UfoPhase;
  triggeredThisSession: boolean;
  mode: 'title' | 'playing' | 'modal';
  paused: boolean;
  heliPhase: string;
  ridingFerris: boolean;
}

export function canTriggerUfoEvent(ctx: UfoTriggerEligibilityContext): boolean {
  return (
    ctx.phase === 'idle' &&
    !ctx.triggeredThisSession &&
    ctx.mode === 'playing' &&
    !ctx.paused &&
    ctx.heliPhase === 'idle' &&
    !ctx.ridingFerris
  );
}

export function rollUfoBumpChance(rng: () => number = Math.random): boolean {
  return rng() < UFO_BUMP_PROBABILITY;
}

export function selectUfoMutationColor(rng: () => number = Math.random): UfoMutationColorHex {
  return rng() < 0.5 ? UFO_MUTATION_COLORS.purple : UFO_MUTATION_COLORS.orange;
}

export function computeUfoReturnWaitSeconds(rng: () => number = Math.random): number {
  const t = Math.max(0, Math.min(1, rng()));
  return UFO_RETURN_WAIT_MIN_S + t * (UFO_RETURN_WAIT_MAX_S - UFO_RETURN_WAIT_MIN_S);
}

export function computeNextProximityCooldownSeconds(rng: () => number = Math.random): number {
  const t = Math.max(0, Math.min(1, rng()));
  return (
    UFO_PROXIMITY_MIN_INTERVAL_S +
    t * (UFO_PROXIMITY_MAX_INTERVAL_S - UFO_PROXIMITY_MIN_INTERVAL_S)
  );
}

export interface HeavyLiftPose {
  height: number;
  tiltX: number;
  tiltZ: number;
  wobbleX: number;
  wobbleZ: number;
}

/**
 * Heavy struggling lift ("fatica nel sollevamento / a strattoni"):
 * Progresses upward against gravity with distinct heavy downward slips and side sway.
 */
export function computeHeavyAbductionLift(
  progress01: number,
  targetHeightM = 12.5
): HeavyLiftPose {
  const p = Math.max(0, Math.min(1, progress01));
  // Slow heavy start accelerating only near beam core
  const baseClimb = Math.pow(p, 1.18) * targetHeightM;

  // Periodic heavy "slip/jerk" envelope: 4 distinct struggling pulses that peak & drop slightly
  const pulse = p * 4.0;
  const frac = pulse - Math.floor(pulse);
  // Sharp heave upward followed by heavy sag downward before next pull (peaks mid-lift, fades at entry)
  const envelope = Math.sin(p * Math.PI);
  const jerkOffset =
    (Math.sin(frac * Math.PI * 2 - 0.6) * 0.65 - (frac > 0.68 ? (frac - 0.68) * 3.1 : 0)) *
    1.15 *
    envelope;

  const height = Math.max(0, Math.min(targetHeightM + 0.5, baseClimb + jerkOffset));
  const tiltX = Math.sin(p * Math.PI * 9.5) * 0.24 * (0.45 + 0.55 * envelope);
  const tiltZ = Math.cos(p * Math.PI * 7.2) * 0.28 * (0.45 + 0.55 * envelope);
  const wobbleX = Math.sin(p * Math.PI * 6.0) * 0.34 * envelope;
  const wobbleZ = Math.cos(p * Math.PI * 5.2) * 0.34 * envelope;

  return { height, tiltX, tiltZ, wobbleX, wobbleZ };
}

export interface PanoramicCameraTarget {
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
}

/**
 * Computes an unobstructed panoramic camera pose framing BOTH the targeted cow on the ground
 * and the descending 1960s saucer overhead, clamped strictly above surrounding terrain.
 */
export function computeUfoPanoramicCameraTarget(
  carPos: { x: number; y: number; z: number },
  cowPos: { x: number; y: number; z: number },
  ufoPos: { x: number; y: number; z: number },
  getGroundY: (x: number, z: number) => number
): PanoramicCameraTarget {
  // Direction from cow toward car (gives a natural cinematic side-rear three-quarter angle)
  let dirX = carPos.x - cowPos.x;
  let dirZ = carPos.z - cowPos.z;
  const d = Math.hypot(dirX, dirZ);
  if (d > 0.4) {
    dirX /= d;
    dirZ /= d;
  } else {
    dirX = 0.65;
    dirZ = 0.76;
  }

  // Rotate ~42° off the car-cow axis so both cow+beam, UFO saucer, and foreground scenery sit cleanly in frame
  const angle = 0.74;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const sideX = dirX * cosA - dirZ * sinA;
  const sideZ = dirX * sinA + dirZ * cosA;

  const dist = Math.max(20, Math.min(27, d + 12));
  const camX = cowPos.x + sideX * dist;
  const camZ = cowPos.z + sideZ * dist;
  const groundAtCam = getGroundY(camX, camZ);
  const desiredHeight = Math.max(cowPos.y + 6.2, ufoPos.y * 0.42 + cowPos.y * 0.58 + 2.8);
  const camY = Math.max(groundAtCam + 2.4, desiredHeight);

  const lookX = cowPos.x * 0.78 + ufoPos.x * 0.22;
  const lookZ = cowPos.z * 0.78 + ufoPos.z * 0.22;
  const lookY = Math.max(cowPos.y + 3.8, (cowPos.y + ufoPos.y) * 0.48);

  return { camX, camY, camZ, lookX, lookY, lookZ };
}

export interface UfoSaucerRig {
  group: THREE.Group;
  saucerBodyGroup: THREE.Group;
  portholeRing: THREE.Group;
  beamGroup: THREE.Group;
  beamOuterMesh: THREE.Mesh;
  beamInnerMesh: THREE.Mesh;
  beamLight: THREE.PointLight;
  applyTheme: (theme: ThemeStyle) => void;
}

/**
 * Builds an iconic 1960s retro sci-fi flying saucer (metallic silver hull, translucent cyan
 * dome with interior console, spinning colored rim portholes, ball-tipped chrome antenna,
 * underside emitter ring, and glowing #F4FF00 tractor beam cones).
 */
export function buildUfoSaucerRig(): UfoSaucerRig {
  const group = new THREE.Group();
  group.visible = false;

  const saucerBodyGroup = new THREE.Group();
  group.add(saucerBodyGroup);

  // 1. Metallic silver discus hull via LatheGeometry
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xd8e0ea,
    metalness: 0.84,
    roughness: 0.22,
  });
  const hullProfile = [
    new THREE.Vector2(0.0, -0.78),
    new THREE.Vector2(1.45, -0.74),
    new THREE.Vector2(2.7, -0.45),
    new THREE.Vector2(4.45, -0.1),
    new THREE.Vector2(4.7, 0.04),
    new THREE.Vector2(4.35, 0.2),
    new THREE.Vector2(2.55, 0.62),
    new THREE.Vector2(1.72, 0.76),
    new THREE.Vector2(0.0, 0.78),
  ];
  const hullGeo = new THREE.LatheGeometry(hullProfile, 28);
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = true;
  addInkEdges(hullMesh, 22);
  saucerBodyGroup.add(hullMesh);

  // 2. Underside dark metallic tractor emitter ring & bright emitter lens
  const emitterCollarMat = new THREE.MeshStandardMaterial({
    color: 0x2a3240,
    metalness: 0.65,
    roughness: 0.38,
  });
  const emitterCollar = new THREE.Mesh(
    new THREE.TorusGeometry(1.38, 0.2, 10, 24),
    emitterCollarMat
  );
  emitterCollar.rotation.x = Math.PI / 2;
  emitterCollar.position.y = -0.74;
  addInkEdges(emitterCollar, 24);
  saucerBodyGroup.add(emitterCollar);

  const emitterLensMat = new THREE.MeshStandardMaterial({
    color: UFO_BEAM_COLOR_HEX,
    emissive: UFO_BEAM_COLOR_HEX,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const emitterLens = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.05, 0.16, 20),
    emitterLensMat
  );
  emitterLens.position.y = -0.76;
  saucerBodyGroup.add(emitterLens);

  // 3. Translucent cyan 1960s cockpit bubble dome + retro interior ring
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0x72e6ff,
    emissive: 0x1e95c4,
    emissiveIntensity: 0.35,
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.62,
  });
  const domeMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.78, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    domeMat
  );
  domeMesh.position.y = 0.62;
  addInkEdges(domeMesh, 28);
  saucerBodyGroup.add(domeMesh);

  const cockpitCoreMat = new THREE.MeshStandardMaterial({
    color: 0xff48b0,
    emissive: 0xff48b0,
    emissiveIntensity: 0.9,
    roughness: 0.35,
  });
  const cockpitCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.85, 0.55, 12),
    cockpitCoreMat
  );
  cockpitCore.position.y = 0.92;
  saucerBodyGroup.add(cockpitCore);

  // 4. Top retro chrome mast + sphere antenna
  const antennaMat = new THREE.MeshStandardMaterial({
    color: 0xedf2f8,
    metalness: 0.9,
    roughness: 0.16,
  });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 1.35, 10), antennaMat);
  mast.position.y = 2.65;
  addInkEdges(mast, 24);
  saucerBodyGroup.add(mast);

  const tipMat = new THREE.MeshStandardMaterial({
    color: 0xf4ff00,
    emissive: 0xf4ff00,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  const tipBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), tipMat);
  tipBall.position.y = 3.42;
  addInkEdges(tipBall, 26);
  saucerBodyGroup.add(tipBall);

  // 5. Spinning 10 colored rim portholes around saucer perimeter
  const portholeRing = new THREE.Group();
  saucerBodyGroup.add(portholeRing);
  const portholePalette = [0xf4ff00, 0xff48b0, 0x00e5ff, 0xff5f1f, 0x42f59b];
  const portholeMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const hex = portholePalette[i % portholePalette.length];
    const pMat = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 1.25,
      roughness: 0.25,
    });
    portholeMats.push(pMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), pMat);
    bulb.position.set(Math.cos(a) * 4.32, 0.08, Math.sin(a) * 4.32);
    addInkEdges(bulb, 30);
    portholeRing.add(bulb);
  }

  // 6. Fluorescent yellow conical tractor beam (#F4FF00) — NO ink edges on beam!
  const beamGroup = new THREE.Group();
  beamGroup.position.y = -0.78;
  beamGroup.visible = false;
  group.add(beamGroup);

  const outerBeamGeo = new THREE.ConeGeometry(4.1, 1, 24, 1, true);
  outerBeamGeo.translate(0, -0.5, 0); // Apex at y=0 (saucer belly), base at y=-1
  const outerBeamMat = new THREE.MeshBasicMaterial({
    color: UFO_BEAM_COLOR_HEX,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beamOuterMesh = new THREE.Mesh(outerBeamGeo, outerBeamMat);
  beamGroup.add(beamOuterMesh);

  const innerBeamGeo = new THREE.ConeGeometry(2.35, 1, 20, 1, true);
  innerBeamGeo.translate(0, -0.5, 0);
  const innerBeamMat = new THREE.MeshBasicMaterial({
    color: 0xfaff7a,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beamInnerMesh = new THREE.Mesh(innerBeamGeo, innerBeamMat);
  beamGroup.add(beamInnerMesh);

  const beamLight = new THREE.PointLight(UFO_BEAM_COLOR_HEX, 0, 28, 1.4);
  beamLight.position.set(0, -2.5, 0);
  beamGroup.add(beamLight);

  const applyTheme = (theme: ThemeStyle) => {
    const isRiso = theme === 'riso';
    hullMat.color.setHex(isRiso ? 0xe8e4dc : 0xd8e0ea);
    hullMat.metalness = isRiso ? 0.12 : 0.84;
    hullMat.roughness = isRiso ? 0.65 : 0.22;

    emitterCollarMat.color.setHex(isRiso ? RISO_HEX.ink : 0x2a3240);
    emitterCollarMat.metalness = isRiso ? 0.05 : 0.65;
    emitterCollarMat.roughness = isRiso ? 0.78 : 0.38;

    domeMat.color.setHex(isRiso ? RISO_HEX.blue : 0x72e6ff);
    domeMat.emissive.setHex(isRiso ? RISO_HEX.blue : 0x1e95c4);
    domeMat.emissiveIntensity = isRiso ? 0.18 : 0.35;
    domeMat.metalness = isRiso ? 0.05 : 0.18;
    domeMat.roughness = isRiso ? 0.42 : 0.14;

    antennaMat.color.setHex(isRiso ? RISO_HEX.paper : 0xedf2f8);
    antennaMat.metalness = isRiso ? 0.1 : 0.9;
    antennaMat.roughness = isRiso ? 0.68 : 0.16;

    for (const pm of portholeMats) {
      pm.emissiveIntensity = isRiso ? 0.55 : 1.25;
    }
    outerBeamMat.opacity = isRiso ? 0.4 : 0.34;
    innerBeamMat.opacity = isRiso ? 0.52 : 0.48;
  };

  return {
    group,
    saucerBodyGroup,
    portholeRing,
    beamGroup,
    beamOuterMesh,
    beamInnerMesh,
    beamLight,
    applyTheme,
  };
}

export interface UfoAbductionHooks {
  getCowPositions: () => { x: number; z: number }[];
  getGroundY: (x: number, z: number) => number;
  setCowAbductionState: (
    index: number,
    pose: {
      abducted: boolean;
      x?: number;
      y?: number;
      z?: number;
      tiltX?: number;
      tiltZ?: number;
      visible?: boolean;
      scale?: number;
    }
  ) => void;
  mutateCowPermanently: (index: number, hexColor: UfoMutationColorHex) => void;
  startTheremin: (mode: 'abduct' | 'return') => void;
  stopTheremin: () => void;
  playCowMoo: (force?: boolean) => void;
}

export interface UfoUpdateContext {
  mode: 'title' | 'playing' | 'modal';
  paused: boolean;
  heliPhase: string;
  ridingFerris: boolean;
  carX: number;
  carY: number;
  carZ: number;
}

export class UfoAbductionController {
  public readonly group: THREE.Group;
  private readonly rig: UfoSaucerRig;
  private readonly hooks: UfoAbductionHooks;
  private readonly rng: () => number;

  private phase: UfoPhase = 'idle';
  private phaseTimer = 0;
  private triggeredThisSession = false;
  private proximityCooldown = UFO_PROXIMITY_INITIAL_COOLDOWN_S;

  private targetCowIndex = -1;
  private anchorX = 0;
  private anchorZ = 0;
  private anchorGroundY = 0;
  private returnWaitDuration = 24;
  private mooTimer = 0;
  private mutatedColor: UfoMutationColorHex | null = null;
  private hoverHeight = 13.5;

  private ufoPos = { x: 0, y: 40, z: 0 };
  private currentTheme: ThemeStyle = 'rally';

  constructor(hooks: UfoAbductionHooks, rng: () => number = Math.random) {
    this.hooks = hooks;
    this.rng = rng;
    this.rig = buildUfoSaucerRig();
    this.group = this.rig.group;
    this.syncBodyDataset();
  }

  public getPhase(): UfoPhase {
    return this.phase;
  }

  public hasTriggeredThisSession(): boolean {
    return this.triggeredThisSession;
  }

  public getMutatedColor(): UfoMutationColorHex | null {
    return this.mutatedColor;
  }

  public areControlsLocked(): boolean {
    return (
      this.phase === 'abduct_descend' ||
      this.phase === 'abduct_lift' ||
      this.phase === 'abduct_depart' ||
      this.phase === 'return_descend' ||
      this.phase === 'return_depart'
    );
  }

  public hasCameraOverride(): boolean {
    return this.areControlsLocked();
  }

  public applyTheme(theme: ThemeStyle): void {
    this.currentTheme = theme;
    this.rig.applyTheme(theme);
  }

  public getCameraTarget(carPos: { x: number; y: number; z: number }): PanoramicCameraTarget {
    let cowY = this.anchorGroundY;
    if (this.phase === 'abduct_lift') {
      const liftProgress = Math.min(1, this.phaseTimer / UFO_LIFT_DURATION_S);
      cowY = this.anchorGroundY + computeHeavyAbductionLift(liftProgress, this.hoverHeight - 1.0).height;
    } else if (this.phase === 'abduct_depart') {
      cowY = this.anchorGroundY + computeHeavyAbductionLift(1, this.hoverHeight - 1.0).height;
    } else if (this.phase === 'return_descend') {
      const p = Math.min(1, this.phaseTimer / UFO_RETURN_DROP_DURATION_S);
      const dropP = p >= 0.3 ? Math.min(1, (p - 0.3) / 0.65) : 0;
      cowY = this.anchorGroundY + (1 - dropP) * (this.hoverHeight - 1.2);
    }
    return computeUfoPanoramicCameraTarget(
      carPos,
      { x: this.anchorX, y: cowY, z: this.anchorZ },
      this.ufoPos,
      this.hooks.getGroundY
    );
  }

  public tryTriggerOnCowBump(cowIndex: number, ctx: UfoUpdateContext): boolean {
    if (
      !canTriggerUfoEvent({
        phase: this.phase,
        triggeredThisSession: this.triggeredThisSession,
        mode: ctx.mode,
        paused: ctx.paused,
        heliPhase: ctx.heliPhase,
        ridingFerris: ctx.ridingFerris,
      })
    ) {
      return false;
    }
    if (!rollUfoBumpChance(this.rng)) {
      return false;
    }
    return this.startAbduction(cowIndex);
  }

  public update(dt: number, ctx: UfoUpdateContext): void {
    if (ctx.paused) return;

    // Spin saucer rim & gentle hovering tilt whenever visible
    if (this.rig.group.visible) {
      this.rig.portholeRing.rotation.y += dt * 3.4;
      this.rig.saucerBodyGroup.rotation.z = Math.sin(this.phaseTimer * 3.1) * 0.05;
      this.rig.saucerBodyGroup.rotation.x = Math.cos(this.phaseTimer * 2.4) * 0.04;
    }

    if (this.phase === 'idle') {
      if (
        !canTriggerUfoEvent({
          phase: this.phase,
          triggeredThisSession: this.triggeredThisSession,
          mode: ctx.mode,
          paused: ctx.paused,
          heliPhase: ctx.heliPhase,
          ridingFerris: ctx.ridingFerris,
        })
      ) {
        return;
      }

      this.proximityCooldown = Math.max(0, this.proximityCooldown - dt);
      if (this.proximityCooldown <= 0) {
        const cows = this.hooks.getCowPositions();
        let bestIdx = -1;
        let bestDist = UFO_PROXIMITY_RANGE_M;
        for (let i = 0; i < cows.length; i++) {
          const d = Math.hypot(ctx.carX - cows[i].x, ctx.carZ - cows[i].z);
          if (d <= bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        if (bestIdx !== -1 && Math.abs(ctx.carY - this.hooks.getGroundY(ctx.carX, ctx.carZ)) < 4.5) {
          this.startAbduction(bestIdx);
        } else {
          // Small retry delay so proximity check stays natural
          this.proximityCooldown = 4.5;
        }
      }
      return;
    }

    this.phaseTimer += dt;

    if (this.phase === 'abduct_descend') {
      const p = Math.min(1, this.phaseTimer / UFO_DESCEND_DURATION_S);
      const ease = 1 - Math.pow(1 - p, 3);
      const startY = this.anchorGroundY + 58;
      const targetY = this.anchorGroundY + this.hoverHeight;
      this.ufoPos = {
        x: this.anchorX + Math.sin(p * Math.PI) * 3.2 * (1 - p),
        y: startY + (targetY - startY) * ease,
        z: this.anchorZ + Math.cos(p * Math.PI) * 2.4 * (1 - p),
      };
      this.rig.group.position.set(this.ufoPos.x, this.ufoPos.y, this.ufoPos.z);

      // Illuminate tractor beam smoothly as saucer arrives overhead
      this.updateBeamGeometry(p > 0.35, (p - 0.35) / 0.65);

      if (p >= 1) {
        this.transitionTo('abduct_lift');
        this.mooTimer = 0.05;
      }
      return;
    }

    if (this.phase === 'abduct_lift') {
      const p = Math.min(1, this.phaseTimer / UFO_LIFT_DURATION_S);
      const bob = Math.sin(this.phaseTimer * 3.6) * 0.28;
      this.ufoPos = {
        x: this.anchorX,
        y: this.anchorGroundY + this.hoverHeight + bob,
        z: this.anchorZ,
      };
      this.rig.group.position.set(this.ufoPos.x, this.ufoPos.y, this.ufoPos.z);
      this.updateBeamGeometry(true, 0.85 + 0.15 * Math.sin(this.phaseTimer * 18));

      const lift = computeHeavyAbductionLift(p, this.hoverHeight - 1.1);
      const cowScale = p > 0.84 ? Math.max(0.18, 1 - (p - 0.84) / 0.16) : 1.0;

      this.hooks.setCowAbductionState(this.targetCowIndex, {
        abducted: true,
        x: this.anchorX + lift.wobbleX,
        y: this.anchorGroundY + lift.height,
        z: this.anchorZ + lift.wobbleZ,
        tiltX: lift.tiltX,
        tiltZ: lift.tiltZ,
        visible: true,
        scale: cowScale,
      });

      this.mooTimer -= dt;
      if (this.mooTimer <= 0 && p < 0.88) {
        this.hooks.playCowMoo(true);
        this.mooTimer = 0.95;
      }

      if (p >= 1) {
        // Sucked inside saucer! Hide cow, shut off beam, and blast away
        this.hooks.setCowAbductionState(this.targetCowIndex, {
          abducted: true,
          visible: false,
          scale: 1,
          tiltX: 0,
          tiltZ: 0,
        });
        this.updateBeamGeometry(false, 0);
        this.transitionTo('abduct_depart');
      }
      return;
    }

    if (this.phase === 'abduct_depart') {
      const p = Math.min(1, this.phaseTimer / UFO_DEPART_DURATION_S);
      const ease = p * p * p;
      this.ufoPos = {
        x: this.anchorX + ease * 42,
        y: this.anchorGroundY + this.hoverHeight + ease * 96,
        z: this.anchorZ - ease * 36,
      };
      this.rig.group.position.set(this.ufoPos.x, this.ufoPos.y, this.ufoPos.z);
      this.updateBeamGeometry(false, 0);

      if (p >= 1) {
        this.rig.group.visible = false;
        this.hooks.stopTheremin();
        this.returnWaitDuration = computeUfoReturnWaitSeconds(this.rng);
        this.transitionTo('wait_return');
      }
      return;
    }

    if (this.phase === 'wait_return') {
      if (this.phaseTimer >= this.returnWaitDuration) {
        // Always drop the mutated cow near the player's current car location!
        const dropAngle = this.rng() * Math.PI * 2;
        const dropDist = 11.5 + this.rng() * 4.5;
        let nextX = ctx.carX + Math.cos(dropAngle) * dropDist;
        let nextZ = ctx.carZ + Math.sin(dropAngle) * dropDist;
        let nextY = this.hooks.getGroundY(nextX, nextZ);
        // Probe a few radial candidates if the chosen spot happens to sit over deep water
        if (nextY < 0.25) {
          for (let attempt = 1; attempt <= 6; attempt++) {
            const ang = dropAngle + (attempt * Math.PI) / 3;
            const cx = ctx.carX + Math.cos(ang) * dropDist;
            const cz = ctx.carZ + Math.sin(ang) * dropDist;
            const cy = this.hooks.getGroundY(cx, cz);
            if (cy >= 0.25) {
              nextX = cx;
              nextZ = cz;
              nextY = cy;
              break;
            }
          }
          if (nextY < 0.25) {
            nextX = ctx.carX;
            nextZ = ctx.carZ + 8;
            nextY = Math.max(0.35, ctx.carY);
          }
        }
        this.anchorX = nextX;
        this.anchorZ = nextZ;
        this.anchorGroundY = nextY;
        this.ufoPos = { x: nextX, y: nextY + 52, z: nextZ };
        this.rig.group.position.set(this.ufoPos.x, this.ufoPos.y, this.ufoPos.z);

        // Mutate the cow permanently to fluorescent orange (#FF5A00) with purple spots right before drop
        this.mutatedColor = UFO_MUTATED_ORANGE_HEX;
        this.hooks.mutateCowPermanently(this.targetCowIndex, this.mutatedColor);
        this.rig.group.visible = true;
        this.mooTimer = 0;
        this.hooks.startTheremin('return');
        this.transitionTo('return_descend');
      }
      return;
    }

    if (this.phase === 'return_descend') {
      const p = Math.min(1, this.phaseTimer / UFO_RETURN_DROP_DURATION_S);
      // 0..0.35 saucer swoops down; 0.35..0.95 beam lowers mutated cow to ground
      const arrive = Math.min(1, p / 0.35);
      const arriveEase = 1 - Math.pow(1 - arrive, 2.5);
      const startY = this.anchorGroundY + 52;
      const returnHoverHeight = this.hoverHeight + 4.8;
      const hoverY = this.anchorGroundY + returnHoverHeight;
      this.ufoPos = {
        x: this.anchorX,
        y: startY + (hoverY - startY) * arriveEase,
        z: this.anchorZ,
      };
      this.rig.group.position.set(this.ufoPos.x, this.ufoPos.y, this.ufoPos.z);

      if (p >= 0.3) {
        const dropP = Math.min(1, (p - 0.3) / 0.65);
        this.updateBeamGeometry(true, 0.9);
        const dropY = this.anchorGroundY + (1 - dropP) * (returnHoverHeight - 4.2);
        const cowScale =
          dropP < 0.25
            ? 0.45 + (dropP / 0.25) * (UFO_RETURNED_COW_SCALE - 0.45)
            : UFO_RETURNED_COW_SCALE;
        this.hooks.setCowAbductionState(this.targetCowIndex, {
          abducted: true,
          x: this.anchorX,
          y: dropY,
          z: this.anchorZ,
          tiltX: Math.sin(dropP * Math.PI * 3) * 0.08 * (1 - dropP),
          tiltZ: 0,
          visible: true,
          scale: cowScale,
        });
        if (dropP > 0.85 && this.mooTimer <= 0) {
          this.hooks.playCowMoo(true);
          this.mooTimer = 2.0;
        }
      } else {
        this.updateBeamGeometry(false, 0);
      }

      if (p >= 1) {
        // Set giant 3x mutated cow cleanly back onto meadow grass, mutated permanently!
        this.hooks.setCowAbductionState(this.targetCowIndex, {
          abducted: false,
          x: this.anchorX,
          y: this.anchorGroundY,
          z: this.anchorZ,
          tiltX: 0,
          tiltZ: 0,
          visible: true,
          scale: UFO_RETURNED_COW_SCALE,
        });
        this.updateBeamGeometry(false, 0);
        this.transitionTo('return_depart');
      }
      return;
    }

    if (this.phase === 'return_depart') {
      const p = Math.min(1, this.phaseTimer / UFO_RETURN_DEPART_DURATION_S);
      const ease = p * p * p;
      const returnHoverHeight = this.hoverHeight + 4.8;
      this.ufoPos = {
        x: this.anchorX - ease * 38,
        y: this.anchorGroundY + returnHoverHeight + ease * 95,
        z: this.anchorZ + ease * 32,
      };
      this.rig.group.position.set(this.ufoPos.x, this.ufoPos.y, this.ufoPos.z);
      if (p >= 1) {
        this.rig.group.visible = false;
        this.hooks.stopTheremin();
        this.transitionTo('completed');
      }
    }
  }

  private startAbduction(cowIndex: number): boolean {
    const cows = this.hooks.getCowPositions();
    const cow = cows[cowIndex];
    if (!cow) return false;

    this.triggeredThisSession = true;
    this.targetCowIndex = cowIndex;
    this.anchorX = cow.x;
    this.anchorZ = cow.z;
    this.anchorGroundY = this.hooks.getGroundY(cow.x, cow.z);
    this.proximityCooldown = computeNextProximityCooldownSeconds(this.rng);
    this.mooTimer = 0.2;

    this.hooks.setCowAbductionState(cowIndex, {
      abducted: true,
      x: this.anchorX,
      y: this.anchorGroundY,
      z: this.anchorZ,
      tiltX: 0,
      tiltZ: 0,
      visible: true,
      scale: 1,
    });

    this.rig.applyTheme(this.currentTheme);
    this.rig.group.visible = true;
    this.updateBeamGeometry(false, 0);
    this.hooks.startTheremin('abduct');
    this.transitionTo('abduct_descend');
    return true;
  }

  private transitionTo(next: UfoPhase): void {
    this.phase = next;
    this.phaseTimer = 0;
    this.syncBodyDataset();
  }

  private updateBeamGeometry(visible: boolean, intensity01: number): void {
    const clamped = Math.max(0, Math.min(1, intensity01));
    const show = visible && clamped > 0.02;
    this.rig.beamGroup.visible = show;
    if (!show) {
      this.rig.beamLight.intensity = 0;
      return;
    }

    const spanY = Math.max(2.0, this.ufoPos.y - 0.78 - this.anchorGroundY + 0.15);
    this.rig.beamOuterMesh.scale.set(1, spanY, 1);
    this.rig.beamInnerMesh.scale.set(1, spanY, 1);
    (this.rig.beamOuterMesh.material as THREE.MeshBasicMaterial).opacity = 0.34 * clamped;
    (this.rig.beamInnerMesh.material as THREE.MeshBasicMaterial).opacity = 0.5 * clamped;
    this.rig.beamLight.intensity = 18 * clamped;
  }

  private syncBodyDataset(): void {
    if (typeof document === 'undefined' || !document.body) return;
    document.body.dataset.ufoPhase = this.phase;
    document.body.dataset.ufoLocked = this.areControlsLocked() ? 'true' : 'false';
    if (this.mutatedColor) {
      document.body.dataset.ufoMutatedColor = this.mutatedColor;
    }
  }

  public dispose(): void {
    this.hooks.stopTheremin();
    this.rig.group.visible = false;
    this.updateBeamGeometry(false, 0);
  }
}

export function createUfoAbductionController(
  hooks: UfoAbductionHooks,
  rng: () => number = Math.random
): UfoAbductionController {
  return new UfoAbductionController(hooks, rng);
}
