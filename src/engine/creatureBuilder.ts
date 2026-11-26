import * as THREE from 'three';
import { EnemyArchetype, MountDef, PetDef } from '../types/game';
import { buildRiggedCharacter, RiggedCharacter, updateCharacterAnimation } from './characterBuilder';
import { DEFAULT_APPEARANCE } from '../data/worldData';

export interface CreatureRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftWing?: THREE.Group;
  rightWing?: THREE.Group;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  tail?: THREE.Group;
  halo?: THREE.Group;
  humanoid?: RiggedCharacter;
  contactShadow: THREE.Mesh;
  hitMaterials: THREE.MeshStandardMaterial[];
  baseEmissives: THREE.Color[];
  animTime: number;
  windupGlow: number;
  phase2: boolean;
  dispose: () => void;
}

export function buildCreatureRig(
  archetype: EnemyArchetype,
  contactShadowTexture?: THREE.Texture,
): CreatureRig {
  if (archetype.kind === 'sorcerer') {
    const hum = buildRiggedCharacter(
      {
        ...DEFAULT_APPEARANCE,
        name: archetype.name,
        outfitStyle: archetype.id === 'dark_sorcerer' ? 'abismal' : 'cazador',
        primaryColor: archetype.primaryColor,
        secondaryColor: archetype.accentColor,
        eyeColor: archetype.accentColor,
        capeStyle: 2,
        weaponType: archetype.id === 'dark_sorcerer' ? 'baculo' : 'espada',
        weaponSchool: archetype.schoolId,
        auraStyle: archetype.id === 'dark_sorcerer' ? 'vacio' : 'rayo',
      },
      contactShadowTexture,
    );
    hum.root.scale.setScalar(archetype.scale);
    const hitMaterials: THREE.MeshStandardMaterial[] = [];
    const baseEmissives: THREE.Color[] = [];
    hum.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial;
        if (m && m.emissive) {
          hitMaterials.push(m);
          baseEmissives.push(m.emissive.clone());
        }
      }
    });
    return {
      root: hum.root,
      body: hum.torso,
      head: hum.head,
      humanoid: hum,
      contactShadow: hum.contactShadow,
      hitMaterials,
      baseEmissives,
      animTime: Math.random() * 10,
      windupGlow: 0,
      phase2: false,
      dispose: hum.dispose,
    };
  }

  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  root.add(body);

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(archetype.primaryColor),
    roughness: 0.42,
    metalness: 0.32,
    clearcoat: archetype.kind === 'dragon' ? 0.35 : 0.12,
    clearcoatRoughness: 0.45,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(archetype.accentColor),
    emissive: new THREE.Color(archetype.accentColor),
    emissiveIntensity: 1.25,
    roughness: 0.18,
    metalness: 0.52,
  });
  const darkMetal = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.28,
    metalness: 0.88,
    clearcoat: 0.4,
  });

  const hitMaterials: THREE.MeshStandardMaterial[] = [primaryMat, accentMat, darkMetal];
  const baseEmissives: THREE.Color[] = [
    primaryMat.emissive.clone(),
    accentMat.emissive.clone(),
    darkMetal.emissive.clone(),
  ];

  let leftWing: THREE.Group | undefined;
  let rightWing: THREE.Group | undefined;
  let leftArm: THREE.Group | undefined;
  let rightArm: THREE.Group | undefined;
  let tail: THREE.Group | undefined;
  let halo: THREE.Group | undefined;

  if (archetype.kind === 'dragon') {
    body.position.y = 1.45;
    // Torso
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 1.85, 10), primaryMat);
    chest.rotation.x = Math.PI / 2;
    body.add(chest);
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.25, 1.5), accentMat);
    belly.position.set(0, -0.45, 0);
    body.add(belly);

    // Neck + Head + Horns + Jaw
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.05, 8), primaryMat);
    neck.position.set(0, 0.55, 1.05);
    neck.rotation.x = 0.55;
    body.add(neck);

    head.position.set(0, 1.05, 1.45);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.88), primaryMat);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 6), primaryMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.05, 0.65);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), accentMat);
    eyeL.position.set(-0.22, 0.08, 0.32);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), accentMat);
    eyeR.position.set(0.22, 0.08, 0.32);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.65, 6), darkMetal);
    hornL.position.set(-0.2, 0.35, -0.2);
    hornL.rotation.x = -0.55;
    const hornR = hornL.clone();
    hornR.position.x = 0.2;
    head.add(skull, snout, eyeL, eyeR, hornL, hornR);
    body.add(head);

    // 4 Legs
    [
      [-0.52, -0.55, 0.6],
      [0.52, -0.55, 0.6],
      [-0.5, -0.55, -0.6],
      [0.5, -0.55, -0.6],
    ].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 1.0, 8), primaryMat);
      leg.position.set(lx, ly, lz);
      body.add(leg);
    });

    // Articulated Wings
    leftWing = new THREE.Group();
    leftWing.position.set(-0.45, 0.4, 0.25);
    rightWing = new THREE.Group();
    rightWing.position.set(0.45, 0.4, 0.25);
    const wingMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(archetype.accentColor),
      emissive: new THREE.Color(archetype.accentColor),
      emissiveIntensity: 0.45,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    hitMaterials.push(wingMat);
    baseEmissives.push(wingMat.emissive.clone());

    [
      { g: leftWing, dir: -1 },
      { g: rightWing, dir: 1 },
    ].forEach(({ g, dir }) => {
      const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 2.3, 6), darkMetal);
      spar.rotation.z = dir * 1.25;
      spar.position.set(dir * 1.05, 0.3, 0);
      const mem = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.15), wingMat);
      mem.rotation.x = Math.PI / 2;
      mem.position.set(dir * 1.1, 0.18, -0.45);
      g.add(spar, mem);
      body.add(g);
    });

    // Segmented Tail
    tail = new THREE.Group();
    tail.position.set(0, 0.05, -0.95);
    for (let s = 0; s < 4; s++) {
      const seg = new THREE.Mesh(
        new THREE.ConeGeometry(0.28 - s * 0.055, 0.65, 6),
        s === 3 ? accentMat : primaryMat,
      );
      seg.rotation.x = -Math.PI / 2;
      seg.position.z = -s * 0.48;
      tail.add(seg);
    }
    body.add(tail);
  } else if (archetype.kind === 'golem') {
    body.position.y = 1.45;
    const torsoRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), primaryMat);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), accentMat);
    core.position.z = 0.42;
    body.add(torsoRock, core);

    head.position.set(0, 0.92, 0.1);
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.46, 0.52), primaryMat);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.08), accentMat);
    visor.position.z = 0.25;
    head.add(helmet, visor);
    body.add(head);

    leftArm = new THREE.Group();
    leftArm.position.set(-0.95, 0.25, 0);
    rightArm = new THREE.Group();
    rightArm.position.set(0.95, 0.25, 0);
    [leftArm, rightArm].forEach((arm) => {
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), primaryMat);
      const fist = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.36), darkMetal);
      fist.position.y = -0.65;
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.4, 5), accentMat);
      crystal.position.y = 0.35;
      arm.add(boulder, fist, crystal);
      body.add(arm);
    });

    [-0.36, 0.36].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.95, 6), primaryMat);
      leg.position.set(lx, -0.9, 0);
      body.add(leg);
    });
  } else if (archetype.kind === 'void_beast' || archetype.kind === 'demon') {
    body.position.y = 1.55;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.38, 1.25, 8), primaryMat);
    body.add(torso);
    const chestCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), accentMat);
    chestCore.position.set(0, 0.15, 0.35);
    body.add(chestCore);

    head.position.set(0, 0.92, 0.08);
    const skull = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), primaryMat);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), accentMat);
    eyeL.position.set(-0.14, 0.05, 0.3);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.72, 6), accentMat);
    hornL.position.set(-0.24, 0.38, -0.05);
    hornL.rotation.z = 0.45;
    const hornR = hornL.clone();
    hornR.position.x = 0.24;
    hornR.rotation.z = -0.45;
    head.add(skull, eyeL, eyeR, hornL, hornR);
    body.add(head);

    leftArm = new THREE.Group();
    leftArm.position.set(-0.82, 0.45, 0);
    rightArm = new THREE.Group();
    rightArm.position.set(0.82, 0.45, 0);
    [leftArm, rightArm].forEach((arm) => {
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.95, 7), primaryMat);
      upper.position.y = -0.45;
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 5), accentMat);
      claw.rotation.x = Math.PI;
      claw.position.y = -1.05;
      arm.add(upper, claw);
      body.add(arm);
    });

    halo = new THREE.Group();
    halo.position.set(0, 0.3, -0.35);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.05, 8, 28), accentMat);
    halo.add(ring);
    body.add(halo);

    [-0.32, 0.32].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 1.05, 7), primaryMat);
      leg.position.set(lx, -0.95, 0);
      body.add(leg);
    });
  } else if (archetype.kind === 'celestial') {
    body.position.y = 1.55;
    const armor = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.32, 1.15, 10), primaryMat);
    const sash = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.85, 10, 1, true), accentMat);
    sash.position.y = -0.65;
    body.add(armor, sash);

    head.position.set(0, 0.8, 0);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 12), primaryMat);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 8, 24), accentMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.25;
    head.add(helm, crown);
    body.add(head);

    leftWing = new THREE.Group();
    leftWing.position.set(-0.3, 0.35, -0.2);
    rightWing = new THREE.Group();
    rightWing.position.set(0.3, 0.35, -0.2);
    [
      { g: leftWing, d: -1 },
      { g: rightWing, d: 1 },
    ].forEach(({ g, d }) => {
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(1.05 - i * 0.15, 0.18, 0.04), accentMat);
        f.position.set(d * 0.55, 0.2 - i * 0.2, 0);
        f.rotation.z = d * (0.4 - i * 0.2);
        g.add(f);
      }
      body.add(g);
    });

    leftArm = new THREE.Group();
    leftArm.position.set(-0.55, 0.42, 0);
    rightArm = new THREE.Group();
    rightArm.position.set(0.55, 0.42, 0);
    [leftArm, rightArm].forEach((a) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.78, 8), primaryMat);
      m.position.y = -0.35;
      a.add(m);
      body.add(a);
    });
  } else {
    // Elemental Spirit
    body.position.y = 1.45;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 1), accentMat);
    const shell = new THREE.Mesh(new THREE.TorusKnotGeometry(0.45, 0.09, 48, 8), primaryMat);
    body.add(core, shell);
    head.position.set(0, 0.8, 0);
    const orbHead = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), accentMat);
    head.add(orbHead);
    body.add(head);
    halo = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.42, 5), accentMat);
      const a = (i * Math.PI) / 2;
      shard.position.set(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9);
      halo.add(shard);
    }
    body.add(halo);
  }

  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 2.2),
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture || null,
      color: 0x000000,
      transparent: true,
      opacity: contactShadowTexture ? 0.55 : 0.28,
      depthWrite: false,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  root.scale.setScalar(archetype.scale);
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== contactShadow) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    root,
    body,
    head,
    leftWing,
    rightWing,
    leftArm,
    rightArm,
    tail,
    halo,
    contactShadow,
    hitMaterials,
    baseEmissives,
    animTime: Math.random() * 10,
    windupGlow: 0,
    phase2: false,
    dispose: () => {
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material?.dispose();
        }
      });
    },
  };
}

export function updateCreatureAnimation(
  rig: CreatureRig,
  dt: number,
  speed: number,
  hitFlashTimer: number,
  attackWindup: number,
) {
  rig.animTime += dt;
  const t = rig.animTime;

  // Hit flash + attack telegraph glow
  for (let i = 0; i < rig.hitMaterials.length; i++) {
    const mat = rig.hitMaterials[i];
    if (hitFlashTimer > 0) {
      mat.emissive.setHex(0xffffff);
      mat.emissiveIntensity = 2.0;
    } else if (attackWindup > 0) {
      mat.emissive.setHex(0xff3311);
      mat.emissiveIntensity = 1.4 + Math.sin(t * 25) * 0.6;
    } else {
      mat.emissive.copy(rig.baseEmissives[i]);
      mat.emissiveIntensity = rig.phase2 ? 1.8 : 1.0;
    }
  }

  if (rig.humanoid) {
    updateCharacterAnimation(rig.humanoid, dt, speed, true, false, false);
    if (attackWindup > 0) {
      rig.humanoid.rightArm.rotation.x = -1.7;
    }
    return;
  }

  rig.body.position.y = 1.45 + Math.sin(t * 3.0) * 0.1;
  rig.head.rotation.y = Math.sin(t * 1.8) * 0.14;
  rig.head.rotation.x = attackWindup > 0 ? -0.25 : Math.sin(t * 2.4) * 0.06;
  if (rig.leftWing && rig.rightWing) {
    const flap = Math.sin(t * (speed > 2 ? 7.5 : 4.0)) * 0.45;
    rig.leftWing.rotation.z = flap;
    rig.rightWing.rotation.z = -flap;
  }
  if (rig.tail) {
    rig.tail.rotation.y = Math.sin(t * 3.5) * 0.28;
  }
  if (rig.halo) {
    rig.halo.rotation.z += dt * (rig.phase2 ? 2.6 : 1.1);
  }
  if (rig.leftArm && rig.rightArm) {
    if (attackWindup > 0) {
      rig.leftArm.rotation.x = -1.6;
      rig.rightArm.rotation.x = -1.6;
    } else {
      rig.leftArm.rotation.x = Math.sin(t * 5) * (speed > 0.5 ? 0.55 : 0.12);
      rig.rightArm.rotation.x = -Math.sin(t * 5) * (speed > 0.5 ? 0.55 : 0.12);
    }
  }
}

export function buildMountDragon(mount: MountDef): {
  group: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  tail: THREE.Group;
} {
  const dummyArchetype: EnemyArchetype = {
    id: mount.id,
    name: mount.name,
    kind: 'dragon',
    isBoss: false,
    maxHp: 500,
    attack: 30,
    speed: 12,
    scale: 1.35,
    schoolId: 'fuego',
    weakness: 'hielo',
    resistance: 'fuego',
    xpReward: 0,
    goldReward: 0,
    primaryColor: mount.primaryColor,
    accentColor: mount.accentColor,
  };
  const rig = buildCreatureRig(dummyArchetype);
  return {
    group: rig.root,
    leftWing: rig.leftWing!,
    rightWing: rig.rightWing!,
    tail: rig.tail!,
  };
}

export function buildPetCompanion(pet: PetDef): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pet.color),
    emissive: new THREE.Color(pet.color),
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.4,
  });

  if (pet.species === 'orbe_arcano') {
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), mat);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.025, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.2 }),
    );
    ring.rotation.x = Math.PI / 3;
    g.add(core, ring);
  } else if (pet.species === 'fenix' || pet.species === 'dragon_bebe') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), mat);
    body.scale.set(0.9, 0.85, 1.3);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mat);
    head.position.set(0, 0.14, 0.24);
    const wL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.2), mat);
    wL.position.set(-0.32, 0.08, 0);
    wL.rotation.z = 0.3;
    const wR = wL.clone();
    wR.position.x = 0.32;
    wR.rotation.z = -0.3;
    g.add(body, head, wL, wR);
  } else {
    // Astral wolf
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.62), mat);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 6), mat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0.12, 0.4);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 6), mat);
    tail.rotation.x = -Math.PI / 3;
    tail.position.set(0, 0.14, -0.4);
    g.add(body, head, tail);
  }
  return g;
}
