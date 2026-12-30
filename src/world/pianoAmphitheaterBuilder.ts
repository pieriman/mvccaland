import * as THREE from 'three';
import { ThemeStyle } from '../types/config';
import { PIANO_ZONE_POS, groundHeightAt } from './terrainMath';
import { RISO_HEX, addInkEdges } from './materials';

export interface PianoAmphitheaterResult {
  group: THREE.Group;
  applyTheme: (theme: ThemeStyle) => void;
  update: (elapsed: number, dt: number, concertActive: boolean, timeMode: string) => void;
}

interface SpectatorRig {
  group: THREE.Group;
  baseY: number;
  phase: number;
  speed: number;
  delay: number;
  hasPhoneGlow: boolean;
}

function createStageBackdropTexture(theme: ThemeStyle): THREE.CanvasTexture {
  const isRiso = theme === 'riso';
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isRiso ? '#181818' : '#0B1020';
  ctx.fillRect(0, 0, 512, 192);

  // Subtle geometric stage LED grid & atmospheric horizon bars (moody art-rock pre-show aesthetic)
  ctx.strokeStyle = isRiso ? 'rgba(255,72,176,0.22)' : 'rgba(56,189,248,0.18)';
  ctx.lineWidth = 2;
  for (let x = 24; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 192);
    ctx.stroke();
  }
  for (let y = 24; y < 192; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Stylized acoustic waveform horizon across center
  ctx.strokeStyle = isRiso ? '#0078BF' : '#60A5FA';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = 24; x <= 488; x += 8) {
    const t = (x - 24) / 464;
    const amp = Math.sin(t * Math.PI) * 34;
    const y = 96 + Math.sin(t * 28) * amp * 0.65 + Math.cos(t * 11) * amp * 0.35;
    if (x === 24) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Accent magenta/amber parallel trace
  ctx.strokeStyle = isRiso ? '#FF48B0' : '#F43F5E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 40; x <= 472; x += 8) {
    const t = (x - 40) / 432;
    const amp = Math.sin(t * Math.PI) * 22;
    const y = 96 + Math.cos(t * 22 + 0.8) * amp;
    if (x === 40) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Minimalist stage headline (subtle pre-show feel, no clutter)
  ctx.font = '800 30px "PP Mori", Manrope, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FAF7F0';
  ctx.fillText('LIVE SET // SOUNDCHECK', 256, 46);

  ctx.font = '700 16px "PP Mori", Manrope, system-ui, sans-serif';
  ctx.fillStyle = isRiso ? '#FFB511' : '#38BDF8';
  ctx.fillText('ANFITEATRO NATURALE · STASERA ORE 21:00', 256, 154);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a small natural terraced amphitheater around PIANO_ZONE_POS dressed for an atmospheric
 * art-rock pre-show concert: overhead steel truss with glowing stage wash bars, subtle volumetric
 * beams, monitor wedges, curved grassy seating tiers flanking the central road aisle (keeping
 * piano_branch 100% open & drivable!), and stylized low-poly spectators who smoothly populate
 * the stands whenever anyone plays the 3D piano keys or opens the Omnichord modal.
 */
export function buildPianoAmphitheater(initialTheme: ThemeStyle): PianoAmphitheaterResult {
  const isRiso = initialTheme === 'riso';
  const px = PIANO_ZONE_POS.x;
  const pz = PIANO_ZONE_POS.z;
  const py = groundHeightAt(px, pz);

  const group = new THREE.Group();
  group.name = 'piano_concert_amphitheater';
  group.position.set(px, py, pz);

  // 1. Minimalist Overhead Concert Lighting Truss (high clearance so cars drive cleanly beneath!)
  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x1e222b,
    metalness: 0.55,
    roughness: 0.42,
  });
  const trussSpan = 31.6;
  const trussY = 8.4;
  const trussZ = -4.2;

  for (const sgn of [-1, 1] as const) {
    const towerX = sgn * (trussSpan * 0.5);
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.62, trussY, 0.62), trussMat);
    col.position.set(towerX, trussY * 0.5, trussZ);
    addInkEdges(col, 30);
    group.add(col);

    // Side speaker line-array hanging cleanly beside the piano keys (well clear of the road!)
    const stack = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.8, 1.05), trussMat);
    stack.position.set(towerX - sgn * 0.55, 5.4, trussZ + 0.55);
    stack.rotation.y = sgn * -0.22;
    addInkEdges(stack, 28);
    group.add(stack);

    // Stage monitor wedges placed strictly beside outer piano corners (not on keys or road)
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 0.9), trussMat);
    wedge.position.set(sgn * 14.8, 0.28, 3.2);
    wedge.rotation.x = -0.35;
    wedge.rotation.y = sgn * -0.45;
    addInkEdges(wedge, 26);
    group.add(wedge);
  }

  // Horizontal main overhead truss beam + rear stage crossbar
  const mainBeam = new THREE.Mesh(new THREE.BoxGeometry(trussSpan + 1.2, 0.55, 0.6), trussMat);
  mainBeam.position.set(0, trussY, trussZ);
  addInkEdges(mainBeam, 28);
  group.add(mainBeam);

  // Subtle horizontal backdrop LED panel suspended high above the black keys (drivable underneath!)
  const backdropMat = new THREE.MeshBasicMaterial({
    map: createStageBackdropTexture(initialTheme),
    side: THREE.DoubleSide,
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(18.5, 4.4), backdropMat);
  backdrop.position.set(0, trussY + 2.45, trussZ - 0.15);
  group.add(backdrop);

  const backdropFrame = new THREE.Mesh(new THREE.BoxGeometry(19.0, 4.85, 0.28), trussMat);
  backdropFrame.position.set(0, trussY + 2.45, trussZ - 0.34);
  addInkEdges(backdropFrame, 28);
  group.add(backdropFrame);

  // Moody Art-Rock Stage Spotlights & Soft Translucent Light Cones (zero heavy PointLights!)
  const lightPalette = [0x38bdf8, 0xff48b0, 0xf59e0b, 0x60a5fa, 0x2dd4bf, 0xff48b0, 0x38bdf8];
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const beamMats: THREE.MeshBasicMaterial[] = [];
  const beamGeo = new THREE.ConeGeometry(2.6, 8.2, 12, 1, true);
  beamGeo.translate(0, -4.1, 0);

  for (let i = 0; i < 7; i++) {
    const lx = -12 + i * 4;
    const hex = lightPalette[i % lightPalette.length];
    const bulbMat = new THREE.MeshBasicMaterial({ color: hex });
    lampMats.push(bulbMat);

    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.55, 8), trussMat);
    can.position.set(lx, trussY - 0.42, trussZ + 0.32);
    can.rotation.x = 0.25;
    group.add(can);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), bulbMat);
    lens.position.set(lx, trussY - 0.68, trussZ + 0.4);
    group.add(lens);

    const bMat = new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    beamMats.push(bMat);
    const beam = new THREE.Mesh(beamGeo, bMat);
    beam.position.set(lx, trussY - 0.62, trussZ + 0.4);
    beam.rotation.x = 0.28;
    beam.raycast = () => {};
    group.add(beam);
  }

  // Subtle ambient string festoon bulbs curving along side truss masts
  const festoonMat = new THREE.MeshBasicMaterial({ color: 0xffd580 });
  for (const sgn of [-1, 1] as const) {
    for (let k = 0; k < 5; k++) {
      const t = k / 4;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), festoonMat);
      bulb.position.set(sgn * (14.5 + t * 5.2), 6.2 - Math.sin(t * Math.PI) * 1.1 - t * 2.2, -1.5 + t * 8.5);
      group.add(bulb);
    }
  }

  // 2. CLOSED Continuous Semicircular Grassy Amphitheater + Concrete/Grass Concert Plaza!
  const grassTierMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0x62b494 : 0x5f964e,
    roughness: 0.92,
  });
  const rimTierMat = new THREE.MeshStandardMaterial({
    color: isRiso ? RISO_HEX.paper : 0xd6cab1,
    roughness: 0.85,
  });
  const concreteFloorMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xd9d2c3 : 0x8f8c84,
    roughness: 0.9,
  });
  const lawnFloorMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0x6cc09c : 0x5c9648,
    roughness: 0.95,
  });
  const turnaroundMat = new THREE.MeshStandardMaterial({
    color: isRiso ? RISO_HEX.paper : 0x3b3f49,
    roughness: 0.88,
  });

  // Flat concrete apron directly in front of the giant 3D piano keys (real concert stage pit!)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(28.8, 0.08, 6.2), concreteFloorMat);
  apron.position.set(0, 0.04, 6.2);
  addInkEdges(apron, 34);
  group.add(apron);

  // Subtle curved concrete walkway rim separating the stage pit from the grassy concert lawn
  const lawnGeo = new THREE.CircleGeometry(12.3, 28, 0, Math.PI);
  lawnGeo.rotateX(-Math.PI / 2);
  const lawnFloor = new THREE.Mesh(lawnGeo, lawnFloorMat);
  lawnFloor.position.set(0, 0.055, 0);
  lawnFloor.rotation.y = Math.PI; // semicircle spanning +Z (South) facing the piano stage
  group.add(lawnFloor);

  // Clean paved turnaround cul-de-sac outside the East flank where piano_branch arrives & stops!
  const turnaroundX = 34; // world x = -58 + 34 = -24
  const turnaroundZ = 2; // world z = 106 + 2 = 108
  const turnPad = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.8, 0.14, 24), turnaroundMat);
  turnPad.position.set(turnaroundX, 0.05, turnaroundZ);
  addInkEdges(turnPad, 34);
  group.add(turnPad);

  // One continuous CLOSED semicircular terraced bowl facing North toward the piano stage
  // (Angle theta = 0 is +X East, PI/2 is +Z South, PI is -X West)
  const tierSpecs: { rInner: number; rOuter: number; h: number }[] = [
    { rInner: 12.1, rOuter: 15.2, h: 0.56 },
    { rInner: 15.0, rOuter: 18.2, h: 1.18 },
    { rInner: 18.0, rOuter: 21.4, h: 1.88 },
  ];

  const wingArcs: [number, number][] = [[0.06, Math.PI - 0.06]];

  const spectators: SpectatorRig[] = [];
  const shirtPaletteRiso = [RISO_HEX.pink, RISO_HEX.blue, RISO_HEX.yellow, RISO_HEX.ink, RISO_HEX.paper, RISO_HEX.teal];
  const shirtPaletteRally = [0x1f2937, 0x3b82f6, 0xe11d48, 0xd97706, 0x10b981, 0x6366f1, 0x374151];
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1ccb0, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.85 });
  const phoneMat = new THREE.MeshBasicMaterial({ color: 0xfff7d6 });
  const spectatorShirts: { mat: THREE.MeshStandardMaterial; risoHex: number; rallyHex: number }[] = [];

  const bodyGeo = new THREE.BoxGeometry(0.56, 0.72, 0.34);
  const headGeo = new THREE.SphereGeometry(0.21, 8, 8);
  const legGeo = new THREE.BoxGeometry(0.46, 0.42, 0.32);

  const buildTerraceArcMesh = (
    rIn: number,
    rOut: number,
    height: number,
    aStart: number,
    aEnd: number,
    segs = 12
  ) => {
    const shape = new THREE.Shape();
    for (let i = 0; i <= segs; i++) {
      const a = aStart + (aEnd - aStart) * (i / segs);
      const sx = Math.cos(a) * rOut;
      const sy = -Math.sin(a) * rOut; // rotated -PI/2 around X puts +Y shape axis onto -Z
      if (i === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
    }
    for (let i = segs; i >= 0; i--) {
      const a = aStart + (aEnd - aStart) * (i / segs);
      shape.lineTo(Math.cos(a) * rIn, -Math.sin(a) * rIn);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, [grassTierMat, rimTierMat]);
    mesh.position.y = 0;
    addInkEdges(mesh, 36);
    group.add(mesh);
  };

  let specIdx = 0;
  for (const [aStart, aEnd] of wingArcs) {
    for (let ti = 0; ti < tierSpecs.length; ti++) {
      const tier = tierSpecs[ti];
      buildTerraceArcMesh(tier.rInner, tier.rOuter, tier.h, aStart, aEnd, 26);

      // Populate stylized low-poly spectators evenly across the continuous closed semicircle!
      const countOnTier = ti === 0 ? 9 : ti === 1 ? 11 : 12;
      const rMid = (tier.rInner + tier.rOuter) * 0.5;
      for (let si = 0; si < countOnTier; si++) {
        const u = (si + 0.5) / countOnTier;
        const jitter = Math.sin(specIdx * 4.7) * 0.04;
        const ang = aStart + (aEnd - aStart) * Math.max(0.08, Math.min(0.92, u + jitter));
        const sx = Math.cos(ang) * rMid;
        const sz = Math.sin(ang) * rMid;

        const person = new THREE.Group();
        const risoHex = shirtPaletteRiso[specIdx % shirtPaletteRiso.length];
        const rallyHex = shirtPaletteRally[specIdx % shirtPaletteRally.length];
        const shirtMat = new THREE.MeshStandardMaterial({
          color: isRiso ? risoHex : rallyHex,
          roughness: 0.72,
        });
        spectatorShirts.push({ mat: shirtMat, risoHex, rallyHex });

        const legs = new THREE.Mesh(legGeo, pantsMat);
        legs.position.y = 0.21;
        const torso = new THREE.Mesh(bodyGeo, shirtMat);
        torso.position.y = 0.76;
        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.y = 1.32;
        person.add(legs, torso, head);

        const hasPhoneGlow = specIdx % 5 === 0;
        if (hasPhoneGlow) {
          const phone = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.04), phoneMat);
          phone.position.set(0.28, 1.48, 0.28);
          person.add(phone);
        }

        // Face straight toward the giant piano center (0, 0)
        person.rotation.y = Math.atan2(-sx, -sz);
        person.position.set(sx, tier.h - 2.2, sz);
        person.scale.setScalar(0.01);
        person.visible = false;
        group.add(person);

        spectators.push({
          group: person,
          baseY: tier.h,
          phase: specIdx * 0.85,
          speed: 3.1 + (specIdx % 4) * 0.55,
          delay: (specIdx % 6) * 0.09,
          hasPhoneGlow,
        });
        specIdx++;
      }
    }
  }

  let crowdPresence = 0;

  return {
    group,
    applyTheme(theme: ThemeStyle) {
      const nextRiso = theme === 'riso';
      grassTierMat.color.setHex(nextRiso ? 0x62b494 : 0x5f964e);
      rimTierMat.color.setHex(nextRiso ? RISO_HEX.paper : 0xd6cab1);
      concreteFloorMat.color.setHex(nextRiso ? 0xd9d2c3 : 0x8f8c84);
      lawnFloorMat.color.setHex(nextRiso ? 0x6cc09c : 0x5c9648);
      turnaroundMat.color.setHex(nextRiso ? RISO_HEX.paper : 0x3b3f49);
      const oldTex = backdropMat.map;
      backdropMat.map = createStageBackdropTexture(theme);
      backdropMat.needsUpdate = true;
      oldTex?.dispose();
      for (const s of spectatorShirts) {
        s.mat.color.setHex(nextRiso ? s.risoHex : s.rallyHex);
      }
    },
    update(elapsed: number, dt: number, concertActive: boolean, timeMode: string) {
      const isDark = timeMode === 'night' || timeMode === 'sunset';

      // Smoothly pulse atmospheric pre-show stage lighting (brighter when concert is live or at night!)
      for (let i = 0; i < beamMats.length; i++) {
        const wave = 0.5 + 0.5 * Math.sin(elapsed * (concertActive ? 2.4 : 0.7) + i * 0.9);
        const baseOp = isDark ? (concertActive ? 0.16 : 0.09) : concertActive ? 0.075 : 0.03;
        beamMats[i].opacity = baseOp * (0.65 + 0.55 * wave);
      }

      // Smoothly populate/dismiss spectators on the terraced stands
      const target = concertActive ? 1 : 0;
      const rate = concertActive ? 1.8 : 1.15;
      crowdPresence += (target - crowdPresence) * Math.min(1, dt * rate);
      if (!concertActive && crowdPresence < 0.015) crowdPresence = 0;

      for (const sp of spectators) {
        const localT = Math.max(0, Math.min(1, (crowdPresence - sp.delay) / (1 - sp.delay + 0.001)));
        if (localT <= 0.02) {
          sp.group.visible = false;
          continue;
        }
        sp.group.visible = true;
        const ease = 1 - Math.pow(1 - localT, 3);
        const bounce = concertActive ? Math.abs(Math.sin(elapsed * sp.speed + sp.phase)) * 0.14 : 0;
        sp.group.position.y = sp.baseY - (1 - ease) * 1.15 + bounce;
        sp.group.scale.setScalar(0.15 + ease * 0.85);
        sp.group.rotation.z = concertActive ? Math.sin(elapsed * (sp.speed * 0.5) + sp.phase) * 0.07 : 0;
      }
    },
  };
}
