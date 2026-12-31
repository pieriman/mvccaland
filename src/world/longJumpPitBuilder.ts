import * as THREE from 'three';
import { ThemeStyle } from '../types/config';
import { RISO_HEX, addInkEdges } from './materials';
import { groundHeightAt } from './terrainMath';

/**
 * Coordinates for the Olympic Long-Jump ramp & sand pit relocated to a wide,
 * flat, conflict-free meadow (29m+ clear of roads, soccer pitch, and buildings).
 */
export const LONG_JUMP_PIT = {
  centerX: 50,
  rampStartX: 50,
  rampCenterZ: 58,
  rampHalfWidth: 3.2,
  rampLipZ: 62.75, // High crest of the relocated yellow jump ramp (take-off board)
  zStart: 63.4,
  zEnd: 99.4,
  widthX: 10.6,
  lengthZ: 36.0,
} as const;

export function isPointInLongJumpSand(x: number, z: number, margin = 0): boolean {
  const halfW = LONG_JUMP_PIT.widthX * 0.5 + margin;
  return (
    Math.abs(x - LONG_JUMP_PIT.centerX) <= halfW &&
    z >= LONG_JUMP_PIT.zStart - margin &&
    z <= LONG_JUMP_PIT.zEnd + margin
  );
}

export interface OlympicJumpScoreInput {
  entrySpeedMps: number;
  headingYawRad: number;
  lateralOffsetM: number;
  rampHalfWidthM?: number;
}

export interface OlympicJumpScoreResult {
  speedScore01: number;
  alignmentScore01: number;
  centerScore01: number;
  combinedQuality01: number;
  /** Extra upward launch impulse velocity (m/s) applied at the lip for straight, centered, fast jumps. */
  boostUpY: number;
  /** Extra forward (+Z) launch velocity (m/s) rewarding clean alignment and centering. */
  boostForwardZ: number;
  qualityLabel: 'PERFETTO' | 'OTTIMO' | 'BUONO' | 'STORTA';
}

/**
 * Evaluates jump quality from approach speed, heading straightness (relative to +Z),
 * and lateral centering on the ramp width so faster, straighter, centered jumps fly farther.
 */
export function computeOlympicJumpScore(input: OlympicJumpScoreInput): OlympicJumpScoreResult {
  const halfW = Math.max(1.0, input.rampHalfWidthM ?? LONG_JUMP_PIT.rampHalfWidth);
  const speedScore01 = Math.max(0, Math.min(1, (input.entrySpeedMps - 5) / 28));
  // Heading 0 = straight +Z south toward the sand pit; cos(yaw)=1 straight, <=0 crooked/backward
  const alignmentCos = Math.max(0, Math.cos(input.headingYawRad));
  const alignmentScore01 = Math.pow(alignmentCos, 2.2);
  const centerRatio = Math.max(0, Math.min(1, Math.abs(input.lateralOffsetM) / halfW));
  const centerScore01 = 1 - centerRatio * 0.9;

  const combinedQuality01 = speedScore01 * (0.18 + 0.44 * alignmentScore01 + 0.38 * centerScore01);
  const qualityLabel: OlympicJumpScoreResult['qualityLabel'] =
    alignmentScore01 < 0.65 || speedScore01 < 0.25
      ? 'STORTA'
      : alignmentScore01 >= 0.88 && centerScore01 >= 0.82 && speedScore01 >= 0.55
        ? 'PERFETTO'
        : combinedQuality01 >= 0.60
          ? 'OTTIMO'
          : combinedQuality01 >= 0.34
            ? 'BUONO'
            : 'STORTA';

  return {
    speedScore01,
    alignmentScore01,
    centerScore01,
    combinedQuality01,
    boostUpY: combinedQuality01 * 5.2,
    boostForwardZ: combinedQuality01 * 7.8,
    qualityLabel,
  };
}

export interface LongJumpScoredEvent {
  distanceM: number;
  isRecord: boolean;
  entrySpeedKmh: number;
  alignmentPct: number;
  qualityLabel: OlympicJumpScoreResult['qualityLabel'];
}

export interface LongJumpPitCallbacks {
  onJumpLaunch?: (boostForwardZ: number, boostUpY: number) => void;
  onJumpScored?: (evt: LongJumpScoredEvent) => void;
}

export interface LongJumpPitBuildResult {
  group: THREE.Group;
  update: (
    dt: number,
    carX: number,
    carY: number,
    carZ: number,
    carYaw: number,
    carGrounded: boolean,
    carSpeedMps: number
  ) => void;
  applyTheme: (theme: ThemeStyle) => void;
}

const TEX_W = 512;
const TEX_H = 1024;

export function buildLongJumpPit(
  initialTheme: ThemeStyle,
  callbacks: LongJumpPitCallbacks = {}
): LongJumpPitBuildResult {
  const isRiso = initialTheme === 'riso';
  const group = new THREE.Group();
  group.name = 'olympic_long_jump_pit';

  const baseY = groundHeightAt(LONG_JUMP_PIT.centerX, LONG_JUMP_PIT.zStart + 6);
  const cx = LONG_JUMP_PIT.centerX;
  const cz = (LONG_JUMP_PIT.zStart + LONG_JUMP_PIT.zEnd) * 0.5;
  const pitW = LONG_JUMP_PIT.widthX;
  const pitL = LONG_JUMP_PIT.lengthZ;

  // Dynamic sand bed canvas for realistic tire tracks & raked clear animation
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = TEX_W;
  baseCanvas.height = TEX_H;
  const bCtx = baseCanvas.getContext('2d')!;

  const drawCleanSand = (theme: ThemeStyle) => {
    const r = theme === 'riso';
    bCtx.fillStyle = r ? '#ebdcb9' : '#d8be89';
    bCtx.fillRect(0, 0, TEX_W, TEX_H);

    // Fine raked longitudinal grooves typical of an Olympic sand pit
    for (let x = 0; x < TEX_W; x += 6) {
      bCtx.fillStyle = x % 12 === 0 ? 'rgba(130, 94, 48, 0.08)' : 'rgba(255, 246, 224, 0.1)';
      bCtx.fillRect(x, 0, 2, TEX_H);
    }

    // Subtle organic sand grain speckles (deterministic)
    let seed = 9311;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 4200; i++) {
      const sx = rand() * TEX_W;
      const sy = rand() * TEX_H;
      const sz = 1 + rand() * 2.2;
      bCtx.fillStyle =
        rand() > 0.5
          ? `rgba(118, 82, 36, ${0.06 + rand() * 0.12})`
          : `rgba(255, 248, 228, ${0.08 + rand() * 0.12})`;
      bCtx.fillRect(sx, sy, sz, sz);
    }

    // Soft darkened edge shading near the wooden pit curb
    const gradX = bCtx.createLinearGradient(0, 0, TEX_W, 0);
    gradX.addColorStop(0, 'rgba(98, 68, 32, 0.25)');
    gradX.addColorStop(0.06, 'rgba(98, 68, 32, 0)');
    gradX.addColorStop(0.94, 'rgba(98, 68, 32, 0)');
    gradX.addColorStop(1, 'rgba(98, 68, 32, 0.25)');
    bCtx.fillStyle = gradX;
    bCtx.fillRect(0, 0, TEX_W, TEX_H);
  };
  drawCleanSand(initialTheme);

  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = TEX_W;
  sandCanvas.height = TEX_H;
  const sCtx = sandCanvas.getContext('2d')!;
  sCtx.drawImage(baseCanvas, 0, 0);

  const sandTex = new THREE.CanvasTexture(sandCanvas);
  sandTex.colorSpace = THREE.SRGBColorSpace;
  sandTex.needsUpdate = true;

  const sandMat = new THREE.MeshStandardMaterial({
    map: sandTex,
    roughness: 0.96,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const sandMesh = new THREE.Mesh(new THREE.PlaneGeometry(pitW, pitL), sandMat);
  sandMesh.rotation.x = -Math.PI / 2;
  sandMesh.position.set(cx, baseY + 0.08, cz);
  sandMesh.receiveShadow = true;
  group.add(sandMesh);

  // Subtle approach runway strip ("corsia di rincorsa") with center guide line to help players line up straight!
  const runwayY = groundHeightAt(cx, LONG_JUMP_PIT.rampCenterZ - 9) + 0.06;
  const runwayMat = new THREE.MeshStandardMaterial({
    color: 0xc2493b,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const runwayMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 16.0), runwayMat);
  runwayMesh.rotation.x = -Math.PI / 2;
  runwayMesh.position.set(cx, runwayY, LONG_JUMP_PIT.rampCenterZ - 12.2);
  group.add(runwayMesh);

  const guideLineMat = new THREE.MeshBasicMaterial({
    color: 0xfaf7f0,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const centerGuide = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 15.0), guideLineMat);
  centerGuide.rotation.x = -Math.PI / 2;
  centerGuide.position.set(cx, runwayY + 0.02, LONG_JUMP_PIT.rampCenterZ - 12.2);
  group.add(centerGuide);

  for (const sgn of [-1, 1]) {
    const sideGuide = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 15.6), guideLineMat);
    sideGuide.rotation.x = -Math.PI / 2;
    sideGuide.position.set(cx + sgn * 3.1, runwayY + 0.02, LONG_JUMP_PIT.rampCenterZ - 12.2);
    group.add(sideGuide);
  }

  // Olympic sand frame curbs around left, right, and far end
  const curbMat = new THREE.MeshStandardMaterial({
    color: isRiso ? RISO_HEX.paper : 0xf4f1ea,
    roughness: 0.72,
  });
  const curbH = 0.24;
  const curbT = 0.36;
  for (const sgn of [-1, 1]) {
    const sideCurb = new THREE.Mesh(new THREE.BoxGeometry(curbT, curbH, pitL + curbT), curbMat);
    sideCurb.position.set(cx + sgn * (pitW * 0.5 + curbT * 0.5), baseY + curbH * 0.4, cz);
    addInkEdges(sideCurb, 30);
    group.add(sideCurb);
  }
  const endCurb = new THREE.Mesh(new THREE.BoxGeometry(pitW + curbT * 2, curbH, curbT), curbMat);
  endCurb.position.set(cx, baseY + curbH * 0.4, LONG_JUMP_PIT.zEnd + curbT * 0.5);
  addInkEdges(endCurb, 30);
  group.add(endCurb);

  // Take-off Board ("punto di battuta") right at the launch lip edge + plasticine red foul indicator strip
  const boardWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f0, roughness: 0.55 });
  const boardRedMat = new THREE.MeshStandardMaterial({ color: 0xd92626, roughness: 0.55 });
  const takeoffY = groundHeightAt(cx, LONG_JUMP_PIT.rampLipZ) + 0.06;

  const whiteBoard = new THREE.Mesh(new THREE.BoxGeometry(pitW - 0.6, 0.14, 0.85), boardWhiteMat);
  whiteBoard.position.set(cx, takeoffY, LONG_JUMP_PIT.zStart - 0.5);
  addInkEdges(whiteBoard, 28);
  group.add(whiteBoard);

  const foulStrip = new THREE.Mesh(new THREE.BoxGeometry(pitW - 0.6, 0.16, 0.28), boardRedMat);
  foulStrip.position.set(cx, takeoffY + 0.01, LONG_JUMP_PIT.zStart - 0.02);
  addInkEdges(foulStrip, 28);
  group.add(foulStrip);

  // Olympic ruler tape & meter posts every 5m along the side curbs (5m..35m)
  const makeMeterSprite = (label: string, accent = false): THREE.Sprite => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = accent ? '#D92626' : '#181818';
    ctx.beginPath();
    ctx.roundRect(4, 6, 120, 52, 10);
    ctx.fill();
    ctx.strokeStyle = '#FAF7F0';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#FAF7F0';
    ctx.font = '900 28px "PP Mori", Manrope, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 64, 34);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
    s.scale.set(2.2, 1.1, 1);
    return s;
  };

  for (let m = 5; m <= 35; m += 5) {
    const mz = LONG_JUMP_PIT.rampLipZ + m;
    if (mz > LONG_JUMP_PIT.zEnd + 0.5) continue;

    for (const sgn of [-1, 1]) {
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.08, 0.16),
        m % 10 === 0 ? boardRedMat : boardWhiteMat
      );
      tick.position.set(cx + sgn * (pitW * 0.5 + 0.18), baseY + 0.22, mz);
      group.add(tick);
    }

    const plate = makeMeterSprite(`${m}m`, m % 10 === 0);
    plate.position.set(cx + pitW * 0.5 + 1.45, baseY + 1.15, mz);
    group.add(plate);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 0.9, 6),
      new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.6 })
    );
    pole.position.set(cx + pitW * 0.5 + 1.45, baseY + 0.45, mz);
    group.add(pole);
  }

  // Olympic Live Scoreboard ("contatore di lunghezza") angled visibly for drivers approaching the ramp
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 512;
  boardCanvas.height = 256;
  const sbCtx = boardCanvas.getContext('2d')!;
  const sbTex = new THREE.CanvasTexture(boardCanvas);
  sbTex.colorSpace = THREE.SRGBColorSpace;

  let lastJumpM = 0;
  let recordJumpM = 0;
  let lastMeta = 'ALLINEATI AL CENTRO · CORRI!';
  const redrawScoreboard = () => {
    sbCtx.fillStyle = '#121722';
    sbCtx.fillRect(0, 0, 512, 256);
    sbCtx.strokeStyle = '#FFB511';
    sbCtx.lineWidth = 10;
    sbCtx.strokeRect(8, 8, 496, 240);

    sbCtx.fillStyle = '#FFB511';
    sbCtx.font = '800 24px "PP Mori", Manrope, system-ui, sans-serif';
    sbCtx.textAlign = 'center';
    sbCtx.fillText('SALTO IN LUNGO · MVCCA', 256, 44);

    sbCtx.fillStyle = '#FAF7F0';
    sbCtx.font = '900 74px ui-monospace, "SF Mono", Menlo, monospace';
    sbCtx.fillText(lastJumpM > 0 ? `${lastJumpM.toFixed(1)} m` : '--.- m', 256, 122);

    sbCtx.fillStyle = '#8CF08C';
    sbCtx.font = '800 21px "PP Mori", Manrope, system-ui, sans-serif';
    sbCtx.fillText(lastMeta, 256, 174);

    sbCtx.fillStyle = '#00E5FF';
    sbCtx.font = '800 26px ui-monospace, "SF Mono", Menlo, monospace';
    sbCtx.fillText(
      recordJumpM > 0 ? `RECORD  ${recordJumpM.toFixed(1)} m` : 'RECORD  --.- m',
      256,
      218
    );
    sbTex.needsUpdate = true;
  };
  redrawScoreboard();

  const sbGroup = new THREE.Group();
  sbGroup.position.set(cx + pitW * 0.5 + 4.4, baseY, LONG_JUMP_PIT.zStart + 9.0);
  sbGroup.rotation.y = -Math.PI * 0.72;

  const postMat = new THREE.MeshStandardMaterial({ color: 0x2b323d, roughness: 0.55, metalness: 0.35 });
  for (const px of [-2.4, 2.4]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 4.6, 8), postMat);
    leg.position.set(px, 2.3, 0);
    sbGroup.add(leg);
  }
  const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.4, 0.34), postMat);
  panelFrame.position.set(0, 4.4, 0);
  addInkEdges(panelFrame, 28);
  sbGroup.add(panelFrame);

  const panelFace = new THREE.Mesh(
    new THREE.PlaneGeometry(6.2, 3.05),
    new THREE.MeshBasicMaterial({ map: sbTex })
  );
  panelFace.position.set(0, 4.4, 0.19);
  sbGroup.add(panelFace);
  group.add(sbGroup);

  // Landing measurement pin flag dropped in the sand where the player lands
  const flagGroup = new THREE.Group();
  flagGroup.visible = false;
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), boardWhiteMat);
  flagPole.position.y = 1.2;
  const flagBanner = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 0.06), boardRedMat);
  flagBanner.position.set(0.58, 2.1, 0);
  flagGroup.add(flagPole, flagBanner);
  group.add(flagGroup);

  // Persistent sand wheel-track & real jump-scoring state
  let wasInSand = false;
  let clearFadeTimer = -1;
  let hasTracks = false;
  let prevLeft: { u: number; v: number } | null = null;
  let prevRight: { u: number; v: number } | null = null;
  let wasAirborneOffRamp = false;
  let launchedThisRun = false;
  let recordedThisJump = false;
  let lastLaunchScore: OlympicJumpScoreResult | null = null;
  let lastLaunchSpeedKmh = 0;

  const worldToCanvas = (wx: number, wz: number): { u: number; v: number } => {
    const u = ((wx - (cx - pitW * 0.5)) / pitW) * TEX_W;
    const v = ((wz - LONG_JUMP_PIT.zStart) / pitL) * TEX_H;
    return { u, v };
  };

  const stampWheelTrack = (
    p0: { u: number; v: number },
    p1: { u: number; v: number },
    widthPx: number
  ) => {
    sCtx.lineCap = 'round';
    sCtx.lineWidth = widthPx + 10;
    sCtx.strokeStyle = 'rgba(255, 244, 210, 0.28)';
    sCtx.beginPath();
    sCtx.moveTo(p0.u, p0.v);
    sCtx.lineTo(p1.u, p1.v);
    sCtx.stroke();

    sCtx.lineWidth = widthPx;
    sCtx.strokeStyle = 'rgba(116, 80, 38, 0.52)';
    sCtx.beginPath();
    sCtx.moveTo(p0.u, p0.v);
    sCtx.lineTo(p1.u, p1.v);
    sCtx.stroke();

    sCtx.lineWidth = Math.max(4, widthPx * 0.45);
    sCtx.strokeStyle = 'rgba(72, 48, 22, 0.35)';
    sCtx.beginPath();
    sCtx.moveTo(p0.u, p0.v);
    sCtx.lineTo(p1.u, p1.v);
    sCtx.stroke();
  };

  const stampLandingImpact = (wx: number, wz: number) => {
    const { u, v } = worldToCanvas(wx, wz);
    const rad = sCtx.createRadialGradient(u, v, 8, u, v, 62);
    rad.addColorStop(0, 'rgba(88, 58, 26, 0.55)');
    rad.addColorStop(0.65, 'rgba(116, 80, 38, 0.24)');
    rad.addColorStop(1, 'rgba(255, 244, 210, 0)');
    sCtx.fillStyle = rad;
    sCtx.beginPath();
    sCtx.arc(u, v, 62, 0, Math.PI * 2);
    sCtx.fill();
    sandTex.needsUpdate = true;
    hasTracks = true;
  };

  const update = (
    dt: number,
    carX: number,
    carY: number,
    carZ: number,
    carYaw: number,
    carGrounded: boolean,
    carSpeedMps: number
  ) => {
    const inSand = isPointInLongJumpSand(carX, carZ, 0.2) && carY < baseY + 1.9;

    // Evaluate launch speed, heading straightness, and ramp centering as car leaves the lip!
    const onLip =
      Math.abs(carX - cx) <= LONG_JUMP_PIT.rampHalfWidth + 0.65 &&
      carZ >= LONG_JUMP_PIT.rampLipZ - 2.2 &&
      carZ <= LONG_JUMP_PIT.rampLipZ + 1.8 &&
      carY >= baseY + 1.1;

    if (onLip && !launchedThisRun && carSpeedMps > 5.0) {
      const score = computeOlympicJumpScore({
        entrySpeedMps: carSpeedMps,
        headingYawRad: carYaw,
        lateralOffsetM: carX - cx,
        rampHalfWidthM: LONG_JUMP_PIT.rampHalfWidth,
      });
      lastLaunchScore = score;
      lastLaunchSpeedKmh = Math.round(carSpeedMps * 3.6);
      launchedThisRun = true;
      wasAirborneOffRamp = true;
      recordedThisJump = false;
      callbacks.onJumpLaunch?.(score.boostForwardZ, score.boostUpY);
    }

    const nearRampZone =
      Math.abs(carX - cx) < pitW * 0.65 &&
      carZ >= LONG_JUMP_PIT.rampCenterZ - 4 &&
      carZ <= LONG_JUMP_PIT.rampLipZ + 2.5;
    if (nearRampZone && (!carGrounded || carY > baseY + 1.35)) {
      wasAirborneOffRamp = true;
      recordedThisJump = false;
    }

    if (inSand) {
      clearFadeTimer = -1;

      if (carGrounded && carY < baseY + 1.35) {
        if (
          !recordedThisJump &&
          (wasAirborneOffRamp || (!wasInSand && carZ > LONG_JUMP_PIT.zStart + 1.0 && carSpeedMps > 4))
        ) {
          const dist = Math.max(0.5, Math.min(pitL, carZ - LONG_JUMP_PIT.rampLipZ));
          lastJumpM = dist;
          const isRecord = dist > recordJumpM;
          if (isRecord) recordJumpM = dist;
          const alignPct = lastLaunchScore
            ? Math.round(lastLaunchScore.alignmentScore01 * 100)
            : 60;
          const spd = lastLaunchSpeedKmh || Math.round(carSpeedMps * 3.6);
          const lbl = lastLaunchScore?.qualityLabel ?? 'BUONO';
          lastMeta = `${lbl} · ${spd} km/h · DRITTA ${alignPct}%`;
          redrawScoreboard();

          flagGroup.visible = true;
          flagGroup.position.set(carX, baseY + 0.08, carZ);
          stampLandingImpact(carX, carZ);
          callbacks.onJumpScored?.({
            distanceM: dist,
            isRecord,
            entrySpeedKmh: spd,
            alignmentPct: alignPct,
            qualityLabel: lbl,
          });
          recordedThisJump = true;
          wasAirborneOffRamp = false;
        }

        const rightX = Math.cos(carYaw);
        const rightZ = -Math.sin(carYaw);
        const trackHalf = 0.88;
        const currL = worldToCanvas(carX - rightX * trackHalf, carZ - rightZ * trackHalf);
        const currR = worldToCanvas(carX + rightX * trackHalf, carZ + rightZ * trackHalf);

        if (prevLeft && prevRight) {
          const moveL = Math.hypot(currL.u - prevLeft.u, currL.v - prevLeft.v);
          if (moveL >= 1.2 && moveL < 90) {
            stampWheelTrack(prevLeft, currL, 20);
            stampWheelTrack(prevRight, currR, 20);
            sandTex.needsUpdate = true;
            hasTracks = true;
          }
        }
        prevLeft = currL;
        prevRight = currR;
      } else {
        prevLeft = null;
        prevRight = null;
      }
    } else {
      prevLeft = null;
      prevRight = null;

      if (wasInSand && hasTracks) {
        clearFadeTimer = 0.9;
      }
      if (carZ < LONG_JUMP_PIT.rampCenterZ - 8 || carZ > LONG_JUMP_PIT.zEnd + 10) {
        wasAirborneOffRamp = false;
        launchedThisRun = false;
        recordedThisJump = false;
      }
    }

    if (clearFadeTimer >= 0 && !inSand) {
      clearFadeTimer -= dt;
      if (clearFadeTimer <= 0) {
        sCtx.globalAlpha = 1;
        sCtx.drawImage(baseCanvas, 0, 0);
        sandTex.needsUpdate = true;
        hasTracks = false;
        clearFadeTimer = -1;
      } else {
        sCtx.globalAlpha = Math.min(0.24, dt * 3.8);
        sCtx.drawImage(baseCanvas, 0, 0);
        sCtx.globalAlpha = 1;
        sandTex.needsUpdate = true;
      }
    }

    wasInSand = inSand;
  };

  const applyTheme = (theme: ThemeStyle) => {
    const r = theme === 'riso';
    curbMat.color.setHex(r ? RISO_HEX.paper : 0xf4f1ea);
    drawCleanSand(theme);
    if (!hasTracks) {
      sCtx.drawImage(baseCanvas, 0, 0);
      sandTex.needsUpdate = true;
    }
  };

  return { group, update, applyTheme };
}
