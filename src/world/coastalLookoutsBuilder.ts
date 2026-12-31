import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { ThemeStyle } from '../types/config';
import { LandingObstacle } from './landingSafety';
import { RISO_HEX, addInkEdges, setInkEdgesVisible } from './materials';
import { groundHeightAt } from './terrainMath';
import { SUNRISE_DUO_BENCH_POS, buildSunriseDuoBench } from './sunriseDuoBuilder';

export const SUNRISE_SOFA_POS = { x: 194, z: 4 } as const;
export const SUNSET_CLIFF_POS = { x: -172, z: 92, topY: 6.1 } as const;
export const SUNSET_COBBLESTONE_START = { x: -132.6, z: 93.4 } as const;

export interface CoastalLookoutsBuildResult {
  group: THREE.Group;
  staticColliders: CANNON.Body[];
  obstacleDiscs: LandingObstacle[];
  update: (dt: number, elapsed: number, isTwilightOrNight: boolean) => void;
  applyTheme: (theme: ThemeStyle) => void;
}

function createCobblestoneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Sandy mortar bed
  ctx.fillStyle = '#c8baa0';
  ctx.fillRect(0, 0, 512, 512);

  let seed = 8123;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const rows = 12;
  const cols = 10;
  const rh = 512 / rows;
  const cw = 512 / cols;
  const stonePalette = ['#9e9b95', '#8c8982', '#afa99e', '#7e7d78', '#b8b1a4', '#949088'];

  for (let r = 0; r < rows; r++) {
    const xOff = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const sx = col * cw + xOff + (rand() - 0.5) * 4;
      const sy = r * rh + (rand() - 0.5) * 3;
      const w = cw - 6 - rand() * 5;
      const h = rh - 7 - rand() * 5;
      ctx.fillStyle = stonePalette[Math.floor(rand() * stonePalette.length)];
      ctx.beginPath();
      ctx.roundRect(sx + 3, sy + 3, w, h, 8);
      ctx.fill();

      // Subtle sunlit dome highlight per stone
      ctx.fillStyle = 'rgba(255, 250, 240, 0.16)';
      ctx.beginPath();
      ctx.roundRect(sx + 6, sy + 5, w * 0.72, h * 0.42, 6);
      ctx.fill();

      ctx.strokeStyle = 'rgba(60, 56, 48, 0.28)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 6);
  return tex;
}

/** Rough, uneven whitewashed lime plaster & stone wall texture matching Albaicín/Sacromonte. */
function createRoughWhitewashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#ece6db';
  ctx.fillRect(0, 0, 512, 256);

  let seed = 3191;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Uneven lumpy stone courses visible under thick limewash
  const rows = 8;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    let x = -12 + (r % 2) * 24;
    while (x < 520) {
      const w = 36 + rand() * 34;
      const h = rh - 4 - rand() * 5;
      const shade = 220 + Math.floor(rand() * 30);
      ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 12})`;
      ctx.beginPath();
      ctx.roundRect(x, r * rh + 2 + (rand() - 0.5) * 3, w, h, 8 + rand() * 4);
      ctx.fill();
      ctx.strokeStyle = `rgba(130, 120, 106, ${0.18 + rand() * 0.22})`;
      ctx.lineWidth = 2 + rand() * 2;
      ctx.stroke();
      x += w + 4 + rand() * 4;
    }
  }

  // Weathered plaster patches, hairline cracks & ochre damp stains near base
  for (let i = 0; i < 65; i++) {
    const px = rand() * 512;
    const py = rand() * 256;
    const rad = 8 + rand() * 28;
    const isBase = py > 180;
    ctx.fillStyle = isBase
      ? `rgba(138, 122, 98, ${0.12 + rand() * 0.16})`
      : rand() > 0.45
        ? `rgba(248, 244, 236, ${0.18 + rand() * 0.22})`
        : `rgba(182, 168, 146, ${0.09 + rand() * 0.14})`;
    ctx.beginPath();
    ctx.ellipse(px, py, rad * (0.8 + rand() * 0.6), rad * 0.6, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dark dirt gradient along bottom edge
  const g = ctx.createLinearGradient(0, 175, 0, 256);
  g.addColorStop(0, 'rgba(92, 82, 68, 0)');
  g.addColorStop(1, 'rgba(92, 82, 68, 0.26)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 175, 512, 81);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1);
  return tex;
}

/** Mixed Granada mirador paving: grey square flagstones + river-pebble cobblestone mosaic. */
function createGranadaMiradorPavingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#9c9589';
  ctx.fillRect(0, 0, 512, 512);

  let seed = 6517;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Large grey stone flagstones in central checkerboard bands
  const tile = 64;
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      const isPebblePatch = (gx >= 1 && gx <= 2 && gy >= 1 && gy <= 2) || (gx >= 5 && gx <= 6 && gy >= 5 && gy <= 6) || (gx === 0 || gy === 0);
      const bx = gx * tile;
      const by = gy * tile;
      if (!isPebblePatch) {
        const s = 138 + Math.floor(rand() * 28);
        ctx.fillStyle = `rgb(${s}, ${s - 3}, ${s - 9})`;
        ctx.fillRect(bx + 2, by + 2, tile - 4, tile - 4);
        ctx.strokeStyle = 'rgba(72, 66, 58, 0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 2, by + 2, tile - 4, tile - 4);
      } else {
        // Rounded river-pebble mosaic (empedrado granadino)
        ctx.fillStyle = '#8b8478';
        ctx.fillRect(bx, by, tile, tile);
        for (let py = 6; py < tile; py += 12) {
          for (let px = 6; px < tile; px += 12) {
            const pShade = 120 + Math.floor(rand() * 58);
            ctx.fillStyle = `rgb(${pShade}, ${pShade - 4}, ${pShade - 10})`;
            ctx.beginPath();
            ctx.ellipse(
              bx + px + (rand() - 0.5) * 3,
              by + py + (rand() - 0.5) * 3,
              4 + rand() * 1.8,
              3 + rand() * 1.5,
              rand() * Math.PI,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2.5);
  return tex;
}

/** Small hand-written chalkboard menu texture leaning beside the kiosk wall. */
function createChalkboardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#202221';
  ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = '#624830';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 370);

  ctx.fillStyle = '#f2efe6';
  ctx.font = '700 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MIRADOR', 128, 66);
  ctx.fillStyle = '#f6d57a';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('~ BIBITE ~', 128, 108);

  ctx.strokeStyle = 'rgba(242,239,230,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(40, 130);
  ctx.lineTo(216, 130);
  ctx.stroke();

  ctx.fillStyle = '#ebe7dc';
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText('BIRRA  3€', 128, 184);
  ctx.fillText('COLA   2€', 128, 232);
  ctx.fillText('ACQUA  1€', 128, 280);
  ctx.fillStyle = '#a8d5a2';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('SOLO BOTTIGLIA', 128, 332);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Round yellow-red emblem on the rustic green wooden kiosk cart (no trademark logos). */
function createCartBadgeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b8a4b';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#f4c528';
  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c83424';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.fillStyle = '#c83424';
  ctx.font = '900 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHIOSCO', 128, 104);
  ctx.fillStyle = '#1f2421';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('TRAMONTO', 128, 146);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Molded monoblock plastic patio chair (black or white, matching Granada terrace photo). */
function buildPlasticPatioChair(colorHex: number, isSoftwareGl: boolean): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.04 });

  // Slightly splayed tapered legs
  for (const lx of [-0.26, 0.26]) {
    for (const lz of [-0.24, 0.24]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.56, 6), mat);
      leg.position.set(lx, 0.28, lz);
      leg.rotation.z = lx < 0 ? -0.07 : 0.07;
      leg.rotation.x = lz < 0 ? 0.06 : -0.06;
      g.add(leg);
    }
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.58), mat);
  seat.position.set(0, 0.55, 0);
  seat.castShadow = !isSoftwareGl;
  g.add(seat);

  // Curved wraparound monoblock backrest + armrests
  const back = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.31, 0.52, 10, 1, true, Math.PI * 0.65, Math.PI * 0.7),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, side: THREE.DoubleSide })
  );
  back.position.set(0, 0.84, -0.02);
  g.add(back);

  const backRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.325, 0.036, 6, 12, Math.PI * 0.7),
    mat
  );
  // Flip into XZ wrapping the rear (-Z) arc so it sits flush atop the curved backrest
  backRim.rotation.x = -Math.PI / 2;
  backRim.rotation.z = Math.PI * 0.15;
  backRim.position.set(0, 1.09, -0.02);
  g.add(backRim);

  for (const sgn of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.48), mat);
    arm.position.set(sgn * 0.31, 0.78, 0.02);
    g.add(arm);
    const armPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.25, 6), mat);
    armPost.position.set(sgn * 0.31, 0.66, 0.22);
    g.add(armPost);
  }
  return g;
}

/** Rustic slatted wood bench with thin dark metal legs (matching Granada mirador photo). */
function buildRusticSlattedBench(woodMat: THREE.Material, ironMat: THREE.Material, isSoftwareGl: boolean): THREE.Group {
  const b = new THREE.Group();
  for (const sx of [-1.05, 1.05]) {
    const frontLeg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.07), ironMat);
    frontLeg.position.set(sx, 0.28, 0.24);
    b.add(frontLeg);
    const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.06, 0.07), ironMat);
    backLeg.position.set(sx, 0.53, -0.26);
    backLeg.rotation.x = -0.14;
    b.add(backLeg);
    const seatBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.56), ironMat);
    seatBar.position.set(sx, 0.54, 0.0);
    b.add(seatBar);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.05, 0.48), ironMat);
    arm.position.set(sx, 0.76, -0.02);
    b.add(arm);
  }
  // Wooden seat slats
  for (const sz of [-0.16, 0.0, 0.16]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.055, 0.12), woodMat);
    slat.position.set(0, 0.58, sz);
    slat.castShadow = !isSoftwareGl;
    b.add(slat);
  }
  // Wooden backrest slats
  for (const [sy, sz] of [
    [0.78, -0.29],
    [0.95, -0.32],
  ] as [number, number][]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.12, 0.05), woodMat);
    slat.position.set(0, sy, sz);
    slat.rotation.x = -0.14;
    b.add(slat);
  }
  return b;
}

function buildDrinkBottle(kind: 'beer' | 'cola'): THREE.Group {
  const b = new THREE.Group();
  const isBeer = kind === 'beer';
  const glassMat = new THREE.MeshStandardMaterial({
    color: isBeer ? 0x8f4f16 : 0x261410,
    roughness: 0.16,
    metalness: 0.12,
  });
  const labelMat = new THREE.MeshStandardMaterial({
    color: isBeer ? 0xf5ebd0 : 0xd92626,
    roughness: 0.45,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: isBeer ? 0xeab308 : 0xfaf7f0,
    roughness: 0.35,
    metalness: 0.4,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.34, 10), glassMat);
  body.position.y = 0.17;
  b.add(body);

  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.086, 10, 8), glassMat);
  shoulder.scale.y = 1.15;
  shoulder.position.y = 0.34;
  b.add(shoulder);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.044, 0.18, 8), glassMat);
  neck.position.y = 0.48;
  b.add(neck);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.035, 8), capMat);
  cap.position.y = 0.58;
  b.add(cap);

  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.089, 0.091, 0.14, 10), labelMat);
  label.position.y = 0.18;
  b.add(label);

  return b;
}

export function buildCoastalLookouts(
  isSoftwareGl: boolean,
  initialTheme: ThemeStyle
): CoastalLookoutsBuildResult {
  const isRiso = initialTheme === 'riso';
  const group = new THREE.Group();
  group.name = 'coastal_lookouts';
  const staticColliders: CANNON.Body[] = [];
  const obstacleDiscs: LandingObstacle[] = [];

  // =========================================================================
  // 1. EAST SUNRISE BEACH: Light-Blue Sofa Bench facing straight East (+X)
  // =========================================================================
  const sofaGroup = new THREE.Group();
  sofaGroup.name = 'sunrise_sofa_bench';
  const sx = SUNRISE_SOFA_POS.x;
  const sz = SUNRISE_SOFA_POS.z;
  const sy = groundHeightAt(sx, sz);

  const sofaMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0x00b4d8 : 0x52b6e8,
    roughness: 0.42,
    metalness: 0.04,
  });
  const sofaCushionMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0x48cae4 : 0x72ccf5,
    roughness: 0.48,
  });
  const sofaPillowMat = new THREE.MeshStandardMaterial({
    color: isRiso ? RISO_HEX.paper : 0xe0f4ff,
    roughness: 0.65,
  });
  const sofaLegMat = new THREE.MeshStandardMaterial({
    color: 0x6b4f35,
    roughness: 0.72,
  });

  // Cozy golden beach sand terrace patch beneath the sunrise sofa
  const sandPadMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xf2df9f : 0xe9cf96,
    roughness: 0.96,
    metalness: 0.0,
  });
  const sandPad = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.2, 0.14, 18), sandPadMat);
  sandPad.scale.set(1.2, 1.0, 0.85);
  sandPad.position.set(0, 0.0, 0.45);
  sandPad.receiveShadow = !isSoftwareGl;
  sofaGroup.add(sandPad);

  // Base platform sitting cleanly on dry beach sand
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 2.0), sofaMat);
  sofaBase.position.y = 0.46;
  sofaBase.castShadow = !isSoftwareGl;
  addInkEdges(sofaBase, 26);
  sofaGroup.add(sofaBase);

  // 4 short wooden legs
  for (const lx of [-2.4, 2.4]) {
    for (const lz of [-0.72, 0.72]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.34, 8), sofaLegMat);
      leg.position.set(lx, 0.17, lz);
      sofaGroup.add(leg);
    }
  }

  // 3 plump rounded seat cushions
  for (const cx of [-1.55, 0, 1.55]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.42, 1.62), sofaCushionMat);
    seat.position.set(cx, 0.88, 0.14);
    addInkEdges(seat, 28);
    sofaGroup.add(seat);
  }

  // Tall plush backrest with soft top bolster
  const back = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.38, 0.56), sofaMat);
  back.position.set(0, 1.35, -0.76);
  back.castShadow = !isSoftwareGl;
  addInkEdges(back, 26);
  sofaGroup.add(back);

  const backBolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 4.9, 6, 10), sofaCushionMat);
  backBolster.rotation.z = Math.PI / 2;
  backBolster.position.set(0, 2.02, -0.72);
  addInkEdges(backBolster, 28);
  sofaGroup.add(backBolster);

  // Rounded sofa armrests
  for (const sgn of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.05, 1.98), sofaMat);
    arm.position.set(sgn * 2.7, 1.05, 0);
    addInkEdges(arm, 26);
    sofaGroup.add(arm);

    const armRoll = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.55, 6, 10), sofaCushionMat);
    armRoll.rotation.x = Math.PI / 2;
    armRoll.position.set(sgn * 2.7, 1.58, 0);
    addInkEdges(armRoll, 28);
    sofaGroup.add(armRoll);
  }

  // Cozy light accent throw pillows
  for (const [px, rz] of [
    [-2.0, 0.25],
    [2.0, -0.22],
  ] as [number, number][]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.28), sofaPillowMat);
    pillow.position.set(px, 1.36, -0.25);
    pillow.rotation.set(-0.28, px < 0 ? 0.3 : -0.3, rz);
    addInkEdges(pillow, 28);
    sofaGroup.add(pillow);
  }

  // Rotate +Z front straight East (+X) facing the sunrise ocean horizon!
  sofaGroup.position.set(sx, sy, sz);
  sofaGroup.rotation.y = Math.PI / 2;
  group.add(sofaGroup);

  const sofaCollider = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
  sofaCollider.addShape(new CANNON.Box(new CANNON.Vec3(2.9, 1.15, 1.05)));
  sofaCollider.position.set(sx, sy + 1.15, sz);
  sofaCollider.quaternion.setFromEuler(0, Math.PI / 2, 0);
  staticColliders.push(sofaCollider);

  obstacleDiscs.push({
    id: 'sunrise_sofa_bench',
    x: sx,
    z: sz,
    radius: 3.6,
  });

  // 1b. Second Sunrise Bench right beside the light-blue sofa (East beach, facing +X)
  // carrying the faithfully sculpted vintage woman & whiteface clown in exact photo pose!
  const duoBench = buildSunriseDuoBench(isSoftwareGl, initialTheme);
  const dx = SUNRISE_DUO_BENCH_POS.x;
  const dz = SUNRISE_DUO_BENCH_POS.z;
  const dy = groundHeightAt(dx, dz);
  duoBench.group.position.set(dx, dy, dz);
  duoBench.group.rotation.y = Math.PI / 2;
  group.add(duoBench.group);

  const duoCollider = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
  duoCollider.addShape(new CANNON.Box(new CANNON.Vec3(2.65, 1.55, 0.95)));
  duoCollider.position.set(dx, dy + 1.55, dz);
  duoCollider.quaternion.setFromEuler(0, Math.PI / 2, 0);
  staticColliders.push(duoCollider);

  obstacleDiscs.push({
    id: 'sunrise_duo_bench',
    x: dx,
    z: dz,
    radius: 3.6,
  });

  // =========================================================================
  // 2. WEST SUNSET PROMONTORY: Rocky Cliff Overhang + Granada/Albaicín Kiosk
  //    + 2 Sunset Benches + Bottled Drinks (Beer & Cola) + Cobblestone Road
  // =========================================================================
  const promGroup = new THREE.Group();
  promGroup.name = 'granada_sunset_promontory';

  const px = SUNSET_CLIFF_POS.x; // -172
  const pz = SUNSET_CLIFF_POS.z; // 92
  const topY = SUNSET_CLIFF_POS.topY; // 6.1

  const roughWhiteTex = createRoughWhitewashTexture();
  const limeMat = new THREE.MeshStandardMaterial({
    color: isRiso ? RISO_HEX.paper : 0xf2ede4,
    map: roughWhiteTex,
    roughness: 0.94,
    metalness: 0.01,
  });
  const ochrePlasterMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xdac19c : 0xcfb08a,
    map: roughWhiteTex,
    roughness: 0.95,
  });
  const weatheredCapMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xe5dfd3 : 0xddd6c9,
    roughness: 0.96,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x262624,
    roughness: 0.65,
    metalness: 0.5,
  });
  const greenCartMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0x168a48 : 0x1f9250,
    roughness: 0.72,
    metalness: 0.05,
  });
  const umbrellaMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xcab69b : 0xb5a085,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xb56d45 : 0x9e5e3b,
    roughness: 0.9,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0x9b8e78 : 0x8a7d68,
    roughness: 0.94,
    metalness: 0.02,
  });
  const rockDarkMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0x766c5c : 0x675d4f,
    roughness: 0.96,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6e4b2e,
    roughness: 0.88,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x4b331e,
    roughness: 0.9,
  });
  const shutterBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1d5296,
    roughness: 0.75,
  });
  const cobbleTex = createCobblestoneTexture();
  const cobbleMat = new THREE.MeshStandardMaterial({
    map: cobbleTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const miradorPavingTex = createGranadaMiradorPavingTexture();
  const miradorPavingMat = new THREE.MeshStandardMaterial({
    map: miradorPavingTex,
    roughness: 0.92,
    metalness: 0.02,
  });

  // 2a. Multi-layered sculpted limestone cliff promontory jutting out over the sea
  const cliffBaseY = -3.2;
  const cliffHeight = topY - cliffBaseY;
  const mainRock = new THREE.Mesh(
    new THREE.CylinderGeometry(16.2, 20.8, cliffHeight, 11),
    rockMat
  );
  mainRock.position.set(px, cliffBaseY + cliffHeight * 0.5, pz);
  mainRock.scale.set(1.12, 1.0, 0.92);
  mainRock.receiveShadow = !isSoftwareGl;
  mainRock.castShadow = !isSoftwareGl;
  addInkEdges(mainRock, 32);
  promGroup.add(mainRock);

  const shelfMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(14.5, 11.4, 2.35, 10),
    rockDarkMat
  );
  shelfMesh.position.set(px - 6.8, topY - 1.25, pz);
  shelfMesh.scale.set(1.05, 1.0, 0.88);
  addInkEdges(shelfMesh, 30);
  promGroup.add(shelfMesh);

  const boulderSpecs = [
    { x: -16, y: 0.2, z: -11, rx: 6.2, ry: 3.8, rz: 5.4, dark: true },
    { x: -18, y: -0.6, z: 9, rx: 5.8, ry: 3.4, rz: 6.1, dark: false },
    { x: -21, y: -1.4, z: -2, rx: 4.5, ry: 2.9, rz: 4.8, dark: true },
    { x: -8, y: -0.2, z: -14, rx: 5.4, ry: 3.2, rz: 4.6, dark: false },
    { x: -7, y: -0.3, z: 14, rx: 5.6, ry: 3.0, rz: 4.4, dark: true },
    { x: 9, y: 2.2, z: -12, rx: 5.8, ry: 2.4, rz: 4.2, dark: false },
    { x: 10, y: 2.1, z: 12, rx: 5.5, ry: 2.2, rz: 4.2, dark: false },
  ];
  for (const bs of boulderSpecs) {
    const bMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), bs.dark ? rockDarkMat : rockMat);
    bMesh.scale.set(bs.rx, bs.ry, bs.rz);
    bMesh.position.set(px + bs.x, bs.y, pz + bs.z);
    bMesh.rotation.set(bs.x * 0.1, bs.z * 0.15, bs.y * 0.08);
    addInkEdges(bMesh, 34);
    promGroup.add(bMesh);
  }

  // Flagstone & pebble-mosaic mirador terrace deck
  const terraceMesh = new THREE.Mesh(new THREE.CylinderGeometry(14.8, 15.2, 0.55, 16), miradorPavingMat);
  terraceMesh.scale.set(1.18, 1.0, 0.88);
  terraceMesh.position.set(px - 2.2, topY + 0.04, pz);
  terraceMesh.receiveShadow = !isSoftwareGl;
  promGroup.add(terraceMesh);

  const terraceBody = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
  terraceBody.addShape(new CANNON.Box(new CANNON.Vec3(15.2, 0.5, 12.2)));
  terraceBody.position.set(px - 2.2, topY - 0.18, pz);
  staticColliders.push(terraceBody);

  // 2b. Rough, weathered whitewashed stone parapet wall (NO cobalt trim, NO spheres!)
  const rimRadiusX = 16.5;
  const rimRadiusZ = 12.1;
  const wallCount = 15;
  for (let i = 0; i < wallCount - 1; i++) {
    const f1 = i / (wallCount - 1);
    const f2 = (i + 1) / (wallCount - 1);
    // Open East entrance gap cleanly aligned to cobblestone ramp
    const ang = 0.42 + f1 * (Math.PI * 2 - 0.84);
    const nextAng = 0.42 + f2 * (Math.PI * 2 - 0.84);
    const x1 = px - 2.2 + Math.cos(ang) * rimRadiusX;
    const z1 = pz + Math.sin(ang) * rimRadiusZ;
    const x2 = px - 2.2 + Math.cos(nextAng) * rimRadiusX;
    const z2 = pz + Math.sin(nextAng) * rimRadiusZ;
    const segLen = Math.hypot(x2 - x1, z2 - z1) + 0.55;
    const segYaw = Math.atan2(x2 - x1, z2 - z1);

    // Deterministic slight organic wear per stone segment
    const hJitter = Math.sin(i * 3.17) * 0.09;
    const tJitter = Math.cos(i * 2.31) * 0.07;
    const wallH = 1.08 + hJitter;
    const wallThick = 0.86 + tJitter;

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(wallThick, wallH, segLen),
      i % 4 === 2 ? weatheredCapMat : limeMat
    );
    wall.position.set((x1 + x2) * 0.5, topY + wallH * 0.5 + 0.08, (z1 + z2) * 0.5);
    wall.rotation.y = segYaw;
    wall.rotation.z = Math.sin(i * 4.1) * 0.018;
    wall.castShadow = !isSoftwareGl;
    wall.receiveShadow = !isSoftwareGl;
    promGroup.add(wall);

    // Irregular rounded rough lime mortar coping stones on top of the wall
    const capCount = 3;
    for (let c = 0; c < capCount; c++) {
      const ct = (c + 0.5) / capCount;
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(wallThick + 0.08 + ((i + c) % 2) * 0.06, 0.16 + ((i * c) % 3) * 0.025, segLen / capCount + 0.12),
        (i + c) % 3 === 0 ? weatheredCapMat : limeMat
      );
      cap.position.set(
        x1 + (x2 - x1) * ct,
        topY + wallH + 0.12 + Math.sin(i * 2 + c * 1.9) * 0.025,
        z1 + (z2 - z1) * ct
      );
      cap.rotation.y = segYaw + Math.sin(i + c) * 0.03;
      cap.rotation.x = Math.cos(i * 1.7 + c) * 0.02;
      promGroup.add(cap);
    }

    const pBody = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    pBody.addShape(new CANNON.Box(new CANNON.Vec3(0.46, 0.85, segLen * 0.5)));
    pBody.position.set((x1 + x2) * 0.5, topY + 0.72, (z1 + z2) * 0.5);
    pBody.quaternion.setFromEuler(0, segYaw, 0);
    staticColliders.push(pBody);
  }

  // 2c. Flush Sloping Cobblestone Approach Road starting EXACTLY at coastal_ring western asphalt edge
  // coastal_ring at z=93.4 ends around x=-132.8 at h=2.42m; road ribbon renders at h+0.08=2.50m
  const rStartX = SUNSET_COBBLESTONE_START.x; // -132.6
  const rStartZ = SUNSET_COBBLESTONE_START.z; // 93.4
  const rStartY = groundHeightAt(rStartX, rStartZ) + 0.08;
  const rEndX = px + 14.0; // -158.0
  const rEndZ = pz + 0.4; // 92.4
  const rEndY = topY + 0.31; // Flush with terraceMesh top (topY + 0.04 + 0.275)
  const rDx = rEndX - rStartX;
  const rDz = rEndZ - rStartZ;
  const rDy = rEndY - rStartY;
  const rHoriz = Math.hypot(rDx, rDz);
  const rYaw = Math.atan2(rDx, rDz);
  const rPitch = Math.atan2(rDy, rHoriz);
  const rHyp = Math.hypot(rHoriz, rDy);
  const rMidX = (rStartX + rEndX) * 0.5;
  const rMidY = (rStartY + rEndY) * 0.5;
  const rMidZ = (rStartZ + rEndZ) * 0.5;

  // Single clean sloped stone embankment wedge tucked completely BELOW the cobblestone deck
  // (eliminates the horizontal blocks that used to poke up through the sloped cobblestones!)
  const wedgeThick = 3.8;
  const embWedge = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, wedgeThick, rHyp - 0.1),
    rockMat
  );
  embWedge.position.set(rMidX, rMidY - wedgeThick * 0.5 - 0.26, rMidZ);
  embWedge.rotation.order = 'YXZ';
  embWedge.rotation.y = rYaw;
  embWedge.rotation.x = -rPitch;
  promGroup.add(embWedge);

  // Sloped cobblestone road deck meeting both asphalt road (East) and terrace paving (West) flush
  const deckThick = 0.24;
  const roadDeck = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, deckThick, rHyp + 0.3),
    cobbleMat
  );
  roadDeck.position.set(rMidX, rMidY - deckThick * 0.5, rMidZ);
  roadDeck.rotation.order = 'YXZ';
  roadDeck.rotation.y = rYaw;
  roadDeck.rotation.x = -rPitch;
  roadDeck.receiveShadow = !isSoftwareGl;
  promGroup.add(roadDeck);

  // Subtle flat apron flush with the western shoulder of coastal_ring (no raised curb crossing asphalt!)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.08, 2.8), cobbleMat);
  apron.position.set(rStartX + 0.35, rStartY - 0.03, rStartZ + 0.05);
  apron.rotation.y = rYaw;
  apron.receiveShadow = !isSoftwareGl;
  promGroup.add(apron);

  // Low weathered whitewashed stone curbs starting 1.2m clear of the asphalt edge
  const curbLen = rHyp - 1.4;
  const curbShift = 0.65;
  const dirX = rDx / rHoriz;
  const dirZ = rDz / rHoriz;
  const dirY = rDy / rHyp;
  for (const side of [-1, 1]) {
    const nx = -Math.cos(rYaw) * side;
    const nz = Math.sin(rYaw) * side;
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, curbLen), limeMat);
    curb.position.set(
      rMidX + dirX * curbShift + nx * 3.16,
      rMidY + dirY * curbShift + 0.14,
      rMidZ + dirZ * curbShift + nz * 3.16
    );
    curb.rotation.order = 'YXZ';
    curb.rotation.y = rYaw;
    curb.rotation.x = -rPitch;
    promGroup.add(curb);
  }

  // Exact matching physics ramp collider (slightly embedded so car climbs seamlessly with zero lip)
  const rampBody = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
  rampBody.addShape(new CANNON.Box(new CANNON.Vec3(3.15, 0.25, (rHyp + 1.0) * 0.5)));
  rampBody.position.set(rMidX, rMidY - 0.25, rMidZ);
  rampBody.quaternion.setFromEuler(-rPitch, rYaw, 0, 'YXZ');
  staticColliders.push(rampBody);

  // 2d. Rustic Albaicín/Sacromonte Cave-House & Green Wooden Cart Kiosk (matching reference photos!)
  const kiosk = new THREE.Group();
  kiosk.name = 'granada_drinks_kiosk';
  const kx = px - 2.6;
  const kz = pz - 7.1;
  kiosk.position.set(kx, topY + 0.3, kz);
  kiosk.rotation.y = -0.18;
  promGroup.add(kiosk);

  // Left taller weathered whitewashed & ochre side house volume
  const sideHouse = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.7, 3.4), limeMat);
  sideHouse.position.set(-3.4, 1.85, -0.75);
  sideHouse.castShadow = !isSoftwareGl;
  sideHouse.receiveShadow = !isSoftwareGl;
  kiosk.add(sideHouse);

  const ochreWall = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3.35, 3.44), ochrePlasterMat);
  ochreWall.position.set(-1.35, 1.68, -0.78);
  kiosk.add(ochreWall);

  // Low terracotta sloped roof over left house
  const leftRoof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.2, 3.9), terracottaMat);
  leftRoof.position.set(-3.3, 3.78, -0.7);
  leftRoof.rotation.x = 0.14;
  kiosk.add(leftRoof);

  // Dark wooden shuttered window on left house
  const leftWin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.12), darkWoodMat);
  leftWin.position.set(-3.45, 2.05, 0.96);
  kiosk.add(leftWin);
  const leftWinGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.9, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.35 })
  );
  leftWinGlass.position.set(-3.45, 2.05, 0.96);
  kiosk.add(leftWinGlass);

  // Lower main whitewashed rustic kiosk house
  const mainHouse = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.75, 3.2), limeMat);
  mainHouse.position.set(1.3, 1.38, -0.75);
  mainHouse.castShadow = !isSoftwareGl;
  mainHouse.receiveShadow = !isSoftwareGl;
  kiosk.add(mainHouse);

  // Weathered rough parapet roof box above house
  const upperBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.25, 2.4), ochrePlasterMat);
  upperBox.position.set(1.8, 3.3, -1.05);
  kiosk.add(upperBox);

  const flatEave = new THREE.Mesh(new THREE.BoxGeometry(5.85, 0.16, 3.5), weatheredCapMat);
  flatEave.position.set(1.3, 2.78, -0.65);
  flatEave.rotation.x = 0.08;
  kiosk.add(flatEave);

  // Open window with warm lit interior + one blue and one brown open wooden shutter!
  const winGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd585,
    emissive: 0xffa630,
    emissiveIntensity: 0.55,
    roughness: 0.5,
  });
  const openWin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.15, 0.18), winGlowMat);
  openWin.position.set(0.15, 1.45, 0.82);
  kiosk.add(openWin);

  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.1, 0.24), darkWoodMat);
  winFrame.position.set(0.15, 0.86, 0.86);
  kiosk.add(winFrame);

  // Blue left open shutter & weathered brown right open shutter
  const shutterL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.12, 0.08), shutterBlueMat);
  shutterL.position.set(-0.78, 1.45, 0.96);
  shutterL.rotation.y = 0.42;
  kiosk.add(shutterL);
  const shutterR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.12, 0.08), woodMat);
  shutterR.position.set(1.08, 1.45, 0.96);
  shutterR.rotation.y = -0.35;
  kiosk.add(shutterR);

  // Rustic dark paneled wooden door on right side
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.05, 0.14), darkWoodMat);
  door.position.set(3.25, 1.04, 0.84);
  kiosk.add(door);

  // Small hand-written chalkboard menu leaning cleanly between the window & green cart
  const chalkMat = new THREE.MeshStandardMaterial({ map: createChalkboardTexture(), roughness: 0.85 });
  const chalkBoard = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.05, 0.07), chalkMat);
  chalkBoard.position.set(1.42, 0.56, 1.05);
  chalkBoard.rotation.x = -0.14;
  kiosk.add(chalkBoard);

  // Authentic weathered GREEN wooden drink cart outside (shifted slightly right clear of window & chairs!)
  const cartGroup = new THREE.Group();
  cartGroup.position.set(2.55, 0, 1.85);
  cartGroup.rotation.y = 0.08;
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.12, 0.72), greenCartMat);
  cartBody.position.y = 0.62;
  cartBody.castShadow = !isSoftwareGl;
  cartGroup.add(cartBody);

  const badgeMat = new THREE.MeshStandardMaterial({ map: createCartBadgeTexture(), roughness: 0.5 });
  const cartBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.64), badgeMat);
  cartBadge.position.set(0, 0.62, 0.37);
  cartGroup.add(cartBadge);

  const cartTop = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.1, 0.82), darkWoodMat);
  cartTop.position.y = 1.2;
  cartGroup.add(cartTop);

  // Small feet under wooden cart
  for (const fx of [-0.95, 0.95]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.6), greenCartMat);
    foot.position.set(fx, 0.07, 0);
    cartGroup.add(foot);
  }

  // Beer & cola glass bottles casually set out on top of the green cart
  for (const [bx, bz, kind] of [
    [-0.7, 0.05, 'beer'],
    [-0.44, -0.04, 'beer'],
    [-0.18, 0.08, 'cola'],
    [0.25, 0.02, 'cola'],
    [0.54, -0.05, 'beer'],
    [0.78, 0.06, 'beer'],
  ] as [number, number, 'beer' | 'cola'][]) {
    const bottle = buildDrinkBottle(kind);
    bottle.position.set(bx, 1.25, bz);
    bottle.scale.setScalar(0.98);
    cartGroup.add(bottle);
  }
  kiosk.add(cartGroup);

  // Large beige/tan patio umbrella ("ombrellone") shading the green cart!
  const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.75, 8), darkWoodMat);
  umbPole.position.set(2.38, 1.38, 2.15);
  kiosk.add(umbPole);
  const umbBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.75), weatheredCapMat);
  umbBase.position.set(2.38, 0.04, 2.15);
  kiosk.add(umbBase);
  const umbCanopy = new THREE.Mesh(new THREE.ConeGeometry(1.95, 0.56, 8, 1, true), umbrellaMat);
  umbCanopy.position.set(2.38, 2.68, 2.15);
  umbCanopy.castShadow = !isSoftwareGl;
  kiosk.add(umbCanopy);

  // Iconic red ribbed metal barrel ("bidone rosso") next to left house corner
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0xa62626, roughness: 0.62, metalness: 0.25 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.05, 14), barrelMat);
  barrel.position.set(-2.05, 0.53, 1.48);
  barrel.castShadow = !isSoftwareGl;
  kiosk.add(barrel);

  // Classic blue wooden chair tucked beside the red barrel
  const blueWoodChair = buildPlasticPatioChair(0x1f5ca8, isSoftwareGl);
  blueWoodChair.position.set(-2.95, 0, 1.42);
  blueWoodChair.rotation.y = 0.32;
  kiosk.add(blueWoodChair);

  // Subtle roof TV antenna like in the Granada street photo
  const antPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 6), ironMat);
  antPole.position.set(1.2, 4.9, -1.2);
  kiosk.add(antPole);
  for (const hy of [5.5, 5.85]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.03), ironMat);
    bar.position.set(1.2, hy, -1.2);
    kiosk.add(bar);
  }

  // Warm wrought-iron wall lantern hanging off the left house corner
  const lanternBulbMats: THREE.MeshStandardMaterial[] = [winGlowMat];
  const lBracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.55), ironMat);
  lBracket.position.set(-4.8, 3.15, 1.08);
  kiosk.add(lBracket);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xffa833,
    emissiveIntensity: 0.8,
    roughness: 0.25,
  });
  lanternBulbMats.push(bulbMat);
  const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), bulbMat);
  bulb.position.set(-4.8, 2.95, 1.3);
  kiosk.add(bulb);

  const kioskLight = new THREE.PointLight(0xffb454, 0, 18, 1.5);
  kioskLight.position.set(0.4, 2.6, 2.4);
  kiosk.add(kioskLight);

  const kioskBody = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
  kioskBody.addShape(new CANNON.Box(new CANNON.Vec3(4.6, 1.9, 2.2)));
  kioskBody.position.set(kx, topY + 1.9, kz);
  kioskBody.quaternion.setFromEuler(0, -0.18, 0);
  staticColliders.push(kioskBody);

  // 2e. Rustic gnarled Mediterranean olive/vine tree by the terrace edge (matching both photos!)
  const treeGroup = new THREE.Group();
  treeGroup.position.set(px + 3.4, topY + 0.3, pz - 6.0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x544434, roughness: 0.96 });
  const leafMat = new THREE.MeshStandardMaterial({ color: isRiso ? 0x3b7a40 : 0x456b38, roughness: 0.88 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 3.6, 7), trunkMat);
  trunk.position.y = 1.8;
  trunk.rotation.z = 0.14;
  trunk.castShadow = !isSoftwareGl;
  treeGroup.add(trunk);
  for (const [fx, fy, fz, r] of [
    [-0.9, 4.1, 0.4, 2.0],
    [0.8, 4.3, -0.3, 1.85],
    [0.1, 4.9, 0.2, 2.1],
    [-1.8, 3.5, 1.2, 1.45],
  ] as [number, number, number, number][]) {
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
    canopy.scale.set(1.15, 0.72, 1.05);
    canopy.position.set(fx, fy, fz);
    canopy.castShadow = !isSoftwareGl;
    treeGroup.add(canopy);
  }
  promGroup.add(treeGroup);

  // 2f. Authentic seating: 2 rustic slatted wood/iron benches facing the sunset + monoblock plastic patio chairs + cafe table!
  const benchSpecs = [
    { x: px - 12.2, z: pz - 1.4, yaw: -Math.PI / 2 - 0.1 },
    { x: px - 11.4, z: pz + 5.2, yaw: -Math.PI / 2 + 0.22 },
  ];
  benchSpecs.forEach((bp) => {
    const b = buildRusticSlattedBench(woodMat, ironMat, isSoftwareGl);
    b.position.set(bp.x, topY + 0.3, bp.z);
    b.rotation.y = bp.yaw;
    promGroup.add(b);

    const bBody = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    bBody.addShape(new CANNON.Box(new CANNON.Vec3(1.25, 0.6, 0.45)));
    bBody.position.set(bp.x, topY + 0.85, bp.z);
    bBody.quaternion.setFromEuler(0, bp.yaw, 0);
    staticColliders.push(bBody);
  });

  // Scattered molded black & white monoblock plastic patio chairs (matching image_0efe45eb.png & image_3312b793.png)
  // Two light chairs sit cleanly side-by-side right beneath the open window, clear of the green cart!
  const chairSpecs: { x: number; z: number; yaw: number; hex: number }[] = [
    { x: px - 6.8, z: pz + 4.8, yaw: -2.4, hex: 0x222325 },
    { x: px - 5.2, z: pz + 5.8, yaw: -2.9, hex: 0x222325 },
    { x: px - 4.4, z: pz + 3.8, yaw: -1.35, hex: 0x222325 },
    { x: px - 3.0, z: pz - 5.2, yaw: -0.05, hex: 0xf2f0eb },
    { x: px - 1.95, z: pz - 5.1, yaw: -0.25, hex: 0xd8d4cc },
  ];
  chairSpecs.forEach((cs) => {
    const ch = buildPlasticPatioChair(cs.hex, isSoftwareGl);
    ch.position.set(cs.x, topY + 0.3, cs.z);
    ch.rotation.y = cs.yaw;
    promGroup.add(ch);
  });

  // Small round dark metal cafe table with a beer & cola bottle
  const tableGroup = new THREE.Group();
  tableGroup.position.set(px - 6.0, topY + 0.3, pz + 4.3);
  const tTop = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.06, 14), darkWoodMat);
  tTop.position.y = 0.82;
  tableGroup.add(tTop);
  const tPole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.8, 8), ironMat);
  tPole.position.y = 0.4;
  tableGroup.add(tPole);
  const tFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.05, 10), ironMat);
  tFoot.position.y = 0.025;
  tableGroup.add(tFoot);
  const tb1 = buildDrinkBottle('beer');
  tb1.position.set(-0.2, 0.85, 0.1);
  tableGroup.add(tb1);
  const tb2 = buildDrinkBottle('cola');
  tb2.position.set(0.22, 0.85, -0.08);
  tableGroup.add(tb2);
  promGroup.add(tableGroup);

  group.add(promGroup);
  obstacleDiscs.push({
    id: 'granada_sunset_promontory',
    x: px - 2.2,
    z: pz,
    radius: 17.5,
  });

  const update = (_dt: number, elapsed: number, isTwilightOrNight: boolean) => {
    const glow = isTwilightOrNight ? 2.4 + Math.sin(elapsed * 2.8) * 0.25 : 0.4;
    lanternBulbMats.forEach((m) => {
      m.emissiveIntensity = glow;
    });
    kioskLight.intensity = isTwilightOrNight ? 26 : 0;
  };

  const applyTheme = (theme: ThemeStyle) => {
    const r = theme === 'riso';
    sofaMat.color.setHex(r ? 0x00b4d8 : 0x52b6e8);
    sofaCushionMat.color.setHex(r ? 0x48cae4 : 0x72ccf5);
    sofaPillowMat.color.setHex(r ? RISO_HEX.paper : 0xe0f4ff);
    limeMat.color.setHex(r ? RISO_HEX.paper : 0xf2ede4);
    ochrePlasterMat.color.setHex(r ? 0xdac19c : 0xcfb08a);
    weatheredCapMat.color.setHex(r ? 0xe5dfd3 : 0xddd6c9);
    rockMat.color.setHex(r ? 0x9b8e78 : 0x8a7d68);
    rockDarkMat.color.setHex(r ? 0x766c5c : 0x675d4f);
    leafMat.color.setHex(r ? 0x3b7a40 : 0x456b38);
    duoBench.applyTheme(theme);
    setInkEdgesVisible(group, r);
  };

  return {
    group,
    staticColliders,
    obstacleDiscs,
    update,
    applyTheme,
  };
}
