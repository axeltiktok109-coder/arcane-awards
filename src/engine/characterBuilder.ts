import * as THREE from 'three';
import { SCHOOL_MAP } from '../data/magicData';
import { CharacterAppearance, WeaponType } from '../types/game';
import {
  crossfadeGlbAction,
  LoadedGlbModel,
  loadGlbCharacterModel,
} from './gltfPipeline';
import { ProceduralTexturePack } from './proceduralTextures';

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'land'
  | 'fly'
  | 'turn'
  | 'dodge'
  | 'block'
  | 'attack'
  | 'melee'
  | 'cast'
  | 'channel'
  | 'summon'
  | 'hit'
  | 'die'
  | 'celebrate'
  | 'victory'
  | 'airCombat'
  | 'mountRide';

export interface RiggedCharacter {
  root: THREE.Group;
  proceduralRoot: THREE.Group;
  glbHolder: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftCalf: THREE.Group;
  rightLeg: THREE.Group;
  rightCalf: THREE.Group;
  cape: THREE.Group;
  wings: THREE.Group;
  aura: THREE.Group;
  weaponGroup: THREE.Group;
  contactShadow: THREE.Mesh;
  mixer: THREE.AnimationMixer;
  pulseAction: THREE.AnimationAction;
  appearance: CharacterAppearance;
  animTime: number;
  actionTimer: number;
  currentAction: CharacterAnimState;
  clothUniforms: {
    uTime: { value: number };
    uWind: { value: number };
  };
  glbModel: LoadedGlbModel | null;
  loadedGlbUrl?: string;
  textures?: ProceduralTexturePack;
  dispose: () => void;
}

/** Analytic Two-Bone IK solver returning [upperBend, lowerBend] flexion angles */
export function solveTwoBoneIK(
  lenA: number,
  lenB: number,
  targetDist: number,
): [number, number] {
  const maxReach = Math.max(0.05, lenA + lenB - 0.01);
  const minReach = Math.abs(lenA - lenB) + 0.02;
  const d = THREE.MathUtils.clamp(targetDist, minReach, maxReach);
  const cosHip = THREE.MathUtils.clamp(
    (lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d),
    -1,
    1,
  );
  const cosKnee = THREE.MathUtils.clamp(
    (lenA * lenA + lenB * lenB - d * d) / (2 * lenA * lenB),
    -1,
    1,
  );
  const hipAngle = Math.acos(cosHip);
  const kneeAngle = Math.PI - Math.acos(cosKnee);
  return [hipAngle, kneeAngle];
}

function attachClothWindShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: { uTime: { value: number }; uWind: { value: number } },
  anchorY: number,
  amp = 0.075,
) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWind = uniforms.uWind;
    shader.vertexShader =
      `uniform float uTime;\nuniform float uWind;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float clothDist = max(0.0, ${anchorY.toFixed(2)} - position.y);
      float wave = sin(uTime * (2.6 + uWind * 3.0) + position.x * 4.5 + clothDist * 3.5);
      float flutter = cos(uTime * 4.2 + position.z * 6.0) * 0.35;
      transformed.z -= clothDist * (0.12 + uWind * 0.28) + wave * clothDist * ${(amp * 1.4).toFixed(3)} * (0.4 + uWind);
      transformed.x += flutter * clothDist * ${amp.toFixed(3)} * (0.4 + uWind);
      `,
    );
  };
}

function createSculptedLimb(
  rTop: number,
  rMid: number,
  rBot: number,
  length: number,
  mat: THREE.Material,
  radialSegs = 12,
): THREE.Mesh {
  const pts = [
    new THREE.Vector2(Math.max(0.01, rBot * 0.72), 0),
    new THREE.Vector2(rBot, length * 0.12),
    new THREE.Vector2(rMid, length * 0.56),
    new THREE.Vector2(rTop, length * 0.88),
    new THREE.Vector2(rTop * 0.78, length),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.translate(0, -length, 0);
  return new THREE.Mesh(geo, mat);
}

function createArticulatedHand(skinMat: THREE.Material, gloveMat: THREE.Material, side: number): THREE.Group {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.068, 0.032), gloveMat);
  palm.position.y = -0.025;
  g.add(palm);
  for (let f = 0; f < 4; f++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.032, 3, 6), skinMat);
    finger.position.set(((f - 1.5) * 0.014) * -side, -0.072, 0.004);
    finger.rotation.x = 0.24;
    g.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.026, 3, 6), skinMat);
  thumb.position.set(side * 0.032, -0.035, 0.018);
  thumb.rotation.z = side * 0.65;
  thumb.rotation.x = 0.35;
  g.add(thumb);
  return g;
}

function createSculptedBoot(bootMat: THREE.Material, trimMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // Shin greave cuff
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.065, 12), trimMat);
  cuff.position.y = -0.04;
  // Anatomical boot shaft
  const shaft = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.048, 0),
        new THREE.Vector2(0.054, 0.14),
        new THREE.Vector2(0.065, 0.32),
        new THREE.Vector2(0.062, 0.38),
      ],
      12,
    ),
    bootMat,
  );
  shaft.position.y = -0.39;
  // Sculpted foot + rounded toe cap + sole heel
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
  const vamp = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.11, 5, 10), bootMat);
  vamp.rotation.x = Math.PI / 2;
  vamp.scale.set(1.05, 1.0, 0.78);
  vamp.position.set(0, -0.4, 0.055);
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.026, 0.215), soleMat);
  sole.position.set(0, -0.432, 0.05);
  g.add(cuff, shaft, vamp, sole);
  return g;
}

export function buildWeaponMesh(weaponType: WeaponType, schoolColor: string): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4af37,
    metalness: 0.92,
    roughness: 0.18,
    clearcoat: 0.6,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x3b2416,
    roughness: 0.7,
    metalness: 0.1,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(schoolColor),
    emissive: new THREE.Color(schoolColor),
    emissiveIntensity: 1.85,
    roughness: 0.1,
    metalness: 0.15,
  });

  if (weaponType === 'varita') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.028, 0.68, 12), woodMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.26;
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), gemMat);
    tip.position.z = 0.62;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 18), metalMat);
    collar.position.z = 0.54;
    g.add(shaft, tip, collar);
  } else if (weaponType === 'baculo') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 1.9, 12), woodMat);
    shaft.position.y = 0.35;
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.022, 10, 26), metalMat);
    crown.position.y = 1.35;
    const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.24, 6), metalMat);
    wingL.position.set(-0.15, 1.38, 0);
    wingL.rotation.z = 0.5;
    const wingR = wingL.clone();
    wingR.position.x = 0.15;
    wingR.rotation.z = -0.5;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 1), gemMat);
    orb.position.y = 1.35;
    const butt = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 8), metalMat);
    butt.rotation.x = Math.PI;
    butt.position.y = -0.64;
    g.add(shaft, crown, wingL, wingR, orb, butt);
  } else if (weaponType === 'espada') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.24, 10), woodMat);
    hilt.rotation.x = Math.PI / 2;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.042, 0.058), metalMat);
    guard.position.z = 0.12;
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.042, 0);
    bladeShape.lineTo(0.042, 0);
    bladeShape.lineTo(0.028, 0.96);
    bladeShape.lineTo(0, 1.15);
    bladeShape.lineTo(-0.028, 0.96);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    const blade = new THREE.Mesh(
      bladeGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0xe2e8f0,
        metalness: 0.92,
        roughness: 0.14,
        emissive: new THREE.Color(schoolColor),
        emissiveIntensity: 0.5,
      }),
    );
    blade.rotation.x = Math.PI / 2;
    blade.position.z = 0.14;
    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), gemMat);
    coreGem.position.z = 0.14;
    g.add(hilt, guard, blade, coreGem);
  } else if (weaponType === 'grimorio') {
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.06, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x3f1d2b, roughness: 0.62, metalness: 0.25 }),
    );
    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.048, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 }),
    );
    pages.position.x = 0.015;
    const rune = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 8, 22), gemMat);
    rune.rotation.x = Math.PI / 2;
    rune.position.y = 0.04;
    g.add(cover, pages, rune);
    g.position.set(0.05, 0.05, 0.2);
  } else {
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 10, 24), metalMat);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.014, 10, 20), metalMat);
    ring2.rotation.y = Math.PI / 2;
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), gemMat);
    g.add(ring1, ring2, core);
    g.position.set(0, 0.05, 0.25);
  }

  g.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) c.castShadow = true;
  });
  return g;
}

export function buildRiggedCharacter(
  appearance: CharacterAppearance,
  contactShadowTexture?: THREE.Texture,
  textures?: ProceduralTexturePack,
): RiggedCharacter {
  const root = new THREE.Group();
  const proceduralRoot = new THREE.Group();
  const glbHolder = new THREE.Group();
  root.add(proceduralRoot, glbHolder);

  const pelvis = new THREE.Group();
  pelvis.position.y = 0.94;
  proceduralRoot.add(pelvis);

  const torso = new THREE.Group();
  pelvis.add(torso);

  const head = new THREE.Group();
  head.position.y = 0.63;
  torso.add(head);

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftForearm = new THREE.Group();
  const rightForearm = new THREE.Group();
  leftForearm.position.y = -0.31;
  rightForearm.position.y = -0.31;
  leftArm.add(leftForearm);
  rightArm.add(rightForearm);
  torso.add(leftArm, rightArm);

  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  const leftCalf = new THREE.Group();
  const rightCalf = new THREE.Group();
  leftCalf.position.y = -0.44;
  rightCalf.position.y = -0.44;
  leftLeg.add(leftCalf);
  rightLeg.add(rightCalf);
  pelvis.add(leftLeg, rightLeg);

  const cape = new THREE.Group();
  cape.position.set(0, 0.54, -0.15);
  torso.add(cape);

  const wings = new THREE.Group();
  wings.position.set(0, 0.43, -0.18);
  torso.add(wings);

  const aura = new THREE.Group();
  aura.position.y = 0.05;
  root.add(aura);

  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.32, 0.05);
  rightForearm.add(weaponGroup);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTexture || textures?.contactShadow || null,
    color: 0x000000,
    transparent: true,
    opacity: contactShadowTexture || textures?.contactShadow ? 0.55 : 0.25,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  const auraTrack = new THREE.NumberKeyframeTrack('.rotation[y]', [0, 4], [0, Math.PI * 2]);
  const clip = new THREE.AnimationClip('aura_spin', 4, [auraTrack]);
  const mixer = new THREE.AnimationMixer(aura);
  const pulseAction = mixer.clipAction(clip);
  pulseAction.play();

  const rig: RiggedCharacter = {
    root,
    proceduralRoot,
    glbHolder,
    pelvis,
    torso,
    head,
    leftArm,
    leftForearm,
    rightArm,
    rightForearm,
    leftLeg,
    leftCalf,
    rightLeg,
    rightCalf,
    cape,
    wings,
    aura,
    weaponGroup,
    contactShadow,
    mixer,
    pulseAction,
    appearance: { ...appearance },
    animTime: Math.random() * 10,
    actionTimer: 0,
    currentAction: 'idle',
    clothUniforms: {
      uTime: { value: 0 },
      uWind: { value: 0.35 },
    },
    glbModel: null,
    textures,
    dispose: () => {
      rig.glbModel?.dispose();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material?.dispose();
        }
      });
    },
  };

  applyCharacterAppearance(rig, appearance);
  return rig;
}

function clearGroupMeshes(group: THREE.Group, keepChildren: THREE.Object3D[] = []) {
  for (let i = group.children.length - 1; i >= 0; i--) {
    const ch = group.children[i];
    if (keepChildren.includes(ch)) continue;
    group.remove(ch);
    ch.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material?.dispose();
      }
    });
  }
}

export async function attachCustomGlbToRig(rig: RiggedCharacter, glbUrl: string): Promise<boolean> {
  if (!glbUrl) {
    if (rig.glbModel) {
      rig.glbHolder.remove(rig.glbModel.scene);
      rig.glbModel.dispose();
      rig.glbModel = null;
      rig.loadedGlbUrl = undefined;
    }
    rig.proceduralRoot.visible = true;
    return true;
  }

  if (rig.loadedGlbUrl === glbUrl && rig.glbModel) {
    rig.proceduralRoot.visible = false;
    return true;
  }

  try {
    const loaded = await loadGlbCharacterModel(glbUrl, 1.82);
    if (rig.glbModel) {
      rig.glbHolder.remove(rig.glbModel.scene);
      rig.glbModel.dispose();
    }
    rig.glbModel = loaded;
    rig.loadedGlbUrl = glbUrl;
    rig.glbHolder.add(loaded.scene);
    rig.proceduralRoot.visible = false;
    return true;
  } catch {
    rig.proceduralRoot.visible = true;
    return false;
  }
}

export function applyCharacterAppearance(
  rig: RiggedCharacter,
  app: CharacterAppearance,
) {
  rig.appearance = { ...app };
  const isFem = app.gender === 'femenino';
  const shoulderW = (isFem ? 0.19 : 0.245) * app.build;
  const waistW = (isFem ? 0.125 : 0.165) * app.build;
  const hipW = (isFem ? 0.185 : 0.165) * app.build;

  rig.root.scale.set(app.build, app.height, app.build);

  if (app.customGlbUrl && app.customGlbUrl !== rig.loadedGlbUrl) {
    void attachCustomGlbToRig(rig, app.customGlbUrl);
  } else if (!app.customGlbUrl && rig.glbModel) {
    void attachCustomGlbToRig(rig, '');
  }

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(app.skinTone),
    roughness: 0.52,
    roughnessMap: rig.textures?.skinRoughness || null,
    metalness: 0.02,
    clearcoat: 0.08,
    clearcoatRoughness: 0.65,
  });
  const primaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(app.primaryColor),
    normalMap: rig.textures?.fabricNormal || null,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: app.outfitStyle === 'armadura' ? 0.32 : 0.68,
    metalness: app.outfitStyle === 'armadura' ? 0.68 : 0.12,
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(app.secondaryColor),
    roughness: 0.22,
    metalness: 0.88,
    clearcoat: 0.55,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(app.glovesColor),
    normalMap: rig.textures?.fabricNormal || null,
    roughness: 0.45,
    metalness: 0.28,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(app.bootsColor),
    roughness: 0.42,
    metalness: 0.38,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(app.hairColor),
    roughness: 0.42,
    metalness: 0.18,
    clearcoat: 0.28,
    clearcoatRoughness: 0.4,
  });
  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.12,
    clearcoat: 1.0,
  });
  const irisMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(app.eyeColor),
    emissive: new THREE.Color(app.eyeColor),
    emissiveIntensity: 0.65,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(app.lipTone || (isFem ? '#b85c6c' : '#9c5a56')),
    roughness: 0.4,
    metalness: 0.02,
  });
  const schoolColor = SCHOOL_MAP[app.weaponSchool]?.color || '#8b5cf6';

  clearGroupMeshes(rig.pelvis, [rig.torso, rig.leftLeg, rig.rightLeg]);
  clearGroupMeshes(rig.torso, [rig.head, rig.leftArm, rig.rightArm, rig.cape, rig.wings]);
  clearGroupMeshes(rig.head);
  clearGroupMeshes(rig.leftArm, [rig.leftForearm]);
  clearGroupMeshes(rig.rightArm, [rig.rightForearm]);
  clearGroupMeshes(rig.leftForearm);
  clearGroupMeshes(rig.rightForearm, [rig.weaponGroup]);
  clearGroupMeshes(rig.leftLeg, [rig.leftCalf]);
  clearGroupMeshes(rig.rightLeg, [rig.rightCalf]);
  clearGroupMeshes(rig.leftCalf);
  clearGroupMeshes(rig.rightCalf);
  clearGroupMeshes(rig.cape);
  clearGroupMeshes(rig.wings);
  clearGroupMeshes(rig.aura);
  clearGroupMeshes(rig.weaponGroup);

  // 1. Sculpted Pelvis & Layered Robe/Waist Armor
  const pelvisGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(hipW * 0.92, -0.1),
      new THREE.Vector2(hipW, -0.02),
      new THREE.Vector2(waistW * 1.02, 0.11),
    ],
    14,
  );
  const pelvisMesh = new THREE.Mesh(pelvisGeo, primaryMat);
  rig.pelvis.add(pelvisMesh);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(waistW + 0.018, waistW + 0.022, 0.072, 16), secondaryMat);
  belt.position.y = 0.095;
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), secondaryMat);
  buckle.position.set(0, 0.095, waistW + 0.022);
  rig.pelvis.add(belt, buckle);

  if (app.outfitStyle === 'tunica' || app.outfitStyle === 'celestial' || app.outfitStyle === 'abismal') {
    const skirtMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(app.primaryColor),
      normalMap: rig.textures?.fabricNormal || null,
      roughness: 0.72,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    attachClothWindShader(skirtMat, rig.clothUniforms, 0.05, 0.06);
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(hipW, hipW * 1.48, 0.58, 18, 5, true),
      skirtMat,
    );
    skirt.position.y = -0.25;
    rig.pelvis.add(skirt);
  }

  // 2. Sculpted Anatomical Torso (Lathe chest + sculpted breastplate/lapels)
  const torsoPts = [
    new THREE.Vector2(waistW, 0),
    new THREE.Vector2(waistW * 0.96, 0.12),
    new THREE.Vector2(shoulderW * 0.94, 0.36),
    new THREE.Vector2(shoulderW, 0.48),
    new THREE.Vector2(shoulderW * 0.62, 0.57),
    new THREE.Vector2(0.065, 0.6),
  ];
  const chest = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 16), primaryMat);
  chest.scale.set(1.04, 1.0, isFem ? 0.78 : 0.84);
  rig.torso.add(chest);

  const armorChest = new THREE.Mesh(
    new THREE.CylinderGeometry(shoulderW * 0.96, waistW * 1.04, 0.27, 12),
    app.outfitStyle === 'armadura' || app.outfitStyle === 'celestial' ? secondaryMat : primaryMat,
  );
  armorChest.scale.set(1.02, 1.0, 0.72);
  armorChest.position.set(0, 0.39, 0.015);
  rig.torso.add(armorChest);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 8, 20), secondaryMat);
  collar.rotation.x = Math.PI / 2 - 0.15;
  collar.position.set(0, 0.56, 0.01);
  rig.torso.add(collar);

  if (app.tattooStyle > 0) {
    const runeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(schoolColor),
      emissive: new THREE.Color(schoolColor),
      emissiveIntensity: 1.4,
    });
    const chestRune = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 18), runeMat);
    chestRune.position.set(0, 0.39, shoulderW * 0.66);
    rig.torso.add(chestRune);
  }

  // Sculpted Layered Pauldrons
  [-1, 1].forEach((side) => {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * (shoulderW + 0.025), 0.5, 0);
    const pGeo =
      app.outfitStyle === 'armadura' || app.outfitStyle === 'abismal'
        ? new THREE.CylinderGeometry(0.06, 0.12, 0.13, 8)
        : new THREE.SphereGeometry(0.095, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65);
    const pauldron = new THREE.Mesh(pGeo, secondaryMat);
    pauldron.rotation.z = -side * 0.35;
    pGroup.add(pauldron);
    rig.torso.add(pGroup);
  });

  // 3. Sculpted Organic Head & Realistic Facial Features
  const neck = createSculptedLimb(0.062, 0.056, 0.068, 0.13, skinMat, 12);
  neck.position.y = 0.08;
  rig.head.add(neck);

  const jawScale = app.jawStyle === 1 ? 0.9 : app.jawStyle === 2 ? 1.08 : 1.0;
  const faceWidthScale = (app.faceStyle === 1 ? 0.92 : app.faceStyle === 2 ? 1.07 : 1.0) * jawScale;
  // Sculpted Lathe head silhouette (chin -> jaw -> cheeks -> forehead -> crown)
  const headGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -0.02),
      new THREE.Vector2(0.055 * jawScale, 0.0),
      new THREE.Vector2(0.115 * jawScale, 0.045),
      new THREE.Vector2(0.145, 0.11),
      new THREE.Vector2(0.156, 0.18),
      new THREE.Vector2(0.142, 0.25),
      new THREE.Vector2(0.09, 0.295),
      new THREE.Vector2(0.001, 0.31),
    ],
    20,
  );
  const cranium = new THREE.Mesh(headGeo, skinMat);
  cranium.scale.set(faceWidthScale, 1.0, 1.08);
  cranium.position.y = 0.02;
  rig.head.add(cranium);

  // Nose bridge & tip
  const noseScale = app.noseSize ?? 1.0;
  const noseBridge = new THREE.Mesh(
    new THREE.ConeGeometry(0.019 * noseScale, 0.062 * noseScale, 6),
    skinMat,
  );
  noseBridge.position.set(0, 0.132, 0.162);
  noseBridge.rotation.x = 0.42;
  rig.head.add(noseBridge);

  // Lips
  const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.036, 4, 8), lipMat);
  upperLip.rotation.z = Math.PI / 2;
  upperLip.position.set(0, 0.084, 0.148);
  const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.03, 4, 8), lipMat);
  lowerLip.rotation.z = Math.PI / 2;
  lowerLip.position.set(0, 0.072, 0.145);
  rig.head.add(upperLip, lowerLip);

  // Ears
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.009, 6, 10, Math.PI * 1.4), skinMat);
    ear.position.set(side * 0.146 * faceWidthScale, 0.145, 0.0);
    ear.rotation.y = side * 0.4;
    ear.rotation.z = side * 0.3;
    rig.head.add(ear);
  });

  // Reflective Eyes (Sclera + Iris + Pupil) + Sculpted Brows
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050814 });
  [-1, 1].forEach((side) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.052, 0.16, 0.142);
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), scleraMat);
    sclera.scale.set(1.15, 0.85, 0.75);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), irisMat);
    iris.position.z = 0.012;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 8, 8), pupilMat);
    pupil.position.z = 0.02;
    eyeGroup.add(sclera, iris, pupil);
    rig.head.add(eyeGroup);

    const browTilt = app.eyebrowStyle === 1 ? 0.22 : app.eyebrowStyle === 2 ? -0.15 : 0.06;
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.038, 3, 6), hairMat);
    brow.rotation.z = Math.PI / 2 + side * browTilt;
    brow.position.set(side * 0.052, 0.192, 0.146);
    rig.head.add(brow);
  });

  if (app.scarStyle > 0) {
    const scar = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.004, 0.075, 3, 6),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.75 }),
    );
    scar.position.set(app.scarStyle === 1 ? 0.062 : -0.062, 0.148, 0.155);
    scar.rotation.z = 0.35;
    rig.head.add(scar);
  }
  if (app.arcaneMark > 0) {
    const mark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.02, 0),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(schoolColor),
        emissive: new THREE.Color(schoolColor),
        emissiveIntensity: 1.6,
      }),
    );
    mark.position.set(0, 0.228, 0.152);
    rig.head.add(mark);
  }

  // Sculpted Multi-Strand Hair
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  hairCap.scale.set(faceWidthScale * 1.02, 1.02, 1.09);
  hairCap.position.set(0, 0.18, -0.01);
  hairCap.rotation.x = -0.18;
  rig.head.add(hairCap);

  // Front hair bangs framing forehead
  for (let b = -2; b <= 2; b++) {
    const bang = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 6), hairMat);
    bang.position.set(b * 0.036, 0.23, 0.125 - Math.abs(b) * 0.015);
    bang.rotation.x = 2.65;
    bang.rotation.z = b * 0.16;
    rig.head.add(bang);
  }

  if (app.hairStyle === 1 || app.hairStyle === 3) {
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.17, 7), hairMat);
      spike.position.set(i * 0.046, 0.31, -0.02 + Math.abs(i) * 0.01);
      spike.rotation.x = -0.4;
      spike.rotation.z = -i * 0.24;
      rig.head.add(spike);
    }
  }
  if (app.hairStyle === 2 || app.hairStyle === 4 || app.hairStyle === 5) {
    const backHairMat = hairMat.clone();
    attachClothWindShader(backHairMat, rig.clothUniforms, 0.22, 0.045);
    const longBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.18, 0.46, 12, 4),
      backHairMat,
    );
    longBack.position.set(0, 0.01, -0.09);
    longBack.rotation.x = 0.16;
    rig.head.add(longBack);
  }
  if (app.hairStyle === 4) {
    [-1, 1].forEach((dir) => {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.38, 8), hairMat);
      tail.position.set(dir * 0.175, 0.08, -0.05);
      tail.rotation.z = dir * 0.38;
      rig.head.add(tail);
    });
  }
  if (app.hairStyle === 5 || app.outfitStyle === 'celestial') {
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.014, 8, 26), secondaryMat);
    circlet.rotation.x = Math.PI / 2;
    circlet.position.y = 0.235;
    rig.head.add(circlet);
  }

  // 4. Sculpted Arms & Articulated Hands with Fingers
  rig.leftArm.position.set(-shoulderW - 0.045, 0.49, 0);
  rig.rightArm.position.set(shoulderW + 0.045, 0.49, 0);

  [rig.leftArm, rig.rightArm].forEach((arm) => {
    arm.add(createSculptedLimb(0.058, 0.052, 0.046, 0.31, primaryMat));
  });
  [
    { fore: rig.leftForearm, side: -1 },
    { fore: rig.rightForearm, side: 1 },
  ].forEach(({ fore, side }) => {
    fore.add(createSculptedLimb(0.048, 0.044, 0.036, 0.28, gloveMat));
    const hand = createArticulatedHand(skinMat, gloveMat, side);
    hand.position.y = -0.28;
    fore.add(hand);
  });

  // 5. Sculpted Legs & Boots
  const legOffset = hipW * 0.58;
  rig.leftLeg.position.set(-legOffset, -0.07, 0);
  rig.rightLeg.position.set(legOffset, -0.07, 0);

  [rig.leftLeg, rig.rightLeg].forEach((leg) => {
    leg.add(createSculptedLimb(0.078, 0.068, 0.056, 0.44, primaryMat));
  });
  [rig.leftCalf, rig.rightCalf].forEach((calf) => {
    calf.add(createSculptedBoot(bootMat, secondaryMat));
  });

  // 6. Cape with GLSL Wind Flutter Shader
  if (app.capeStyle > 0) {
    const capeLen = app.capeStyle === 2 ? 1.18 : 0.72;
    const capeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(app.primaryColor).multiplyScalar(0.82),
      normalMap: rig.textures?.fabricNormal || null,
      roughness: 0.76,
      side: THREE.DoubleSide,
    });
    attachClothWindShader(capeMat, rig.clothUniforms, capeLen * 0.5, 0.08);
    const capeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, capeLen, 8, 12),
      capeMat,
    );
    capeMesh.position.y = -capeLen / 2;
    capeMesh.rotation.x = 0.08;
    rig.cape.add(capeMesh);
  }

  // 7. Wings
  if (app.wingStyle !== 'ninguna') {
    const wColor =
      app.wingStyle === 'angel'
        ? '#fef9c3'
        : app.wingStyle === 'demonio'
          ? '#7f1d1d'
          : app.wingStyle === 'cristal'
            ? '#f472b6'
            : app.wingStyle === 'fenix'
              ? '#fb923c'
              : '#818cf8';
    const wingMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(wColor),
      emissive: new THREE.Color(wColor),
      emissiveIntensity: app.wingStyle === 'astral' || app.wingStyle === 'fenix' ? 0.9 : 0.28,
      roughness: 0.25,
      metalness: app.wingStyle === 'cristal' ? 0.65 : 0.12,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    [-1, 1].forEach((side) => {
      const wingHolder = new THREE.Group();
      wingHolder.name = side < 0 ? 'wingL' : 'wingR';
      for (let f = 0; f < 5; f++) {
        const feather = new THREE.Mesh(
          new THREE.ConeGeometry(0.08, 0.68 - f * 0.08, 5),
          wingMat,
        );
        feather.rotation.z = side * (-Math.PI / 2 + 0.35 - f * 0.2);
        feather.scale.set(0.5, 1.0, 0.18);
        feather.position.set(side * (0.36 - f * 0.04), 0.2 - f * 0.11, -0.05);
        wingHolder.add(feather);
      }
      rig.wings.add(wingHolder);
    });
  }

  // 8. Aura
  if (app.auraStyle !== 'ninguna') {
    const aCol =
      app.auraStyle === 'fuego'
        ? '#ff5522'
        : app.auraStyle === 'rayo'
          ? '#facc15'
          : app.auraStyle === 'vacio'
            ? '#a855f7'
            : app.auraStyle === 'celestial'
              ? '#fde047'
              : '#38bdf8';
    const auraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.015, 8, 36),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(aCol), transparent: true, opacity: 0.72 }),
    );
    auraRing.rotation.x = Math.PI / 2;
    rig.aura.add(auraRing);
    for (let i = 0; i < 4; i++) {
      const mote = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.05, 0),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(aCol) }),
      );
      const a = (i * Math.PI) / 2;
      mote.position.set(Math.cos(a) * 0.62, 0.12, Math.sin(a) * 0.62);
      rig.aura.add(mote);
    }
  }

  // 9. Held 3D Weapon
  const weaponMesh = buildWeaponMesh(app.weaponType, schoolColor);
  rig.weaponGroup.add(weaponMesh);

  rig.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== rig.contactShadow) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

export function triggerCharacterAction(rig: RiggedCharacter, action: CharacterAnimState, duration = 0.42) {
  rig.currentAction = action;
  rig.actionTimer = duration;
}

export function updateCharacterAnimation(
  rig: RiggedCharacter,
  dt: number,
  moveSpeed: number,
  isGrounded: boolean,
  isFlying: boolean,
  isMounted: boolean,
  opts?: {
    windStrength?: number;
    slopeLeftDelta?: number;
    slopeRightDelta?: number;
    isBlocking?: boolean;
    isChanneling?: boolean;
    verticalVel?: number;
    turningRate?: number;
    overrideState?: CharacterAnimState;
  },
) {
  rig.animTime += dt;
  rig.mixer.update(dt);
  rig.clothUniforms.uTime.value = rig.animTime;
  rig.clothUniforms.uWind.value = THREE.MathUtils.clamp(
    (opts?.windStrength ?? 0.35) + moveSpeed * 0.05,
    0.15,
    1.8,
  );

  if (rig.actionTimer > 0) {
    rig.actionTimer = Math.max(0, rig.actionTimer - dt);
    if (rig.actionTimer === 0) {
      rig.currentAction = 'idle';
    }
  }

  const t = rig.animTime;
  const vVel = opts?.verticalVel ?? 0;
  const state: CharacterAnimState =
    opts?.overrideState
      ? opts.overrideState
      : rig.actionTimer > 0
        ? rig.currentAction
        : opts?.isBlocking
          ? 'block'
          : opts?.isChanneling
            ? 'channel'
            : isMounted
              ? 'mountRide'
              : isFlying
                ? 'fly'
                : !isGrounded
                  ? vVel < -2.5
                    ? 'fall'
                    : 'jump'
                  : moveSpeed > 10.5
                    ? 'sprint'
                    : moveSpeed > 6.2
                      ? 'run'
                      : moveSpeed > 0.4
                        ? 'walk'
                        : Math.abs(opts?.turningRate || 0) > 1.2
                          ? 'turn'
                          : 'idle';

  // If custom GLB model is attached, blend its AnimationMixer clips!
  if (rig.glbModel && !rig.proceduralRoot.visible) {
    rig.glbModel.mixer.update(dt);
    crossfadeGlbAction(rig.glbModel, state);
  }

  let torsoPitch = 0;
  let torsoYaw = 0;
  let lLegX = 0;
  let rLegX = 0;
  let lKneeX = 0.06;
  let rKneeX = 0.06;
  let lArmX = 0;
  let rArmX = 0;
  let lElbowX = -0.18;
  let rElbowX = -0.22;
  let lArmZ = 0.14;
  let rArmZ = -0.14;
  let pelvisY = 0.94;
  let capeX = 0.08;

  if (state === 'idle') {
    pelvisY = 0.94 + Math.sin(t * 2.1) * 0.014;
    lArmX = Math.sin(t * 2.1) * 0.04;
    rArmX = -Math.sin(t * 2.1) * 0.04;
    capeX = 0.08 + Math.sin(t * 1.8) * 0.05;
    // Two-Bone IK ground-slope foot adaptation
    if (opts?.slopeLeftDelta !== undefined && opts?.slopeRightDelta !== undefined) {
      const [hL, kL] = solveTwoBoneIK(0.44, 0.44, 0.86 - THREE.MathUtils.clamp(opts.slopeLeftDelta, -0.18, 0.25));
      const [hR, kR] = solveTwoBoneIK(0.44, 0.44, 0.86 - THREE.MathUtils.clamp(opts.slopeRightDelta, -0.18, 0.25));
      lLegX = -hL * 0.85;
      lKneeX = kL;
      rLegX = -hR * 0.85;
      rKneeX = kR;
    }
  } else if (state === 'turn') {
    const dir = Math.sign(opts?.turningRate || 1);
    torsoYaw = dir * 0.22;
    lLegX = dir * 0.22;
    rLegX = -dir * 0.22;
    lKneeX = 0.25;
    rKneeX = 0.25;
  } else if (state === 'walk' || state === 'run' || state === 'sprint') {
    const isSprint = state === 'sprint';
    const isRun = state === 'run' || isSprint;
    const freq = isSprint ? 14.0 : isRun ? 11.2 : 7.0;
    const amp = isSprint ? 1.02 : isRun ? 0.84 : 0.48;
    torsoPitch = isSprint ? 0.34 : isRun ? 0.2 : 0.08;
    pelvisY = 0.94 + Math.abs(Math.sin(t * freq)) * (isSprint ? 0.085 : isRun ? 0.065 : 0.032);
    lLegX = Math.sin(t * freq) * amp;
    rLegX = -Math.sin(t * freq) * amp;
    lKneeX = Math.max(0.05, Math.cos(t * freq) * (isRun ? 0.95 : 0.45));
    rKneeX = Math.max(0.05, -Math.cos(t * freq) * (isRun ? 0.95 : 0.45));
    lArmX = -Math.sin(t * freq) * amp * 0.78;
    rArmX = Math.sin(t * freq) * amp * 0.65;
    lElbowX = isRun ? -0.95 : -0.35;
    rElbowX = isRun ? -0.85 : -0.3;
    capeX = isSprint ? 0.78 : isRun ? 0.55 : 0.24;
  } else if (state === 'jump' || state === 'fall') {
    const falling = state === 'fall';
    torsoPitch = falling ? -0.08 : 0.14;
    lLegX = falling ? -0.35 : -0.52;
    rLegX = falling ? 0.18 : 0.32;
    lKneeX = falling ? 0.65 : 0.85;
    rKneeX = 0.35;
    lArmZ = falling ? 0.95 : 0.55;
    rArmZ = falling ? -0.95 : -0.55;
    capeX = falling ? 0.88 : 0.45;
  } else if (state === 'land') {
    pelvisY = 0.78;
    torsoPitch = 0.32;
    lLegX = -0.55;
    rLegX = -0.55;
    lKneeX = 1.1;
    rKneeX = 1.1;
    lArmZ = 0.45;
    rArmZ = -0.45;
  } else if (state === 'fly' || state === 'airCombat') {
    torsoPitch = 0.38;
    pelvisY = 0.96 + Math.sin(t * 3.5) * 0.05;
    lLegX = 0.25 + Math.sin(t * 3) * 0.08;
    rLegX = 0.35 - Math.sin(t * 3) * 0.08;
    lKneeX = 0.28;
    rKneeX = 0.42;
    lArmZ = 0.45;
    rArmZ = state === 'airCombat' ? -0.9 : -0.45;
    if (state === 'airCombat') rArmX = -1.35;
    capeX = 0.8 + Math.sin(t * 8) * 0.15;
  } else if (state === 'mountRide') {
    pelvisY = 0.86;
    lLegX = -0.82;
    rLegX = -0.82;
    lKneeX = 0.95;
    rKneeX = 0.95;
    lArmZ = 0.42;
    rArmZ = -0.42;
    lArmX = -0.5;
    rArmX = -0.5;
    capeX = 0.68;
  } else if (state === 'block') {
    torsoPitch = 0.12;
    torsoYaw = -0.3;
    lArmX = -1.15;
    lArmZ = -0.35;
    lElbowX = -1.2;
    rArmX = -0.7;
    rElbowX = -0.8;
  } else if (state === 'channel') {
    pelvisY = 0.98 + Math.sin(t * 5) * 0.02;
    lArmX = -1.4 + Math.sin(t * 6) * 0.1;
    rArmX = -1.4 - Math.sin(t * 6) * 0.1;
    lArmZ = 0.55;
    rArmZ = -0.55;
    capeX = 0.45;
  } else if (state === 'cast' || state === 'summon') {
    const p = 1 - rig.actionTimer / 0.42;
    torsoPitch = -0.12;
    rArmX = -1.72 * Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5);
    rElbowX = -0.15;
    lArmX = state === 'summon' ? -1.6 : -0.6;
    lArmZ = 0.4;
    rArmZ = -0.2;
  } else if (state === 'melee' || state === 'attack') {
    const p = 1 - rig.actionTimer / 0.42;
    torsoPitch = 0.28;
    torsoYaw = -0.4 + p * 0.9;
    rArmX = -1.9 + p * 2.6;
    rArmZ = -0.4 + p * 0.6;
    rElbowX = -0.3;
  } else if (state === 'dodge') {
    torsoPitch = 0.78;
    lKneeX = 0.75;
    rKneeX = 0.75;
    capeX = 0.95;
  } else if (state === 'hit') {
    torsoPitch = -0.38;
    lArmZ = 0.4;
    rArmZ = -0.4;
  } else if (state === 'die') {
    pelvisY = 0.25;
    torsoPitch = -1.45;
    lArmZ = 0.85;
    rArmZ = -0.85;
  } else if (state === 'victory' || state === 'celebrate') {
    lArmX = -2.35;
    rArmX = -2.35;
    lElbowX = -0.1;
    rElbowX = -0.1;
    pelvisY = 0.96 + Math.abs(Math.sin(t * 6)) * 0.08;
  }

  const dampRate = 15;
  rig.pelvis.position.y = THREE.MathUtils.damp(rig.pelvis.position.y, pelvisY, dampRate, dt);
  rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, torsoPitch, dampRate, dt);
  rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, torsoYaw, dampRate, dt);
  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, lLegX, dampRate, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, rLegX, dampRate, dt);
  rig.leftCalf.rotation.x = THREE.MathUtils.damp(rig.leftCalf.rotation.x, lKneeX, dampRate, dt);
  rig.rightCalf.rotation.x = THREE.MathUtils.damp(rig.rightCalf.rotation.x, rKneeX, dampRate, dt);
  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, lArmX, dampRate, dt);
  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, rArmX, dampRate, dt);
  rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, lElbowX, dampRate, dt);
  rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, rElbowX, dampRate, dt);
  rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, lArmZ, dampRate, dt);
  rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, rArmZ, dampRate, dt);
  rig.cape.rotation.x = THREE.MathUtils.damp(rig.cape.rotation.x, capeX, 10, dt);

  const flapSpeed = isFlying ? 10 : 2.6;
  const flapAmp = isFlying ? 0.55 : 0.14;
  rig.wings.children.forEach((w) => {
    const dir = w.name === 'wingL' ? 1 : -1;
    w.rotation.y = dir * (0.25 + Math.sin(t * flapSpeed) * flapAmp);
  });
}
