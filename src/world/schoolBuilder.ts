import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { ThemeStyle } from '../types/config';
import { PARKING_POS, SCHOOL_HEIGHT, SCHOOL_POS } from './terrainMath';
import {
  RISO_HEX,
  addInkEdges,
  createRisoColorDensityBarTexture,
  createSchoolFacadeTexture,
} from './materials';
import { buildSoftTree } from './terrainBuilder';

export interface WeatherStationRig {
  windsockPivot: THREE.Group;
  windsockSegments: THREE.Mesh[];
  anemometerSpinner: THREE.Group;
}

export interface SchoolBuildResult {
  group: THREE.Group;
  colliders: CANNON.Body[];
  neonBannerMesh: THREE.Mesh;
  weatherStation: WeatherStationRig;
  applyTheme: (theme: ThemeStyle) => void;
  setLogoUrl: (logoUrl?: string | null) => void;
}

function createFallbackMvccaLogoTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle off-register Risograph pink & blue frame accents
  ctx.strokeStyle = '#FF48B0';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 480, 224);

  ctx.strokeStyle = '#0078BF';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 480, 224);

  ctx.fillStyle = '#181818';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 104px Manrope, system-ui, -apple-system, sans-serif';
  ctx.fillText('MVCCA', 256, 114);

  ctx.fillStyle = '#0078BF';
  ctx.font = '800 22px Manrope, system-ui, -apple-system, sans-serif';
  ctx.fillText('IIS VALDICHIANA · CHIUSI', 256, 186);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Rebuilds IIS Valdichiana (Sede di Chiusi) faithfully from the aerial & Street View photos:
 * - 3-story square cloister palazzo in warm tuff/paper (#EADBC0)
 * - Terracotta hipped roof (#E85D4A)
 * - Central tree-filled courtyard
 * - 4-story corner tower on the right (+X)
 * - Adjacent paved parking lot on the left (-X)
 * - White MVCCA top-floor pavilion with Pink/Blue off-register stripe + Logo on parking wall
 */
export function buildSchoolComplex(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  initialLogoUrl?: string
): SchoolBuildResult {
  const group = new THREE.Group();
  const colliders: CANNON.Body[] = [];
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const facadeTex3Story = createSchoolFacadeTexture(3, 8, maxAniso);
  const facadeTexSide = createSchoolFacadeTexture(3, 4, maxAniso);
  const facadeTexTower = createSchoolFacadeTexture(4, 3, maxAniso);
  const fallbackLogoTex = createFallbackMvccaLogoTexture(maxAniso);
  const densityBarTex = createRisoColorDensityBarTexture(maxAniso);

  const wallMatLong = new THREE.MeshStandardMaterial({
    map: facadeTex3Story,
    roughness: 0.85,
  });
  const wallMatSide = new THREE.MeshStandardMaterial({
    map: facadeTexSide,
    roughness: 0.85,
  });
  const towerMat = new THREE.MeshStandardMaterial({
    map: facadeTexTower,
    roughness: 0.85,
  });
  const plainTuffMat = new THREE.MeshStandardMaterial({
    color: RISO_HEX.tuff,
    roughness: 0.88,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: RISO_HEX.terracotta,
    roughness: 0.78,
  });

  const baseX = SCHOOL_POS.x;
  const baseY = SCHOOL_HEIGHT;
  const baseZ = SCHOOL_POS.z;

  // Stone hill retaining plinth around the building so it sits flush on the hill
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(36, 3.0, 36),
    new THREE.MeshStandardMaterial({ color: 0xd5c4a1, roughness: 0.92 })
  );
  plinth.position.set(baseX, baseY - 1.5, baseZ);
  addInkEdges(plinth);
  group.add(plinth);

  // Cloister outer size: 32m x 32m, wing width: 7.5m, 3 stories height: 9.6m
  const wingH = 9.6;
  const wingLen = 32;
  const wingThick = 7.5;
  const halfSpan = (wingLen - wingThick) / 2; // 12.25

  const wings: [number, number, number, number, THREE.Material][] = [
    [baseX, baseZ - halfSpan, wingLen, wingThick, wallMatLong],
    [baseX, baseZ + halfSpan, wingLen, wingThick, wallMatLong],
    [baseX - halfSpan, baseZ, wingThick, wingLen - wingThick * 2, wallMatSide],
    [baseX + halfSpan, baseZ, wingThick, wingLen - wingThick * 2, wallMatSide],
  ];

  for (const [wx, wz, sx, sz, wMat] of wings) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, wingH, sz), wMat);
    mesh.position.set(wx, baseY + wingH / 2, wz);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    addInkEdges(mesh);
    group.add(mesh);

    const body = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    body.addShape(new CANNON.Box(new CANNON.Vec3(sx / 2, wingH / 2, sz / 2)));
    body.position.set(wx, baseY + wingH / 2, wz);
    colliders.push(body);
  }

  // Terracotta pitched roofs on the 4 cloister wings
  const roofN = new THREE.Mesh(new THREE.BoxGeometry(wingLen + 1.0, 1.3, wingThick + 0.8), roofMat);
  roofN.position.set(baseX, baseY + wingH + 0.65, baseZ - halfSpan);
  addInkEdges(roofN);
  group.add(roofN);

  const roofS = new THREE.Mesh(new THREE.BoxGeometry(wingLen + 1.0, 1.3, wingThick + 0.8), roofMat);
  roofS.position.set(baseX, baseY + wingH + 0.65, baseZ + halfSpan);
  addInkEdges(roofS);
  group.add(roofS);

  const roofW = new THREE.Mesh(new THREE.BoxGeometry(wingThick + 0.8, 1.3, wingLen + 1.0), roofMat);
  roofW.position.set(baseX - halfSpan, baseY + wingH + 0.65, baseZ);
  addInkEdges(roofW);
  group.add(roofW);

  const roofE = new THREE.Mesh(new THREE.BoxGeometry(wingThick + 0.8, 1.3, wingLen + 1.0), roofMat);
  roofE.position.set(baseX + halfSpan, baseY + wingH + 0.65, baseZ);
  addInkEdges(roofE);
  group.add(roofE);

  // 4-story Corner Tower on the right (North-East corner matching Street View photo)
  const towerW = 8.4;
  const towerH = 13.2;
  const towerX = baseX + halfSpan + 1.2;
  const towerZ = baseZ - halfSpan - 0.6;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(towerW, towerH, towerW), towerMat);
  tower.position.set(towerX, baseY + towerH / 2, towerZ);
  tower.castShadow = !isSoftwareGl;
  addInkEdges(tower);
  group.add(tower);

  const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(towerW * 0.78, 2.2, 4), roofMat);
  towerRoof.rotation.y = Math.PI / 4;
  towerRoof.position.set(towerX, baseY + towerH + 1.1, towerZ);
  addInkEdges(towerRoof);
  group.add(towerRoof);

  // Lower Entrance Wing + external stair ramp on the front-left matching Street View photo
  const entryWing = new THREE.Mesh(new THREE.BoxGeometry(10, 3.6, 5.5), plainTuffMat);
  entryWing.position.set(baseX - 9, baseY + 1.8, baseZ - halfSpan - 4.8);
  addInkEdges(entryWing);
  group.add(entryWing);

  // Monumental Cedar of Lebanon ("Cedro del Libano") centered in the school cloister courtyard:
  // rises well above the 10.9m terracotta roof so its iconic broad layered evergreen canopy emerges cleanly from above!
  const cedarGroup = new THREE.Group();
  cedarGroup.name = 'school_courtyard_cedar';
  cedarGroup.position.set(baseX, baseY, baseZ);

  const cedarTrunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3e2a,
    roughness: 0.94,
  });
  const cedarDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1e4d36,
    roughness: 0.88,
  });
  const cedarMidMat = new THREE.MeshStandardMaterial({
    color: 0x2a6646,
    roughness: 0.84,
  });
  const cedarLightMat = new THREE.MeshStandardMaterial({
    color: 0x3b7d54,
    roughness: 0.82,
  });

  // Main sturdy furrowed trunk climbing from courtyard floor up through the roof line
  const trunkH = 13.6;
  const cedarTrunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 1.38, trunkH, 10),
    cedarTrunkMat
  );
  cedarTrunk.position.y = trunkH * 0.5;
  cedarTrunk.castShadow = !isSoftwareGl;
  cedarGroup.add(cedarTrunk);

  // Primary boughs fanning gently upward above the terracotta roof
  const boughSpecs: { y: number; ang: number; len: number; r: number }[] = [
    { y: 10.6, ang: 0.25, len: 4.3, r: 0.25 },
    { y: 10.9, ang: 1.85, len: 4.6, r: 0.25 },
    { y: 11.3, ang: 3.45, len: 4.4, r: 0.24 },
    { y: 11.6, ang: 5.05, len: 4.0, r: 0.23 },
    { y: 12.6, ang: 1.05, len: 3.2, r: 0.19 },
    { y: 12.9, ang: 4.15, len: 3.0, r: 0.19 },
  ];
  for (const b of boughSpecs) {
    const bMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(b.r * 0.48, b.r, b.len, 7),
      cedarTrunkMat
    );
    bMesh.position.set(
      Math.cos(b.ang) * b.len * 0.42,
      b.y + 0.55,
      Math.sin(b.ang) * b.len * 0.42
    );
    bMesh.rotation.z = Math.PI / 2 - 0.22;
    bMesh.rotation.y = -b.ang;
    cedarGroup.add(bMesh);
  }

  // Tapered tiered evergreen foliage plates emerging above the roof (wing roof top = 10.9m)
  const addCedarPad = (
    px: number,
    py: number,
    pz: number,
    rx: number,
    ry: number,
    rz: number,
    mat: THREE.Material
  ) => {
    const geo = new THREE.SphereGeometry(1, 14, 9);
    const pad = new THREE.Mesh(geo, mat);
    pad.position.set(px, py, pz);
    pad.scale.set(rx, ry, rz);
    pad.castShadow = !isSoftwareGl;
    cedarGroup.add(pad);
  };

  // Lower tier (narrower & more graceful above the courtyard)
  addCedarPad(0, 11.7, 0, 6.2, 1.05, 5.9, cedarDarkMat);
  addCedarPad(3.8, 11.9, 1.3, 3.4, 0.85, 3.1, cedarMidMat);
  addCedarPad(-3.6, 12.0, -1.2, 3.5, 0.88, 3.2, cedarDarkMat);
  addCedarPad(1.2, 12.2, -3.7, 3.2, 0.82, 3.0, cedarMidMat);
  addCedarPad(-1.4, 12.1, 3.8, 3.4, 0.84, 3.0, cedarDarkMat);

  // Mid tabular tier
  addCedarPad(0.3, 13.4, -0.2, 4.9, 1.0, 4.6, cedarMidMat);
  addCedarPad(-2.9, 13.6, 1.6, 2.9, 0.78, 2.7, cedarLightMat);
  addCedarPad(3.0, 13.5, -1.4, 2.8, 0.76, 2.6, cedarLightMat);

  // Upper tapered crown peaking proudly over the school silhouette (~15.0–17.2m)
  addCedarPad(-0.15, 14.9, 0.15, 3.4, 0.92, 3.2, cedarMidMat);
  addCedarPad(1.1, 15.2, 0.9, 2.2, 0.74, 2.1, cedarLightMat);
  addCedarPad(-1.1, 15.3, -0.8, 2.3, 0.72, 2.1, cedarLightMat);
  addCedarPad(0, 16.0, 0, 2.2, 0.85, 2.0, cedarLightMat);
  addCedarPad(0, 17.0, 0, 1.25, 0.95, 1.15, cedarLightMat);

  group.add(cedarGroup);

  const cedarCollider = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
  cedarCollider.addShape(new CANNON.Cylinder(1.25, 1.4, 6.0, 8));
  cedarCollider.position.set(baseX, baseY + 3.0, baseZ);
  colliders.push(cedarCollider);

  // 2 small courtyard bushes tucked beside the cedar base
  for (const [cx, cz] of [[-4.8, -4.4], [4.6, 4.2]] as [number, number][]) {
    const t = buildSoftTree(0.75);
    t.position.set(baseX + cx, baseY, baseZ + cz);
    group.add(t);
  }

  // White MVCCA Top-Floor Pavilion ("ultimo piano") on top of the West/Front wing
  const pavW = 14.5;
  const pavH = 3.2;
  const pavD = 6.2;
  const pavX = baseX - 8.2;
  const pavY = baseY + wingH + 1.3 + pavH / 2;
  const pavZ = baseZ - halfSpan + 0.2;

  const pavilion = new THREE.Mesh(
    new THREE.BoxGeometry(pavW, pavH, pavD),
    new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.72 })
  );
  pavilion.position.set(pavX, pavY, pavZ);
  addInkEdges(pavilion);
  group.add(pavilion);

  // Off-register Pink & Blue Risograph stripes on the MVCCA Pavilion
  const pinkBandMat = new THREE.MeshStandardMaterial({
    color: RISO_HEX.pink,
    emissive: RISO_HEX.pink,
    emissiveIntensity: 0.12,
    roughness: 0.45,
  });
  const pinkBand = new THREE.Mesh(new THREE.BoxGeometry(pavW + 0.3, 0.55, pavD + 0.3), pinkBandMat);
  pinkBand.position.set(pavX - 0.15, pavY + 0.6, pavZ + 0.15);
  group.add(pinkBand);

  const blueBandMat = new THREE.MeshStandardMaterial({
    color: RISO_HEX.blue,
    emissive: RISO_HEX.blue,
    emissiveIntensity: 0.12,
    roughness: 0.45,
  });
  const blueBand = new THREE.Mesh(new THREE.BoxGeometry(pavW + 0.3, 0.45, pavD + 0.3), blueBandMat);
  blueBand.position.set(pavX + 0.15, pavY - 0.5, pavZ - 0.15);
  group.add(blueBand);

  // Discrete MVCCA logo plaque on pure white backing mounted flush on the parking-facing (-X) school wall
  const logoBackingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
  });
  const logoSign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.0, 4.0), logoBackingMat);
  logoSign.position.set(baseX - wingLen / 2 - 0.14, baseY + 4.8, baseZ - 2);
  group.add(logoSign);

  const logoFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: fallbackLogoTex,
    transparent: true,
    alphaTest: 0.04,
    roughness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const logoPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.75), logoFaceMat);
  logoPlane.rotation.y = -Math.PI / 2;
  logoPlane.position.set(baseX - wingLen / 2 - 0.23, baseY + 4.8, baseZ - 2);
  group.add(logoPlane);

  let appliedLogoUrl = '';
  let requestedLogoUrl = '';
  let loadedExternalTex: THREE.Texture | null = null;
  const logoLoader = new THREE.TextureLoader();
  logoLoader.setCrossOrigin('anonymous');

  const setLogoUrl = (rawUrl?: string | null) => {
    const nextUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    if (nextUrl === requestedLogoUrl && (nextUrl === appliedLogoUrl || !nextUrl)) {
      return;
    }
    requestedLogoUrl = nextUrl;

    if (!nextUrl) {
      appliedLogoUrl = '';
      if (loadedExternalTex) {
        loadedExternalTex.dispose();
        loadedExternalTex = null;
      }
      logoFaceMat.map = fallbackLogoTex;
      logoFaceMat.needsUpdate = true;
      return;
    }

    logoLoader.load(
      nextUrl,
      (tex) => {
        if (requestedLogoUrl !== nextUrl) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        if (loadedExternalTex && loadedExternalTex !== tex) {
          loadedExternalTex.dispose();
        }
        loadedExternalTex = tex;
        appliedLogoUrl = nextUrl;
        logoFaceMat.map = tex;
        logoFaceMat.needsUpdate = true;
      },
      undefined,
      () => {
        if (requestedLogoUrl === nextUrl) {
          appliedLogoUrl = '';
          logoFaceMat.map = fallbackLogoTex;
          logoFaceMat.needsUpdate = true;
        }
      }
    );
  };

  if (initialLogoUrl) {
    setLogoUrl(initialLogoUrl);
  }

  // Adjacent Paved Parking Lot on the left (-30, 11.5, -46)
  const lotW = 24;
  const lotD = 28;
  const lotMesh = new THREE.Mesh(
    new THREE.BoxGeometry(lotW, 0.2, lotD),
    new THREE.MeshStandardMaterial({ color: 0x3b3f4b, roughness: 0.88 })
  );
  lotMesh.position.set(PARKING_POS.x, baseY + 0.05, PARKING_POS.z);
  lotMesh.receiveShadow = !isSoftwareGl;
  addInkEdges(lotMesh);
  group.add(lotMesh);

  // Solid overpass slab supporting the Parking Lot & School Courtyard above the E-W & N-S tunnels (top at y = 11.5m, bottom at 8.2m -> well above 7.4m tunnel ceiling!)
  const lotCollider = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
  lotCollider.addShape(new CANNON.Box(new CANNON.Vec3(lotW / 2, 1.6, lotD / 2)));
  lotCollider.position.set(PARKING_POS.x, baseY - 1.55, PARKING_POS.z);
  colliders.push(lotCollider);

  const courtyardCollider = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
  courtyardCollider.addShape(new CANNON.Box(new CANNON.Vec3(12, 1.6, 12)));
  courtyardCollider.position.set(baseX, baseY - 1.55, baseZ);
  colliders.push(courtyardCollider);

  // Crisp parking bay markings
  const stripeMat = new THREE.MeshBasicMaterial({ color: RISO_HEX.paper });
  for (let i = -2; i <= 2; i++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.04, 0.22), stripeMat);
    line.position.set(PARKING_POS.x - 7.5, baseY + 0.17, PARKING_POS.z + i * 4.2);
    group.add(line);
  }

  // RISO-Only Color Density Scale Bars (100% -> 20%) on school roof & parking perimeter!
  const risoSpecimenGroup = new THREE.Group();
  const densityMat = new THREE.MeshStandardMaterial({
    map: densityBarTex,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // School roof density chart banner facing North
  const roofDensity = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.2, 0.22), densityMat);
  roofDensity.position.set(baseX + 4.5, baseY + wingH + 2.4, baseZ - halfSpan - 0.15);
  addInkEdges(roofDensity);
  risoSpecimenGroup.add(roofDensity);

  // Parking lot floor color density strip along South & West edge
  const lotDensityStrip = new THREE.Mesh(new THREE.PlaneGeometry(18, 4.2), densityMat);
  lotDensityStrip.rotation.x = -Math.PI / 2;
  lotDensityStrip.position.set(PARKING_POS.x, baseY + 0.18, PARKING_POS.z + lotD / 2 - 2.4);
  risoSpecimenGroup.add(lotDensityStrip);

  group.add(risoSpecimenGroup);

  // Meteorological Station (Anemometer + Pink/White Striped Windsock) in the NW corner of the School Parking Lot
  const wx = PARKING_POS.x - 10.5;
  const wy = baseY + 0.12;
  const wz = PARKING_POS.z - 12.2;
  const meteoGroup = new THREE.Group();
  meteoGroup.position.set(wx, wy, wz);

  const mastMetalMat = new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.35, metalness: 0.45 });
  const mastDarkMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.4, metalness: 0.5 });

  const footing = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.32, 12), mastDarkMat);
  footing.position.y = 0.16;
  addInkEdges(footing);
  meteoGroup.add(footing);

  const mastH = 6.2;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, mastH, 10), mastMetalMat);
  mast.position.y = mastH / 2 + 0.16;
  mast.castShadow = !isSoftwareGl;
  addInkEdges(mast);
  meteoGroup.add(mast);

  // Cross-arm + 3-Cup Anemometer
  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.08), mastDarkMat);
  crossArm.position.set(0.55, 5.1, 0);
  meteoGroup.add(crossArm);

  const anemometerSpinner = new THREE.Group();
  anemometerSpinner.position.set(1.08, 5.26, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.24, 10), mastDarkMat);
  anemometerSpinner.add(hub);

  const cupColors = [RISO_HEX.pink, RISO_HEX.blue, RISO_HEX.yellow];
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const armWrap = new THREE.Group();
    armWrap.rotation.y = angle;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.04), mastMetalMat);
    arm.position.set(0.26, 0.05, 0);
    armWrap.add(arm);

    const cup = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8, 0, Math.PI),
      new THREE.MeshStandardMaterial({ color: cupColors[i], roughness: 0.35, side: THREE.DoubleSide })
    );
    cup.position.set(0.54, 0.05, 0);
    cup.rotation.y = Math.PI / 2;
    armWrap.add(cup);
    anemometerSpinner.add(armWrap);
  }
  meteoGroup.add(anemometerSpinner);

  // Swivel Ring + White/Pink Striped Windsock extending along local +Z
  const windsockPivot = new THREE.Group();
  windsockPivot.position.set(0, mastH + 0.22, 0);

  const swivelArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.55), mastDarkMat);
  swivelArm.position.set(0, 0, 0.24);
  windsockPivot.add(swivelArm);

  const mouthRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 8, 16), mastDarkMat);
  mouthRing.position.set(0, 0, 0.52);
  windsockPivot.add(mouthRing);

  const sockWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f0, roughness: 0.65, side: THREE.DoubleSide });
  const sockPinkMat = new THREE.MeshStandardMaterial({ color: RISO_HEX.pink, roughness: 0.55, side: THREE.DoubleSide });
  const windsockSegments: THREE.Mesh[] = [];
  const segLen = 0.44;
  for (let s = 0; s < 5; s++) {
    const rFront = 0.38 - s * 0.046;
    const rBack = 0.38 - (s + 1) * 0.046;
    const segGeo = new THREE.CylinderGeometry(rFront, rBack, segLen, 14, 1, true);
    segGeo.rotateX(Math.PI / 2);
    segGeo.translate(0, 0, segLen * 0.5);
    const segMesh = new THREE.Mesh(segGeo, s % 2 === 0 ? sockPinkMat : sockWhiteMat);
    segMesh.position.set(0, 0, 0.52 + s * (segLen - 0.02));
    addInkEdges(segMesh);
    windsockPivot.add(segMesh);
    windsockSegments.push(segMesh);
  }
  meteoGroup.add(windsockPivot);
  group.add(meteoGroup);

  const meteoCollider = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
  meteoCollider.addShape(new CANNON.Cylinder(0.55, 0.55, 4.0, 8));
  meteoCollider.position.set(wx, wy + 2.0, wz);
  colliders.push(meteoCollider);

  const applyTheme = (theme: ThemeStyle) => {
    const isRiso = theme === 'riso';
    risoSpecimenGroup.visible = isRiso;
    pinkBandMat.emissiveIntensity = isRiso ? 0.15 : 0.0;
    blueBandMat.emissiveIntensity = isRiso ? 0.15 : 0.0;
    roofMat.color.setHex(isRiso ? RISO_HEX.terracotta : 0xc65a44);
  };

  return {
    group,
    colliders,
    neonBannerMesh: pinkBand,
    weatherStation: { windsockPivot, windsockSegments, anemometerSpinner },
    applyTheme,
    setLogoUrl,
  };
}
