import * as THREE from 'three';
import { GrimoireCoverConfig } from '../types/game';
import { DEFAULT_GRIMOIRE_COVER } from './spellBlueprintValidator';

export interface GrimoireBook3D {
  root: THREE.Group;
  spineGroup: THREE.Group;
  frontCoverPivot: THREE.Group;
  backCoverPivot: THREE.Group;
  turnPagePivot: THREE.Group;
  emblemGroup: THREE.Group;
  haloRing: THREE.Mesh;
  outerRuneRing: THREE.Mesh;
  particles: THREE.Points;
  coverMat: THREE.MeshPhysicalMaterial;
  trimMat: THREE.MeshPhysicalMaterial;
  runeMat: THREE.MeshStandardMaterial;
  pageCanvas: HTMLCanvasElement;
  pageCtx: CanvasRenderingContext2D;
  pageTexture: THREE.CanvasTexture;
  openProgress: number; // 0 = closed, 1 = open
  targetOpen: number;
  pageTurnProgress: number; // 0..1
  turningPage: boolean;
  reactionBurst: number;
  powerScale: number;
  coverConfig: GrimoireCoverConfig;
  currentPageTitle: string;
  currentPageSubtitle: string;
  dispose: () => void;
}

function createPageTexture(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, tex };
}

function redrawPageCanvas(
  ctx: CanvasRenderingContext2D,
  tex: THREE.CanvasTexture,
  runeColor: string,
  title: string,
  subtitle: string,
  elapsed: number,
) {
  const w = 512;
  const h = 512;
  // Aged parchment gradient
  const grad = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 340);
  grad.addColorStop(0, '#f5e6c8');
  grad.addColorStop(0.75, '#e2c99b');
  grad.addColorStop(1, '#b89460');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Ornamental gold border
  ctx.strokeStyle = '#926c2f';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.strokeStyle = runeColor;
  ctx.globalAlpha = 0.55 + Math.sin(elapsed * 3) * 0.25;
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, w - 60, h - 60);

  // Animated glowing magic circle in center
  ctx.save();
  ctx.translate(w / 2, h * 0.54);
  ctx.rotate(elapsed * 0.45);
  ctx.strokeStyle = runeColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 82, 0, Math.PI * 2);
  ctx.stroke();

  // Hexagram / sacred star
  for (let s = 0; s < 2; s++) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i * Math.PI * 2) / 3 + s * Math.PI;
      const rx = Math.cos(a) * 80;
      const ry = Math.sin(a) * 80;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Runic script lines
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#3b2416';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title.slice(0, 28), w / 2, 76);

  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillStyle = '#5c3a21';
  ctx.fillText(subtitle.slice(0, 44), w / 2, 108);

  // Arcane glyphs along bottom
  ctx.fillStyle = runeColor;
  ctx.font = 'bold 20px monospace';
  const glyphs = 'ᚠ ᚢ ᚦ ᚨ ᚱ ᚲ ᚷ ᚹ ᚺ ᚾ ᛁ ᛃ ᛇ ᛈ ᛉ ᛊ';
  ctx.fillText(glyphs, w / 2, h - 52);
  ctx.globalAlpha = 1;

  tex.needsUpdate = true;
}

export function createGrimoireBook3D(
  initialCover: GrimoireCoverConfig = DEFAULT_GRIMOIRE_COVER,
  powerLevel = 50,
): GrimoireBook3D {
  const root = new THREE.Group();
  const spineGroup = new THREE.Group();
  root.add(spineGroup);

  const coverMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialCover.primaryColor),
    roughness: 0.42,
    metalness: 0.18,
    clearcoat: 0.35,
  });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialCover.trimColor),
    metalness: 0.9,
    roughness: 0.2,
    clearcoat: 0.7,
  });
  const runeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialCover.runeColor),
    emissive: new THREE.Color(initialCover.runeColor),
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.2,
  });

  const { canvas: pageCanvas, ctx: pageCtx, tex: pageTexture } = createPageTexture();
  redrawPageCanvas(
    pageCtx,
    pageTexture,
    initialCover.runeColor,
    initialCover.title,
    'Escribe cualquier poder para materializarlo',
    0,
  );

  const pageMat = new THREE.MeshStandardMaterial({
    map: pageTexture,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const paperEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xe6d5b8,
    roughness: 0.85,
  });

  // Central Leather Spine
  const spineMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.56, 12, 1, false, -Math.PI / 2, Math.PI), coverMat);
  spineMesh.rotation.z = Math.PI / 2;
  spineMesh.rotation.y = Math.PI / 2;
  spineGroup.add(spineMesh);

  for (let r = -2; r <= 2; r++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.018, 6, 14, Math.PI), trimMat);
    rib.position.y = r * 0.28;
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = -Math.PI / 2;
    spineGroup.add(rib);
  }

  // Left & Right articulated Cover Pivots
  const frontCoverPivot = new THREE.Group();
  frontCoverPivot.position.set(0, 0, 0);
  const backCoverPivot = new THREE.Group();
  backCoverPivot.position.set(0, 0, 0);
  spineGroup.add(frontCoverPivot, backCoverPivot);

  const buildCoverWing = (isFront: boolean): THREE.Group => {
    const wing = new THREE.Group();
    const dir = isFront ? 1 : -1;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.54, 0.06), coverMat);
    board.position.set(dir * 0.56, 0, 0);
    wing.add(board);

    // Metallic gold corner brackets
    const cornerPos: Array<[number, number]> = [
      [dir * 1.07, 0.72],
      [dir * 1.07, -0.72],
      [dir * 0.08, 0.72],
      [dir * 0.08, -0.72],
    ];
    cornerPos.forEach(([cx, cy]) => {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.075), trimMat);
      bracket.position.set(cx, cy, 0);
      wing.add(bracket);
    });

    // Inner Page Block
    const pagesBlock = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.44, 0.09), paperEdgeMat);
    pagesBlock.position.set(dir * 0.54, 0, isFront ? -0.065 : 0.065);
    wing.add(pagesBlock);

    // Inscribed top parchment plane
    const topPage = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 1.4), pageMat);
    topPage.position.set(dir * 0.54, 0, isFront ? -0.112 : 0.112);
    if (isFront) topPage.rotation.y = Math.PI;
    wing.add(topPage);

    return wing;
  };

  frontCoverPivot.add(buildCoverWing(true));
  backCoverPivot.add(buildCoverWing(false));

  // Front Cover Glowing Emblem
  const emblemGroup = new THREE.Group();
  emblemGroup.position.set(0.56, 0, 0.045);
  const emblemRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 8, 28), trimMat);
  const emblemCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), runeMat);
  emblemGroup.add(emblemRing, emblemCore);
  frontCoverPivot.add(emblemGroup);

  // Turning Animated Page Pivot (curved plane)
  const turnPagePivot = new THREE.Group();
  const turnGeo = new THREE.PlaneGeometry(0.98, 1.4, 8, 2);
  turnGeo.translate(0.49, 0, 0);
  const turnMesh = new THREE.Mesh(turnGeo, pageMat);
  turnPagePivot.add(turnMesh);
  turnPagePivot.visible = false;
  spineGroup.add(turnPagePivot);

  // Levitation Halo & Rotating Arcane Rune Ring
  const haloRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.38, 0.022, 8, 48),
    runeMat,
  );
  haloRing.rotation.x = Math.PI / 2;
  haloRing.position.y = -0.88;
  root.add(haloRing);

  const outerRuneRing = new THREE.Mesh(
    new THREE.RingGeometry(1.52, 1.72, 36),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(initialCover.runeColor),
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  outerRuneRing.rotation.x = Math.PI / 2;
  outerRuneRing.position.y = -0.88;
  root.add(outerRuneRing);

  // Orbiting Magical Particles
  const pCount = 48;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const a = (i / pCount) * Math.PI * 2;
    const rad = 0.9 + (i % 4) * 0.28;
    pPos[i * 3] = Math.cos(a) * rad;
    pPos[i * 3 + 1] = ((i % 7) - 3) * 0.28;
    pPos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    size: 0.085,
    color: new THREE.Color(initialCover.runeColor),
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  root.add(particles);

  const book: GrimoireBook3D = {
    root,
    spineGroup,
    frontCoverPivot,
    backCoverPivot,
    turnPagePivot,
    emblemGroup,
    haloRing,
    outerRuneRing,
    particles,
    coverMat,
    trimMat,
    runeMat,
    pageCanvas,
    pageCtx,
    pageTexture,
    openProgress: 1,
    targetOpen: 1,
    pageTurnProgress: 0,
    turningPage: false,
    reactionBurst: 0,
    powerScale: THREE.MathUtils.clamp(powerLevel / 100, 0.25, 1.5),
    coverConfig: { ...initialCover },
    currentPageTitle: initialCover.title,
    currentPageSubtitle: 'Grimorio de Creación Absoluta',
    dispose: () => {
      pageTexture.dispose();
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) {
          const obj = o as THREE.Mesh;
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    },
  };

  return book;
}

export function applyGrimoireCover(
  book: GrimoireBook3D,
  cover: GrimoireCoverConfig,
  powerLevel = 60,
) {
  book.coverConfig = { ...cover };
  book.coverMat.color.set(cover.primaryColor);
  book.trimMat.color.set(cover.trimColor);
  book.runeMat.color.set(cover.runeColor);
  book.runeMat.emissive.set(cover.runeColor);
  (book.outerRuneRing.material as THREE.MeshBasicMaterial).color.set(cover.runeColor);
  (book.particles.material as THREE.PointsMaterial).color.set(cover.runeColor);
  book.powerScale = THREE.MathUtils.clamp(powerLevel / 100, 0.35, 1.6);
  book.runeMat.emissiveIntensity = 1.2 + book.powerScale * 1.4;
  redrawPageCanvas(
    book.pageCtx,
    book.pageTexture,
    cover.runeColor,
    book.currentPageTitle || cover.title,
    book.currentPageSubtitle,
    0,
  );
}

export function triggerGrimoirePageTurn(
  book: GrimoireBook3D,
  newTitle?: string,
  newSubtitle?: string,
) {
  book.turningPage = true;
  book.pageTurnProgress = 0;
  book.turnPagePivot.visible = true;
  if (newTitle) book.currentPageTitle = newTitle;
  if (newSubtitle) book.currentPageSubtitle = newSubtitle;
}

export function triggerGrimoireReaction(book: GrimoireBook3D, colorHex?: string) {
  book.reactionBurst = 1.0;
  if (colorHex) {
    book.runeMat.emissive.set(colorHex);
    (book.particles.material as THREE.PointsMaterial).color.set(colorHex);
  }
}

export function updateGrimoireBook3D(book: GrimoireBook3D, dt: number, elapsed: number) {
  // Smooth cover open/close articulation
  book.openProgress = THREE.MathUtils.damp(book.openProgress, book.targetOpen, 7, dt);
  const openAngle = book.openProgress * 1.18;
  book.frontCoverPivot.rotation.y = -openAngle;
  book.backCoverPivot.rotation.y = openAngle;

  // Spine float & gentle tilt toward viewer
  book.spineGroup.position.y = Math.sin(elapsed * 2.2) * 0.085;
  book.spineGroup.rotation.x = -0.38 + Math.sin(elapsed * 1.3) * 0.04;

  // Turning page curl animation
  if (book.turningPage) {
    book.pageTurnProgress += dt * 2.1;
    const t = Math.min(1, book.pageTurnProgress);
    book.turnPagePivot.rotation.y = THREE.MathUtils.lerp(openAngle * 0.85, Math.PI - openAngle * 0.85, t);
    const turnMesh = book.turnPagePivot.children[0] as THREE.Mesh;
    const pos = turnMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      pos.setZ(i, Math.sin(t * Math.PI) * Math.sin(px * Math.PI) * 0.16);
    }
    pos.needsUpdate = true;
    if (t >= 1) {
      book.turningPage = false;
      book.turnPagePivot.visible = false;
    }
  }

  // Emblem & halo spin scaled by arcane power & reaction burst
  book.reactionBurst = Math.max(0, book.reactionBurst - dt * 1.6);
  const spinBoost = 1 + book.reactionBurst * 4.5 + book.powerScale * 0.6;
  book.emblemGroup.rotation.z += dt * 0.9 * spinBoost;
  book.haloRing.rotation.z -= dt * 0.8 * spinBoost;
  book.outerRuneRing.rotation.z += dt * 1.1 * spinBoost;
  book.outerRuneRing.scale.setScalar(1 + book.reactionBurst * 0.35 + Math.sin(elapsed * 3) * 0.04);
  book.particles.rotation.y += dt * 0.7 * spinBoost;
  book.runeMat.emissiveIntensity = 1.2 + book.powerScale * 1.2 + book.reactionBurst * 2.8;

  // Periodic subtle rune pulse redraw (~4fps for crisp animated script without overhead)
  if (Math.floor((elapsed - dt) * 4) !== Math.floor(elapsed * 4)) {
    redrawPageCanvas(
      book.pageCtx,
      book.pageTexture,
      book.coverConfig.runeColor,
      book.currentPageTitle,
      book.currentPageSubtitle,
      elapsed,
    );
  }
}
