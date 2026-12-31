import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { ThemeStyle } from '../types/config';
import { LandingObstacle } from './landingSafety';
import { RISO_HEX, addInkEdges, setInkEdgesVisible } from './materials';
import { ROUNDABOUTS, groundHeightAt } from './terrainMath';

export interface InflatablesBuildResult {
  group: THREE.Group;
  staticColliders: CANNON.Body[];
  obstacleDiscs: LandingObstacle[];
  update: (dt: number, elapsed: number, windDirDeg: number, windSpeedKmh: number) => void;
  applyTheme: (theme: ThemeStyle) => void;
}

interface AnimatedInflatable {
  kind:
    | 'cow_clown'
    | 'tube_man'
    | 'chameleon'
    | 'eiffel_upside_down'
    | 'liberty_tilted'
    | 'lemon_squeezer'
    | 'yellow_pen_man'
    | 'wet_owl'
    | 'happy_woman';
  root: THREE.Group;
  swayPivot: THREE.Group;
  phase: number;
  parts: THREE.Object3D[];
}

interface ThemedVinylEntry {
  mat: THREE.MeshStandardMaterial;
  risoHex: number;
  rallyHex: number;
  risoEmissiveIntensity?: number;
  rallyEmissiveIntensity?: number;
}

function makeThemedVinylMat(
  registry: ThemedVinylEntry[],
  risoHex: number,
  rallyHex: number,
  emissiveHex = 0x000000,
  rallyEmissiveIntensity = 0,
  risoEmissiveIntensity = 0
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: rallyHex,
    emissive: emissiveHex,
    emissiveIntensity: rallyEmissiveIntensity,
    roughness: 0.28,
    metalness: 0.05,
  });
  registry.push({
    mat,
    risoHex,
    rallyHex,
    risoEmissiveIntensity,
    rallyEmissiveIntensity,
  });
  return mat;
}

function buildCowClown(
  isSoftwareGl: boolean,
  registry: ThemedVinylEntry[]
): { swayPivot: THREE.Group; parts: THREE.Object3D[] } {
  const swayPivot = new THREE.Group();
  const whiteMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xfaf7f0);
  const spotMat = makeThemedVinylMat(registry, RISO_HEX.ink, 0x23252c);
  const pinkMat = makeThemedVinylMat(registry, RISO_HEX.pink, RISO_HEX.pink);
  const yellowMat = makeThemedVinylMat(registry, RISO_HEX.yellow, RISO_HEX.yellow);
  const blueMat = makeThemedVinylMat(registry, RISO_HEX.blue, RISO_HEX.blue);
  const redMat = makeThemedVinylMat(registry, RISO_HEX.pink, 0xe1392d, 0xe1392d, 0.14, 0.0);

  // Chubby cow torso
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.15, 1.5, 8, 16), whiteMat);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 1.75, 0);
  body.castShadow = !isSoftwareGl;
  addInkEdges(body, 32);
  swayPivot.add(body);

  // Cow spots
  for (const [sx, sy, sz, r] of [
    [-0.45, 2.15, 0.92, 0.44],
    [0.55, 1.85, -0.92, 0.48],
    [0.15, 2.55, -0.25, 0.36],
  ]) {
    const spot = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), spotMat);
    spot.scale.set(1, 0.72, 0.72);
    spot.position.set(sx, sy, sz);
    swayPivot.add(spot);
  }

  // 4 Stumpy inflated legs
  const legGeo = new THREE.CylinderGeometry(0.32, 0.36, 1.2, 12);
  for (const [lx, lz] of [
    [-0.78, -0.58],
    [0.78, -0.58],
    [-0.78, 0.58],
    [0.78, 0.58],
  ]) {
    const leg = new THREE.Mesh(legGeo, whiteMat);
    leg.position.set(lx, 0.65, lz);
    addInkEdges(leg, 32);
    swayPivot.add(leg);
  }

  // Head & Clown Hat group (animated bounce!)
  const headPivot = new THREE.Group();
  headPivot.position.set(1.25, 2.65, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.88, 14, 12), whiteMat);
  head.scale.set(1.12, 0.96, 0.94);
  addInkEdges(head, 32);
  headPivot.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.58, 1.04), pinkMat);
  snout.position.set(0.75, -0.24, 0);
  addInkEdges(snout, 28);
  headPivot.add(snout);

  // Big bright clown nose!
  const clownNose = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 12), redMat);
  clownNose.position.set(1.22, -0.1, 0);
  addInkEdges(clownNose, 32);
  headPivot.add(clownNose);

  // Expressive eyes
  for (const ez of [-0.36, 0.36]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), spotMat);
    eye.position.set(0.72, 0.25, ez);
    headPivot.add(eye);
  }

  // Ruffled collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.2, 8, 18), yellowMat);
  collar.rotation.y = Math.PI / 2;
  collar.position.set(-0.3, -0.45, 0);
  addInkEdges(collar, 32);
  headPivot.add(collar);

  // Tall polka-dot Clown Cone Hat + giant yellow pom-pom
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.75, 16), blueMat);
  hat.position.set(-0.05, 1.48, 0);
  hat.rotation.z = 0.14;
  addInkEdges(hat, 32);
  headPivot.add(hat);

  const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.16, 8, 18), pinkMat);
  hatBrim.rotation.x = Math.PI / 2;
  hatBrim.position.set(-0.08, 0.72, 0);
  addInkEdges(hatBrim, 32);
  headPivot.add(hatBrim);

  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 12), yellowMat);
  pom.position.set(-0.2, 2.38, 0);
  addInkEdges(pom, 32);
  headPivot.add(pom);

  // Floppy ears
  const earL = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.45, 6, 8), pinkMat);
  earL.position.set(-0.05, 0.3, 0.92);
  earL.rotation.x = 0.85;
  addInkEdges(earL, 32);
  const earR = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.45, 6, 8), pinkMat);
  earR.position.set(-0.05, 0.3, -0.92);
  earR.rotation.x = -0.85;
  addInkEdges(earR, 32);
  headPivot.add(earL, earR);

  swayPivot.add(headPivot);

  return { swayPivot, parts: [headPivot, earL, earR] };
}

function buildTubeMan(
  isSoftwareGl: boolean,
  registry: ThemedVinylEntry[]
): { swayPivot: THREE.Group; parts: THREE.Object3D[] } {
  const swayPivot = new THREE.Group();
  const pinkMat = makeThemedVinylMat(registry, RISO_HEX.pink, RISO_HEX.pink, RISO_HEX.pink, 0.08, 0.0);
  const yellowMat = makeThemedVinylMat(registry, RISO_HEX.yellow, RISO_HEX.yellow);
  const blueMat = makeThemedVinylMat(registry, RISO_HEX.blue, RISO_HEX.blue);
  const whiteMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xfaf7f0);
  const redMat = makeThemedVinylMat(registry, RISO_HEX.pink, 0xe1392d);

  // Blower cylinder base
  const blower = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.7, 16), blueMat);
  blower.position.y = 0.35;
  addInkEdges(blower, 30);
  swayPivot.add(blower);

  // Segmented articulated torso so wind makes an unmistakable Wavy Tube Man!
  const seg1 = new THREE.Group();
  seg1.position.y = 0.65;
  const m1 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 1.65, 14), pinkMat);
  m1.position.y = 0.82;
  m1.castShadow = !isSoftwareGl;
  addInkEdges(m1, 32);
  seg1.add(m1);
  swayPivot.add(seg1);

  const seg2 = new THREE.Group();
  seg2.position.y = 1.6;
  const m2 = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.68, 1.65, 14), yellowMat);
  m2.position.y = 0.82;
  addInkEdges(m2, 32);
  seg2.add(m2);
  seg1.add(seg2);

  const seg3 = new THREE.Group();
  seg3.position.y = 1.6;
  const m3 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.64, 1.45, 14), blueMat);
  m3.position.y = 0.72;
  addInkEdges(m3, 32);
  seg3.add(m3);
  seg2.add(seg3);

  // Flailing arms attached to upper chest
  const armL = new THREE.Group();
  armL.position.set(-0.62, 1.2, 0);
  const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.9, 6, 10), pinkMat);
  armLMesh.position.set(-0.85, 0.55, 0);
  armLMesh.rotation.z = 0.95;
  addInkEdges(armLMesh, 32);
  armL.add(armLMesh);
  seg3.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.62, 1.2, 0);
  const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.9, 6, 10), yellowMat);
  armRMesh.position.set(0.85, 0.55, 0);
  armRMesh.rotation.z = -0.95;
  addInkEdges(armRMesh, 32);
  armR.add(armRMesh);
  seg3.add(armR);

  // Goofy clown head + ruffled collar + hair tufts
  const headGrp = new THREE.Group();
  headGrp.position.y = 1.48;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.76, 14, 12), whiteMat);
  head.position.y = 0.58;
  addInkEdges(head, 32);
  headGrp.add(head);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), redMat);
  nose.position.set(0, 0.58, 0.76);
  addInkEdges(nose, 32);
  headGrp.add(nose);

  for (const sx of [-0.58, 0.58]) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), redMat);
    tuft.position.set(sx, 0.85, 0);
    addInkEdges(tuft, 32);
    headGrp.add(tuft);
  }
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 12), pinkMat);
  hatCone.position.set(0, 1.52, 0);
  addInkEdges(hatCone, 32);
  headGrp.add(hatCone);

  seg3.add(headGrp);

  return { swayPivot, parts: [seg1, seg2, seg3, armL, armR, headGrp] };
}

function buildGiantChameleon(
  isSoftwareGl: boolean,
  registry: ThemedVinylEntry[]
): { swayPivot: THREE.Group; parts: THREE.Object3D[] } {
  const swayPivot = new THREE.Group();
  const limeMat = makeThemedVinylMat(registry, RISO_HEX.teal, 0x4db870);
  const tealMat = makeThemedVinylMat(registry, RISO_HEX.blue, 0x0096a8);
  const yellowMat = makeThemedVinylMat(registry, RISO_HEX.yellow, RISO_HEX.yellow);
  const eyeWhiteMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xfaf7f0);
  const pupilMat = makeThemedVinylMat(registry, RISO_HEX.ink, 0x181818);

  // Arched body
  const torso = new THREE.Mesh(new THREE.SphereGeometry(1.55, 16, 14), limeMat);
  torso.scale.set(1.55, 0.95, 0.85);
  torso.position.set(-0.2, 1.65, 0);
  torso.castShadow = !isSoftwareGl;
  addInkEdges(torso, 32);
  swayPivot.add(torso);

  // Dorsal spine ridges
  for (let i = 0; i < 7; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 8), yellowMat);
    const px = -1.6 + i * 0.55;
    const py = 2.85 + Math.sin((i / 6) * Math.PI) * 0.42;
    spike.position.set(px, py, 0);
    addInkEdges(spike, 28);
    swayPivot.add(spike);
  }

  // Head + casque crest + snout
  const head = new THREE.Mesh(new THREE.ConeGeometry(1.08, 1.9, 12), tealMat);
  head.rotation.z = -Math.PI / 2;
  head.position.set(2.0, 2.05, 0);
  addInkEdges(head, 30);
  swayPivot.add(head);

  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.2, 8), limeMat);
  crest.position.set(1.35, 3.05, 0);
  crest.rotation.z = 0.35;
  addInkEdges(crest, 30);
  swayPivot.add(crest);

  // Two bulging independent swiveling eyes
  const eyeL = new THREE.Group();
  eyeL.position.set(1.85, 2.45, 0.72);
  const coneL = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), eyeWhiteMat);
  const pupL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), pupilMat);
  pupL.position.set(0.22, 0, 0.36);
  eyeL.add(coneL, pupL);
  swayPivot.add(eyeL);

  const eyeR = new THREE.Group();
  eyeR.position.set(1.85, 2.45, -0.72);
  const coneR = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), eyeWhiteMat);
  const pupR = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), pupilMat);
  pupR.position.set(0.22, 0, -0.36);
  eyeR.add(coneR, pupR);
  swayPivot.add(eyeR);

  // Spiraled curly tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-2.3, 1.65, 0);
  const spiralOuter = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.32, 10, 22, Math.PI * 1.55), tealMat);
  spiralOuter.position.set(-0.75, 0.45, 0);
  spiralOuter.rotation.z = 0.4;
  addInkEdges(spiralOuter, 32);
  const spiralInner = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.22, 10, 18, Math.PI * 1.65), yellowMat);
  spiralInner.position.set(-0.78, 0.55, 0);
  spiralInner.rotation.z = 1.1;
  addInkEdges(spiralInner, 32);
  tailPivot.add(spiralOuter, spiralInner);
  swayPivot.add(tailPivot);

  // 4 gripping chameleon legs
  for (const [lx, lz] of [
    [-1.2, 0.95],
    [1.0, 0.92],
    [-1.2, -0.95],
    [1.0, -0.92],
  ]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.85, 6, 8), tealMat);
    leg.position.set(lx, 0.72, lz);
    leg.rotation.x = lz > 0 ? -0.35 : 0.35;
    addInkEdges(leg, 30);
    swayPivot.add(leg);
  }

  return { swayPivot, parts: [eyeL, eyeR, tailPivot] };
}

function buildUpsideDownEiffel(
  isSoftwareGl: boolean,
  registry: ThemedVinylEntry[]
): { swayPivot: THREE.Group; parts: THREE.Object3D[] } {
  const swayPivot = new THREE.Group();
  const brassMat = makeThemedVinylMat(registry, RISO_HEX.yellow, 0xd99b38);
  const pinkMat = makeThemedVinylMat(registry, RISO_HEX.pink, RISO_HEX.pink);

  // Cushion ring where inverted spire plants into roundabout island
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.55, 18), pinkMat);
  cushion.position.y = 0.28;
  addInkEdges(cushion, 30);
  swayPivot.add(cushion);

  // Inverted tower body: tip at bottom (y=0.45), wide four-legged base up at y=6.2!
  const spireShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.16, 2.7, 12), brassMat);
  spireShaft.position.y = 1.8;
  spireShaft.castShadow = !isSoftwareGl;
  addInkEdges(spireShaft, 28);
  swayPivot.add(spireShaft);

  // Inverted 2nd deck balcony
  const midDeck = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.32, 1.45), brassMat);
  midDeck.position.y = 3.15;
  addInkEdges(midDeck, 24);
  swayPivot.add(midDeck);

  // Mid lattice flare (inverted widening upward)
  const midBody = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.55, 1.65, 4), brassMat);
  midBody.rotation.y = Math.PI / 4;
  midBody.position.y = 4.05;
  addInkEdges(midBody, 24);
  swayPivot.add(midBody);

  // Upper sky-pointing 1st observation deck + 4 splayed Eiffel legs aiming upward
  const wideDeck = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.38, 2.85), pinkMat);
  wideDeck.position.y = 4.95;
  addInkEdges(wideDeck, 24);
  swayPivot.add(wideDeck);

  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 1.75, 8), brassMat);
    leg.position.set(sx * 1.25, 5.82, sz * 1.25);
    leg.rotation.z = -sx * 0.32;
    leg.rotation.x = sz * 0.32;
    addInkEdges(leg, 26);
    swayPivot.add(leg);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.68), pinkMat);
    pad.position.set(sx * 1.55, 6.62, sz * 1.55);
    addInkEdges(pad, 24);
    swayPivot.add(pad);
  }

  return { swayPivot, parts: [] };
}

function buildLibertyTilted(
  isSoftwareGl: boolean,
  registry: ThemedVinylEntry[]
): { swayPivot: THREE.Group; parts: THREE.Object3D[] } {
  const swayPivot = new THREE.Group();
  const patinaMat = makeThemedVinylMat(registry, RISO_HEX.teal, 0x58b89a);
  const sandMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xe2c994);
  const goldMat = makeThemedVinylMat(registry, RISO_HEX.yellow, 0xffb511, 0xffb511, 0.55, 0.0);

  // Sandy beach mound at base ("Planet of the Apes" coastline finale!)
  const sandMound = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.45, 0.72, 16), sandMat);
  sandMound.position.y = 0.36;
  addInkEdges(sandMound, 32);
  swayPivot.add(sandMound);

  // Tilted statue torso & upper body emerging ~26 degrees from sand
  const statueTilt = new THREE.Group();
  statueTilt.position.set(0, 0.35, 0);
  statueTilt.rotation.z = -0.44;
  statueTilt.rotation.x = 0.12;

  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.38, 3.85, 14), patinaMat);
  robe.position.y = 1.95;
  robe.castShadow = !isSoftwareGl;
  addInkEdges(robe, 30);
  statueTilt.add(robe);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 12), patinaMat);
  head.position.set(0, 4.28, 0);
  addInkEdges(head, 32);
  statueTilt.add(head);

  // 7-ray iconic spiky crown
  const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.11, 8, 16), patinaMat);
  crownBand.rotation.x = Math.PI / 2;
  crownBand.position.set(0, 4.68, 0);
  addInkEdges(crownBand, 32);
  statueTilt.add(crownBand);

  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * 0.44 + (i / 6) * Math.PI * 0.88;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.92, 6), patinaMat);
    spike.position.set(Math.sin(a) * 0.72, 4.88, Math.cos(a) * 0.72);
    spike.rotation.x = Math.cos(a) * 0.95;
    spike.rotation.z = -Math.sin(a) * 0.95;
    addInkEdges(spike, 28);
    statueTilt.add(spike);
  }

  // Tablet arm (left)
  const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.85, 0.18), patinaMat);
  tablet.position.set(-0.98, 3.15, 0.42);
  tablet.rotation.z = 0.25;
  addInkEdges(tablet, 24);
  statueTilt.add(tablet);

  // Raised Torch arm + glowing flame
  const torchArm = new THREE.Group();
  torchArm.position.set(0.82, 3.55, 0.1);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 2.05, 10), patinaMat);
  arm.position.set(0.28, 0.95, 0);
  arm.rotation.z = -0.22;
  addInkEdges(arm, 28);
  torchArm.add(arm);

  const torchCup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.16, 0.42, 10), goldMat);
  torchCup.position.set(0.5, 2.05, 0);
  addInkEdges(torchCup, 28);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.75, 10), goldMat);
  flame.position.set(0.5, 2.52, 0);
  addInkEdges(flame, 28);
  torchArm.add(torchCup, flame);

  statueTilt.add(torchArm);
  swayPivot.add(statueTilt);

  return { swayPivot, parts: [statueTilt, torchArm] };
}

function buildGiantLemonSqueezer(
  isSoftwareGl: boolean,
  registry: ThemedVinylEntry[]
): { swayPivot: THREE.Group; parts: THREE.Object3D[] } {
  const swayPivot = new THREE.Group();

  const ceramicMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xfaf7f0);
  const rimAccentMat = makeThemedVinylMat(registry, RISO_HEX.blue, 0x2d74d6);
  const lemonSkinMat = makeThemedVinylMat(registry, RISO_HEX.yellow, 0xffd60a, 0xffb703, 0.12, 0.0);
  const lemonPithMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xfffdf2);
  const pulpMat = makeThemedVinylMat(registry, RISO_HEX.yellow, 0xf7b801);
  const juiceMat = makeThemedVinylMat(registry, RISO_HEX.yellow, 0xffc300, 0xffb703, 0.22, 0.05);
  const leafMat = makeThemedVinylMat(registry, RISO_HEX.green, 0x3fa34d);

  // Ceramic dish base of the giant citrus squeezer ("spremiagrumi")
  const dishBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.65, 2.05, 0.82, 24),
    ceramicMat
  );
  dishBase.position.y = 0.41;
  dishBase.castShadow = !isSoftwareGl;
  addInkEdges(dishBase, 30);
  swayPivot.add(dishBase);

  // Outer blue ceramic lip ring
  const lipRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.62, 0.24, 10, 28),
    rimAccentMat
  );
  lipRing.rotation.x = Math.PI / 2;
  lipRing.position.y = 0.84;
  addInkEdges(lipRing, 30);
  swayPivot.add(lipRing);

  // Pouring spout jutting out to one side
  const spout = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.36, 1.35),
    ceramicMat
  );
  spout.position.set(2.85, 0.72, 0);
  spout.rotation.z = -0.18;
  addInkEdges(spout, 26);
  swayPivot.add(spout);

  // Golden lemon juice pool shimmering inside the dish
  const juicePool = new THREE.Mesh(
    new THREE.CylinderGeometry(2.38, 2.38, 0.14, 24),
    juiceMat
  );
  juicePool.position.y = 0.82;
  swayPivot.add(juicePool);

  // Fluted reamer cone rising at the center of the dish
  const coneBody = new THREE.Mesh(
    new THREE.ConeGeometry(1.52, 2.35, 16),
    ceramicMat
  );
  coneBody.position.y = 1.98;
  coneBody.castShadow = !isSoftwareGl;
  addInkEdges(coneBody, 30);
  swayPivot.add(coneBody);

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 0.32), rimAccentMat);
    rib.position.set(Math.cos(ang) * 0.72, 1.85, Math.sin(ang) * 0.72);
    rib.rotation.y = -ang;
    rib.rotation.z = 0.56;
    swayPivot.add(rib);
  }

  // Giant half lemon being actively pressed & twisted onto the reamer cone!
  const lemonPivot = new THREE.Group();
  lemonPivot.position.set(0, 3.05, 0);

  const lemonDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.98, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    lemonSkinMat
  );
  lemonDome.scale.set(1.0, 1.18, 1.0);
  lemonDome.castShadow = !isSoftwareGl;
  addInkEdges(lemonDome, 32);
  lemonPivot.add(lemonDome);

  // White pith rim underneath the cut half
  const pithDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.92, 1.92, 0.16, 20),
    lemonPithMat
  );
  pithDisc.position.y = -0.1;
  lemonPivot.add(pithDisc);

  // Juicy golden citrus face visible from low driving angles
  const pulpDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.72, 1.72, 0.14, 18),
    pulpMat
  );
  pulpDisc.position.y = -0.18;
  lemonPivot.add(pulpDisc);

  // Pointy lemon tip on top
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.56, 0.78, 12),
    lemonSkinMat
  );
  tip.position.y = 2.48;
  addInkEdges(tip, 28);
  lemonPivot.add(tip);

  // Iconic bright green leaf jutting off the top tip
  const leaf = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 10, 8),
    leafMat
  );
  leaf.scale.set(1.45, 0.18, 0.62);
  leaf.position.set(0.88, 2.38, 0.25);
  leaf.rotation.z = 0.28;
  leaf.rotation.y = 0.35;
  addInkEdges(leaf, 28);
  lemonPivot.add(leaf);

  lemonPivot.rotation.z = 0.14;
  swayPivot.add(lemonPivot);

  // 6 Animated cascading golden lemon juice droplets falling into the pool
  const droplets: THREE.Object3D[] = [];
  const dropGeo = new THREE.SphereGeometry(0.18, 8, 8);
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(dropGeo, juiceMat);
    d.scale.set(0.82, 1.38, 0.82);
    swayPivot.add(d);
    droplets.push(d);
  }

  return { swayPivot, parts: [lemonPivot, juicePool, ...droplets] };
}

/**
 * Soft vinyl statue inspired by image_86f869b7.png:
 * Yellow man in rounded black coat holding an oversized white fountain pen,
 * with the missing right side of face and torso fully completed symmetrically.
 */
function buildYellowPenMan(
  isSoftwareGl: boolean,
  registry: ThemedVinylEntry[]
): { swayPivot: THREE.Group; parts: THREE.Object3D[] } {
  const swayPivot = new THREE.Group();
  swayPivot.name = 'inflatable_yellow_pen_man';

  const yellowMat = makeThemedVinylMat(registry, RISO_HEX.yellow, 0xf6de0f);
  const blackMat = makeThemedVinylMat(registry, RISO_HEX.ink, 0x16181c);
  const whiteMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xfaf9f5);
  const inkLineMat = new THREE.MeshStandardMaterial({ color: 0x121316, roughness: 0.4 });

  // White sticker-style round plinth base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.34, 20), whiteMat);
  plinth.position.y = 0.17;
  addInkEdges(plinth, 28);
  swayPivot.add(plinth);

  // Completed symmetric rounded black coat torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 2.02, 3.65, 18), blackMat);
  torso.position.y = 2.1;
  torso.castShadow = !isSoftwareGl;
  addInkEdges(torso, 26);
  swayPivot.add(torso);

  const shoulderDome = new THREE.Mesh(new THREE.SphereGeometry(1.48, 16, 12), blackMat);
  shoulderDome.scale.set(1.12, 0.62, 0.88);
  shoulderDome.position.y = 3.55;
  addInkEdges(shoulderDome, 28);
  swayPivot.add(shoulderDome);

  // Complete symmetric yellow head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 4.95, 0.08);
  swayPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(1.22, 18, 16), yellowMat);
  head.scale.set(0.96, 1.12, 0.92);
  head.castShadow = !isSoftwareGl;
  addInkEdges(head, 28);
  headPivot.add(head);

  // Swept black hair tuft / pompadour + side tufts
  const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.92, 14, 12), blackMat);
  hairTop.scale.set(1.18, 0.52, 0.95);
  hairTop.position.set(0.06, 1.14, -0.08);
  hairTop.rotation.z = -0.18;
  addInkEdges(hairTop, 28);
  headPivot.add(hairTop);

  const hairPeak = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.88, 10), blackMat);
  hairPeak.position.set(-0.22, 1.56, 0.02);
  hairPeak.rotation.z = 0.58;
  addInkEdges(hairPeak, 28);
  headPivot.add(hairPeak);

  for (const sgn of [-1, 1]) {
    const sideTuft = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), blackMat);
    sideTuft.scale.set(0.68, 0.85, 0.9);
    sideTuft.position.set(sgn * 1.02, 0.42, -0.18);
    addInkEdges(sideTuft, 30);
    headPivot.add(sideTuft);
  }

  // Symmetric round white glasses (both left & right completed!)
  for (const sgn of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 16), whiteMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(sgn * 0.44, 0.14, 1.06);
    headPivot.add(lens);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.045, 8, 18), inkLineMat);
    rim.position.set(sgn * 0.44, 0.14, 1.12);
    headPivot.add(rim);

    // Subtle flat stern brow line
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.06), inkLineMat);
    brow.position.set(sgn * 0.44, 0.58, 1.04);
    brow.rotation.z = sgn * -0.06;
    headPivot.add(brow);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.06), inkLineMat);
  bridge.position.set(0, 0.16, 1.12);
  headPivot.add(bridge);

  // Serious rounded nose + frown mouth + chin crease
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), yellowMat);
  nose.scale.set(0.85, 1.15, 0.95);
  nose.position.set(0, -0.1, 1.12);
  addInkEdges(nose, 30);
  headPivot.add(nose);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.06), inkLineMat);
  mouth.position.set(0, -0.45, 1.04);
  headPivot.add(mouth);

  const chinDash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.05), inkLineMat);
  chinDash.position.set(0, -0.62, 0.98);
  headPivot.add(chinDash);

  // Right arm resting naturally along coat (completing torso)
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.35, 8, 10), blackMat);
  rightArm.position.set(1.52, 2.35, 0.18);
  rightArm.rotation.z = -0.22;
  addInkEdges(rightArm, 28);
  swayPivot.add(rightArm);

  // Left yellow arm & hand raised holding giant white fountain pen!
  const penArmPivot = new THREE.Group();
  penArmPivot.position.set(-1.35, 2.65, 0.55);
  swayPivot.add(penArmPivot);

  const leftSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.18, 8, 10), yellowMat);
  leftSleeve.position.set(-0.22, 0.42, 0.35);
  leftSleeve.rotation.set(-0.32, 0, 0.36);
  addInkEdges(leftSleeve, 28);
  penArmPivot.add(leftSleeve);

  const fist = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), yellowMat);
  fist.scale.set(0.95, 1.12, 0.88);
  fist.position.set(-0.55, 0.92, 0.65);
  addInkEdges(fist, 28);
  penArmPivot.add(fist);

  // Oversized white fountain pen shaft + collar + diamond nib + slit/breather hole
  const penGroup = new THREE.Group();
  penGroup.position.set(-0.58, 1.15, 0.68);
  penGroup.rotation.z = 0.1;
  penArmPivot.add(penGroup);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 3.3, 14), whiteMat);
  barrel.position.y = -0.35;
  addInkEdges(barrel, 28);
  penGroup.add(barrel);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.11, 8, 16), whiteMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.32;
  addInkEdges(collar, 28);
  penGroup.add(collar);

  const nibShape = new THREE.Shape();
  nibShape.moveTo(-0.34, 0);
  nibShape.lineTo(-0.54, 0.68);
  nibShape.lineTo(0, 1.98);
  nibShape.lineTo(0.54, 0.68);
  nibShape.lineTo(0.34, 0);
  nibShape.closePath();
  const nibGeo = new THREE.ExtrudeGeometry(nibShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  nibGeo.center();
  const nibMesh = new THREE.Mesh(nibGeo, whiteMat);
  nibMesh.position.y = 2.38;
  addInkEdges(nibMesh, 26);
  penGroup.add(nibMesh);

  const nibSlit = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.95, 0.26), inkLineMat);
  nibSlit.position.set(0, 2.58, 0);
  penGroup.add(nibSlit);

  const nibHole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 12), inkLineMat);
  nibHole.rotation.x = Math.PI / 2;
  nibHole.position.set(0, 2.15, 0);
  penGroup.add(nibHole);

  return { swayPivot, parts: [headPivot, penArmPivot] };
}

/**
 * Soft vinyl statue inspired by image_a5f193ac.png:
 * Wet speckled goofy owl with big droopy glossy dark eyes, pale curved beak,
 * heavy drooping wings, and chunky pale splayed talons.
 */
function buildWetOwl(
  isSoftwareGl: boolean,
  registry: ThemedVinylEntry[]
): { swayPivot: THREE.Group; parts: THREE.Object3D[] } {
  const swayPivot = new THREE.Group();
  swayPivot.name = 'inflatable_wet_owl';

  // Procedural speckled wet plumage canvas texture
  const featCanvas = document.createElement('canvas');
  featCanvas.width = 256;
  featCanvas.height = 256;
  const fCtx = featCanvas.getContext('2d')!;
  fCtx.fillStyle = '#ddd7cb';
  fCtx.fillRect(0, 0, 256, 256);
  let seed = 4207;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 650; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const dark = rand() > 0.35;
    fCtx.fillStyle = dark
      ? `rgba(48, 39, 32, ${0.42 + rand() * 0.45})`
      : `rgba(248, 244, 236, ${0.5 + rand() * 0.35})`;
    fCtx.beginPath();
    fCtx.ellipse(x, y, 2.2 + rand() * 4.5, 5 + rand() * 9, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
    fCtx.fill();
  }
  const featTex = new THREE.CanvasTexture(featCanvas);
  featTex.colorSpace = THREE.SRGBColorSpace;
  featTex.wrapS = featTex.wrapT = THREE.RepeatWrapping;

  const plumageMat = new THREE.MeshStandardMaterial({
    map: featTex,
    roughness: 0.42,
    metalness: 0.04,
  });
  const beakMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xe8d9be);
  const footMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xdfd1c4);
  const lidMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xcabfaf);
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x0b0c10,
    roughness: 0.08,
    metalness: 0.25,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const clawMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.55 });
  const plinthMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xfaf7f0);

  // Soft white sticker base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.4, 0.32, 20), plinthMat);
  plinth.position.y = 0.16;
  addInkEdges(plinth, 28);
  swayPivot.add(plinth);

  // Chunky pale feet + splayed talons gripping the plinth
  for (const sgn of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.15, 10), footMat);
    leg.position.set(sgn * 0.88, 0.78, 0.12);
    addInkEdges(leg, 30);
    swayPivot.add(leg);

    for (const toeAng of [-0.52, 0, 0.52]) {
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.62, 6, 8), footMat);
      toe.rotation.x = Math.PI / 2;
      toe.rotation.z = toeAng + sgn * -0.15;
      toe.position.set(
        sgn * 0.88 + Math.sin(toeAng + sgn * 0.15) * 0.42,
        0.38,
        0.48 + Math.cos(toeAng) * 0.26
      );
      addInkEdges(toe, 30);
      swayPivot.add(toe);

      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), clawMat);
      claw.rotation.x = Math.PI * 0.62;
      claw.position.set(
        sgn * 0.88 + Math.sin(toeAng + sgn * 0.15) * 0.65,
        0.3,
        0.92 + Math.cos(toeAng) * 0.28
      );
      swayPivot.add(claw);
    }
  }

  // Plump pear-shaped wet body
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.78, 18, 16), plumageMat);
  body.scale.set(1.0, 1.38, 0.92);
  body.position.y = 3.1;
  body.castShadow = !isSoftwareGl;
  addInkEdges(body, 28);
  swayPivot.add(body);

  // Soft pale chest patch visible between speckled flanks
  const chest = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xc9b4ba, roughness: 0.65 })
  );
  chest.scale.set(0.85, 1.05, 0.48);
  chest.position.set(0, 3.05, 1.34);
  swayPivot.add(chest);

  // Droopy wet wings hugging the sides (animated gently!)
  const wingL = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), plumageMat);
  wingL.scale.set(0.46, 1.85, 0.95);
  wingL.position.set(-1.68, 2.75, 0.08);
  wingL.rotation.z = 0.16;
  addInkEdges(wingL, 28);
  swayPivot.add(wingL);

  const wingR = wingL.clone();
  wingR.position.x = 1.68;
  wingR.rotation.z = -0.16;
  swayPivot.add(wingR);

  // Goofy sloped owl head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 4.95, 0.15);
  swayPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(1.38, 18, 16), plumageMat);
  head.scale.set(1.05, 1.18, 0.96);
  head.castShadow = !isSoftwareGl;
  addInkEdges(head, 28);
  headPivot.add(head);

  // Huge glossy dark sleepy eyes + heavy droopy eyelids
  for (const sgn of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), eyeMat);
    eye.position.set(sgn * 0.66, 0.08, 1.12);
    headPivot.add(eye);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), glintMat);
    glint.position.set(sgn * 0.56, 0.22, 1.5);
    headPivot.add(glint);

    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(0.51, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
      lidMat
    );
    lid.position.set(sgn * 0.66, 0.14, 1.11);
    lid.rotation.x = 0.25;
    lid.rotation.z = sgn * -0.14;
    addInkEdges(lid, 30);
    headPivot.add(lid);
  }

  // Prominent curved pale beak between sleepy eyes
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.25, 10), beakMat);
  beak.rotation.x = Math.PI * 0.88;
  beak.position.set(0, -0.35, 1.48);
  addInkEdges(beak, 28);
  headPivot.add(beak);

  return { swayPivot, parts: [headPivot, wingL, wingR] };
}

/**
 * Soft vinyl statue inspired by image_c41865b7.png:
 * Smiling woman with shoulder-length light-brown hair, black arcade-ghost t-shirt,
 * burgundy skirt, holding two white plaster hand casts, with bold white comic plaque
 * reading "SI PUÒ ESSERE FELICI".
 */
function buildHappyWoman(
  isSoftwareGl: boolean,
  registry: ThemedVinylEntry[]
): { swayPivot: THREE.Group; parts: THREE.Object3D[] } {
  const swayPivot = new THREE.Group();
  swayPivot.name = 'inflatable_happy_woman';

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c7a8, roughness: 0.46 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x7b5c43, roughness: 0.62 });
  const shirtBlackMat = makeThemedVinylMat(registry, RISO_HEX.ink, 0x16181d);
  const skirtMat = makeThemedVinylMat(registry, RISO_HEX.pink, 0x8f2d38);
  const whiteMat = makeThemedVinylMat(registry, RISO_HEX.paper, 0xfaf9f5);
  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf4f1eb, roughness: 0.58 });

  // White sticker base plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.8, 0.34, 22), whiteMat);
  plinth.position.y = 0.17;
  addInkEdges(plinth, 28);
  swayPivot.add(plinth);

  // Burgundy skirt lower base
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.68, 2.15, 16), skirtMat);
  skirt.position.y = 1.42;
  skirt.castShadow = !isSoftwareGl;
  addInkEdges(skirt, 26);
  swayPivot.add(skirt);

  // Black arcade-ghost t-shirt torso with painted colorful retro ghost graphic
  const shirtCanvas = document.createElement('canvas');
  shirtCanvas.width = 256;
  shirtCanvas.height = 256;
  const sCtx = shirtCanvas.getContext('2d')!;
  sCtx.fillStyle = '#16181d';
  sCtx.fillRect(0, 0, 256, 256);
  const ghosts = [
    { x: 96, y: 112, c: '#00d2ff' },
    { x: 132, y: 146, c: '#ff48b0' },
    { x: 162, y: 102, c: '#ff7018' },
    { x: 122, y: 78, c: '#ffe800' },
  ];
  for (const g of ghosts) {
    sCtx.fillStyle = g.c;
    sCtx.beginPath();
    sCtx.arc(g.x, g.y, 18, Math.PI, 0);
    sCtx.lineTo(g.x + 18, g.y + 20);
    sCtx.lineTo(g.x - 18, g.y + 20);
    sCtx.closePath();
    sCtx.fill();
    sCtx.fillStyle = '#fff';
    sCtx.beginPath();
    sCtx.arc(g.x - 6, g.y - 2, 4, 0, Math.PI * 2);
    sCtx.arc(g.x + 6, g.y - 2, 4, 0, Math.PI * 2);
    sCtx.fill();
  }
  const shirtTex = new THREE.CanvasTexture(shirtCanvas);
  shirtTex.colorSpace = THREE.SRGBColorSpace;
  const shirtFrontMat = new THREE.MeshStandardMaterial({ map: shirtTex, roughness: 0.45 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(1.16, 1.25, 10, 18), shirtBlackMat);
  torso.scale.set(1.06, 1.0, 0.78);
  torso.position.y = 3.55;
  torso.castShadow = !isSoftwareGl;
  addInkEdges(torso, 28);
  swayPivot.add(torso);

  // Short black t-shirt sleeves rounding the shoulders
  for (const sgn of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.55, 6, 10), shirtBlackMat);
    sleeve.position.set(sgn * 1.18, 4.02, 0.05);
    sleeve.rotation.z = sgn * -0.52;
    addInkEdges(sleeve, 28);
    swayPivot.add(sleeve);
  }

  const graphicPatch = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.42), shirtFrontMat);
  graphicPatch.position.set(0, 3.68, 0.96);
  swayPivot.add(graphicPatch);

  // Arms cradling two prominent white plaster hand casts against her torso
  const makePlasterHand = (x: number, y: number, z: number, rz: number): THREE.Group => {
    const h = new THREE.Group();
    h.position.set(x, y, z);
    h.rotation.set(0.18, 0, rz);
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.36, 10), plasterMat);
    wrist.position.y = -0.38;
    addInkEdges(wrist, 28);
    h.add(wrist);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), plasterMat);
    palm.scale.set(1.08, 1.12, 0.42);
    addInkEdges(palm, 28);
    h.add(palm);
    const fingerSpecs = [
      { x: -0.38, y: 0.14, len: 0.32, ang: 0.58 }, // thumb
      { x: -0.22, y: 0.42, len: 0.46, ang: 0.18 },
      { x: -0.02, y: 0.48, len: 0.52, ang: 0.02 },
      { x: 0.18, y: 0.44, len: 0.46, ang: -0.14 },
      { x: 0.34, y: 0.32, len: 0.34, ang: -0.34 },
    ];
    for (const f of fingerSpecs) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, f.len, 5, 8), plasterMat);
      finger.position.set(f.x, f.y, 0.02);
      finger.rotation.z = f.ang;
      addInkEdges(finger, 30);
      h.add(finger);
    }
    return h;
  };

  for (const sgn of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 1.28, 8, 10), skinMat);
    arm.position.set(sgn * 1.25, 3.08, 0.55);
    arm.rotation.set(-0.55, 0, sgn * -0.46);
    addInkEdges(arm, 28);
    swayPivot.add(arm);
  }
  const handsGroup = new THREE.Group();
  handsGroup.add(makePlasterHand(-0.42, 2.75, 1.25, -0.58));
  handsGroup.add(makePlasterHand(0.54, 2.95, 1.22, 0.48));
  swayPivot.add(handsGroup);

  // Head + warm smile + shoulder-length bob hair cleanly framing (NOT covering!) the face
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 5.42, 0.08);
  swayPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.58, 12), skinMat);
  neck.position.set(0, -0.82, -0.02);
  headPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.92, 18, 16), skinMat);
  head.scale.set(0.95, 1.08, 0.92);
  head.castShadow = !isSoftwareGl;
  addInkEdges(head, 28);
  headPivot.add(head);

  // Tilted-back top crown cap so the forehead, eyebrows, eyes & rosy cheeks remain fully visible
  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.98, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hairMat
  );
  hairCrown.position.set(0, 0.24, -0.18);
  hairCrown.rotation.x = -0.62;
  addInkEdges(hairCrown, 28);
  headPivot.add(hairCrown);

  // Back bob curtain volume
  const hairBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.76, 1.15, 8, 12), hairMat);
  hairBack.scale.set(1.22, 1.0, 0.58);
  hairBack.position.set(0, -0.18, -0.54);
  addInkEdges(hairBack, 28);
  headPivot.add(hairBack);

  const browMat = new THREE.MeshBasicMaterial({ color: 0x4b3626 });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xe69790, transparent: true, opacity: 0.65 });
  for (const sgn of [-1, 1]) {
    // Side bob framing locks hugging the temples well behind the eyes
    const hairSide = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.08, 6, 8), hairMat);
    hairSide.position.set(sgn * 0.84, -0.16, -0.12);
    hairSide.rotation.z = sgn * 0.08;
    addInkEdges(hairSide, 30);
    headPivot.add(hairSide);

    const eyeWhite = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    eyeWhite.position.set(sgn * 0.3, 0.14, 0.78);
    eyeWhite.scale.set(1.0, 0.9, 0.55);
    headPivot.add(eyeWhite);

    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x241712 })
    );
    pupil.position.set(sgn * 0.3, 0.14, 0.84);
    headPivot.add(pupil);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.06), browMat);
    brow.position.set(sgn * 0.3, 0.36, 0.8);
    brow.rotation.z = sgn * -0.12;
    headPivot.add(brow);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), cheekMat);
    cheek.scale.set(1.2, 0.7, 0.35);
    cheek.position.set(sgn * 0.48, -0.05, 0.74);
    headPivot.add(cheek);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), skinMat);
  nose.position.set(0, -0.02, 0.86);
  headPivot.add(nose);

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.27, 0.052, 8, 16, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0xb04850 })
  );
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.22, 0.78);
  headPivot.add(smile);

  // Iconic tilted white sticker plaque reading "SI PUÒ ESSERE FELICI"
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 192;
  const sg = signCanvas.getContext('2d')!;
  sg.fillStyle = '#faf9f5';
  sg.beginPath();
  sg.roundRect(12, 12, 488, 168, 28);
  sg.fill();
  sg.strokeStyle = '#181818';
  sg.lineWidth = 8;
  sg.stroke();
  sg.fillStyle = '#111111';
  sg.font = '900 50px "PP Mori", Manrope, Georgia, serif';
  sg.textAlign = 'center';
  sg.textBaseline = 'middle';
  sg.fillText('SI PUÒ ESSERE', 256, 68);
  sg.fillText('FELICI', 256, 128);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 1.65, 0.22),
    [
      whiteMat,
      whiteMat,
      whiteMat,
      whiteMat,
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }),
    ]
  );
  signBoard.position.set(0, 1.18, 1.98);
  signBoard.rotation.z = 0.06;
  signBoard.rotation.x = -0.12;
  addInkEdges(signBoard, 26);
  swayPivot.add(signBoard);

  return { swayPivot, parts: [headPivot, handsGroup] };
}

export function buildRoundaboutInflatables(isSoftwareGl: boolean): InflatablesBuildResult {
  const group = new THREE.Group();
  const staticColliders: CANNON.Body[] = [];

  // Every roundabout center island acts as a landing exclusion disc
  const obstacleDiscs: LandingObstacle[] = ROUNDABOUTS.map((rb, idx) => ({
    id: `roundabout_center_${idx}`,
    x: rb.x,
    z: rb.z,
    radius: rb.radius * 0.44 + 0.8,
  }));

  const placements: {
    x: number;
    z: number;
    yaw: number;
    kind: AnimatedInflatable['kind'];
    scale: number;
  }[] = [
    { x: 0, z: 142, yaw: -Math.PI / 2, kind: 'cow_clown', scale: 1.05 }, // South Coastal Gateway
    { x: 60, z: -46, yaw: 0.4, kind: 'tube_man', scale: 1.0 }, // East Tunnel & Pond Blvd 3-Way Junction
    { x: 138, z: 32, yaw: -2.1, kind: 'chameleon', scale: 0.96 }, // East Luna Park & Bridge Junction
    { x: 0, z: 10, yaw: 0.25, kind: 'eiffel_upside_down', scale: 1.0 }, // South Tunnel Plaza
    { x: -46, z: 42, yaw: 0.4, kind: 'lemon_squeezer', scale: 1.05 }, // SW Crossroads: Giant Lemon Squeezer Roundabout!
    { x: -72, z: 16, yaw: 0.35, kind: 'yellow_pen_man', scale: 1.02 }, // SW Valley Risograph Junction (Yellow Pen Man)
    { x: -72, z: -46, yaw: 0.45, kind: 'wet_owl', scale: 1.04 }, // West Tunnel Portal Junction (Wet Owl)
    { x: 0, z: -102, yaw: 0.0, kind: 'happy_woman', scale: 1.04 }, // North Tunnel Portal Junction (Si può essere felici)
  ];

  const animated: AnimatedInflatable[] = [];
  const themedMaterials: ThemedVinylEntry[] = [];

  placements.forEach((pl, idx) => {
    const rb = ROUNDABOUTS.find((r) => Math.hypot(r.x - pl.x, r.z - pl.z) < 2.0);
    const baseR = rb ? rb.radius * 0.36 : 3.2;
    const groundY = groundHeightAt(pl.x, pl.z) + 0.52;

    const root = new THREE.Group();
    root.position.set(pl.x, groundY, pl.z);
    root.rotation.y = pl.yaw;
    root.scale.setScalar(pl.scale);

    let built: { swayPivot: THREE.Group; parts: THREE.Object3D[] };
    switch (pl.kind) {
      case 'cow_clown':
        built = buildCowClown(isSoftwareGl, themedMaterials);
        break;
      case 'tube_man':
        built = buildTubeMan(isSoftwareGl, themedMaterials);
        break;
      case 'chameleon':
        built = buildGiantChameleon(isSoftwareGl, themedMaterials);
        break;
      case 'eiffel_upside_down':
        built = buildUpsideDownEiffel(isSoftwareGl, themedMaterials);
        break;
      case 'liberty_tilted':
        built = buildLibertyTilted(isSoftwareGl, themedMaterials);
        break;
      case 'lemon_squeezer':
        built = buildGiantLemonSqueezer(isSoftwareGl, themedMaterials);
        break;
      case 'yellow_pen_man':
        built = buildYellowPenMan(isSoftwareGl, themedMaterials);
        break;
      case 'wet_owl':
        built = buildWetOwl(isSoftwareGl, themedMaterials);
        break;
      case 'happy_woman':
        built = buildHappyWoman(isSoftwareGl, themedMaterials);
        break;
    }

    root.add(built.swayPivot);
    group.add(root);

    animated.push({
      kind: pl.kind,
      root,
      swayPivot: built.swayPivot,
      phase: idx * 1.45,
      parts: built.parts,
    });

    // Solid roundabout plinth collider so vehicles bounce off instead of clipping inside
    const plinthBody = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    plinthBody.addShape(new CANNON.Cylinder(baseR, baseR * 1.06, 2.8, 12));
    plinthBody.position.set(pl.x, groundY + 1.2, pl.z);
    staticColliders.push(plinthBody);
  });

  // Relocated Monumental Statue of Liberty (5x larger!) half-sunk on the West sea beach ("Planet of the Apes" finale)
  {
    const libX = -178;
    const libZ = 16;
    const libScale = 4.9;
    const libGroundY = groundHeightAt(libX, libZ);
    const libRoot = new THREE.Group();
    libRoot.name = 'giant_beach_liberty';
    // Sit slightly buried into the wet shoreline sand beside the ocean waves
    libRoot.position.set(libX, Math.max(-0.55, libGroundY - 1.15), libZ);
    libRoot.rotation.y = -Math.PI * 0.56;
    libRoot.scale.setScalar(libScale);

    const builtLib = buildLibertyTilted(isSoftwareGl, themedMaterials);
    libRoot.add(builtLib.swayPivot);
    group.add(libRoot);

    animated.push({
      kind: 'liberty_tilted',
      root: libRoot,
      swayPivot: builtLib.swayPivot,
      phase: 2.1,
      parts: builtLib.parts,
    });

    const libCollider = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    libCollider.addShape(new CANNON.Cylinder(6.8, 8.8, 18.0, 12));
    libCollider.position.set(libX, Math.max(0, libGroundY) + 7.0, libZ);
    staticColliders.push(libCollider);

    obstacleDiscs.push({
      id: 'giant_beach_liberty',
      x: libX,
      z: libZ,
      radius: 11.2,
    });
  }

  const update = (
    _dt: number,
    elapsed: number,
    windDirDeg: number,
    windSpeedKmh: number
  ) => {
    const speedFactor = THREE.MathUtils.clamp(windSpeedKmh / 18, 0.38, 2.25);
    const windRad = THREE.MathUtils.degToRad(windDirDeg);
    const wx = -Math.sin(windRad);
    const wz = -Math.cos(windRad);

    for (const item of animated) {
      const gust = Math.sin(elapsed * (1.8 + speedFactor * 0.9) + item.phase);
      const secondary = Math.cos(elapsed * (2.6 + speedFactor * 1.1) + item.phase * 1.7);

      // Rotate wind direction into inflatable local space
      const cosY = Math.cos(-item.root.rotation.y);
      const sinY = Math.sin(-item.root.rotation.y);
      const lx = wx * cosY - wz * sinY;
      const lz = wx * sinY + wz * cosY;

      if (item.kind === 'tube_man') {
        const [seg1, seg2, seg3, armL, armR, headGrp] = item.parts;
        const amp = 0.14 * speedFactor;
        item.swayPivot.rotation.z = -lx * amp * 0.45 + gust * amp * 0.4;
        item.swayPivot.rotation.x = lz * amp * 0.45;
        if (seg1) seg1.rotation.z = Math.sin(elapsed * 4.2 * speedFactor) * 0.22;
        if (seg2) seg2.rotation.z = Math.sin(elapsed * 4.2 * speedFactor - 0.9) * 0.34;
        if (seg3) seg3.rotation.x = Math.cos(elapsed * 3.8 * speedFactor) * 0.26;
        if (armL) armL.rotation.z = Math.sin(elapsed * 7.8 * speedFactor) * 0.72;
        if (armR) armR.rotation.z = -Math.cos(elapsed * 8.4 * speedFactor) * 0.72;
        if (headGrp) headGrp.rotation.y = Math.sin(elapsed * 3.2) * 0.35;
      } else if (item.kind === 'cow_clown') {
        const [headPivot, earL, earR] = item.parts;
        const lean = 0.055 * speedFactor;
        item.swayPivot.rotation.z = -lx * lean + gust * 0.03 * speedFactor;
        item.swayPivot.rotation.x = lz * lean + secondary * 0.025 * speedFactor;
        if (headPivot) {
          headPivot.rotation.z = Math.sin(elapsed * 2.4 + item.phase) * 0.12;
          headPivot.rotation.y = Math.cos(elapsed * 1.6) * 0.18;
        }
        if (earL) earL.rotation.z = Math.sin(elapsed * 4.5) * 0.18;
        if (earR) earR.rotation.z = -Math.sin(elapsed * 4.5) * 0.18;
      } else if (item.kind === 'chameleon') {
        const [eyeL, eyeR, tailPivot] = item.parts;
        const lean = 0.04 * speedFactor;
        item.swayPivot.rotation.z = -lx * lean + gust * 0.02 * speedFactor;
        item.swayPivot.rotation.x = lz * lean;
        if (eyeL) {
          eyeL.rotation.y = Math.sin(elapsed * 1.9) * 0.65;
          eyeL.rotation.z = Math.cos(elapsed * 2.5) * 0.35;
        }
        if (eyeR) {
          eyeR.rotation.y = Math.cos(elapsed * 2.3 + 1.2) * 0.65;
          eyeR.rotation.z = Math.sin(elapsed * 1.7 + 0.8) * 0.35;
        }
        if (tailPivot) {
          tailPivot.rotation.z = Math.sin(elapsed * 2.2) * 0.16 * speedFactor;
        }
      } else if (item.kind === 'eiffel_upside_down') {
        const lean = 0.05 * speedFactor;
        item.swayPivot.rotation.z = -lx * lean + gust * 0.04 * speedFactor;
        item.swayPivot.rotation.x = lz * lean + secondary * 0.03 * speedFactor;
      } else if (item.kind === 'liberty_tilted') {
        const [statueTilt, torchArm] = item.parts;
        const lean = 0.045 * speedFactor;
        item.swayPivot.rotation.z = -lx * lean + gust * 0.03 * speedFactor;
        item.swayPivot.rotation.x = lz * lean;
        if (statueTilt) {
          statueTilt.rotation.y = Math.sin(elapsed * 1.4) * 0.04;
        }
        if (torchArm) {
          torchArm.rotation.z = Math.sin(elapsed * 2.6) * 0.08 * speedFactor;
        }
      } else if (item.kind === 'lemon_squeezer') {
        const [lemonPivot, juicePool, ...droplets] = item.parts;
        if (lemonPivot) {
          // Twist and press down onto the fluted cone in a rhythmic squeezing motion
          lemonPivot.rotation.y = Math.sin(elapsed * 1.45) * 0.55;
          lemonPivot.rotation.z = 0.14 + Math.cos(elapsed * 2.9) * 0.06;
          lemonPivot.position.y = 2.96 + Math.sin(elapsed * 2.9) * 0.18;
        }
        if (juicePool) {
          const swell = 1 + Math.sin(elapsed * 2.9 - 0.6) * 0.03;
          juicePool.scale.set(swell, 1, swell);
        }
        droplets.forEach((drop, i) => {
          const ang = (i / droplets.length) * Math.PI * 2 + elapsed * 0.3;
          const t = (elapsed * 1.35 + i / droplets.length) % 1;
          const r = 1.05 + t * 0.62;
          drop.position.set(
            Math.cos(ang) * r,
            2.55 - t * 1.72,
            Math.sin(ang) * r
          );
          const s = 0.72 + Math.sin(t * Math.PI) * 0.45;
          drop.scale.set(0.8 * s, 1.35 * s, 0.8 * s);
        });
      } else if (item.kind === 'yellow_pen_man') {
        const [headPivot, penArmPivot] = item.parts;
        const lean = 0.04 * speedFactor;
        item.swayPivot.rotation.z = -lx * lean + gust * 0.025 * speedFactor;
        item.swayPivot.rotation.x = lz * lean;
        if (headPivot) headPivot.rotation.y = Math.sin(elapsed * 1.15 + item.phase) * 0.14;
        if (penArmPivot) penArmPivot.rotation.z = Math.sin(elapsed * 1.85 + item.phase) * 0.08 * speedFactor;
      } else if (item.kind === 'wet_owl') {
        const [headPivot, wingL, wingR] = item.parts;
        const lean = 0.045 * speedFactor;
        item.swayPivot.rotation.z = -lx * lean + gust * 0.028 * speedFactor;
        item.swayPivot.rotation.x = lz * lean;
        if (headPivot) {
          headPivot.rotation.z = Math.sin(elapsed * 1.6 + item.phase) * 0.08;
          headPivot.rotation.y = Math.cos(elapsed * 1.05 + item.phase) * 0.16;
        }
        if (wingL) wingL.rotation.z = 0.16 + Math.sin(elapsed * 2.4) * 0.05;
        if (wingR) wingR.rotation.z = -0.16 - Math.sin(elapsed * 2.4) * 0.05;
      } else if (item.kind === 'happy_woman') {
        const [headPivot, handsGroup] = item.parts;
        const lean = 0.038 * speedFactor;
        item.swayPivot.rotation.z = -lx * lean + gust * 0.02 * speedFactor;
        item.swayPivot.rotation.x = lz * lean;
        if (headPivot) headPivot.rotation.z = Math.sin(elapsed * 1.8 + item.phase) * 0.06;
        if (handsGroup) handsGroup.position.y = Math.sin(elapsed * 2.1 + item.phase) * 0.06;
      }
    }
  };

  const applyTheme = (theme: ThemeStyle) => {
    const isRiso = theme === 'riso';
    for (const entry of themedMaterials) {
      entry.mat.color.setHex(isRiso ? entry.risoHex : entry.rallyHex);
      entry.mat.roughness = isRiso ? 0.72 : 0.28;
      entry.mat.metalness = isRiso ? 0.02 : 0.05;
      entry.mat.emissiveIntensity = isRiso
        ? (entry.risoEmissiveIntensity ?? 0)
        : (entry.rallyEmissiveIntensity ?? 0);
    }
    setInkEdgesVisible(group, isRiso);
  };

  return {
    group,
    staticColliders,
    obstacleDiscs,
    update,
    applyTheme,
  };
}
