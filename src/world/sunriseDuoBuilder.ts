import * as THREE from 'three';
import { addInkEdges } from './materials';
import { ThemeStyle } from '../types/config';

export const SUNRISE_DUO_BENCH_POS = { x: 194, z: 12.2 } as const;

/** Custom high-detail vintage portrait face texture for the smiling woman (mapped centered at u=0.5). */
function createWomanFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Warm sunlit peach-ivory complexion matching the vintage film portrait
  ctx.fillStyle = '#efb388';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle sunlit forehead & cheekbone glow + gentle jaw shadow
  const faceGrad = ctx.createRadialGradient(256, 232, 18, 256, 256, 170);
  faceGrad.addColorStop(0, 'rgba(255, 235, 208, 0.5)');
  faceGrad.addColorStop(0.65, 'rgba(239, 179, 136, 0)');
  faceGrad.addColorStop(1, 'rgba(168, 98, 62, 0.28)');
  ctx.fillStyle = faceGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Warm rosy blush across both cheeks (matching the sunlit vintage film tone)
  for (const cx of [203, 309]) {
    const blush = ctx.createRadialGradient(cx, 272, 4, cx, 272, 38);
    blush.addColorStop(0, 'rgba(228, 98, 72, 0.52)');
    blush.addColorStop(1, 'rgba(228, 98, 72, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(cx, 272, 38, 0, Math.PI * 2);
    ctx.fill();
  }

  // Softly feathered golden-brown eyebrows
  ctx.strokeStyle = '#7d4d27';
  ctx.lineCap = 'round';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(205, 210);
  ctx.quadraticCurveTo(226, 196, 245, 206);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(267, 205);
  ctx.quadraticCurveTo(286, 194, 307, 207);
  ctx.stroke();

  // Gentle crinkle smile lines beneath eyes
  ctx.strokeStyle = 'rgba(155, 86, 56, 0.34)';
  ctx.lineWidth = 2;
  for (const [x1, x2] of [[207, 240], [272, 305]] as [number, number][]) {
    ctx.beginPath();
    ctx.moveTo(x1, 244);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, 250, x2, 244);
    ctx.stroke();
  }

  // Bright, warm, expressive almond eyes looking slightly upward-right (matching photo!)
  const drawEye = (ex: number, ey: number, shiftX: number) => {
    // Soft lid crease
    ctx.strokeStyle = 'rgba(128, 68, 38, 0.5)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(ex - 17, ey - 10);
    ctx.quadraticCurveTo(ex, ey - 18, ex + 17, ey - 10);
    ctx.stroke();

    // Larger crisp sclera for expressive portrait readability
    ctx.fillStyle = '#fcfaf6';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 17, 10.5, shiftX * 0.03, 0, Math.PI * 2);
    ctx.fill();

    // Warm dark hazel-brown iris & pupil
    ctx.fillStyle = '#3d2415';
    ctx.beginPath();
    ctx.arc(ex + 2.5, ey - 1, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#140c08';
    ctx.beginPath();
    ctx.arc(ex + 2.8, ey - 1.2, 4.0, 0, Math.PI * 2);
    ctx.fill();

    // Bright sunlit catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 5.0, ey - 3.6, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Crisp upper eyelashes & subtle lower line
    ctx.strokeStyle = '#1b110c';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(ex - 18, ey + 1);
    ctx.quadraticCurveTo(ex, ey - 13, ex + 19, ey - 1);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ex - 14, ey + 6);
    ctx.quadraticCurveTo(ex, ey + 11, ex + 14, ey + 6);
    ctx.stroke();
  };
  drawEye(225, 229, -1);
  drawEye(287, 226, 1);

  // Subtle nose bridge shading & nostrils (pairs with sculpted 3D nose tip!)
  ctx.fillStyle = 'rgba(155, 88, 52, 0.22)';
  ctx.beginPath();
  ctx.ellipse(257, 268, 12, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7e3f27';
  ctx.beginPath();
  ctx.ellipse(249, 271, 3.5, 2.1, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(265, 270, 3.5, 2.1, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Warm nasolabial smile creases
  ctx.strokeStyle = 'rgba(156, 86, 54, 0.34)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(232, 275);
  ctx.quadraticCurveTo(212, 294, 210, 314);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(282, 274);
  ctx.quadraticCurveTo(300, 290, 302, 310);
  ctx.stroke();

  // Radiant wide open vintage smile with clean white teeth!
  ctx.fillStyle = '#cf6d62';
  ctx.beginPath();
  ctx.moveTo(220, 307);
  ctx.quadraticCurveTo(258, 293, 294, 302);
  ctx.quadraticCurveTo(266, 341, 220, 307);
  ctx.fill();

  // Dark mouth interior behind teeth
  ctx.fillStyle = '#5a1e1a';
  ctx.beginPath();
  ctx.moveTo(226, 308);
  ctx.quadraticCurveTo(258, 301, 288, 305);
  ctx.quadraticCurveTo(264, 330, 226, 308);
  ctx.fill();

  // Bright natural upper teeth row
  ctx.fillStyle = '#fcf9f0';
  ctx.beginPath();
  ctx.moveTo(231, 308);
  ctx.quadraticCurveTo(258, 303, 283, 306);
  ctx.lineTo(279, 319);
  ctx.quadraticCurveTo(258, 322, 235, 318);
  ctx.closePath();
  ctx.fill();

  // Individual faint tooth dividers
  ctx.strokeStyle = 'rgba(140, 110, 95, 0.35)';
  ctx.lineWidth = 1.2;
  for (const tx of [243, 251, 259, 267, 274]) {
    ctx.beginPath();
    ctx.moveTo(tx, 305);
    ctx.lineTo(tx, 319);
    ctx.stroke();
  }

  // Glossy lower lip highlight
  ctx.strokeStyle = '#df8a7e';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(231, 321);
  ctx.quadraticCurveTo(258, 334, 283, 317);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Sunlit golden-honey / copper-auburn curly hair texture matching the woman's bob. */
function createAuburnCurlTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b97438';
  ctx.fillRect(0, 0, 256, 256);

  let seed = 4421;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 140; i++) {
    const cx = rand() * 256;
    const cy = rand() * 256;
    const r = 9 + rand() * 14;
    ctx.strokeStyle = rand() > 0.42 ? '#df9f57' : rand() > 0.5 ? '#f0be74' : '#85491c';
    ctx.lineWidth = 3 + rand() * 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, rand() * Math.PI, rand() * Math.PI + Math.PI * 1.4);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/** Classic whiteface clown portrait texture matching the vintage photo exactly. */
function createClownFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Chalk-white matte greasepaint base
  ctx.fillStyle = '#f5f2ed';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle contour shading around temples, jawline & double chin for realistic volume
  const shad = ctx.createRadialGradient(256, 240, 55, 256, 270, 195);
  shad.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
  shad.addColorStop(0.75, 'rgba(220, 215, 212, 0)');
  shad.addColorStop(1, 'rgba(170, 162, 160, 0.42)');
  ctx.fillStyle = shad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle chin-crease smile line matching the warm real expression in the photo
  ctx.strokeStyle = 'rgba(145, 138, 136, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(222, 355);
  ctx.quadraticCurveTo(256, 368, 290, 355);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(165, 155, 152, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(205, 286);
  ctx.quadraticCurveTo(192, 308, 196, 326);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(307, 286);
  ctx.quadraticCurveTo(320, 308, 316, 326);
  ctx.stroke();

  // High-arched classic black curved clown eyebrows (drawn cleanly above the eyes)
  ctx.strokeStyle = '#141414';
  ctx.lineCap = 'round';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(212, 194);
  ctx.quadraticCurveTo(234, 164, 249, 184);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(265, 184);
  ctx.quadraticCurveTo(282, 164, 304, 194);
  ctx.stroke();

  // Classic thin vertical black clown lines crossing BOTH twinkling eyes!
  const drawClownEye = (ex: number, ey: number) => {
    // Vertical black line with slight taper
    ctx.strokeStyle = '#171717';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(ex, ey - 28);
    ctx.lineTo(ex, ey + 24);
    ctx.stroke();

    // Small crisp horizontal eye outline & dark twinkling pupil
    ctx.fillStyle = '#e7e0da';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 14, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#181412';
    ctx.beginPath();
    ctx.arc(ex, ey, 5.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 1.8, ey - 2, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Classic horizontal lash stroke across the eye
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ex - 15, ey);
    ctx.quadraticCurveTo(ex, ey - 9, ex + 15, ey + 1);
    ctx.stroke();
  };
  drawClownEye(229, 224);
  drawClownEye(283, 224);

  // Subtle shadow directly under the 3D red nose position
  ctx.fillStyle = 'rgba(130, 120, 120, 0.24)';
  ctx.beginPath();
  ctx.ellipse(256, 274, 17, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bold, generous glossy cherry-red painted clown mouth!
  ctx.fillStyle = '#dd1919';
  ctx.beginPath();
  ctx.ellipse(256, 316, 48, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  // Round exaggerated smile corners
  ctx.beginPath();
  ctx.arc(213, 310, 16, 0, Math.PI * 2);
  ctx.arc(299, 310, 16, 0, Math.PI * 2);
  ctx.fill();

  // Warm parted real grin inside the painted red lips
  ctx.fillStyle = '#4c1412';
  ctx.beginPath();
  ctx.moveTo(222, 311);
  ctx.quadraticCurveTo(256, 302, 290, 311);
  ctx.quadraticCurveTo(256, 336, 222, 311);
  ctx.fill();

  // Upper teeth inside the clown's smile
  ctx.fillStyle = '#faf6ea';
  ctx.beginPath();
  ctx.moveTo(229, 311);
  ctx.quadraticCurveTo(256, 305, 283, 311);
  ctx.lineTo(280, 319);
  ctx.quadraticCurveTo(256, 323, 232, 319);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(135, 105, 95, 0.4)';
  ctx.lineWidth = 1.4;
  for (const tx of [240, 248, 256, 264, 272]) {
    ctx.beginPath();
    ctx.moveTo(tx, 307);
    ctx.lineTo(tx, 320);
    ctx.stroke();
  }

  // Slight glossy highlight on lower painted lip
  ctx.strokeStyle = 'rgba(255, 145, 140, 0.65)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(234, 334);
  ctx.quadraticCurveTo(256, 342, 278, 334);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Scarlet-red fabric with crisp large white polka dots (giant bow tie & woman's ruffle sleeves!). */
function createRedPolkaDotTexture(repeatX = 2, repeatY = 2, dotRadius = 19): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d82020';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#fbf8f2';
  const step = 64;
  for (let row = -1; row <= 5; row++) {
    const offX = (row % 2) * (step * 0.5);
    for (let col = -1; col <= 5; col++) {
      ctx.beginPath();
      ctx.arc(col * step + offX, row * step, dotRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

/** Thin red-and-white striped piping texture for the woman's neckline trim & chest bow. */
function createRedWhiteStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8f4eb';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#d62222';
  for (let x = 0; x < 128; x += 24) {
    ctx.fillRect(x, 0, 11, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

/** Classic brown-and-tan glen-plaid vintage tweed jacket texture matching the clown's suit. */
function createBrownPlaidTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8d6644';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle tan weave
  for (let i = 0; i < 256; i += 8) {
    ctx.fillStyle = i % 16 === 0 ? 'rgba(218, 190, 146, 0.36)' : 'rgba(65, 42, 24, 0.25)';
    ctx.fillRect(i, 0, 4, 256);
    ctx.fillRect(0, i, 256, 4);
  }

  // Bold dark-brown & cream windowpane checks
  for (let i = 0; i < 256; i += 64) {
    ctx.fillStyle = 'rgba(42, 26, 16, 0.62)';
    ctx.fillRect(i, 0, 5, 256);
    ctx.fillRect(0, i, 256, 5);
    ctx.fillStyle = 'rgba(242, 224, 186, 0.45)';
    ctx.fillRect(i + 28, 0, 3, 256);
    ctx.fillRect(0, i + 28, 256, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 2.2);
  return tex;
}

/** Yellow-and-black diagonal checkered patch texture on the side of the clown's bowler hat. */
function createHatCheckPatchTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181818';
  ctx.fillRect(0, 0, 128, 128);
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-0.45);
  ctx.fillStyle = '#e5bd38';
  for (let y = -128; y < 128; y += 22) {
    ctx.fillRect(-128, y, 256, 10);
  }
  ctx.fillStyle = 'rgba(20, 20, 20, 0.65)';
  for (let x = -128; x < 128; x += 28) {
    ctx.fillRect(x, -128, 7, 256);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds a sculpted warm-toned hand with rounded palm + curved thumb & 4 fingers resting over her shoulder. */
function buildRestingHand(skinMat: THREE.Material): THREE.Group {
  const hand = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), skinMat);
  palm.scale.set(1.05, 0.45, 0.92);
  hand.add(palm);
  // 4 gently curled fingers wrapping naturally over the front of the woman's right shoulder
  for (let i = 0; i < 4; i++) {
    const fz = -0.056 + i * 0.038;
    const len = i === 1 || i === 2 ? 0.14 : i === 0 ? 0.12 : 0.105;
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, len - 0.03, 4, 6), skinMat);
    finger.rotation.z = Math.PI / 2 - 0.65;
    finger.position.set(-0.08 - len * 0.25, -0.048, fz);
    hand.add(finger);
  }
  // Opposable thumb tucked softly along upper chest edge
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.08, 4, 6), skinMat);
  thumb.rotation.set(0.32, 0.22, Math.PI / 2 - 0.35);
  thumb.position.set(-0.04, -0.032, 0.095);
  hand.add(thumb);
  return hand;
}

/** Builds the faithful seated woman figure (viewer's LEFT on the bench). */
function buildVintageWoman(isSoftwareGl: boolean): THREE.Group {
  const w = new THREE.Group();
  w.name = 'sunrise_vintage_woman';

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3a072, roughness: 0.62, metalness: 0.02 });
  const faceMat = new THREE.MeshStandardMaterial({
    map: createWomanFaceTexture(),
    roughness: 0.58,
    metalness: 0.01,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    map: createAuburnCurlTexture(),
    color: 0xffffff,
    roughness: 0.78,
  });
  const dressMat = new THREE.MeshStandardMaterial({ color: 0xf6f1e4, roughness: 0.76 });
  const ruffleRedMat = new THREE.MeshStandardMaterial({
    map: createRedPolkaDotTexture(1.6, 1.0, 21),
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    map: createRedWhiteStripeTexture(),
    roughness: 0.7,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xc2986d, roughness: 0.65 });

  // Smoothly draped white cotton seated skirt over hips, knees & front edge (no harsh cylinder lip)
  const skirtSeat = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 8, 12), dressMat);
  skirtSeat.rotation.z = Math.PI / 2;
  skirtSeat.scale.set(0.75, 1.0, 1.55);
  skirtSeat.position.set(0, 0.96, 0.22);
  skirtSeat.castShadow = !isSoftwareGl;
  w.add(skirtSeat);

  const skirtLap = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), dressMat);
  skirtLap.scale.set(1.06, 0.42, 1.02);
  skirtLap.position.set(0, 0.92, 0.36);
  w.add(skirtLap);

  const skirtFront = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.44, 14), dressMat);
  skirtFront.position.set(0, 0.69, 0.56);
  skirtFront.scale.set(1.06, 1.0, 0.54);
  skirtFront.rotation.x = -0.14;
  w.add(skirtFront);

  // Calves & modest cream vintage flats planted squarely on the beach sand pad
  for (const lx of [-0.21, 0.21]) {
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.072, 0.52, 8), skinMat);
    calf.position.set(lx, 0.32, 0.68);
    calf.rotation.x = 0.08;
    w.add(calf);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.15, 5, 8), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.0, 1.0, 0.72);
    shoe.position.set(lx, 0.075, 0.77);
    w.add(shoe);
  }

  // Upper torso in fitted crisp off-white cotton blouse
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.78, 12), dressMat);
  torso.scale.set(1.24, 1.0, 0.76);
  torso.position.set(0, 1.44, 0.02);
  torso.castShadow = !isSoftwareGl;
  w.add(torso);

  // Shoulders rounded warmly
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.62, 6, 10), dressMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.scale.set(1.0, 1.0, 1.05);
  shoulders.position.set(0, 1.72, 0.01);
  w.add(shoulders);

  // Red-and-white striped round scoop neckline trim & tiny central tied bow!
  const neckTrim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.026, 8, 18), stripeMat);
  neckTrim.rotation.x = Math.PI / 2 - 0.34;
  neckTrim.scale.set(1.18, 0.85, 1.0);
  neckTrim.position.set(0, 1.79, 0.11);
  w.add(neckTrim);

  // Small red-and-white striped tie bow + dangling tails centered on chest
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, 1.70, 0.285);
  const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), stripeMat);
  bowGroup.add(bowKnot);
  for (const sgn of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.055, 4, 6), stripeMat);
    loop.rotation.z = Math.PI / 2 + sgn * 0.35;
    loop.position.set(sgn * 0.048, 0.01, 0);
    bowGroup.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.13, 0.012), stripeMat);
    tail.rotation.z = sgn * -0.28;
    tail.position.set(sgn * 0.032, -0.068, 0.008);
    bowGroup.add(tail);
  }
  w.add(bowGroup);

  // Signature double-layer flutter ruffle sleeves (white upper + red polka-dot lower) + bare arms down!
  for (const sgn of [-1, 1]) {
    const sleeveGroup = new THREE.Group();
    sleeveGroup.position.set(sgn * 0.45, 1.66, 0.02);
    sleeveGroup.rotation.z = sgn * -0.45;

    // Upper crisp white scalloped flutter layer
    const whiteRuffle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.245, 0.24, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xf6f1e4, roughness: 0.76, side: THREE.DoubleSide })
    );
    whiteRuffle.position.y = -0.06;
    sleeveGroup.add(whiteRuffle);

    // Lower vivid RED WITH WHITE POLKA DOTS ruffle flaring prominently!
    const redRuffle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.275, 0.22, 12, 1, true),
      ruffleRedMat
    );
    redRuffle.position.set(0, -0.17, 0);
    redRuffle.rotation.z = sgn * -0.08;
    sleeveGroup.add(redRuffle);
    w.add(sleeveGroup);

    // Bare sun-tanned arm hanging straight down beside her dress (matching photo pose!)
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.34, 6, 8), skinMat);
    upperArm.position.set(sgn * 0.46, 1.32, 0.06);
    upperArm.rotation.z = sgn * 0.1;
    upperArm.rotation.x = -0.14;
    w.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.34, 6, 8), skinMat);
    forearm.position.set(sgn * 0.44, 1.06, 0.26);
    forearm.rotation.x = 1.05;
    forearm.rotation.z = sgn * -0.08;
    w.add(forearm);
  }

  // Slender neck connecting torso to head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.26, 10), skinMat);
  neck.position.set(0, 1.88, 0.02);
  w.add(neck);

  // Head group turned slightly toward viewer's right / upward (matching exact photo!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.18, 0.06);
  headGroup.rotation.set(-0.08, 0.18, -0.05);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.285, 22, 18), faceMat);
  head.scale.set(0.95, 1.08, 0.98);
  head.rotation.y = -Math.PI / 2; // u=0.5 centered dead-on +Z
  head.castShadow = !isSoftwareGl;
  headGroup.add(head);

  // Subtle sculpted warm nose matching face paint
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
  nose.scale.set(0.95, 0.85, 1.25);
  nose.position.set(0, -0.015, 0.275);
  headGroup.add(nose);

  // Voluminous, bouncy curly golden-auburn short bob (base cap + layered sculpted curls!)
  const hairBase = new THREE.Mesh(new THREE.SphereGeometry(0.315, 16, 14), hairMat);
  hairBase.scale.set(1.06, 1.04, 1.02);
  hairBase.position.set(0, 0.09, -0.075);
  hairBase.castShadow = !isSoftwareGl;
  headGroup.add(hairBase);

  // Artfully clustered layered ringlets creating the unmistakable tousled vintage silhouette
  const curlPositions: [number, number, number, number][] = [
    // Crown & high bouncy top curls
    [0.0, 0.36, 0.05, 0.135],
    [-0.14, 0.34, 0.08, 0.13],
    [0.14, 0.33, 0.08, 0.128],
    [-0.23, 0.26, 0.04, 0.125],
    [0.24, 0.25, 0.05, 0.125],
    [0.02, 0.35, -0.1, 0.145],
    [-0.15, 0.3, -0.14, 0.14],
    [0.16, 0.3, -0.13, 0.138],
    // Soft wispy bangs grazing upper forehead
    [-0.14, 0.22, 0.22, 0.092],
    [-0.02, 0.24, 0.24, 0.088],
    [0.11, 0.22, 0.22, 0.09],
    // Fluffy side curls framing cheeks & temples (left & right!)
    [-0.31, 0.16, 0.09, 0.12],
    [-0.34, 0.04, 0.04, 0.118],
    [-0.32, -0.08, 0.0, 0.11],
    [-0.27, -0.17, -0.06, 0.105],
    [0.31, 0.15, 0.09, 0.118],
    [0.34, 0.03, 0.04, 0.115],
    [0.31, -0.08, -0.01, 0.108],
    [0.26, -0.16, -0.06, 0.102],
    // Full back curls
    [-0.18, 0.12, -0.25, 0.14],
    [0.0, 0.14, -0.28, 0.15],
    [0.18, 0.12, -0.25, 0.14],
    [-0.14, -0.08, -0.25, 0.13],
    [0.02, -0.1, -0.26, 0.135],
    [0.16, -0.08, -0.24, 0.13],
  ];
  const curlPalette = [0xc98544, 0xd99954, 0xb87032, 0xe8ab66, 0xc47b3a];
  curlPositions.forEach(([cx, cy, cz, cr], idx) => {
    const cMat = new THREE.MeshStandardMaterial({
      color: curlPalette[idx % curlPalette.length],
      map: hairMat.map,
      roughness: 0.74,
    });
    const curl = new THREE.Mesh(new THREE.SphereGeometry(cr, 9, 8), cMat);
    curl.position.set(cx, cy, cz);
    curl.scale.set(1.05 + (idx % 3) * 0.06, 0.92, 1.0);
    headGroup.add(curl);
  });

  w.add(headGroup);
  return w;
}

/** Builds the faithful seated whiteface clown (viewer's RIGHT on the bench, arm draped around woman!). */
function buildVintageClown(isSoftwareGl: boolean): THREE.Group {
  const cl = new THREE.Group();
  cl.name = 'sunrise_vintage_clown';

  const whiteFaceMat = new THREE.MeshStandardMaterial({
    map: createClownFaceTexture(),
    roughness: 0.82,
    metalness: 0.0,
  });
  const whiteSkinMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ec, roughness: 0.82 });
  const skinHandMat = new THREE.MeshStandardMaterial({ color: 0xdca473, roughness: 0.65 });
  const redNoseMat = new THREE.MeshStandardMaterial({ color: 0xe01a1a, roughness: 0.25, metalness: 0.04 });
  const redHairMat = new THREE.MeshStandardMaterial({ color: 0x8c2a1c, roughness: 0.92 });
  const hatBlackMat = new THREE.MeshStandardMaterial({ color: 0x161618, roughness: 0.72, metalness: 0.06 });
  const hatPatchMat = new THREE.MeshStandardMaterial({ map: createHatCheckPatchTexture(), roughness: 0.75 });
  const plaidMat = new THREE.MeshStandardMaterial({ map: createBrownPlaidTexture(), roughness: 0.88 });
  const bowTieMat = new THREE.MeshStandardMaterial({
    map: createRedPolkaDotTexture(1.3, 1.0, 22),
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const yellowOverallMat = new THREE.MeshStandardMaterial({ color: 0xf2c51d, roughness: 0.78 });
  const maroonMat = new THREE.MeshStandardMaterial({ color: 0x6e181a, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x261a14, roughness: 0.62 });

  // Seated hips & tailored brown plaid trousers (smooth knees with zero bullseye UV swirls)
  const hipSeat = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.34, 0.78), plaidMat);
  hipSeat.position.set(0, 0.94, 0.14);
  hipSeat.castShadow = !isSoftwareGl;
  cl.add(hipSeat);

  for (const lx of [-0.26, 0.26]) {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.56), plaidMat);
    thigh.position.set(lx, 0.94, 0.44);
    thigh.rotation.x = 0.05;
    cl.add(thigh);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 8), plaidMat);
    kneeCap.scale.set(1.06, 0.92, 0.9);
    kneeCap.position.set(lx, 0.88, 0.68);
    cl.add(kneeCap);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.125, 0.7, 10), plaidMat);
    shin.position.set(lx, 0.5, 0.71);
    cl.add(shin);

    // Classic slightly oversized dark clown shoes resting firmly on the sand
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.28, 6, 10), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.05, 1.0, 0.72);
    shoe.position.set(lx, 0.1, 0.86);
    cl.add(shoe);
  }

  // Central torso: bright sunshine-yellow bib overalls!
  const overalls = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 1.04, 12), yellowOverallMat);
  overalls.scale.set(1.04, 1.0, 0.76);
  overalls.position.set(0, 1.54, 0.06);
  overalls.castShadow = !isSoftwareGl;
  cl.add(overalls);

  // Open vintage brown glen-plaid tweed jacket flanking both sides & back
  const jacketBack = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.08, 0.44), plaidMat);
  jacketBack.position.set(0, 1.58, -0.18);
  jacketBack.castShadow = !isSoftwareGl;
  cl.add(jacketBack);

  for (const sgn of [-1, 1]) {
    // Open front jacket panels framing the bright yellow overalls
    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.04, 0.48), plaidMat);
    frontPanel.position.set(sgn * 0.45, 1.56, 0.04);
    frontPanel.rotation.y = sgn * -0.14;
    frontPanel.castShadow = !isSoftwareGl;
    cl.add(frontPanel);

    // Sculpted plaid tweed shoulder pads & lapels
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.08), plaidMat);
    lapel.position.set(sgn * 0.34, 1.82, 0.26);
    lapel.rotation.set(-0.08, sgn * 0.22, sgn * 0.16);
    cl.add(lapel);
  }

  // Iconic large dark-red round button on the jacket front (viewer's left side of overalls)
  const redButton = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 12), maroonMat);
  redButton.rotation.x = Math.PI / 2;
  redButton.position.set(-0.34, 1.38, 0.32);
  cl.add(redButton);

  // GIANT floppy scarlet-red polka-dot bow tie spanning almost shoulder-to-shoulder!
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, 1.98, 0.27);
  bowGroup.rotation.x = -0.1;

  const collarBand = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.2, 12), bowTieMat);
  collarBand.position.set(0, 0.08, -0.2);
  bowGroup.add(collarBand);

  const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), bowTieMat);
  bowKnot.scale.set(1.15, 0.92, 0.8);
  bowKnot.position.set(0, 0.02, 0.08);
  bowGroup.add(bowKnot);

  for (const sgn of [-1, 1]) {
    // Huge puffed ruffled bow wing flaring dramatically outward
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), bowTieMat);
    wing.scale.set(1.25, 0.82, 0.45);
    wing.position.set(sgn * 0.39, 0.05, 0.05);
    wing.rotation.set(0.08, sgn * -0.18, sgn * 0.18);
    wing.castShadow = !isSoftwareGl;
    bowGroup.add(wing);

    // Long wide floppy ribbon tail cascading down onto his yellow overalls
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.56, 4), bowTieMat);
    tail.scale.set(1.1, 1.0, 0.24);
    tail.position.set(sgn * 0.18, -0.28, 0.09);
    tail.rotation.z = sgn * -0.26;
    tail.rotation.x = -0.18;
    bowGroup.add(tail);
  }
  cl.add(bowGroup);

  // Clown's LEFT arm (viewer's RIGHT): bent confidently out at elbow, hand tucked back onto hip!
  const leftUpperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.48, 6, 10), plaidMat);
  leftUpperArm.position.set(0.7, 1.66, -0.02);
  leftUpperArm.rotation.z = 0.52;
  leftUpperArm.rotation.x = -0.12;
  cl.add(leftUpperArm);

  const leftForearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.44, 6, 10), plaidMat);
  leftForearm.position.set(0.76, 1.26, -0.04);
  leftForearm.rotation.z = -0.55;
  leftForearm.rotation.x = 0.2;
  cl.add(leftForearm);

  // Clown's RIGHT arm (viewer's LEFT): reaching across BEHIND the woman's shoulders
  // and resting affectionately right on top of her RIGHT shoulder (exact iconic photo pose!)
  const rightShoulderPad = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), plaidMat);
  rightShoulderPad.position.set(-0.62, 1.88, -0.04);
  cl.add(rightShoulderPad);

  const armAcross = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 1.48, 8, 12), plaidMat);
  armAcross.rotation.z = Math.PI / 2 - 0.04;
  armAcross.position.set(-1.38, 1.78, -0.16);
  armAcross.castShadow = !isSoftwareGl;
  cl.add(armAcross);

  // Forward curve wrapping smoothly around her outer right shoulder (viewer's far left!)
  const forearmWrap = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.3, 6, 10), plaidMat);
  forearmWrap.rotation.x = Math.PI / 2 - 0.18;
  forearmWrap.rotation.y = 0.22;
  forearmWrap.position.set(-2.14, 1.72, -0.02);
  cl.add(forearmWrap);

  // Signature dark-maroon inner jacket cuff seamlessly joined around his wrist
  const maroonCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.11, 10), maroonMat);
  maroonCuff.rotation.x = Math.PI / 2;
  maroonCuff.rotation.z = 0.2;
  maroonCuff.position.set(-2.12, 1.72, 0.11);
  cl.add(maroonCuff);

  // Sculpted warm peach-tan hand hugging the contour of her RIGHT outer shoulder!
  const restingHand = buildRestingHand(skinHandMat);
  restingHand.position.set(-2.04, 1.72, 0.18);
  restingHand.rotation.set(0.24, 0.22, -0.28);
  cl.add(restingHand);

  // White greasepainted neck connecting to head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.17, 0.28, 10), whiteSkinMat);
  neck.position.set(0, 2.15, 0.04);
  cl.add(neck);

  // Clown head tilted very slightly upward/back smiling joyfully
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.52, 0.06);
  headGroup.rotation.set(-0.06, -0.06, 0.04);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.325, 22, 18), whiteFaceMat);
  head.scale.set(0.95, 1.12, 0.98);
  head.rotation.y = -Math.PI / 2; // u=0.5 centered dead-on +Z
  head.castShadow = !isSoftwareGl;
  headGroup.add(head);

  // Soft slightly rounded painted ears peeking at sides
  for (const sgn of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), skinHandMat);
    ear.scale.set(0.55, 1.1, 0.8);
    ear.position.set(sgn * 0.305, -0.02, -0.01);
    headGroup.add(ear);
  }

  // Sculpted shiny cherry-red round clown nose!
  const redNose = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), redNoseMat);
  redNose.scale.set(1.06, 0.98, 1.12);
  redNose.position.set(0, -0.02, 0.33);
  headGroup.add(redNose);

  // Wild frizzy brick-red hair wisps flaring straight outward on BOTH sides under the hat!
  const hairTufts: [number, number, number, number, number][] = [
    // Left wild puff (viewer's left)
    [-0.36, 0.14, -0.04, 0.13, -0.2],
    [-0.44, 0.09, -0.02, 0.125, -0.4],
    [-0.48, 0.02, -0.08, 0.115, -0.6],
    [-0.39, -0.02, -0.1, 0.125, -0.1],
    [-0.34, 0.2, -0.12, 0.115, 0.15],
    // Right wild puff (viewer's right)
    [0.36, 0.14, -0.04, 0.135, 0.2],
    [0.45, 0.08, -0.02, 0.125, 0.45],
    [0.49, 0.01, -0.07, 0.115, 0.65],
    [0.39, -0.03, -0.1, 0.12, 0.1],
    [0.34, 0.2, -0.12, 0.115, -0.15],
    // Back fullness
    [-0.2, 0.12, -0.3, 0.14, 0],
    [0.0, 0.14, -0.33, 0.145, 0],
    [0.2, 0.12, -0.3, 0.14, 0],
  ];
  hairTufts.forEach(([tx, ty, tz, tr, rz], idx) => {
    const tMat = idx % 2 === 0 ? redHairMat : new THREE.MeshStandardMaterial({ color: 0xb03c26, roughness: 0.92 });
    const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(tr, 1), tMat);
    tuft.scale.set(1.5, 0.8, 0.82);
    tuft.position.set(tx, ty, tz);
    tuft.rotation.z = rz;
    headGroup.add(tuft);
  });
  // Feathered spiky frizzy wisps flaring out horizontally like the photo!
  for (const sgn of [-1, 1]) {
    for (const [wy, wz, rotZ] of [
      [0.14, -0.02, -0.15],
      [0.06, -0.04, -0.02],
      [-0.02, -0.06, 0.18],
    ] as [number, number, number][]) {
      const wisp = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 6), redHairMat);
      wisp.position.set(sgn * 0.56, wy, wz);
      wisp.rotation.z = sgn * -(Math.PI / 2 - rotZ);
      headGroup.add(wisp);
    }
  }

  // Cheeky curved red hair strand curling over his forehead under the bowler brim!
  const foreCurl = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 10, Math.PI * 1.15), redHairMat);
  foreCurl.position.set(0.03, 0.26, 0.285);
  foreCurl.rotation.set(0.25, 0, -2.2);
  headGroup.add(foreCurl);

  // Classic black rounded bowler hat ("bombetta") with curved brim!
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.29, -0.03);
  hatGroup.rotation.set(-0.14, 0, 0.05);

  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.048, 8, 22), hatBlackMat);
  brim.rotation.x = Math.PI / 2;
  brim.scale.set(1.02, 1.12, 0.65);
  brim.position.y = 0.02;
  hatGroup.add(brim);

  const brimDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.35, 0.03, 20), hatBlackMat);
  brimDisc.scale.set(1.0, 1.0, 1.1);
  hatGroup.add(brimDisc);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.305, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hatBlackMat
  );
  dome.scale.set(0.98, 1.08, 1.06);
  dome.position.y = 0.02;
  dome.castShadow = !isSoftwareGl;
  hatGroup.add(dome);

  // Signature yellow-and-black diagonal plaid dome patch on the FRONT-LEFT side of his bowler hat!
  // Three.js SphereGeometry: phi=0 is -X (viewer's left), phi=PI/2 is +Z (front)
  const patch = new THREE.Mesh(
    new THREE.SphereGeometry(0.312, 14, 10, Math.PI * 0.04, Math.PI * 0.34, Math.PI * 0.14, Math.PI * 0.38),
    hatPatchMat
  );
  patch.scale.set(0.99, 1.08, 1.07);
  patch.position.y = 0.02;
  hatGroup.add(patch);

  headGroup.add(hatGroup);
  cl.add(headGroup);

  return cl;
}

export interface SunriseDuoBenchBuildResult {
  group: THREE.Group;
  applyTheme: (theme: ThemeStyle) => void;
}

/**
 * Builds the second sunrise beach bench facing East (+X) with the faithfully sculpted
 * vintage woman & whiteface clown sitting side-by-side in their exact photo pose.
 */
export function buildSunriseDuoBench(
  isSoftwareGl: boolean,
  initialTheme: ThemeStyle
): SunriseDuoBenchBuildResult {
  const isRiso = initialTheme === 'riso';
  const group = new THREE.Group();
  group.name = 'sunrise_duo_bench_group';

  const benchWoodMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xf2ebdc : 0xe9e0cd,
    roughness: 0.72,
    metalness: 0.04,
  });
  const benchTrimMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0x0078bf : 0x456e87,
    roughness: 0.65,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f35,
    roughness: 0.55,
    metalness: 0.45,
  });
  const sandPadMat = new THREE.MeshStandardMaterial({
    color: isRiso ? 0xf2df9f : 0xe9cf96,
    roughness: 0.96,
    metalness: 0.0,
  });

  // Cozy golden beach sand terrace patch harmonizing with the neighboring sunrise sofa
  const sandPad = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 5.1, 0.14, 18), sandPadMat);
  sandPad.scale.set(1.18, 1.0, 0.85);
  sandPad.position.set(0, 0.0, 0.42);
  sandPad.receiveShadow = !isSoftwareGl;
  group.add(sandPad);

  // Sturdy wide coastal slatted bench (matching beach aesthetic & supporting both seated characters)
  for (const bx of [-2.35, 0, 2.35]) {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.74, 0.14), ironMat);
    legF.position.set(bx, 0.37, 0.48);
    group.add(legF);
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.72, 0.14), ironMat);
    legB.position.set(bx, 0.86, -0.58);
    legB.rotation.x = -0.11;
    group.add(legB);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.12), ironMat);
    cross.position.set(bx, 0.7, -0.04);
    group.add(cross);
  }
  for (const sgn of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 1.24), benchTrimMat);
    arm.position.set(sgn * 2.42, 1.12, 0.0);
    addInkEdges(arm, 28);
    group.add(arm);
    const armPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.12), ironMat);
    armPost.position.set(sgn * 2.42, 0.9, 0.48);
    group.add(armPost);
  }

  // Painted wooden seat slats
  for (const sz of [-0.34, -0.1, 0.14, 0.38]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.1, 0.21), benchWoodMat);
    slat.position.set(0, 0.75, sz);
    slat.castShadow = !isSoftwareGl;
    addInkEdges(slat, 30);
    group.add(slat);
  }
  // Tall wooden backrest slats framing the seated duo nicely
  for (const [sy, sz] of [
    [1.12, -0.58],
    [1.36, -0.61],
    [1.60, -0.64],
  ] as [number, number][]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.2, 0.09), benchWoodMat);
    slat.position.set(0, sy, sz);
    slat.rotation.x = -0.11;
    addInkEdges(slat, 30);
    group.add(slat);
  }

  // Place the iconic vintage Woman (viewer's LEFT: -X) and Clown (viewer's RIGHT: +X) side-by-side!
  // Clown's right arm (local -X = -2.06 relative to clown at +0.78 => x = -1.28) lands squarely
  // on the woman's RIGHT outer shoulder (woman at -0.84, right shoulder at x = -1.28)!
  const woman = buildVintageWoman(isSoftwareGl);
  woman.position.set(-0.84, 0.0, 0.02);
  group.add(woman);

  const clown = buildVintageClown(isSoftwareGl);
  clown.position.set(0.78, 0.0, 0.0);
  group.add(clown);

  const applyTheme = (theme: ThemeStyle) => {
    const r = theme === 'riso';
    benchWoodMat.color.setHex(r ? 0xf2ebdc : 0xe9e0cd);
    benchTrimMat.color.setHex(r ? 0x0078bf : 0x456e87);
    sandPadMat.color.setHex(r ? 0xf2df9f : 0xe9cf96);
  };

  return { group, applyTheme };
}
