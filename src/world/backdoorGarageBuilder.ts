import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { ThemeStyle } from '../types/config';
import { BACKDOOR_LOT } from './terrainMath';
import { RISO_HEX, addInkEdges } from './materials';

export interface BackdoorGarageBuildResult {
  group: THREE.Group;
  colliders: CANNON.Body[];
  markerWorldPos: { x: number; z: number; y: number };
  landingObstacles: { id: string; x: number; z: number; radius: number }[];
  applyTheme: (theme: ThemeStyle) => void;
  update: (elapsed: number, dt: number) => void;
}

function createCrackedConcreteTexture(theme: ThemeStyle): THREE.CanvasTexture {
  const isRiso = theme === 'riso';
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isRiso ? '#E2DAC9' : '#6A6760';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle grime & oil patches
  for (let i = 0; i < 64; i++) {
    const px = ((i * 97) % 480) + 16;
    const py = ((i * 151) % 480) + 16;
    const r = 16 + (i % 5) * 14;
    ctx.fillStyle = isRiso
      ? i % 2 === 0
        ? 'rgba(24,24,24,0.06)'
        : 'rgba(130,115,92,0.11)'
      : i % 2 === 0
        ? 'rgba(35,34,30,0.16)'
        : 'rgba(155,130,96,0.16)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cracked concrete lines
  ctx.strokeStyle = isRiso ? 'rgba(24,24,24,0.36)' : 'rgba(24,24,22,0.46)';
  ctx.lineWidth = isRiso ? 2.4 : 2;
  const cracks: [number, number, number, number, number, number][] = [
    [40, 90, 120, 130, 210, 96],
    [290, 55, 340, 155, 395, 200],
    [70, 355, 165, 385, 240, 440],
    [300, 320, 370, 360, 455, 310],
    [210, 175, 260, 248, 225, 315],
  ];
  for (const [x0, y0, x1, y1, x2, y2] of cracks) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Regular perimeter dashed parking border
  ctx.strokeStyle = isRiso ? 'rgba(255,72,176,0.52)' : 'rgba(255,181,17,0.58)';
  ctx.lineWidth = 7;
  ctx.setLineDash([22, 16]);
  ctx.strokeRect(20, 20, 472, 472);
  ctx.setLineDash([]);

  // Painted parking bay stalls along North & South flanks of the expanded lot
  ctx.strokeStyle = isRiso ? 'rgba(24,24,24,0.35)' : 'rgba(245,238,215,0.48)';
  ctx.lineWidth = 4;
  for (let x = 56; x <= 340; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x, 108);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x, 404);
    ctx.lineTo(x, 486);
    ctx.stroke();
  }

  // Subtle stencil "NO PARKING" on the lot center tarmac
  ctx.save();
  ctx.translate(215, 256);
  ctx.font = '900 44px "PP Mori", Manrope, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isRiso ? 'rgba(24,24,24,0.16)' : 'rgba(255,181,17,0.22)';
  ctx.fillText('NO PARKING', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createChainLinkTexture(theme: ThemeStyle): THREE.CanvasTexture {
  const isRiso = theme === 'riso';
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);

  ctx.strokeStyle = isRiso ? 'rgba(24,24,24,0.68)' : 'rgba(186,196,208,0.78)';
  ctx.lineWidth = 3;
  // Crisp diamond wire mesh
  for (let offset = -64; offset <= 128; offset += 16) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + 64, 64);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(offset + 64, 0);
    ctx.lineTo(offset, 64);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createWarningSignTexture(
  topLine: string,
  mainLine: string,
  subLine: string,
  palette: 'red' | 'yellow' | 'black'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  if (palette === 'red') {
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(0, 0, 512, 256);
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#181818';
    ctx.strokeRect(10, 10, 492, 236);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(28, 26, 456, 78);
    ctx.fillStyle = '#FAF7F0';
    ctx.font = '900 48px "PP Mori", Manrope, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(topLine, 256, 67);
    ctx.fillStyle = '#181818';
    ctx.font = '900 54px "PP Mori", Manrope, system-ui, sans-serif';
    ctx.fillText(mainLine, 256, 154);
    ctx.font = '700 24px "PP Mori", Manrope, system-ui, sans-serif';
    ctx.fillText(subLine, 256, 210);
  } else if (palette === 'yellow') {
    ctx.fillStyle = '#FFB511';
    ctx.fillRect(0, 0, 512, 256);
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#181818';
    ctx.strokeRect(10, 10, 492, 236);
    ctx.fillStyle = '#181818';
    ctx.fillRect(28, 26, 456, 56);
    ctx.fillStyle = '#FFB511';
    ctx.font = '900 34px "PP Mori", Manrope, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(topLine, 256, 55);
    ctx.fillStyle = '#181818';
    ctx.font = '900 64px "PP Mori", Manrope, system-ui, sans-serif';
    ctx.fillText(mainLine, 256, 146);
    ctx.font = '800 24px "PP Mori", Manrope, system-ui, sans-serif';
    ctx.fillText(subLine, 256, 208);
  } else {
    ctx.fillStyle = '#181818';
    ctx.fillRect(0, 0, 512, 256);
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#FFB511';
    ctx.strokeRect(10, 10, 492, 236);
    ctx.fillStyle = '#FF48B0';
    ctx.font = '900 32px "PP Mori", Manrope, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(topLine, 256, 58);
    ctx.fillStyle = '#FAF7F0';
    ctx.font = '900 50px "PP Mori", Manrope, system-ui, sans-serif';
    ctx.fillText(mainLine, 256, 134);
    ctx.fillStyle = '#FFB511';
    ctx.font = '800 24px "PP Mori", Manrope, system-ui, sans-serif';
    ctx.fillText(subLine, 256, 202);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGarageSignTexture(theme: ThemeStyle): THREE.CanvasTexture {
  const isRiso = theme === 'riso';
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 148;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 148);
  if (isRiso) {
    ctx.fillStyle = '#181818';
    ctx.fillRect(18, 18, 480, 118);
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(10, 10, 480, 118);
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#181818';
    ctx.strokeRect(10, 10, 480, 118);
    ctx.fillStyle = '#FF48B0';
    ctx.fillRect(14, 14, 472, 28);
  } else {
    ctx.fillStyle = '#1E242E';
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 128, 18);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#00D9FF';
    ctx.stroke();
    ctx.fillStyle = '#E85D4A';
    ctx.beginPath();
    ctx.roundRect(14, 14, 484, 28, [12, 12, 0, 0]);
    ctx.fill();
  }

  ctx.font = '800 18px "PP Mori", Manrope, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FAF7F0';
  ctx.fillText('BACKDOOR · MARE EST', 256, 28);

  ctx.font = '800 40px "PP Mori", Manrope, system-ui, sans-serif';
  ctx.fillStyle = isRiso ? '#181818' : '#FAF7F0';
  ctx.fillText('🚪 PORTA SUL RETRO', 256, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createShutterTexture(theme: ThemeStyle): THREE.CanvasTexture {
  const isRiso = theme === 'riso';
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isRiso ? '#CFC9BE' : '#555A63';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = isRiso ? 'rgba(24,24,24,0.16)' : 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, y + 4, 256, 2);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 224, 256, 32);
  ctx.clip();
  ctx.fillStyle = '#FFB511';
  ctx.fillRect(0, 224, 256, 32);
  ctx.fillStyle = '#181818';
  for (let x = -32; x < 288; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 256);
    ctx.lineTo(x + 14, 256);
    ctx.lineTo(x + 30, 224);
    ctx.lineTo(x + 16, 224);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.font = '800 18px "PP Mori", Manrope, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = isRiso ? '#FF48B0' : '#00D9FF';
  ctx.fillText('BACKDOOR // LAB', 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBarrierStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FAF7F0';
  ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = '#DC2626';
  for (let x = -32; x < 288; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 22, 32);
    ctx.lineTo(x + 42, 0);
    ctx.lineTo(x + 20, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.needsUpdate = true;
  return tex;
}

function buildRetroSportsCoupe(initialTheme: ThemeStyle): {
  root: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  energyMat: THREE.MeshBasicMaterial;
  applyTheme: (theme: ThemeStyle) => void;
} {
  const isRiso = initialTheme === 'riso';
  const root = new THREE.Group();
  root.name = 'backdoor_retro_coupe';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xd9dde2 : 0xc4cbd4,
    metalness: isRiso ? 0.12 : 0.72,
    roughness: isRiso ? 0.75 : 0.3,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x162436,
    metalness: 0.45,
    roughness: 0.2,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xadb5bd, metalness: 0.55, roughness: 0.35 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3b5c });
  const energyMat = new THREE.MeshBasicMaterial({ color: isRiso ? RISO_HEX.blue : 0x00e5ff });

  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.46, 4.45), bodyMat);
  lowerBody.position.set(0, 0.56, 0);
  addInkEdges(lowerBody);
  root.add(lowerBody);

  const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.1, 4.5), trimMat);
  sideStrip.position.set(0, 0.42, 0);
  root.add(sideStrip);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 2.05), bodyMat);
  cabin.position.set(0, 0.98, -0.15);
  addInkEdges(cabin);
  root.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 0.92), glassMat);
  windshield.position.set(0, 0.95, 1.05);
  windshield.rotation.x = 0.48;
  root.add(windshield);

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 1.55), glassMat);
  sideWin.position.set(0, 0.99, -0.15);
  root.add(sideWin);

  const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.1, 1.05), trimMat);
  rearDeck.position.set(0, 0.95, -1.42);
  rearDeck.rotation.x = -0.26;
  addInkEdges(rearDeck);
  root.add(rearDeck);

  for (const sx of [-0.46, 0.46]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 0.58), trimMat);
    vent.position.set(sx, 0.96, -1.96);
    addInkEdges(vent);
    root.add(vent);

    const glowRing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.06), energyMat);
    glowRing.position.set(sx, 0.96, -2.26);
    root.add(glowRing);
  }

  const rearEnergyBand = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 0.08), energyMat);
  rearEnergyBand.position.set(0, 0.72, -2.24);
  root.add(rearEnergyBand);

  const frontEnergyBand = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.055, 0.07), energyMat);
  frontEnergyBand.position.set(0, 0.48, 2.24);
  root.add(frontEnergyBand);

  for (const sx of [-0.62, 0.62]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.06), headMat);
    head.position.set(sx, 0.62, 2.24);
    root.add(head);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.06), tailMat);
    tail.position.set(sx, 0.6, -2.24);
    root.add(tail);
  }

  const roofHook = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.08), trimMat);
  roofHook.position.set(0.45, 1.48, -0.8);
  roofHook.rotation.x = -0.2;
  root.add(roofHook);

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 10);
  rimGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-0.94, 1.38],
    [0.94, 1.38],
    [-0.94, -1.35],
    [0.94, -1.35],
  ]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.34, wz);
    root.add(w);
    const r = new THREE.Mesh(rimGeo, rimMat);
    r.position.set(wx, 0.34, wz);
    root.add(r);
  }

  return {
    root,
    bodyMat,
    energyMat,
    applyTheme(theme: ThemeStyle) {
      const nextRiso = theme === 'riso';
      bodyMat.color.setHex(nextRiso ? 0xd9dde2 : 0xc4cbd4);
      bodyMat.metalness = nextRiso ? 0.12 : 0.72;
      bodyMat.roughness = nextRiso ? 0.75 : 0.3;
      energyMat.color.setHex(nextRiso ? RISO_HEX.blue : 0x00e5ff);
    },
  };
}

function createNumberDecalTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.font = '900 84px "PP Mori", Manrope, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#181818';
  ctx.strokeText(text, 64, 68);
  ctx.fillStyle = '#FAF7F0';
  ctx.fillText(text, 64, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addCarWheels(
  root: THREE.Group,
  positions: [number, number][],
  radius: number,
  width: number,
  rimHex: number,
  tireHex = 0x181818
): { rimMats: THREE.MeshStandardMaterial[] } {
  const wheelMat = new THREE.MeshStandardMaterial({ color: tireHex, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: rimHex, metalness: 0.52, roughness: 0.34 });
  const wheelGeo = new THREE.CylinderGeometry(radius, radius, width, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.03, 10);
  rimGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of positions) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, radius, wz);
    root.add(w);
    const r = new THREE.Mesh(rimGeo, rimMat);
    r.position.set(wx, radius, wz);
    root.add(r);
  }
  return { rimMats: [rimMat] };
}

function buildATeamVan(initialTheme: ThemeStyle): {
  root: THREE.Group;
  applyTheme: (theme: ThemeStyle) => void;
} {
  const isRiso = initialTheme === 'riso';
  const root = new THREE.Group();
  root.name = 'backdoor_ateam_van';

  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x1c2026,
    roughness: isRiso ? 0.78 : 0.42,
    metalness: isRiso ? 0.08 : 0.35,
  });
  const greyMat = new THREE.MeshStandardMaterial({
    color: 0x4b525c,
    roughness: isRiso ? 0.78 : 0.46,
    metalness: isRiso ? 0.06 : 0.25,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: isRiso ? RISO_HEX.pink : 0xdc2626,
    roughness: 0.4,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x142230, metalness: 0.4, roughness: 0.2 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });

  // Chunky full-size van hull (5.8m long x 2.48m wide x 2.5m tall)
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.05, 5.75), greyMat);
  lower.position.set(0, 0.98, 0);
  addInkEdges(lower);
  root.add(lower);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.12, 4.95), blackMat);
  upper.position.set(0, 1.98, -0.35);
  addInkEdges(upper);
  root.add(upper);

  // Sloped windshield front
  const wind = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.72, 0.14), glassMat);
  wind.position.set(0, 1.88, 2.24);
  wind.rotation.x = -0.34;
  root.add(wind);

  // Iconic horizontal + rising diagonal red racing stripe along both sides
  for (const sgn of [-1, 1]) {
    const hStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 5.6), redMat);
    hStripe.position.set(sgn * 1.26, 1.48, -0.05);
    root.add(hStripe);

    const dStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 1.95), redMat);
    dStripe.position.set(sgn * 1.25, 2.02, -1.95);
    dStripe.rotation.x = -0.68;
    root.add(dStripe);
  }

  // Rear roof spoiler in red
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.18, 0.56), redMat);
  spoiler.position.set(0, 2.62, -2.55);
  addInkEdges(spoiler);
  root.add(spoiler);

  // Front chrome/dark bull bar + dual round fog lamps on roof
  const bullbar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.52, 0.18), blackMat);
  bullbar.position.set(0, 0.72, 2.98);
  addInkEdges(bullbar);
  root.add(bullbar);

  for (const sx of [-0.82, 0.82]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.08), headMat);
    head.position.set(sx, 0.92, 2.9);
    root.add(head);

    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.48, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xff2b3c })
    );
    tail.position.set(sx * 1.22, 1.05, -2.9);
    root.add(tail);
  }
  for (const lx of [-0.55, -0.18, 0.18, 0.55]) {
    const spot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 8), headMat);
    spot.rotation.x = Math.PI / 2;
    spot.position.set(lx, 2.64, 1.9);
    root.add(spot);
  }

  const { rimMats } = addCarWheels(
    root,
    [
      [-1.24, 1.72],
      [1.24, 1.72],
      [-1.24, -1.75],
      [1.24, -1.75],
    ],
    0.48,
    0.34,
    isRiso ? RISO_HEX.pink : 0xdc2626
  );

  return {
    root,
    applyTheme(theme: ThemeStyle) {
      const r = theme === 'riso';
      blackMat.roughness = r ? 0.78 : 0.42;
      blackMat.metalness = r ? 0.08 : 0.35;
      redMat.color.setHex(r ? RISO_HEX.pink : 0xdc2626);
      rimMats[0].color.setHex(r ? RISO_HEX.pink : 0xdc2626);
    },
  };
}

function buildKnightCoupe(initialTheme: ThemeStyle): {
  root: THREE.Group;
  scannerDot: THREE.Mesh;
  applyTheme: (theme: ThemeStyle) => void;
} {
  const isRiso = initialTheme === 'riso';
  const root = new THREE.Group();
  root.name = 'backdoor_knight_coupe';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x101319,
    metalness: isRiso ? 0.12 : 0.72,
    roughness: isRiso ? 0.65 : 0.18,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x121d2b, metalness: 0.65, roughness: 0.14 });
  const scannerMat = new THREE.MeshBasicMaterial({ color: 0xff1e2d });

  // Sleek long black wedge coupe (5.6m long x 2.38m wide x 1.48m tall)
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.56, 5.55), bodyMat);
  lower.position.set(0, 0.68, 0);
  addInkEdges(lower);
  root.add(lower);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.22, 2.2), bodyMat);
  hood.position.set(0, 0.92, 1.55);
  hood.rotation.x = 0.08;
  root.add(hood);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.52, 2.25), bodyMat);
  cabin.position.set(0, 1.24, -0.35);
  addInkEdges(cabin);
  root.add(cabin);

  const tTopGlass = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 1.35), glassMat);
  tTopGlass.position.set(0, 1.49, -0.3);
  root.add(tTopGlass);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 1.15), glassMat);
  windshield.position.set(0, 1.2, 1.02);
  windshield.rotation.x = 0.45;
  root.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.28), glassMat);
  rearGlass.position.set(0, 1.18, -1.78);
  rearGlass.rotation.x = -0.36;
  root.add(rearGlass);

  // Recessed front scanner housing + animated sweeping red light bar!
  const slot = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 0.14, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x2a080c })
  );
  slot.position.set(0, 0.72, 2.79);
  root.add(slot);

  const scannerDot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.11), scannerMat);
  scannerDot.position.set(0, 0.72, 2.82);
  root.add(scannerDot);

  // Continuous blacked-out red rear tail light panel
  const tailPanel = new THREE.Mesh(
    new THREE.BoxGeometry(2.12, 0.24, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x9e1120 })
  );
  tailPanel.position.set(0, 0.74, -2.79);
  root.add(tailPanel);

  addCarWheels(
    root,
    [
      [-1.16, 1.68],
      [1.16, 1.68],
      [-1.16, -1.68],
      [1.16, -1.68],
    ],
    0.42,
    0.3,
    0x2c323d
  );

  return {
    root,
    scannerDot,
    applyTheme(theme: ThemeStyle) {
      const r = theme === 'riso';
      bodyMat.metalness = r ? 0.12 : 0.72;
      bodyMat.roughness = r ? 0.65 : 0.18;
    },
  };
}

function buildAutomanCar(initialTheme: ThemeStyle): {
  root: THREE.Group;
  applyTheme: (theme: ThemeStyle) => void;
} {
  const isRiso = initialTheme === 'riso';
  const root = new THREE.Group();
  root.name = 'backdoor_automan_car';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f1c,
    metalness: isRiso ? 0.12 : 0.62,
    roughness: isRiso ? 0.7 : 0.22,
  });
  const neonMat = new THREE.MeshBasicMaterial({ color: isRiso ? RISO_HEX.blue : 0x00f5ff });
  const lineMat = new THREE.LineBasicMaterial({ color: isRiso ? RISO_HEX.blue : 0x00f5ff });

  const addNeonBox = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, bodyMat);
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 12), lineMat);
    mesh.add(edges);
    root.add(mesh);
  };

  // Sharp futuristic stealth wedge wrapped in glowing electric cyan wireframe lines!
  addNeonBox(2.44, 0.5, 5.5, 0, 0.64, 0);
  addNeonBox(2.38, 0.22, 2.0, 0, 0.88, 1.5, 0.16);
  addNeonBox(1.94, 0.44, 2.35, 0, 1.12, -0.25);
  addNeonBox(2.42, 0.16, 0.42, 0, 1.05, -2.55); // sharp rear wing

  // Glowing side accent strips
  for (const sgn of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 5.38), neonMat);
    strip.position.set(sgn * 1.24, 0.66, 0);
    root.add(strip);
  }
  const frontBar = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.09, 0.08), neonMat);
  frontBar.position.set(0, 0.56, 2.76);
  root.add(frontBar);

  const rearBar = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.11, 0.08), neonMat);
  rearBar.position.set(0, 0.72, -2.76);
  root.add(rearBar);

  const { rimMats } = addCarWheels(
    root,
    [
      [-1.18, 1.66],
      [1.18, 1.66],
      [-1.18, -1.66],
      [1.18, -1.66],
    ],
    0.42,
    0.32,
    isRiso ? RISO_HEX.blue : 0x00e5ff
  );

  return {
    root,
    applyTheme(theme: ThemeStyle) {
      const r = theme === 'riso';
      neonMat.color.setHex(r ? RISO_HEX.blue : 0x00f5ff);
      lineMat.color.setHex(r ? RISO_HEX.blue : 0x00f5ff);
      rimMats[0].color.setHex(r ? RISO_HEX.blue : 0x00e5ff);
    },
  };
}

function buildGeneralOrangeCoupe(initialTheme: ThemeStyle): {
  root: THREE.Group;
  applyTheme: (theme: ThemeStyle) => void;
} {
  const isRiso = initialTheme === 'riso';
  const root = new THREE.Group();
  root.name = 'backdoor_general_coupe';

  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xff5c0a,
    roughness: isRiso ? 0.68 : 0.28,
    metalness: isRiso ? 0.04 : 0.22,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.62 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x162436, metalness: 0.45, roughness: 0.2 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });

  // Wide classic 70s/80s muscle coupe (5.7m long x 2.42m wide x 1.56m tall)
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.62, 5.68), orangeMat);
  lower.position.set(0, 0.72, 0);
  addInkEdges(lower);
  root.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.56, 2.25), orangeMat);
  cabin.position.set(0, 1.3, -0.25);
  addInkEdges(cabin);
  root.add(cabin);

  // Subtle neutral white/black sporty roof stripe (clean, no sensitive emblems)
  const roofStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.04, 2.26),
    new THREE.MeshStandardMaterial({ color: 0xfaf7f0, roughness: 0.5 })
  );
  roofStripe.position.set(0, 1.59, -0.25);
  root.add(roofStripe);

  const wind = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.1, 0.96), glassMat);
  wind.position.set(0, 1.24, 1.02);
  wind.rotation.x = 0.54;
  root.add(wind);

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.36, 1.72), glassMat);
  sideWin.position.set(0, 1.3, -0.25);
  root.add(sideWin);

  // Signature black push bar on the front bumper
  const pushBar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.56, 0.22), trimMat);
  pushBar.position.set(0, 0.72, 2.95);
  addInkEdges(pushBar);
  root.add(pushBar);

  // Bold white "01" decals on both doors
  const decalTex = createNumberDecalTexture('01');
  const decalMat = new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, side: THREE.DoubleSide });
  for (const sgn of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.62), decalMat);
    decal.position.set(sgn * 1.23, 0.76, 0.05);
    decal.rotation.y = sgn > 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(decal);
  }

  for (const sx of [-0.76, 0.76]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.08), headMat);
    head.position.set(sx, 0.78, 2.86);
    root.add(head);
  }
  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.3, 0.08), trimMat);
  tailPanel.position.set(0, 0.74, -2.86);
  root.add(tailPanel);

  addCarWheels(
    root,
    [
      [-1.18, 1.74],
      [1.18, 1.74],
      [-1.18, -1.72],
      [1.18, -1.72],
    ],
    0.44,
    0.32,
    0xcfd6de
  );

  return {
    root,
    applyTheme(theme: ThemeStyle) {
      const r = theme === 'riso';
      orangeMat.roughness = r ? 0.68 : 0.28;
      orangeMat.metalness = r ? 0.04 : 0.22;
    },
  };
}

/**
 * Builds the expanded regular rectangular "Porta sul retro" lot extending from coastal_ring
 * straight East to the sea, enclosed by a chain-link fence (except the single West road entrance),
 * guarded by a half-stuck broken barrier gate with KEEP OUT signage, with the nerd garage shack
 * (exterior only), sparking antennas, and silver 80s coupe positioned at the sea-side far end.
 */
export function buildBackdoorGarage(initialTheme: ThemeStyle): BackdoorGarageBuildResult {
  const isRiso = initialTheme === 'riso';
  const baseX = BACKDOOR_LOT.centerX; // 168.5
  const baseZ = BACKDOOR_LOT.centerZ; // -72
  const baseY = BACKDOOR_LOT.surfaceY; // 2.95
  const halfX = BACKDOOR_LOT.widthX * 0.5; // 18
  const halfZ = BACKDOOR_LOT.depthZ * 0.5; // 14
  const gateHalfW = BACKDOOR_LOT.gateHalfWidth; // 4.8

  const group = new THREE.Group();
  group.name = 'backdoor_garage_zone';
  group.position.set(baseX, baseY, baseZ);

  const colliders: CANNON.Body[] = [];

  // 1. Concrete Rectangular Seawall Pier + Parking Lot Slab (extends down into the ocean seabed!)
  const padMat = new THREE.MeshStandardMaterial({
    map: createCrackedConcreteTexture(initialTheme),
    roughness: 0.94,
  });
  const seawallMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xc8c0b0 : 0x6b6f75,
    roughness: 0.9,
  });
  const slabH = 6.2;
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(BACKDOOR_LOT.widthX, slabH, BACKDOOR_LOT.depthZ),
    [seawallMat, seawallMat, padMat, seawallMat, seawallMat, seawallMat]
  );
  slab.position.set(0, -slabH * 0.5, 0);
  addInkEdges(slab, 32);
  group.add(slab);

  // Connecting road apron linking the West entrance directly onto coastal_ring (x=143.5..150.5)
  const drivewayLen = 7.4;
  const drivewayMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xe5ddcd : 0x565a62,
    roughness: 0.9,
  });
  const driveway = new THREE.Mesh(
    new THREE.BoxGeometry(drivewayLen, 0.36, gateHalfW * 2),
    drivewayMat
  );
  driveway.position.set(-halfX - drivewayLen * 0.5 + 0.25, -0.14, 0);
  addInkEdges(driveway, 30);
  group.add(driveway);

  // Flat static floor collider matching the whole rectangular lot & driveway apron so cars stay rock-solid over the seawall
  const lotFloorBody = new CANNON.Body({
    mass: 0,
    shape: new CANNON.Box(new CANNON.Vec3(halfX + 0.1, 0.5, halfZ + 0.1)),
  });
  lotFloorBody.position.set(baseX, baseY - 0.5, baseZ);
  colliders.push(lotFloorBody);

  const driveFloorBody = new CANNON.Body({
    mass: 0,
    shape: new CANNON.Box(new CANNON.Vec3(drivewayLen * 0.5 + 0.4, 0.35, gateHalfW + 0.2)),
  });
  driveFloorBody.position.set(baseX - halfX - drivewayLen * 0.5 + 0.25, baseY - 0.35, baseZ);
  colliders.push(driveFloorBody);

  // 2. Chain-link Perimeter Fence ("rete metallica") leaving ONLY the West driveway open!
  const fenceH = 2.85;
  const postMat = new THREE.MeshStandardMaterial({
    color: isRiso ? RISO_HEX.ink : 0x5a6470,
    metalness: 0.4,
    roughness: 0.5,
  });
  const meshBaseTex = createChainLinkTexture(initialTheme);
  const fenceMats: THREE.MeshBasicMaterial[] = [];

  const addFenceSpan = (
    cx: number,
    cz: number,
    length: number,
    rotY: number
  ) => {
    const tex = meshBaseTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, Math.round(length / 1.35)), Math.round(fenceH / 1.15));
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    fenceMats.push(mat);

    const spanGroup = new THREE.Group();
    spanGroup.position.set(cx, 0, cz);
    spanGroup.rotation.y = rotY;

    const panel = new THREE.Mesh(new THREE.PlaneGeometry(length, fenceH), mat);
    panel.position.y = fenceH * 0.5;
    spanGroup.add(panel);

    // Top & bottom steel rails
    const railGeo = new THREE.BoxGeometry(length, 0.09, 0.09);
    const topRail = new THREE.Mesh(railGeo, postMat);
    topRail.position.y = fenceH;
    const midRail = new THREE.Mesh(railGeo, postMat);
    midRail.position.y = fenceH * 0.5;
    const botRail = new THREE.Mesh(railGeo, postMat);
    botRail.position.y = 0.08;
    spanGroup.add(topRail, midRail, botRail);

    // Steel posts every ~4.5m
    const postCount = Math.max(2, Math.round(length / 4.5) + 1);
    const postGeo = new THREE.CylinderGeometry(0.08, 0.09, fenceH + 0.38, 6);
    const barbMat = new THREE.LineBasicMaterial({ color: isRiso ? RISO_HEX.ink : 0xc9d1dc });
    for (let i = 0; i < postCount; i++) {
      const px = -length * 0.5 + (length * i) / (postCount - 1);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, fenceH * 0.5 + 0.14, 0);
      spanGroup.add(post);

      // Slight tilted security arm at top
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.05), postMat);
      arm.position.set(px, fenceH + 0.25, 0.14);
      arm.rotation.x = 0.5;
      spanGroup.add(arm);
    }

    // Top tension wire (single lightweight Line per fence span)
    const wireGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-length * 0.5, fenceH + 0.44, 0.24),
      new THREE.Vector3(length * 0.5, fenceH + 0.44, 0.24),
    ]);
    const wire = new THREE.Line(wireGeo, barbMat);
    wire.raycast = () => {};
    spanGroup.add(wire);

    group.add(spanGroup);

    // Static collider along the chain-link wall
    const body = new CANNON.Body({
      mass: 0,
      shape: new CANNON.Box(new CANNON.Vec3(length * 0.5, fenceH * 0.5 + 0.3, 0.2)),
    });
    body.position.set(baseX + cx, baseY + fenceH * 0.5, baseZ + cz);
    body.quaternion.setFromEuler(0, rotY, 0);
    colliders.push(body);
  };

  // North, South, East (sea-side) full walls
  addFenceSpan(0, -halfZ, BACKDOOR_LOT.widthX, 0);
  addFenceSpan(0, halfZ, BACKDOOR_LOT.widthX, Math.PI);
  addFenceSpan(halfX, 0, BACKDOOR_LOT.depthZ, -Math.PI / 2);

  // West flanking segments leaving ONLY [-gateHalfW, +gateHalfW] open for road entry!
  const flankLen = halfZ - gateHalfW; // 9.2m each side
  addFenceSpan(-halfX, -halfZ + flankLen * 0.5, flankLen, Math.PI / 2);
  addFenceSpan(-halfX, halfZ - flankLen * 0.5, flankLen, Math.PI / 2);

  // 3. Entrance Gate with Broken Half-Stuck Striped Barrier & KEEP OUT Signs
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-halfX + 0.4, 0, 0);

  // Heavy gate pillars flanking the driveway
  for (const sgn of [-1, 1] as const) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.3, 0.65), seawallMat);
    pillar.position.set(0, 1.65, sgn * (gateHalfW + 0.35));
    addInkEdges(pillar);
    gateGroup.add(pillar);

    const pBody = new CANNON.Body({
      mass: 0,
      shape: new CANNON.Box(new CANNON.Vec3(0.35, 1.65, 0.35)),
    });
    pBody.position.set(baseX - halfX + 0.4, baseY + 1.65, baseZ + sgn * (gateHalfW + 0.35));
    colliders.push(pBody);
  }

  // Barrier counterweight pedestal on the North side of the entrance
  const pedMat = new THREE.MeshStandardMaterial({ color: 0xffb511, roughness: 0.48 });
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.35, 0.72), pedMat);
  pedestal.position.set(0.45, 0.68, -gateHalfW - 0.1);
  addInkEdges(pedestal);
  gateGroup.add(pedestal);

  // Warning beacon sitting on top of the barrier pedestal
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff7b00 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), beaconMat);
  beacon.position.set(0.45, 1.48, -gateHalfW - 0.1);
  gateGroup.add(beacon);

  // BROKEN / JAMMED striped barrier boom arm stuck crookedly half-way up (~30 deg, slight bend)
  const armPivot = new THREE.Group();
  armPivot.position.set(0.45, 1.15, -gateHalfW - 0.1);
  armPivot.rotation.x = -0.52; // Stuck half-way (~30 deg), drivable underneath for normal cars!
  armPivot.rotation.z = 0.08; // Slightly bent/crooked as if broken
  const barrierTex = createBarrierStripeTexture();
  const armMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.18, gateHalfW * 1.92),
    new THREE.MeshStandardMaterial({ map: barrierTex, roughness: 0.42 })
  );
  armMesh.position.set(0, 0, gateHalfW * 0.96);
  addInkEdges(armMesh);
  armPivot.add(armMesh);
  gateGroup.add(armPivot);

  // Warning Signs mounted facing West toward the coastal road (zero "Area 51" text)
  const keepOutTex = createWarningSignTexture('KEEP OUT', 'NO ENTRY', 'PRIVATE PROPERTY', 'red');
  const restrictedTex = createWarningSignTexture('ATTENZIONE', 'KEEP OUT', 'ACCESSO RISERVATO', 'yellow');
  const gateOpenNoteTex = createWarningSignTexture('AVVISO', 'SBARRA GUASTA', 'ENTRA A TUO RISCHIO', 'black');

  const mountFenceSign = (tex: THREE.CanvasTexture, lx: number, ly: number, lz: number, w: number, h: number) => {
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(lx, ly, lz);
    mesh.rotation.y = -Math.PI / 2;
    gateGroup.add(mesh);
  };
  mountFenceSign(keepOutTex, -0.52, 2.05, -gateHalfW - 2.6, 2.6, 1.3);
  mountFenceSign(restrictedTex, -0.52, 2.05, gateHalfW + 2.6, 2.6, 1.3);
  mountFenceSign(gateOpenNoteTex, -0.52, 1.95, -gateHalfW - 5.9, 2.4, 1.2);

  group.add(gateGroup);

  // 4. Nerd Garage Shack ("casottino") moved far away from the paved road to the SEA-SIDE East end!
  const wallMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xf2ebdd : 0x8f8c84,
    roughness: 0.88,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0x2c3442 : 0x3b424c,
    roughness: 0.65,
    metalness: 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isRiso ? RISO_HEX.pink : 0xe85d4a,
    roughness: 0.55,
  });

  // Orient garage sub-group facing West (-X) toward the gate & road at the far sea-side East end!
  const garageSub = new THREE.Group();
  const garageLocalX = halfX - 7.8;
  const garageLocalZ = -6.0;
  garageSub.position.set(garageLocalX, 0, garageLocalZ);
  garageSub.rotation.y = -Math.PI / 2; // local +Z faces -X (West) toward incoming drivers!

  const garageW = 8.4;
  const garageH = 4.0;
  const garageD = 5.6;

  const building = new THREE.Mesh(new THREE.BoxGeometry(garageW, garageH, garageD), wallMat);
  building.position.set(0, garageH * 0.5, 0);
  addInkEdges(building);
  garageSub.add(building);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(garageW + 0.9, 0.28, garageD + 1.5), roofMat);
  roof.position.set(0, garageH + 0.14, 0.35);
  roof.rotation.x = 0.07;
  addInkEdges(roof);
  garageSub.add(roof);

  const shutterMat = new THREE.MeshStandardMaterial({
    map: createShutterTexture(initialTheme),
    roughness: 0.68,
    metalness: 0.25,
  });
  const shutter = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.7), shutterMat);
  shutter.position.set(0, 1.38, garageD * 0.5 + 0.03);
  garageSub.add(shutter);

  const winMat = new THREE.MeshBasicMaterial({
    color: isRiso ? RISO_HEX.blue : 0x00e5ff,
  });
  const sideWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.72), winMat);
  sideWindow.position.set(garageW * 0.5 + 0.03, 2.2, 0.4);
  sideWindow.rotation.y = Math.PI / 2;
  garageSub.add(sideWindow);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(garageW + 0.12, 0.28, 0.14), accentMat);
  stripe.position.set(0, 3.05, garageD * 0.5 + 0.04);
  addInkEdges(stripe);
  garageSub.add(stripe);

  const signMat = new THREE.MeshBasicMaterial({
    map: createGarageSignTexture(initialTheme),
    transparent: true,
    side: THREE.DoubleSide,
  });
  const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.8), signMat);
  signPlane.position.set(0, garageH + 1.2, garageD * 0.5 + 0.55);
  garageSub.add(signPlane);

  const signBack = new THREE.Mesh(new THREE.BoxGeometry(6.35, 1.92, 0.12), roofMat);
  signBack.position.set(0, garageH + 1.2, garageD * 0.5 + 0.46);
  addInkEdges(signBack);
  garageSub.add(signBack);

  // Sci-fi roof antennas + lightweight occasional sparks / lightning bolts
  const antennaGroup = new THREE.Group();
  antennaGroup.position.set(2.2, garageH + 0.22, -0.8);

  const metalPoleMat = new THREE.MeshStandardMaterial({
    color: 0x454d58,
    metalness: 0.5,
    roughness: 0.4,
  });
  const coilGlowMat = new THREE.MeshBasicMaterial({
    color: isRiso ? RISO_HEX.pink : 0x00e5ff,
  });

  const mast1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 4.4, 8), metalPoleMat);
  mast1.position.y = 2.2;
  antennaGroup.add(mast1);

  for (const ry of [2.6, 3.1, 3.6]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.32 - (ry - 2.6) * 0.05, 0.045, 6, 12),
      metalPoleMat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    antennaGroup.add(ring);
  }

  const orb1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), coilGlowMat);
  orb1.position.y = 4.5;
  antennaGroup.add(orb1);

  const dishMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.8, 6), metalPoleMat);
  dishMast.position.set(-2.1, 0.9, 0.8);
  antennaGroup.add(dishMast);
  const dish = new THREE.Mesh(
    new THREE.ConeGeometry(0.85, 0.45, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.4, side: THREE.DoubleSide })
  );
  dish.position.set(-2.1, 1.85, 0.8);
  dish.rotation.x = 2.1;
  dish.rotation.z = -0.35;
  antennaGroup.add(dish);

  const mast2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 2.8, 6), metalPoleMat);
  mast2.position.set(-1.05, 1.4, -0.5);
  antennaGroup.add(mast2);
  const orb2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), coilGlowMat);
  orb2.position.set(-1.05, 2.88, -0.5);
  antennaGroup.add(orb2);

  const boltMat = new THREE.LineBasicMaterial({ color: 0x00ffff });
  const bolts: THREE.Line[] = [];
  const boltSeeds: [number, number, number][][] = [
    [
      [0, 4.5, 0],
      [-0.35, 3.95, 0.25],
      [-0.65, 3.55, -0.18],
      [-1.05, 2.88, -0.5],
    ],
    [
      [0, 4.5, 0],
      [0.45, 4.95, 0.15],
      [0.2, 5.35, -0.2],
      [0.65, 5.65, 0.1],
    ],
    [
      [0, 4.5, 0],
      [-0.55, 4.75, -0.22],
      [-0.95, 4.35, 0.18],
    ],
  ];
  for (const pts of boltSeeds) {
    const geo = new THREE.BufferGeometry().setFromPoints(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const line = new THREE.Line(geo, boltMat);
    line.visible = false;
    line.raycast = () => {};
    bolts.push(line);
    antennaGroup.add(line);
  }
  const sparkFlashMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
  });
  const sparkFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), sparkFlashMat);
  sparkFlash.position.y = 4.5;
  sparkFlash.visible = false;
  sparkFlash.raycast = () => {};
  antennaGroup.add(sparkFlash);

  garageSub.add(antennaGroup);
  group.add(garageSub);

  // Garage building static collider (rotated -Math.PI/2 -> swap W and D)
  const garageBody = new CANNON.Body({
    mass: 0,
    shape: new CANNON.Box(new CANNON.Vec3(garageD * 0.5, garageH * 0.5, garageW * 0.5)),
  });
  garageBody.position.set(baseX + garageLocalX, baseY + garageH * 0.5, baseZ + garageLocalZ);
  colliders.push(garageBody);

  // 5. Minimal Abandoned Lot Props (NO colliders — placed near fence corners clear of driving lane)
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.92 });
  const tireGeo = new THREE.TorusGeometry(0.42, 0.17, 7, 12);
  tireGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.position.set(halfX - 4.2 + (i === 2 ? 0.12 : 0), 0.17 + i * 0.3, -halfZ + 3.2 + (i === 2 ? -0.1 : 0));
    group.add(tire);
  }

  const barrelMat1 = new THREE.MeshStandardMaterial({ color: RISO_HEX.yellow, roughness: 0.65 });
  const barrelMat2 = new THREE.MeshStandardMaterial({ color: RISO_HEX.teal, roughness: 0.65 });
  const bGeo = new THREE.CylinderGeometry(0.36, 0.36, 1.05, 10);
  const b1 = new THREE.Mesh(bGeo, barrelMat1);
  b1.position.set(halfX - 4.8, 0.52, -halfZ + 5.2);
  addInkEdges(b1, 28);
  group.add(b1);
  const b2 = new THREE.Mesh(bGeo, barrelMat2);
  b2.position.set(halfX - 3.9, 0.52, -halfZ + 5.8);
  addInkEdges(b2, 28);
  group.add(b2);

  const crateMat = new THREE.MeshStandardMaterial({ color: 0xa47c4f, roughness: 0.9 });
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.95), crateMat);
  crate.position.set(halfX - 4.4, 0.42, halfZ - 3.8);
  crate.rotation.y = 0.24;
  addInkEdges(crate);
  group.add(crate);

  // Subtle sea-side concrete bumper bollards inside the East chain-link edge
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xffb511, roughness: 0.5 });
  for (let bz = -halfZ + 3.5; bz <= halfZ - 3.5; bz += 6.0) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.9, 8), bollardMat);
    b.position.set(halfX - 1.25, 0.45, bz);
    group.add(b);
  }

  // 6. Parked 80s Cult TV Fleet — properly scaled to match the player's car!
  const carLocalX = halfX - 13.5;
  const carLocalZ = 11.2;
  const carLocalYaw = -Math.PI / 2 - 0.26;
  const coupe = buildRetroSportsCoupe(initialTheme);
  coupe.root.scale.setScalar(1.28); // Upscaled to match player's chunky rally car!
  coupe.root.position.set(carLocalX, 0.04, carLocalZ);
  coupe.root.rotation.y = carLocalYaw;
  group.add(coupe.root);

  const carBody = new CANNON.Body({
    mass: 0,
    shape: new CANNON.Box(new CANNON.Vec3(1.28, 0.9, 2.86)),
  });
  carBody.position.set(baseX + carLocalX, baseY + 0.9, baseZ + carLocalZ);
  carBody.quaternion.setFromEuler(0, carLocalYaw, 0);
  colliders.push(carBody);

  // Additional parked 80s TV fleet along North & South bays (keeping central aisle clear!)
  const aTeam = buildATeamVan(initialTheme);
  const aTeamPos = { x: -15.5, z: -17.5, yaw: 0.14 };
  aTeam.root.position.set(aTeamPos.x, 0.04, aTeamPos.z);
  aTeam.root.rotation.y = aTeamPos.yaw;
  group.add(aTeam.root);
  const aTeamBody = new CANNON.Body({
    mass: 0,
    shape: new CANNON.Box(new CANNON.Vec3(1.28, 1.32, 2.9)),
  });
  aTeamBody.position.set(baseX + aTeamPos.x, baseY + 1.32, baseZ + aTeamPos.z);
  aTeamBody.quaternion.setFromEuler(0, aTeamPos.yaw, 0);
  colliders.push(aTeamBody);

  const knight = buildKnightCoupe(initialTheme);
  const knightPos = { x: -4.5, z: -17.5, yaw: 0.04 };
  knight.root.position.set(knightPos.x, 0.04, knightPos.z);
  knight.root.rotation.y = knightPos.yaw;
  group.add(knight.root);
  const knightBody = new CANNON.Body({
    mass: 0,
    shape: new CANNON.Box(new CANNON.Vec3(1.22, 0.78, 2.82)),
  });
  knightBody.position.set(baseX + knightPos.x, baseY + 0.78, baseZ + knightPos.z);
  knightBody.quaternion.setFromEuler(0, knightPos.yaw, 0);
  colliders.push(knightBody);

  const automan = buildAutomanCar(initialTheme);
  const automanPos = { x: 6.5, z: -17.5, yaw: -0.06 };
  automan.root.position.set(automanPos.x, 0.04, automanPos.z);
  automan.root.rotation.y = automanPos.yaw;
  group.add(automan.root);
  const automanBody = new CANNON.Body({
    mass: 0,
    shape: new CANNON.Box(new CANNON.Vec3(1.24, 0.72, 2.78)),
  });
  automanBody.position.set(baseX + automanPos.x, baseY + 0.72, baseZ + automanPos.z);
  automanBody.quaternion.setFromEuler(0, automanPos.yaw, 0);
  colliders.push(automanBody);

  const general = buildGeneralOrangeCoupe(initialTheme);
  const generalPos = { x: -7.5, z: 17.5, yaw: Math.PI - 0.1 };
  general.root.position.set(generalPos.x, 0.04, generalPos.z);
  general.root.rotation.y = generalPos.yaw;
  group.add(general.root);
  const generalBody = new CANNON.Body({
    mass: 0,
    shape: new CANNON.Box(new CANNON.Vec3(1.24, 0.82, 2.86)),
  });
  generalBody.position.set(baseX + generalPos.x, baseY + 0.82, baseZ + generalPos.z);
  generalBody.quaternion.setFromEuler(0, generalPos.yaw, 0);
  colliders.push(generalBody);

  // 7. Front Interactive Marker (comfortably reachable right in front of the garage shutter!)
  const markerLocalX = garageLocalX - 6.6;
  const markerLocalZ = garageLocalZ;
  const markerRingMat = new THREE.MeshBasicMaterial({
    color: isRiso ? RISO_HEX.pink : 0x00e5ff,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const markerRing = new THREE.Mesh(new THREE.RingGeometry(1.85, 2.4, 32), markerRingMat);
  markerRing.rotation.x = -Math.PI / 2;
  markerRing.position.set(markerLocalX, 0.08, markerLocalZ);
  markerRing.raycast = () => {};
  group.add(markerRing);

  const markerDiamondMat = new THREE.MeshBasicMaterial({
    color: isRiso ? RISO_HEX.yellow : 0xffb511,
  });
  const markerDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), markerDiamondMat);
  markerDiamond.position.set(markerLocalX, 1.5, markerLocalZ);
  markerDiamond.raycast = () => {};
  addInkEdges(markerDiamond, 22);
  group.add(markerDiamond);

  let burstCooldown = 1.6;
  let burstTimer = 0;

  return {
    group,
    colliders,
    markerWorldPos: { x: baseX + markerLocalX, z: baseZ + markerLocalZ, y: baseY },
    landingObstacles: [
      { id: 'backdoor_garage', x: baseX + garageLocalX, z: baseZ + garageLocalZ, radius: 6.4 },
      { id: 'backdoor_coupe', x: baseX + carLocalX, z: baseZ + carLocalZ, radius: 3.7 },
      { id: 'backdoor_ateam', x: baseX + aTeamPos.x, z: baseZ + aTeamPos.z, radius: 3.8 },
      { id: 'backdoor_knight', x: baseX + knightPos.x, z: baseZ + knightPos.z, radius: 3.6 },
      { id: 'backdoor_automan', x: baseX + automanPos.x, z: baseZ + automanPos.z, radius: 3.6 },
      { id: 'backdoor_general', x: baseX + generalPos.x, z: baseZ + generalPos.z, radius: 3.6 },
    ],
    applyTheme(theme: ThemeStyle) {
      const nextRiso = theme === 'riso';
      wallMat.color.setHex(nextRiso ? 0xf2ebdd : 0x8f8c84);
      roofMat.color.setHex(nextRiso ? 0x2c3442 : 0x3b424c);
      seawallMat.color.setHex(nextRiso ? 0xc8c0b0 : 0x6b6f75);
      drivewayMat.color.setHex(nextRiso ? 0xe5ddcd : 0x565a62);
      accentMat.color.setHex(nextRiso ? RISO_HEX.pink : 0xe85d4a);
      winMat.color.setHex(nextRiso ? RISO_HEX.blue : 0x00e5ff);
      coilGlowMat.color.setHex(nextRiso ? RISO_HEX.pink : 0x00e5ff);
      boltMat.color.setHex(nextRiso ? RISO_HEX.blue : 0x00ffff);
      markerRingMat.color.setHex(nextRiso ? RISO_HEX.pink : 0x00e5ff);
      postMat.color.setHex(nextRiso ? RISO_HEX.ink : 0x5a6470);
      coupe.applyTheme(theme);
      aTeam.applyTheme(theme);
      knight.applyTheme(theme);
      automan.applyTheme(theme);
      general.applyTheme(theme);

      const oldPad = padMat.map;
      padMat.map = createCrackedConcreteTexture(theme);
      padMat.needsUpdate = true;
      oldPad?.dispose();

      const oldShutter = shutterMat.map;
      shutterMat.map = createShutterTexture(theme);
      shutterMat.needsUpdate = true;
      oldShutter?.dispose();

      const oldSign = signMat.map;
      signMat.map = createGarageSignTexture(theme);
      signMat.needsUpdate = true;
      oldSign?.dispose();

      const freshChain = createChainLinkTexture(theme);
      for (const fm of fenceMats) {
        const prev = fm.map;
        const repX = prev?.repeat.x ?? 8;
        const repY = prev?.repeat.y ?? 2;
        const cloned = freshChain.clone();
        cloned.repeat.set(repX, repY);
        cloned.needsUpdate = true;
        fm.map = cloned;
        fm.needsUpdate = true;
        prev?.dispose();
      }
      freshChain.dispose();
    },
    update(elapsed: number, dt: number) {
      markerDiamond.rotation.y = elapsed * 2.0;
      markerDiamond.position.y = 1.5 + Math.sin(elapsed * 2.6) * 0.22;
      const pulse = 1 + Math.sin(elapsed * 3.0) * 0.06;
      markerRing.scale.set(pulse, pulse, 1);

      // Sweeping red scanner light across the Knight coupe nose grille
      knight.scannerDot.position.x = Math.sin(elapsed * 3.1) * 0.5;

      // Irregular flickering amber warning beacon on the broken barrier pedestal
      const blinkOn = Math.sin(elapsed * 4.3) > 0.15 && Math.sin(elapsed * 19.0) > -0.55;
      beaconMat.color.setHex(blinkOn ? 0xff9a1f : 0x452804);

      // Lightweight occasional spark/bolt bursts
      if (burstTimer > 0) {
        burstTimer -= dt;
        const flicker = Math.sin(elapsed * 58) > -0.25;
        sparkFlash.visible = flicker;
        bolts[0].visible = flicker;
        bolts[1].visible = Math.sin(elapsed * 43 + 1.2) > 0.1;
        bolts[2].visible = Math.sin(elapsed * 37 + 2.4) > 0.25;
        if (burstTimer <= 0) {
          sparkFlash.visible = false;
          for (const b of bolts) b.visible = false;
          burstCooldown = 1.8 + Math.random() * 3.0;
        }
      } else {
        burstCooldown -= dt;
        if (burstCooldown <= 0) {
          burstTimer = 0.14 + Math.random() * 0.14;
        }
      }
    },
  };
}
