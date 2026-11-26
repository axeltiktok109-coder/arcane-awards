import * as THREE from 'three';
import { groundHeightAt } from '../data/worldData';
import { HousingStructure } from '../types/game';
import { ProceduralTexturePack } from './proceduralTextures';

export interface WorldPortal {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  destX: number;
  destY: number;
  destZ: number;
  mesh: THREE.Group;
}

export interface WorldChest {
  id: string;
  x: number;
  y: number;
  z: number;
  opened: boolean;
  lid: THREE.Mesh;
  group: THREE.Group;
}

export interface DestructibleCrystal {
  id: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  respawnTimer: number;
  mesh: THREE.Mesh;
}

export interface WorldDynamicRefs {
  skyUniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uTime: { value: number };
  };
  waterUniforms: {
    uTime: { value: number };
    uSunColor: { value: THREE.Color };
    uRain: { value: number };
  };
  waterfallUniforms: {
    uTime: { value: number };
  };
  portalUniforms: { uTime: { value: number } };
  foliageShaders: Array<{ uniforms: Record<string, THREE.IUniform> }>;
  rotatingObjects: THREE.Object3D[];
  butterflies: Array<{ group: THREE.Group; baseX: number; baseY: number; baseZ: number; phase: number }>;
  birds: Array<{ group: THREE.Group; radius: number; height: number; speed: number; angle: number }>;
  ambientLeaves: THREE.Points;
  ambientLeafVelocities: Float32Array;
  portals: WorldPortal[];
  chests: WorldChest[];
  destructibles: DestructibleCrystal[];
  housingGroup: THREE.Group;
  floatingIslandPlatforms: Array<{ x: number; y: number; z: number; radius: number }>;
  interiorZones: Array<{
    id: string;
    label: string;
    doorX: number;
    doorZ: number;
    destX: number;
    destY: number;
    destZ: number;
  }>;
}

export function buildOpenWorld(
  scene: THREE.Scene,
  textures: ProceduralTexturePack,
): WorldDynamicRefs {
  const rotatingObjects: THREE.Object3D[] = [];
  const portals: WorldPortal[] = [];
  const chests: WorldChest[] = [];
  const destructibles: DestructibleCrystal[] = [];
  const foliageShaders: Array<{ uniforms: Record<string, THREE.IUniform> }> = [];

  // 1. Custom GLSL Atmospheric Sky Dome
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#0b1332') },
    uHorizonColor: { value: new THREE.Color('#283c6e') },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
    uTime: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vWorldDir;
      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));
        float sunDot = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.85, 0.55) * pow(sunDot, 28.0) * 0.65;
        col += vec3(1.0, 0.95, 0.85) * smoothstep(0.997, 0.9995, sunDot) * 1.6;
        // Subtle night stars when top is dark
        float nightFactor = 1.0 - clamp(uTopColor.b * 2.2, 0.0, 1.0);
        if (nightFactor > 0.05 && h > 0.08) {
          vec3 grid = floor(vWorldDir * 160.0);
          float s = hash(grid);
          if (s > 0.992) {
            float twinkle = 0.6 + 0.4 * sin(uTime * 3.0 + s * 100.0);
            col += vec3(0.85, 0.92, 1.0) * twinkle * nightFactor;
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), skyMat);
  scene.add(skyDome);

  // 2. Continuous Biome-Colored Terrain Mesh (520 x 520 extending to horizon fog)
  const size = 520;
  const segs = 140;
  const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = groundHeightAt(vx, vz);
    posAttr.setY(i, vy);

    const dAcademy = Math.hypot(vx, vz);
    const dVolcano = Math.hypot(vx - 110, vz - 105);
    const dTemple = Math.hypot(vx + 105, vz + 105);
    const dOcean = Math.hypot(vx - 15, vz - 148);

    if (dAcademy < 45) {
      tmpColor.set('#5a637a'); // Carved academy marble courtyard
    } else if (dVolcano < 58) {
      tmpColor.set(vy < -0.5 ? '#d9480f' : '#2b2024'); // Basalt & glowing fissure
    } else if (dTemple < 54) {
      tmpColor.set('#31284a'); // Arcane obsidian stone
    } else if (dOcean < 58 && vy < 0.5) {
      tmpColor.set('#c2b280'); // Golden shoreline sand
    } else if (vx > 35 && vz < 35) {
      tmpColor.set('#1f513b'); // Enchanted forest lush moss
    } else {
      tmpColor.set('#2c523e'); // Rolling verdant highlands
    }
    // Slight height shading
    tmpColor.offsetHSL(0, 0, Math.max(-0.06, Math.min(0.06, vy * 0.008)));
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.06,
    roughnessMap: textures.terrainRoughness,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 3. Realistic Animated Water Plane (Enchanted Ocean + Coastal Foam + Rain Ripples)
  const waterUniforms = {
    uTime: { value: 0 },
    uSunColor: { value: new THREE.Color('#fff1c9') },
    uRain: { value: 0 },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.y += sin(p.x * 0.25 + uTime * 1.6) * 0.14 + cos(p.z * 0.22 + uTime * 1.3) * 0.14;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunColor;
      uniform float uRain;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ripple = uRain * sin(length(fract(vWorldPos.xz * 0.65) - 0.5) * 32.0 - uTime * 12.0) * 0.12;
        vec3 n = normalize(vec3(
          sin(vWorldPos.x * 0.8 + uTime * 2.1) * 0.18 + ripple,
          1.0,
          cos(vWorldPos.z * 0.8 - uTime * 1.8) * 0.18 + ripple
        ));
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
        vec3 deepCol = vec3(0.03, 0.19, 0.36);
        vec3 shallowCol = vec3(0.08, 0.58, 0.75);
        vec3 col = mix(deepCol, shallowCol, fresnel * 0.85);
        float edgeDist = length(vUv - 0.5) * 2.0;
        float foam = smoothstep(0.86, 0.99, edgeDist + sin(vWorldPos.x * 1.6 + uTime * 2.5) * 0.03);
        col = mix(col, vec3(0.88, 0.96, 1.0), foam * 0.65);
        float glint = pow(max(dot(reflect(-normalize(vec3(0.4, 0.7, 0.2)), n), viewDir), 0.0), 36.0);
        col += uSunColor * glint * 0.8;
        gl_FragColor = vec4(col, 0.84);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(new THREE.CircleGeometry(64, 52), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(15, -1.2, 148);
  scene.add(waterMesh);

  // Enchanted Forest Lagoon Pool + Animated 3D Waterfall (x=68, z=-42)
  const waterfallUniforms = { uTime: { value: 0 } };
  const forestPool = new THREE.Mesh(new THREE.CircleGeometry(14, 32), waterMat);
  forestPool.rotation.x = -Math.PI / 2;
  forestPool.position.set(68, groundHeightAt(68, -42) + 0.12, -42);
  scene.add(forestPool);

  const wfBaseY = groundHeightAt(68, -42);
  const wfCliff = new THREE.Mesh(
    new THREE.DodecahedronGeometry(6.5, 1),
    new THREE.MeshStandardMaterial({
      map: textures.stoneAlbedo,
      normalMap: textures.stoneNormal,
      roughness: 0.88,
    }),
  );
  wfCliff.scale.set(1.4, 2.1, 0.9);
  wfCliff.position.set(68, wfBaseY + 5.5, -52);
  scene.add(wfCliff);

  const wfMat = new THREE.ShaderMaterial({
    uniforms: waterfallUniforms,
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float flow = fract(vUv.y + uTime * 1.45);
        float streak = sin(vUv.x * 28.0) * 0.15 + sin(flow * 18.0) * 0.25;
        vec3 col = mix(vec3(0.14, 0.65, 0.92), vec3(0.88, 0.97, 1.0), clamp(0.45 + streak + (1.0 - vUv.y) * 0.45, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.78);
      }
    `,
  });
  const waterfallMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 11.5, 8, 12), wfMat);
  waterfallMesh.position.set(68, wfBaseY + 5.6, -47.2);
  waterfallMesh.rotation.x = 0.18;
  scene.add(waterfallMesh);

  // 4. Volcanic Magma Pool
  const magmaMat = new THREE.MeshStandardMaterial({
    color: 0xff4500,
    emissive: 0xff5500,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });
  const magmaPool = new THREE.Mesh(new THREE.CircleGeometry(24, 32), magmaMat);
  magmaPool.rotation.x = -Math.PI / 2;
  magmaPool.position.set(110, -0.6, 105);
  scene.add(magmaPool);

  // Shared Architectural PBR Materials (Albedo + Normal + Roughness + Metalness)
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    normalMap: textures.stoneNormal,
    roughnessMap: textures.stoneRoughness,
    metalnessMap: textures.stoneMetalness,
    roughness: 0.78,
    metalness: 0.15,
  });
  const goldTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4af37,
    roughness: 0.22,
    metalness: 0.9,
    clearcoat: 0.5,
  });
  const arcaneCrystalMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.1,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0,
  });

  // 5. ARCANE ACADEMY OF AETHELGARD (Center 0, 0)
  const academyGroup = new THREE.Group();
  // Plaza platform + glowing Magic Circle
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(38, 40, 0.5, 48), stoneMat);
  plaza.position.y = -0.22;
  plaza.receiveShadow = true;
  academyGroup.add(plaza);

  const plazaCircle = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({
      map: textures.magicCircle,
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  plazaCircle.rotation.x = -Math.PI / 2;
  plazaCircle.position.y = 0.06;
  academyGroup.add(plazaCircle);
  rotatingObjects.push(plazaCircle);

  // Central Arcane Obelisk Fountain
  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 0.8, 12), stoneMat);
  fBase.position.y = 0.4;
  const fCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), arcaneCrystalMat);
  fCrystal.position.y = 3.2;
  rotatingObjects.push(fCrystal);
  academyGroup.add(fBase, fCrystal);

  // 4 Grand Academy Towers + Connecting Arches
  const buildTower = (tx: number, tz: number, height: number, spireCol: number) => {
    const tg = new THREE.Group();
    const ty = groundHeightAt(tx, tz);
    tg.position.set(tx, ty, tz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.8, height, 10), stoneMat);
    base.position.y = height / 2;
    base.castShadow = true;
    base.receiveShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.4, 1.0, 10), goldTrimMat);
    collar.position.y = height;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(4.9, 7.5, 10),
      new THREE.MeshStandardMaterial({ color: spireCol, roughness: 0.42, metalness: 0.35 }),
    );
    roof.position.y = height + 4.2;
    roof.castShadow = true;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), arcaneCrystalMat);
    gem.position.y = height + 9.2;
    rotatingObjects.push(gem);
    tg.add(base, collar, roof, gem);
    return tg;
  };

  academyGroup.add(
    buildTower(-26, -26, 18, 0x1e3a8a),
    buildTower(26, -26, 18, 0x1e3a8a),
    buildTower(-26, 26, 15, 0x312e81),
    buildTower(26, 26, 15, 0x312e81),
  );

  // Great Hall of the Academy (North side z = -34, enterable interior!)
  const greatHall = new THREE.Group();
  greatHall.position.set(0, 0, -34);
  const hallBody = new THREE.Mesh(new THREE.BoxGeometry(22, 11, 14), stoneMat);
  hallBody.position.y = 5.5;
  hallBody.castShadow = true;
  hallBody.receiveShadow = true;
  const hallRoof = new THREE.Mesh(
    new THREE.ConeGeometry(15.5, 8, 4),
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45, metalness: 0.3 }),
  );
  hallRoof.rotation.y = Math.PI / 4;
  hallRoof.position.y = 15;
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(4.6, 5.6, 0.8), goldTrimMat);
  doorFrame.position.set(0, 2.8, 7.1);
  const doorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 4.8),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 }),
  );
  doorGlow.position.set(0, 2.6, 7.55);
  greatHall.add(hallBody, hallRoof, doorFrame, doorGlow);
  academyGroup.add(greatHall);

  // Actual Explorable Academy Great Hall & Library Interior (placed at x = 0, y = 45, z = 240 in sky sanctuary chamber)
  const interiorCenter = { x: 0, y: 45, z: 240 };
  const intGroup = new THREE.Group();
  intGroup.position.set(interiorCenter.x, interiorCenter.y, interiorCenter.z);
  const intFloor = new THREE.Mesh(new THREE.BoxGeometry(28, 0.8, 28), stoneMat);
  intFloor.position.y = -0.4;
  intFloor.receiveShadow = true;
  intGroup.add(intFloor);
  // Pillars + Bookshelves + Rune Table
  for (const [px, pz] of [
    [-10, -10],
    [10, -10],
    [-10, 10],
    [10, 10],
  ]) {
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 9, 8), stoneMat);
    pil.position.set(px, 4.5, pz);
    intGroup.add(pil);
  }
  for (let b = -8; b <= 8; b += 4) {
    const shelf = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 5.5, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.7 }),
    );
    shelf.position.set(b, 2.75, -12.8);
    intGroup.add(shelf);
  }
  const intCircle = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({
      map: textures.magicCircle,
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    }),
  );
  intCircle.rotation.x = -Math.PI / 2;
  intCircle.position.y = 0.04;
  intGroup.add(intCircle);
  rotatingObjects.push(intCircle);
  // Walls (semi-open upper windows for panoramic view)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 9, 0.6), stoneMat);
  backWall.position.set(0, 4.5, -13.8);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 28), stoneMat);
  leftWall.position.set(-13.8, 4.5, 0);
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 28), stoneMat);
  rightWall.position.set(13.8, 4.5, 0);
  intGroup.add(backWall, leftWall, rightWall);
  scene.add(intGroup);

  const interiorZones = [
    {
      id: 'enter_great_hall',
      label: 'Entrar al Gran Salón de la Academia',
      doorX: 0,
      doorZ: -26,
      destX: interiorCenter.x,
      destY: interiorCenter.y + 0.5,
      destZ: interiorCenter.z + 8,
    },
    {
      id: 'exit_great_hall',
      label: 'Salir al Patio de la Academia',
      doorX: interiorCenter.x,
      doorZ: interiorCenter.z + 11,
      destX: 0,
      destY: 0.5,
      destZ: -22,
    },
  ];

  scene.add(academyGroup);

  // 6. SORCERER CITY (West -95, 35)
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI * 2) / 6;
    const cx = -95 + Math.cos(ang) * 20;
    const cz = 35 + Math.sin(ang) * 20;
    scene.add(buildTower(cx, cz, 10 + (i % 3) * 4, i % 2 === 0 ? 0x0284c7 : 0x7c3aed));
  }

  // 7. ANCIENT TEMPLE & VOID RIFT (NW -105, -105)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const px = -105 + Math.cos(a) * 22;
    const pz = -105 + Math.sin(a) * 22;
    const py = groundHeightAt(px, pz);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 12, 8), stoneMat);
    pillar.position.set(px, py + 6, pz);
    pillar.castShadow = true;
    const cap = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.9, 0),
      new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        emissive: 0xa855f7,
        emissiveIntensity: 1.3,
      }),
    );
    cap.position.set(px, py + 13, pz);
    rotatingObjects.push(cap);
    scene.add(pillar, cap);
  }

  // 8. FLOATING SKY ISLANDS (0, 22, -135)
  const floatingIslandPlatforms: Array<{ x: number; y: number; z: number; radius: number }> = [
    { x: 0, y: 22, z: -135, radius: 18 },
    { x: -24, y: 26, z: -148, radius: 10 },
    { x: 24, y: 28, z: -148, radius: 10 },
  ];
  floatingIslandPlatforms.forEach((isl, idx) => {
    const ig = new THREE.Group();
    ig.position.set(isl.x, isl.y, isl.z);
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(isl.radius, isl.radius * 0.85, 2.2, 16),
      new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.75 }),
    );
    top.position.y = -1.1;
    top.receiveShadow = true;
    const underside = new THREE.Mesh(
      new THREE.ConeGeometry(isl.radius * 0.88, isl.radius * 0.9, 10),
      stoneMat,
    );
    underside.rotation.x = Math.PI;
    underside.position.y = -isl.radius * 0.45 - 2.2;
    ig.add(top, underside);
    if (idx === 0) {
      const shrine = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.35, 10, 32), goldTrimMat);
      shrine.position.y = 4.6;
      ig.add(shrine);
      rotatingObjects.push(shrine);
    }
    scene.add(ig);
  });

  // 8b. Cosmic Exterior Dimension Panorama (Orbiting Ringed Planets, Moons & Nebulas)
  const cosmicGroup = new THREE.Group();
  cosmicGroup.position.set(0, 62, -185);
  const planet1 = new THREE.Mesh(
    new THREE.SphereGeometry(11, 24, 24),
    new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      emissive: 0x312e81,
      emissiveIntensity: 0.65,
      roughness: 0.5,
    }),
  );
  const planetRing = new THREE.Mesh(
    new THREE.RingGeometry(15, 22, 42),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  planetRing.rotation.x = Math.PI / 2.6;
  planet1.add(planetRing);
  rotatingObjects.push(planet1);

  const nebulaMoon = new THREE.Mesh(
    new THREE.SphereGeometry(5.5, 20, 20),
    new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0x9d174d,
      emissiveIntensity: 0.75,
      roughness: 0.4,
    }),
  );
  nebulaMoon.position.set(-48, 12, 18);
  cosmicGroup.add(planet1, nebulaMoon);
  scene.add(cosmicGroup);

  // 9. PORTALS (Custom GLSL Swirling Vortex Shader)
  const portalUniforms = { uTime: { value: 0 } };
  const createPortal = (
    id: string,
    label: string,
    x: number,
    y: number,
    z: number,
    destX: number,
    destY: number,
    destZ: number,
    colorHex: string,
  ) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.24, 10, 28), goldTrimMat);
    arch.position.y = 2.5;
    const vortexMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: portalUniforms.uTime,
        uColor: { value: new THREE.Color(colorHex) },
      },
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          float r = length(p) * 2.0;
          float a = atan(p.y, p.x);
          float swirl = sin(a * 5.0 - r * 12.0 + uTime * 4.5) * 0.5 + 0.5;
          float alpha = smoothstep(1.0, 0.2, r) * (0.55 + 0.45 * swirl);
          vec3 col = mix(uColor, vec3(1.0), swirl * 0.45);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const vortex = new THREE.Mesh(new THREE.CircleGeometry(2.1, 24), vortexMat);
    vortex.position.y = 2.5;
    g.add(arch, vortex);
    scene.add(g);
    portals.push({ id, label, x, y, z, destX, destY, destZ, mesh: g });
  };

  createPortal(
    'portal_sky',
    'Portal a Islas Flotantes Celestiales',
    0,
    groundHeightAt(0, -48),
    -48,
    0,
    22.5,
    -130,
    '#fde047',
  );
  createPortal(
    'portal_sky_return',
    'Regresar a la Academia Arcana',
    0,
    22,
    -122,
    0,
    0.5,
    -42,
    '#38bdf8',
  );
  createPortal(
    'portal_housing',
    'Portal al Santuario Privado (Vivienda)',
    -28,
    groundHeightAt(-28, 22),
    22,
    -65,
    1.8,
    120,
    '#4ade80',
  );

  // 10. INSTANCED ENCHANTED FOREST TREES (with onBeforeCompile Wind Sway!) & CRYSTALS
  const treeCount = 120;
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 4.2, 7);
  trunkGeo.translate(0, 2.1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x452c1e, roughness: 0.9 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);

  const canopyGeo = new THREE.ConeGeometry(2.4, 5.2, 8);
  canopyGeo.translate(0, 5.6, 0);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
  canopyMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    foliageShaders.push(shader);
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float swayMask = max(0.0, (position.y - 3.0) * 0.25);
      transformed.x += sin(uTime * 1.8 + position.z) * 0.14 * swayMask;
      `,
    );
  };
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  let tIdx = 0;
  for (let i = 0; i < 260 && tIdx < treeCount; i++) {
    const ang = i * 2.39996;
    const rad = 48 + (i % 15) * 9.5;
    const tx = Math.cos(ang) * rad;
    const tz = Math.sin(ang) * rad;
    if (Math.hypot(tx - 110, tz - 105) < 42) continue; // avoid magma
    if (Math.hypot(tx - 15, tz - 148) < 50) continue; // avoid ocean
    if (Math.hypot(tx + 65, tz - 120) < 22) continue; // avoid housing plot
    const ty = groundHeightAt(tx, tz);
    if (ty < -0.2) continue;

    const sc = 0.85 + Math.random() * 0.35; // +-15% variation
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(tIdx, dummy.matrix);
    canopyInst.setMatrixAt(tIdx, dummy.matrix);

    const isEnchanted = tx > 30 && tz < 30;
    cTmp.set(isEnchanted ? '#10b981' : '#166534').offsetHSL(
      (Math.random() - 0.5) * 0.06,
      0,
      (Math.random() - 0.5) * 0.08,
    );
    canopyInst.setColorAt(tIdx, cTmp);
    tIdx++;
  }
  trunkInst.count = tIdx;
  canopyInst.count = tIdx;
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.castShadow = true;
  canopyInst.castShadow = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  scene.add(trunkInst, canopyInst);

  // Instanced Rocks
  const rockCount = 65;
  const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  for (let i = 0; i < rockCount; i++) {
    const a = i * 1.9;
    const r = 46 + (i % 18) * 8;
    const rx = Math.cos(a) * r;
    const rz = Math.sin(a) * r;
    const ry = groundHeightAt(rx, rz);
    dummy.position.set(rx, ry + 0.3, rz);
    dummy.rotation.set(Math.random(), Math.random(), Math.random());
    dummy.scale.set(0.8 + Math.random() * 0.8, 0.6 + Math.random() * 0.6, 0.8 + Math.random() * 0.8);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
    cTmp.set('#475569').offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
    rockInst.setColorAt(i, cTmp);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // 11. DESTRUCTIBLE ARCANE CRYSTALS
  const crystalPositions = [
    [22, 16],
    [-22, -18],
    [72, -22],
    [88, 72],
    [-82, -78],
    [-72, 42],
  ];
  crystalPositions.forEach(([cx, cz], idx) => {
    const cy = groundHeightAt(cx, cz);
    const mat = arcaneCrystalMat.clone();
    mat.color.setHex(idx % 2 === 0 ? 0xec4899 : 0x38bdf8);
    mat.emissive.setHex(idx % 2 === 0 ? 0xbe185d : 0x0284c7);
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), mat);
    mesh.position.set(cx, cy + 1.4, cz);
    mesh.castShadow = true;
    scene.add(mesh);
    rotatingObjects.push(mesh);
    destructibles.push({
      id: `crystal_${idx}`,
      x: cx,
      y: cy + 1.4,
      z: cz,
      hp: 80,
      maxHp: 80,
      respawnTimer: 0,
      mesh,
    });
  });

  // 12. TREASURE CHESTS
  const chestCoords = [
    [32, -12],
    [95, -52],
    [-95, -90],
    [92, 118],
    [-110, 40],
  ];
  chestCoords.forEach(([cx, cz], idx) => {
    const cy = groundHeightAt(cx, cz);
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.7, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 }),
    );
    box.position.y = 0.35;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.28, 0.86), goldTrimMat);
    lid.position.y = 0.82;
    cg.add(box, lid);
    scene.add(cg);
    chests.push({ id: `chest_${idx}`, x: cx, y: cy, z: cz, opened: false, lid, group: cg });
  });

  // 13. PLAYER HOUSING GROUP
  const housingGroup = new THREE.Group();
  scene.add(housingGroup);

  // 14. AMBIENT LIVING WORLD: Falling Leaves / Ash + Animated Butterflies + Soaring Sky Birds
  const leafCount = 160;
  const leafPos = new Float32Array(leafCount * 3);
  const ambientLeafVelocities = new Float32Array(leafCount * 3);
  for (let i = 0; i < leafCount; i++) {
    leafPos[i * 3] = (Math.random() - 0.5) * 140;
    leafPos[i * 3 + 1] = 1.5 + Math.random() * 14;
    leafPos[i * 3 + 2] = (Math.random() - 0.5) * 140;
    ambientLeafVelocities[i * 3] = 0.8 + Math.random() * 1.4;
    ambientLeafVelocities[i * 3 + 1] = -(0.5 + Math.random() * 0.7);
    ambientLeafVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
  }
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.BufferAttribute(leafPos, 3));
  const ambientLeaves = new THREE.Points(
    leafGeo,
    new THREE.PointsMaterial({
      size: 0.42,
      map: textures.leafSprite,
      color: 0x4ade80,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
  );
  scene.add(ambientLeaves);

  const butterflies: WorldDynamicRefs['butterflies'] = [];
  const bfColors = [0x38bdf8, 0xf472b6, 0xfbbf24, 0xc084fc];
  for (let i = 0; i < 18; i++) {
    const bx = (i < 10 ? 0 : 72) + (Math.random() - 0.5) * 40;
    const bz = (i < 10 ? 0 : -24) + (Math.random() - 0.5) * 40;
    const by = groundHeightAt(bx, bz) + 1.4 + Math.random() * 1.5;
    const bMat = new THREE.MeshBasicMaterial({
      map: textures.butterflySprite,
      color: bfColors[i % bfColors.length],
      transparent: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide,
    });
    const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.35), bMat);
    const bg = new THREE.Group();
    bg.add(wing);
    bg.position.set(bx, by, bz);
    scene.add(bg);
    butterflies.push({ group: bg, baseX: bx, baseY: by, baseZ: bz, phase: Math.random() * 10 });
  }

  const birds: WorldDynamicRefs['birds'] = [];
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  for (let i = 0; i < 10; i++) {
    const bg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 5), birdMat);
    body.rotation.x = Math.PI / 2;
    const wL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.03, 0.25), birdMat);
    wL.position.x = -0.35;
    const wR = wL.clone();
    wR.position.x = 0.35;
    bg.add(body, wL, wR);
    scene.add(bg);
    birds.push({
      group: bg,
      radius: 36 + (i % 4) * 18,
      height: 28 + (i % 3) * 8,
      speed: 0.18 + (i % 3) * 0.06,
      angle: (i * Math.PI * 2) / 10,
    });
  }

  return {
    skyUniforms,
    waterUniforms,
    waterfallUniforms,
    portalUniforms,
    foliageShaders,
    rotatingObjects,
    butterflies,
    birds,
    ambientLeaves,
    ambientLeafVelocities,
    portals,
    chests,
    destructibles,
    housingGroup,
    floatingIslandPlatforms,
    interiorZones,
  };
}

export function rebuildHousingStructures(
  housingGroup: THREE.Group,
  structures: HousingStructure[],
) {
  while (housingGroup.children.length > 0) {
    const ch = housingGroup.children[0];
    housingGroup.remove(ch);
    ch.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material?.dispose();
      }
    });
  }

  structures.forEach((st) => {
    const g = new THREE.Group();
    const gy = groundHeightAt(st.x, st.z);
    g.position.set(st.x, gy, st.z);
    g.rotation.y = st.rotation;

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.75 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(st.color),
      emissive: new THREE.Color(st.color),
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });

    if (st.type === 'torre') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 8, 8), wallMat);
      body.position.y = 4;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.7, 3.6, 8), accentMat);
      roof.position.y = 9.8;
      g.add(body, roof);
    } else if (st.type === 'casa' || st.type === 'biblioteca' || st.type === 'laboratorio') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.6, 4.8), wallMat);
      body.position.y = 1.8;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.6, 4), accentMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 4.9;
      g.add(body, roof);
    } else if (st.type === 'jardin') {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.4, 0.35, 14),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 }),
      );
      ring.position.y = 0.18;
      const lotus = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), accentMat);
      lotus.position.y = 1.2;
      g.add(ring, lotus);
    } else if (st.type === 'trofeo') {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.5, 8), wallMat);
      ped.position.y = 0.75;
      const cup = new THREE.Mesh(new THREE.TorusKnotGeometry(0.5, 0.14, 32, 8), accentMat);
      cup.position.y = 2.2;
      g.add(ped, cup);
    } else {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.2, 8, 24), accentMat);
      arch.position.y = 2.0;
      g.add(arch);
    }

    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    housingGroup.add(g);
  });
}
