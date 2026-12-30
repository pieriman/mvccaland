import * as THREE from 'three';
import { ThemeStyle } from '../types/config';
import { TUNNEL_CEILING_Y, TUNNEL_FLOOR_Y } from './terrainMath';
import { RISO_HEX, addInkEdges } from './materials';

export interface BackdoorPortalMarkers {
  group: THREE.Group;
  setZones: (_hasPiazza: boolean, hasGrotta: boolean) => void;
  applyTheme: (theme: ThemeStyle) => void;
  update: (elapsed: number) => void;
}

function createPortalBadgeTexture(zoneLabel: string, theme: ThemeStyle): THREE.CanvasTexture {
  const isRiso = theme === 'riso';
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 192);

  if (isRiso) {
    ctx.fillStyle = '#181818';
    ctx.fillRect(22, 22, 474, 152);
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(14, 14, 474, 152);
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#181818';
    ctx.strokeRect(14, 14, 474, 152);
    ctx.fillStyle = '#0078BF';
    ctx.fillRect(18, 18, 466, 36);
  } else {
    const r = 24;
    ctx.fillStyle = 'rgba(24,24,24,0.28)';
    ctx.beginPath();
    ctx.roundRect(22, 24, 480, 160, r);
    ctx.fill();
    ctx.fillStyle = '#FBF8F1';
    ctx.beginPath();
    ctx.roundRect(16, 16, 480, 160, r);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#FFB511';
    ctx.stroke();
    ctx.fillStyle = '#FFB511';
    ctx.beginPath();
    ctx.roundRect(20, 20, 472, 42, [r - 4, r - 4, 0, 0]);
    ctx.fill();
  }

  ctx.font = '800 22px "PP Mori", Manrope, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isRiso ? '#FAF7F0' : '#181818';
  ctx.fillText(zoneLabel, 256, 38);

  ctx.font = '800 44px "PP Mori", Manrope, system-ui, sans-serif';
  ctx.fillStyle = isRiso ? '#181818' : '#1E242E';
  ctx.fillText('🚪 PORTA SUL RETRO', 256, 98);

  ctx.font = '700 20px "PP Mori", Manrope, system-ui, sans-serif';
  ctx.fillStyle = isRiso ? '#0078BF' : '#2C6B9E';
  ctx.fillText('APP NASCOSTE · GROTTA', 256, 142);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Purely visual marker for the Grotta/Tunnel Backdoor zone ONLY.
 * The Piazza dei Giochi marker has been removed (replaced by the East Garage lot).
 */
export function buildBackdoorPortalMarkers(initialTheme: ThemeStyle): BackdoorPortalMarkers {
  const group = new THREE.Group();
  group.name = 'backdoor_grotta_marker';

  const grottaRoot = new THREE.Group();
  grottaRoot.position.set(0, TUNNEL_CEILING_Y + 0.35, -10.5);
  grottaRoot.visible = false;

  const badgeGroup = new THREE.Group();
  const baseBadgeY = 2.6;
  badgeGroup.position.y = baseBadgeY;

  const badgeMat = new THREE.MeshBasicMaterial({
    map: createPortalBadgeTexture('GROTTA · TUNNEL · BACKDOOR', initialTheme),
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const badgePlane = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.18), badgeMat);
  badgePlane.raycast = () => {};
  badgeGroup.add(badgePlane);

  const accentHex = initialTheme === 'riso' ? RISO_HEX.blue : 0xffb511;
  const diamondMat = new THREE.MeshStandardMaterial({
    color: initialTheme === 'riso' ? RISO_HEX.yellow : 0xffb511,
    emissive: accentHex,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.15,
  });
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), diamondMat);
  diamond.position.y = 1.65;
  diamond.raycast = () => {};
  addInkEdges(diamond, 22);
  badgeGroup.add(diamond);
  grottaRoot.add(badgeGroup);
  group.add(grottaRoot);

  const grottaFloorRingMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const grottaFloorRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.15, 32), grottaFloorRingMat);
  grottaFloorRing.rotation.x = -Math.PI / 2;
  grottaFloorRing.position.set(0, TUNNEL_FLOOR_Y + 0.14, -18);
  grottaFloorRing.raycast = () => {};
  grottaFloorRing.visible = false;
  group.add(grottaFloorRing);

  return {
    group,
    setZones(_hasPiazza: boolean, hasGrotta: boolean) {
      grottaRoot.visible = hasGrotta;
      grottaFloorRing.visible = hasGrotta;
    },
    applyTheme(theme: ThemeStyle) {
      const isRiso = theme === 'riso';
      const nextColor = isRiso ? RISO_HEX.blue : 0xffb511;
      grottaFloorRingMat.color.setHex(nextColor);
      diamondMat.color.setHex(isRiso ? RISO_HEX.yellow : 0xffb511);
      diamondMat.emissive.setHex(nextColor);
      const oldTex = badgeMat.map;
      badgeMat.map = createPortalBadgeTexture('GROTTA · TUNNEL · BACKDOOR', theme);
      badgeMat.needsUpdate = true;
      oldTex?.dispose();
    },
    update(elapsed: number) {
      if (!grottaRoot.visible) return;
      badgeGroup.position.y = baseBadgeY + Math.sin(elapsed * 2.1 + 1.4) * 0.2;
      badgeGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.35;
      diamond.rotation.y = elapsed * 1.8;
      const pulse = 1 + Math.sin(elapsed * 3.0 + 1.0) * 0.06;
      grottaFloorRing.scale.set(pulse, pulse, 1);
    },
  };
}
