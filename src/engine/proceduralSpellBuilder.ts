import * as THREE from 'three';
import {
  AbsoluteMaterialFinish,
  AbsoluteSpellBlueprint,
  AbsoluteVisualForm,
  RuneStroke,
} from '../types/game';

/**
 * Renders player-drawn 2D strokes + sacred geometry circle onto a high-res CanvasTexture
 * mapped onto 3D magic circles, portals, shields, and spell cores.
 */
export function buildRuneCanvasTexture(
  strokes: RuneStroke[],
  primaryColor: string,
  secondaryColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Glowing outer sacred ring
  ctx.save();
  ctx.translate(256, 256);
  ctx.strokeStyle = primaryColor;
  ctx.shadowColor = primaryColor;
  ctx.shadowBlur = 16;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = secondaryColor;
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, 198, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Tick marks around perimeter
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 204, Math.sin(a) * 204);
    ctx.lineTo(Math.cos(a) * 220, Math.sin(a) * 220);
    ctx.stroke();
  }
  ctx.restore();

  if (strokes.length > 0) {
    for (const st of strokes) {
      if (st.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = st.color || primaryColor;
      ctx.shadowColor = st.color || primaryColor;
      ctx.shadowBlur = 14;
      ctx.lineWidth = Math.max(3, st.width * 2.2);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      st.points.forEach((pt, idx) => {
        const px = pt.x * 512;
        const py = pt.y * 512;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Default geometric rune seal if player left canvas blank
    ctx.save();
    ctx.translate(256, 256);
    ctx.strokeStyle = primaryColor;
    ctx.shadowColor = primaryColor;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 5;
    for (let s = 0; s < 2; s++) {
      ctx.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = (i * Math.PI * 2) / 3 + s * Math.PI;
        const x = Math.cos(a) * 165;
        const y = Math.sin(a) * 165;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeMaterialForFinish(
  finish: AbsoluteMaterialFinish,
  colorHex: string,
  emissiveHex: string,
  intensity: number,
): THREE.Material {
  const col = new THREE.Color(colorHex);
  const em = new THREE.Color(emissiveHex);

  if (finish === 'metal') {
    return new THREE.MeshPhysicalMaterial({
      color: col,
      emissive: em,
      emissiveIntensity: 0.45 * intensity,
      metalness: 0.92,
      roughness: 0.16,
      clearcoat: 0.8,
    });
  }
  if (finish === 'crystal') {
    return new THREE.MeshPhysicalMaterial({
      color: col,
      emissive: em,
      emissiveIntensity: 0.7 * intensity,
      metalness: 0.1,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
    });
  }
  if (finish === 'shadow') {
    return new THREE.MeshStandardMaterial({
      color: 0x090414,
      emissive: em,
      emissiveIntensity: 0.95 * intensity,
      roughness: 0.35,
      metalness: 0.25,
    });
  }
  if (finish === 'cosmic') {
    return new THREE.MeshStandardMaterial({
      color: col,
      emissive: em,
      emissiveIntensity: 1.25 * intensity,
      roughness: 0.2,
      metalness: 0.45,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: 1.35 * intensity,
    roughness: 0.22,
    metalness: 0.15,
  });
}

export interface ProceduralSpell3DHandle {
  group: THREE.Group;
  orbiters: THREE.Object3D[];
  wings?: { left: THREE.Object3D; right: THREE.Object3D };
  particles?: THREE.Points;
  runePlane?: THREE.Mesh;
  runeTexture: THREE.CanvasTexture;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

function buildSingleVisualSubform(
  form: AbsoluteVisualForm,
  bp: AbsoluteSpellBlueprint,
  runeTexture: THREE.CanvasTexture,
  orbiters: THREE.Object3D[],
): THREE.Group {
  const g = new THREE.Group();
  const mainMat = makeMaterialForFinish(bp.materialFinish, bp.primaryColor, bp.secondaryColor, bp.intensity);
  const secMat = makeMaterialForFinish('energy', bp.secondaryColor, bp.accentColor, bp.intensity);
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(bp.accentColor),
    emissive: new THREE.Color(bp.accentColor),
    emissiveIntensity: 0.75,
    metalness: 0.88,
    roughness: 0.18,
  });

  if (form === 'black_hole') {
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0x020206 }),
    );
    const horizon = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 24, 24),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(bp.secondaryColor),
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
      }),
    );
    const accretion = new THREE.Mesh(
      new THREE.RingGeometry(1.25, 2.55, 48),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(bp.accentColor),
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    accretion.rotation.x = Math.PI / 2.3;
    orbiters.push(accretion);
    g.add(core, horizon, accretion);
  } else if (form === 'galaxy') {
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 18), goldMat);
    const pts = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      const arm = i % 3;
      const dist = 0.4 + (i / 260) * 2.5;
      const ang = dist * 2.1 + (arm * Math.PI * 2) / 3;
      pts[i * 3] = Math.cos(ang) * dist;
      pts[i * 3 + 1] = (Math.random() - 0.5) * 0.35;
      pts[i * 3 + 2] = Math.sin(ang) * dist;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const starField = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.14,
        color: new THREE.Color(bp.secondaryColor),
        transparent: true,
        blending: THREE.AdditiveBlending,
      }),
    );
    orbiters.push(starField);
    g.add(core, starField);
  } else if (form === 'cosmic_sword') {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.55, 10), goldMat);
    grip.position.y = -0.85;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.16), goldMat);
    guard.position.y = -0.55;
    const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 5), secMat);
    wingL.position.set(-0.36, -0.45, 0);
    wingL.rotation.z = 0.65;
    const wingR = wingL.clone();
    wingR.position.x = 0.36;
    wingR.rotation.z = -0.65;
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.11, 0);
    bladeShape.lineTo(0.11, 0);
    bladeShape.lineTo(0.08, 1.85);
    bladeShape.lineTo(0, 2.35);
    bladeShape.lineTo(-0.08, 1.85);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    const blade = new THREE.Mesh(bladeGeo, mainMat);
    blade.position.set(0, -0.5, -0.02);
    const coreLine = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.8, 0.09), secMat);
    coreLine.position.y = 0.45;
    g.add(grip, guard, wingL, wingR, blade, coreLine);
  } else if (form === 'spatial_rift') {
    const tearShape = new THREE.Shape();
    tearShape.moveTo(0, -1.6);
    tearShape.quadraticCurveTo(0.45, -0.5, 0.18, 0.2);
    tearShape.quadraticCurveTo(0.5, 0.9, 0, 1.7);
    tearShape.quadraticCurveTo(-0.4, 0.8, -0.15, 0.1);
    tearShape.quadraticCurveTo(-0.45, -0.6, 0, -1.6);
    const tear = new THREE.Mesh(
      new THREE.ShapeGeometry(tearShape),
      new THREE.MeshBasicMaterial({ color: 0x05020d, side: THREE.DoubleSide }),
    );
    const rim = new THREE.Mesh(
      new THREE.ShapeGeometry(tearShape),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(bp.secondaryColor),
        wireframe: true,
        transparent: true,
        opacity: 0.85,
      }),
    );
    rim.scale.set(1.22, 1.06, 1);
    g.add(tear, rim);
  } else if (form === 'dragon_entity') {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 6, 12), mainMat);
    body.rotation.x = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.65, 6), mainMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0.22, 0.82);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.38, 5), goldMat);
    hornL.position.set(-0.12, 0.45, 0.65);
    hornL.rotation.x = -0.55;
    const hornR = hornL.clone();
    hornR.position.x = 0.12;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.25, 6), secMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.set(0, 0.05, -1.1);
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(1.45, 0.55);
    wingShape.lineTo(1.25, -0.35);
    wingShape.lineTo(0.55, -0.18);
    wingShape.lineTo(0, -0.4);
    wingShape.closePath();
    const wGeo = new THREE.ShapeGeometry(wingShape);
    const wMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(bp.secondaryColor),
      emissive: new THREE.Color(bp.secondaryColor),
      emissiveIntensity: 1.1,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    const wingL = new THREE.Mesh(wGeo, wMat);
    wingL.rotation.x = Math.PI / 2;
    wingL.position.set(0.22, 0.2, 0.1);
    const wingR = new THREE.Mesh(wGeo, wMat);
    wingR.rotation.x = Math.PI / 2;
    wingR.scale.x = -1;
    wingR.position.set(-0.22, 0.2, 0.1);
    orbiters.push(wingL, wingR);
    g.add(body, head, hornL, hornR, tail, wingL, wingR);
  } else if (form === 'wings') {
    const buildWingSide = (side: number) => {
      const wg = new THREE.Group();
      for (let f = 0; f < 5; f++) {
        const len = 1.55 - f * 0.18;
        const feather = new THREE.Mesh(
          new THREE.ConeGeometry(0.11, len, 5),
          f % 2 === 0 ? mainMat : secMat,
        );
        feather.rotation.z = side * (-1.15 - f * 0.2);
        feather.position.set(side * (0.45 + f * 0.14), 0.35 - f * 0.22, -0.08);
        wg.add(feather);
      }
      return wg;
    };
    const wL = buildWingSide(-1);
    const wR = buildWingSide(1);
    orbiters.push(wL, wR);
    g.add(wL, wR);
  } else if (form === 'player_clone') {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.85, 10), mainMat);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), secMat);
    head.position.y = 0.65;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 8, 24), goldMat);
    halo.rotation.x = Math.PI / 2;
    orbiters.push(halo);
    g.add(torso, head, halo);
  } else if (form === 'time_sphere') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 24, 24),
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(bp.primaryColor),
        emissive: new THREE.Color(bp.secondaryColor),
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.32,
        roughness: 0.05,
        clearcoat: 1,
      }),
    );
    const hand1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.04), goldMat);
    hand1.position.y = 0.35;
    const hand2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.04), goldMat);
    hand2.rotation.z = 1.1;
    const clockRing = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.045, 8, 36), goldMat);
    orbiters.push(hand1, hand2, clockRing);
    g.add(dome, hand1, hand2, clockRing);
  } else if (form === 'star_rain') {
    for (let i = 0; i < 6; i++) {
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22 + (i % 2) * 0.08, 0),
        i % 2 === 0 ? goldMat : secMat,
      );
      const a = (i / 6) * Math.PI * 2;
      star.position.set(Math.cos(a) * 0.9, (i % 3) * 0.45 - 0.3, Math.sin(a) * 0.9);
      orbiters.push(star);
      g.add(star);
    }
  } else if (form === 'volcano') {
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 1.85, 1.9, 12),
      new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.92 }),
    );
    const crater = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.35, 0.35, 12),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(bp.primaryColor),
        emissive: new THREE.Color(bp.primaryColor),
        emissiveIntensity: 2.2,
      }),
    );
    crater.position.y = 0.9;
    const magmaOrb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), secMat);
    magmaOrb.position.y = 1.45;
    orbiters.push(magmaOrb);
    g.add(cone, crater, magmaOrb);
  } else if (form === 'elemental_storm') {
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.55 + i * 0.25, 0.055, 8, 24),
        i % 2 === 0 ? mainMat : secMat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.6 + i * 0.35;
      orbiters.push(ring);
      g.add(ring);
    }
  } else if (form === 'portal') {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.14, 10, 32), goldMat);
    const vortex = new THREE.Mesh(
      new THREE.CircleGeometry(1.26, 28),
      new THREE.MeshBasicMaterial({
        map: runeTexture,
        color: new THREE.Color(bp.primaryColor),
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    orbiters.push(vortex);
    g.add(arch, vortex);
  } else if (form === 'castle_tower') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.15, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 }),
    );
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.12, 1.2, 8), mainMat);
    roof.position.y = 1.7;
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), goldMat);
    beacon.position.y = 2.55;
    orbiters.push(beacon);
    g.add(base, roof, beacon);
  } else if (form === 'floating_island') {
    const rock = new THREE.Mesh(
      new THREE.ConeGeometry(1.45, 1.85, 7),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 }),
    );
    rock.rotation.x = Math.PI;
    rock.position.y = -0.65;
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.45, 0.35, 12),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 }),
    );
    crown.position.y = 0.3;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), mainMat);
    crystal.position.y = 1.0;
    orbiters.push(crystal);
    g.add(rock, crown, crystal);
  } else if (form === 'shield_dome') {
    const dome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.25, 1),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(bp.primaryColor),
        wireframe: true,
        transparent: true,
        opacity: 0.75,
      }),
    );
    const inner = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 18), mainMat);
    if (inner.material instanceof THREE.MeshStandardMaterial) {
      inner.material.transparent = true;
      inner.material.opacity = 0.28;
    }
    orbiters.push(dome);
    g.add(dome, inner);
  } else if (form === 'magic_circle') {
    const disk = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 3.1),
      new THREE.MeshBasicMaterial({
        map: runeTexture,
        color: new THREE.Color(bp.primaryColor),
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    disk.rotation.x = -Math.PI / 2;
    orbiters.push(disk);
    g.add(disk);
  } else if (form === 'beam') {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 3.2, 16, 1, true), mainMat);
    beam.rotation.z = Math.PI / 2;
    const coil = new THREE.Mesh(new THREE.TorusKnotGeometry(0.55, 0.08, 48, 8), secMat);
    orbiters.push(coil);
    g.add(beam, coil);
  } else {
    // energy_sphere default
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.82, 24, 24), mainMat);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.07, 10, 32), secMat);
    orbiters.push(halo);
    g.add(core, halo);
  }

  return g;
}

export function buildAbsoluteSpellVisual3D(
  bp: AbsoluteSpellBlueprint,
  existingRuneTex?: THREE.CanvasTexture,
): ProceduralSpell3DHandle {
  const group = new THREE.Group();
  const orbiters: THREE.Object3D[] = [];
  const runeTexture =
    existingRuneTex || buildRuneCanvasTexture(bp.runeStrokes, bp.primaryColor, bp.secondaryColor);

  const mainVisual = buildSingleVisualSubform(bp.visualForm, bp, runeTexture, orbiters);
  group.add(mainVisual);

  // Add secondary layered subforms (e.g. from unlimited fusion!)
  bp.secondaryForms.slice(0, 2).forEach((sf, idx) => {
    const sub = buildSingleVisualSubform(sf, bp, runeTexture, orbiters);
    sub.scale.setScalar(0.58 - idx * 0.1);
    sub.position.y += 0.25 + idx * 0.35;
    group.add(sub);
  });

  // Always add rotating golden/arcane orbital rings if requested
  if (bp.behaviors.orbitRings) {
    const ringMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(bp.accentColor),
      emissive: new THREE.Color(bp.accentColor),
      emissiveIntensity: 0.9,
      metalness: 0.85,
      roughness: 0.15,
    });
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.055, 8, 36), ringMat);
    r1.rotation.x = 0.7;
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.045, 8, 36), ringMat);
    r2.rotation.y = 0.9;
    orbiters.push(r1, r2);
    group.add(r1, r2);
  }

  // Custom drawn rune circle underneath or behind the spell
  let runePlane: THREE.Mesh | undefined;
  if (bp.runeStrokes.length > 0 || bp.visualForm !== 'magic_circle') {
    runePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({
        map: runeTexture,
        transparent: true,
        opacity: bp.runeStrokes.length > 0 ? 0.88 : 0.42,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    runePlane.rotation.x = -Math.PI / 2;
    runePlane.position.y = -1.15;
    group.add(runePlane);
  }

  // Particle cloud around the spell
  const pCount = Math.min(180, Math.max(18, bp.particleDensity));
  const posArr = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI;
    const rad = 0.8 + Math.random() * 1.4;
    posArr[i * 3] = Math.sin(phi) * Math.cos(theta) * rad;
    posArr[i * 3 + 1] = Math.cos(phi) * rad;
    posArr[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * rad;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      size: 0.13,
      color: new THREE.Color(bp.accentColor),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  group.add(particles);

  group.scale.setScalar(THREE.MathUtils.clamp(bp.size * 0.55, 0.5, 2.8));

  return {
    group,
    orbiters,
    particles,
    runePlane,
    runeTexture,
    update: (dt: number, elapsed: number) => {
      orbiters.forEach((o, idx) => {
        if (bp.animationStyle === 'vortex') {
          o.rotation.y += dt * (2.8 + idx * 0.6);
          o.rotation.z += dt * 1.2;
        } else if (bp.animationStyle === 'slash') {
          o.rotation.z = Math.sin(elapsed * 4 + idx) * 0.4;
        } else if (bp.animationStyle === 'soar') {
          o.rotation.z = Math.sin(elapsed * 7 + idx * Math.PI) * 0.42;
        } else {
          o.rotation.y += dt * (1.5 + idx * 0.45);
          o.rotation.x += dt * (0.65 + (idx % 2) * 0.4);
        }
      });
      if (runePlane) {
        runePlane.rotation.z += dt * 0.85;
      }
      particles.rotation.y -= dt * 0.9;
      if (bp.animationStyle === 'pulse') {
        const s = 1 + Math.sin(elapsed * 4.2) * 0.08;
        mainVisual.scale.setScalar(s);
      }
    },
    dispose: () => {
      if (!existingRuneTex) runeTexture.dispose();
      group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) {
          const obj = o as THREE.Mesh;
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    },
  };
}

/**
 * Builds equippable forged Dragon/Light/Custom Wings mounted onto playerRig.wings
 */
export function buildForgedWingsAttachment(bp: AbsoluteSpellBlueprint): THREE.Group {
  const g = new THREE.Group();
  const primary = new THREE.Color(bp.primaryColor);
  const secondary = new THREE.Color(bp.secondaryColor);
  const accent = new THREE.Color(bp.accentColor);

  const featherMat = new THREE.MeshStandardMaterial({
    color: primary,
    emissive: secondary,
    emissiveIntensity: 1.35,
    roughness: 0.15,
    metalness: 0.3,
    transparent: true,
    opacity: 0.92,
  });
  const spineMat = new THREE.MeshPhysicalMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.65,
    metalness: 0.85,
    roughness: 0.2,
  });

  [-1, 1].forEach((side) => {
    const wing = new THREE.Group();
    const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 1.35, 8), spineMat);
    spar.rotation.z = side * -1.05;
    spar.position.set(side * 0.58, 0.42, -0.05);
    wing.add(spar);

    for (let i = 0; i < 6; i++) {
      const len = 1.35 - i * 0.16;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.09, len, 5), featherMat);
      blade.rotation.z = side * (-1.38 + i * 0.15);
      blade.position.set(side * (0.48 + i * 0.12), 0.45 - i * 0.18, -0.08 - i * 0.02);
      wing.add(blade);
    }
    g.add(wing);
  });

  return g;
}

/**
 * Builds equippable forged Weapon attachment mounted onto playerRig.weaponGroup
 */
export function buildForgedWeaponAttachment(bp: AbsoluteSpellBlueprint): THREE.Group {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.32, 10),
    new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.7 }),
  );
  handle.rotation.x = Math.PI / 2;
  const guard = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.05, 0.07),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(bp.accentColor),
      metalness: 0.9,
      roughness: 0.18,
    }),
  );
  guard.position.z = 0.16;
  const blade = new THREE.Mesh(
    new THREE.ConeGeometry(0.068, 1.15, 6),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(bp.primaryColor),
      emissive: new THREE.Color(bp.secondaryColor),
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.5,
    }),
  );
  blade.rotation.x = Math.PI / 2;
  blade.position.z = 0.72;
  g.add(handle, guard, blade);
  return g;
}

/**
 * Builds world-summoned Structure (Castle, Tower, Portal, Floating Island, Arena, Volcano)
 */
export function buildWorldStructureMesh(
  structureKind: 'castle' | 'tower' | 'portal' | 'island' | 'arena' | 'volcano',
  primaryColor: string,
  secondaryColor: string,
  size = 2.5,
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.82,
    metalness: 0.12,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryColor),
    emissive: new THREE.Color(secondaryColor),
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  if (structureKind === 'volcano') {
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 6.2, 5.2, 14), stoneMat);
    cone.position.y = 2.5;
    const lava = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 1.4, 0.5, 14), glowMat);
    lava.position.y = 4.95;
    g.add(cone, lava);
  } else if (structureKind === 'portal') {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.35, 10, 28), stoneMat);
    arch.position.y = 2.8;
    const vortex = new THREE.Mesh(
      new THREE.CircleGeometry(2.35, 24),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(primaryColor),
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    vortex.position.y = 2.8;
    g.add(arch, vortex);
  } else if (structureKind === 'island') {
    const rock = new THREE.Mesh(new THREE.ConeGeometry(5.5, 5.5, 8), stoneMat);
    rock.rotation.x = Math.PI;
    rock.position.y = 3.5;
    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.4, 0.6, 12),
      new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 }),
    );
    grass.position.y = 6.3;
    const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), glowMat);
    spire.position.y = 8.0;
    g.add(rock, grass, spire);
  } else if (structureKind === 'arena') {
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.0, 0.5, 24), stoneMat);
    floor.position.y = 0.25;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(8.4, 0.25, 8, 36), glowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.55;
    g.add(floor, ring);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 3.8, 8), stoneMat);
      pil.position.set(Math.cos(a) * 8.1, 2.0, Math.sin(a) * 8.1);
      g.add(pil);
    }
  } else if (structureKind === 'castle') {
    const keep = new THREE.Mesh(new THREE.BoxGeometry(6.5, 5.8, 6.5), stoneMat);
    keep.position.y = 2.9;
    g.add(keep);
    [
      [-3.3, -3.3],
      [3.3, -3.3],
      [-3.3, 3.3],
      [3.3, 3.3],
    ].forEach(([tx, tz]) => {
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 7.2, 8), stoneMat);
      tw.position.set(tx, 3.6, tz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.0, 8), glowMat);
      cap.position.set(tx, 8.2, tz);
      g.add(tw, cap);
    });
  } else {
    // tower
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.4, 7.5, 10), stoneMat);
    shaft.position.y = 3.75;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.8, 10), glowMat);
    roof.position.y = 8.9;
    g.add(shaft, roof);
  }

  const s = THREE.MathUtils.clamp(size * 0.42, 0.75, 2.2);
  g.scale.setScalar(s);
  return g;
}
