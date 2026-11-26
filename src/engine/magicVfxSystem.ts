import * as THREE from 'three';
import { groundHeightAt } from '../data/worldData';
import { ProceduralTexturePack } from './proceduralTextures';

interface ManagedVfxEffect {
  group: THREE.Group;
  life: number;
  maxLife: number;
  update: (dt: number, elapsed: number, progress: number) => void;
}

export interface MagicVfxCallbacks {
  onFreezeWaterPatch?: (x: number, z: number, radius: number) => void;
}

function classifySchool(schoolId: string):
  | 'fire'
  | 'ice'
  | 'lightning'
  | 'water'
  | 'earth'
  | 'air'
  | 'light'
  | 'void'
  | 'cosmic'
  | 'arcane' {
  if (['fuego', 'lava', 'infernal', 'apocalipsis', 'plasma', 'sangre'].includes(schoolId)) {
    return 'fire';
  }
  if (['hielo', 'cristal'].includes(schoolId)) return 'ice';
  if (['rayo', 'sonido', 'magnetismo'].includes(schoolId)) return 'lightning';
  if (['agua', 'veneno'].includes(schoolId)) return 'water';
  if (['tierra', 'metal', 'arena', 'madera', 'naturaleza'].includes(schoolId)) return 'earth';
  if (['aire', 'gravitatoria', 'telequinesis'].includes(schoolId)) return 'air';
  if (['luz', 'celestial', 'dioses', 'curacion', 'sagrada'].includes(schoolId)) return 'light';
  if (['oscuridad', 'vacio', 'necromancia', 'sombras', 'caos'].includes(schoolId)) return 'void';
  if (
    [
      'energia_cosmica',
      'universo',
      'realidad',
      'infinito',
      'tiempo',
      'destino',
      'dimensional',
      'astral',
    ].includes(schoolId)
  ) {
    return 'cosmic';
  }
  return 'arcane';
}

export class MagicVfxSystem {
  private scene: THREE.Scene;
  private textures: ProceduralTexturePack;
  private active: ManagedVfxEffect[] = [];
  private decals: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  private waterFreezePatches: Array<{ mesh: THREE.Mesh; x: number; z: number; radius: number; life: number }> = [];

  constructor(scene: THREE.Scene, textures: ProceduralTexturePack) {
    this.scene = scene;
    this.textures = textures;
  }

  public isPointOverWater(x: number, z: number): boolean {
    const distOcean = Math.hypot(x - 15, z - 148);
    if (distOcean < 62 && groundHeightAt(x, z) < -0.5) return true;
    // Also check forest river/waterfall pool around (68, -42)
    if (Math.hypot(x - 68, z + 42) < 15) return true;
    return false;
  }

  public hasIcePatchAt(x: number, z: number): boolean {
    return this.waterFreezePatches.some((p) => Math.hypot(x - p.x, z - p.z) <= p.radius);
  }

  private spawnGroundDecal(x: number, z: number, radius: number, kind: 'scorch' | 'frost') {
    if (this.decals.length > 26) {
      const old = this.decals.shift()!;
      this.scene.remove(old.mesh);
      old.mesh.geometry.dispose();
      (old.mesh.material as THREE.Material).dispose();
    }
    const y = groundHeightAt(x, z) + 0.08;
    const mat = new THREE.MeshBasicMaterial({
      map: kind === 'scorch' ? this.textures.scorchDecal : this.textures.frostDecal,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.decals.push({ mesh, life: 12, maxLife: 12 });
  }

  public spawnSteamCloud(pos: THREE.Vector3) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const puffs: THREE.Mesh[] = [];
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.95,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.6 + Math.random() * 0.5, 8, 8), mat);
      m.position.set((Math.random() - 0.5) * 3.5, Math.random() * 1.2, (Math.random() - 0.5) * 3.5);
      g.add(m);
      puffs.push(m);
    }
    this.scene.add(g);
    this.active.push({
      group: g,
      life: 2.2,
      maxLife: 2.2,
      update: (dt, _el, p) => {
        puffs.forEach((pf, idx) => {
          pf.position.y += dt * (2.6 + (idx % 3) * 0.5);
          pf.scale.addScalar(dt * 0.85);
        });
        mat.opacity = 0.55 * (1 - p);
      },
    });
  }

  public spawnSchoolImpact(
    pos: THREE.Vector3,
    schoolId: string,
    colorHex: string,
    radius = 4.5,
  ) {
    const family = classifySchool(schoolId);
    const color = new THREE.Color(colorHex);
    const overWater = this.isPointOverWater(pos.x, pos.z);

    if (overWater && family === 'fire') {
      this.spawnSteamCloud(pos);
    } else if (overWater && family === 'ice') {
      // Freeze water into glowing crystalline ice platform!
      const iceMat = new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        roughness: 0.12,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.88,
      });
      const patch = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.95, radius * 1.05, 0.35, 16),
        iceMat,
      );
      patch.position.set(pos.x, -1.05, pos.z);
      this.scene.add(patch);
      this.waterFreezePatches.push({
        mesh: patch,
        x: pos.x,
        z: pos.z,
        radius: radius * 0.95,
        life: 16,
      });
    }

    const g = new THREE.Group();
    g.position.copy(pos);

    if (family === 'fire') {
      if (!overWater) this.spawnGroundDecal(pos.x, pos.z, Math.min(5, radius), 'scorch');
      // Volumetric rising flame cone + smoke ring
      const flameMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uAlpha: { value: 1 },
          uColor: { value: color },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            p.x += sin(uTime * 12.0 + p.y * 3.0) * 0.22 * uv.y;
            p.z += cos(uTime * 11.0 + p.y * 2.5) * 0.22 * uv.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uAlpha;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float flicker = 0.65 + 0.35 * sin(uTime * 18.0 + vUv.y * 12.0 + vUv.x * 8.0);
            vec3 core = mix(uColor, vec3(1.0, 0.95, 0.55), (1.0 - vUv.y) * 0.75);
            float a = (1.0 - vUv.y) * flicker * uAlpha;
            gl_FragColor = vec4(core, a);
          }
        `,
      });
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 0.55, radius * 1.35, 16, 6, true),
        flameMat,
      );
      cone.position.y = radius * 0.65;
      const smokeMat = new THREE.MeshStandardMaterial({
        color: 0x1c1917,
        roughness: 1,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const smokeGroup = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const sm = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.22, 8, 8), smokeMat);
        sm.position.set(
          Math.cos((i * Math.PI) / 3) * radius * 0.35,
          radius * 0.9,
          Math.sin((i * Math.PI) / 3) * radius * 0.35,
        );
        smokeGroup.add(sm);
      }
      g.add(cone, smokeGroup);
      this.scene.add(g);
      this.active.push({
        group: g,
        life: 1.05,
        maxLife: 1.05,
        update: (dt, elapsed, p) => {
          flameMat.uniforms.uTime.value = elapsed;
          flameMat.uniforms.uAlpha.value = 1 - p;
          cone.scale.set(1 + p * 0.4, 1 + p * 0.65, 1 + p * 0.4);
          smokeGroup.position.y += dt * 3.8;
          smokeGroup.scale.addScalar(dt * 0.7);
          smokeMat.opacity = Math.max(0, 0.5 * (1 - p));
        },
      });
      return;
    }

    if (family === 'ice') {
      if (!overWater) this.spawnGroundDecal(pos.x, pos.z, Math.min(5, radius), 'frost');
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        emissive: color,
        emissiveIntensity: 0.75,
        roughness: 0.08,
        metalness: 0.15,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.88,
      });
      for (let i = 0; i < 9; i++) {
        const a = (i * Math.PI * 2) / 9;
        const r = i === 0 ? 0 : radius * (0.28 + (i % 3) * 0.18);
        const h = (i === 0 ? 2.8 : 1.7) * (0.8 + Math.random() * 0.5);
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.32, h, 5), crystalMat);
        spike.position.set(Math.cos(a) * r, h * 0.45, Math.sin(a) * r);
        spike.rotation.z = (i === 0 ? 0 : Math.cos(a) * 0.25);
        spike.rotation.x = (i === 0 ? 0 : Math.sin(a) * 0.25);
        g.add(spike);
      }
      g.scale.set(1, 0.1, 1);
      this.scene.add(g);
      this.active.push({
        group: g,
        life: 1.4,
        maxLife: 1.4,
        update: (_dt, _el, p) => {
          const grow = p < 0.2 ? p / 0.2 : 1;
          g.scale.y = grow;
          crystalMat.opacity = p > 0.65 ? (1 - p) / 0.35 : 0.88;
        },
      });
      return;
    }

    if (family === 'lightning') {
      // Recursive branching 3D sky lightning arcs
      const boltMat = new THREE.LineBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 1,
      });
      for (let b = 0; b < 4; b++) {
        const pts: THREE.Vector3[] = [];
        let cx = (Math.random() - 0.5) * 2;
        let cz = (Math.random() - 0.5) * 2;
        for (let s = 0; s <= 10; s++) {
          const frac = s / 10;
          pts.push(new THREE.Vector3(cx, (1 - frac) * 18, cz));
          cx += (Math.random() - 0.5) * 2.2;
          cz += (Math.random() - 0.5) * 2.2;
        }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        g.add(new THREE.Line(geo, boltMat));
      }
      const arcRing = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.5, 0.08, 6, 20),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }),
      );
      arcRing.rotation.x = Math.PI / 2;
      arcRing.position.y = 0.25;
      g.add(arcRing);
      this.scene.add(g);
      this.active.push({
        group: g,
        life: 0.5,
        maxLife: 0.5,
        update: (dt, _el, p) => {
          g.rotation.y += dt * 14;
          boltMat.opacity = 1 - p;
          arcRing.scale.setScalar(1 + p * 1.4);
        },
      });
      return;
    }

    if (family === 'earth') {
      const rockMat = new THREE.MeshStandardMaterial({
        map: this.textures.stoneAlbedo,
        normalMap: this.textures.stoneNormal,
        color: color.clone().lerp(new THREE.Color('#78716c'), 0.65),
        roughness: 0.9,
      });
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const r = i === 0 ? 0.2 : radius * 0.45;
        const pil = new THREE.Mesh(new THREE.DodecahedronGeometry(i === 0 ? 1.0 : 0.68, 0), rockMat);
        pil.scale.set(0.85, 2.2, 0.85);
        pil.position.set(Math.cos(a) * r, 0.6, Math.sin(a) * r);
        pil.rotation.set(Math.random() * 0.3, a, Math.random() * 0.3);
        g.add(pil);
      }
      g.position.y -= 1.8;
      this.scene.add(g);
      this.active.push({
        group: g,
        life: 1.5,
        maxLife: 1.5,
        update: (dt, _el, p) => {
          if (p < 0.22) g.position.y += dt * 10;
          else if (p > 0.72) g.position.y -= dt * 6;
        },
      });
      return;
    }

    if (family === 'air') {
      // Multi-ring spinning 3D Tornado Vortex
      const vortexMat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        wireframe: true,
        transparent: true,
        opacity: 0.68,
      });
      for (let i = 0; i < 7; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.45 + i * 0.38, 0.06, 6, 20),
          vortexMat,
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.4 + i * 0.95;
        g.add(ring);
      }
      this.scene.add(g);
      this.active.push({
        group: g,
        life: 1.35,
        maxLife: 1.35,
        update: (dt, _el, p) => {
          g.rotation.y += dt * 15;
          g.scale.setScalar(0.8 + p * 0.55);
          vortexMat.opacity = 0.68 * (1 - p);
        },
      });
      return;
    }

    if (family === 'void') {
      // Writhing 3D Shadow Tentacles emerging from dark sphere
      const tentacleMat = new THREE.MeshStandardMaterial({
        color: 0x090414,
        emissive: color,
        emissiveIntensity: 0.75,
        roughness: 0.3,
      });
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(Math.cos(a) * radius * 0.3, 1.4, Math.sin(a) * radius * 0.3),
          new THREE.Vector3(Math.cos(a + 0.4) * radius * 0.45, 2.8, Math.sin(a + 0.4) * radius * 0.45),
          new THREE.Vector3(Math.cos(a + 0.1) * radius * 0.25, 3.8, Math.sin(a + 0.1) * radius * 0.25),
        ]);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.18, 6, false), tentacleMat);
        g.add(tube);
      }
      this.scene.add(g);
      this.active.push({
        group: g,
        life: 1.3,
        maxLife: 1.3,
        update: (dt, _el, p) => {
          g.rotation.y += dt * 3.5;
          const s = p < 0.25 ? p / 0.25 : 1 - (p - 0.25) / 0.75;
          g.scale.setScalar(Math.max(0.05, s));
        },
      });
      return;
    }

    if (family === 'cosmic') {
      // Spiral 3D Nebula Galaxy + Orbiting Stars
      const galPts = new Float32Array(90 * 3);
      for (let i = 0; i < 90; i++) {
        const arm = i % 3;
        const dist = (i / 90) * radius;
        const ang = dist * 1.4 + (arm * Math.PI * 2) / 3;
        galPts[i * 3] = Math.cos(ang) * dist;
        galPts[i * 3 + 1] = 0.6 + (Math.random() - 0.5) * 0.9;
        galPts[i * 3 + 2] = Math.sin(ang) * dist;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(galPts, 3));
      const pMat = new THREE.PointsMaterial({
        size: 0.55,
        map: this.textures.sparkSprite,
        color,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const stars = new THREE.Points(pGeo, pMat);
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.65, 1),
        new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true }),
      );
      core.position.y = 0.9;
      g.add(stars, core);
      this.scene.add(g);
      this.active.push({
        group: g,
        life: 1.5,
        maxLife: 1.5,
        update: (dt, _el, p) => {
          g.rotation.y += dt * 4.2;
          core.rotation.x += dt * 5;
          pMat.opacity = 1 - p;
        },
      });
      return;
    }

    if (family === 'light') {
      // Sacred Sky Beam + Halo Rings
      const beamMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.28, radius * 0.45, 22, 16, 1, true),
        beamMat,
      );
      beam.position.y = 11;
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.4, radius * 0.72, 24),
        beamMat,
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.25;
      g.add(beam, halo);
      this.scene.add(g);
      this.active.push({
        group: g,
        life: 1.15,
        maxLife: 1.15,
        update: (dt, _el, p) => {
          g.rotation.y += dt * 3;
          beamMat.opacity = 0.72 * (1 - p);
          halo.scale.setScalar(1 + p * 0.5);
        },
      });
      return;
    }

    // Water / Arcane default detailed vortex + runes
    const runeMat = new THREE.MeshBasicMaterial({
      map: this.textures.magicCircle,
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(radius * 1.8, radius * 1.8), runeMat);
    rune.rotation.x = -Math.PI / 2;
    rune.position.y = 0.2;
    g.add(rune);
    this.scene.add(g);
    this.active.push({
      group: g,
      life: 0.95,
      maxLife: 0.95,
      update: (dt, _el, p) => {
        rune.rotation.z += dt * 4;
        rune.scale.setScalar(0.6 + p * 0.65);
        runeMat.opacity = 0.9 * (1 - p);
      },
    });
  }

  public step(dt: number, elapsed: number) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i];
      fx.life -= dt;
      const progress = THREE.MathUtils.clamp(1 - fx.life / fx.maxLife, 0, 1);
      fx.update(dt, elapsed, progress);
      if (fx.life <= 0) {
        this.scene.remove(fx.group);
        fx.group.traverse((o) => {
          if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) {
            const obj = o as THREE.Mesh;
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material?.dispose();
          }
        });
        this.active.splice(i, 1);
      }
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.life -= dt;
      if (d.life < 3) {
        (d.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (d.life / 3) * 0.9);
      }
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        d.mesh.geometry.dispose();
        (d.mesh.material as THREE.Material).dispose();
        this.decals.splice(i, 1);
      }
    }

    for (let i = this.waterFreezePatches.length - 1; i >= 0; i--) {
      const p = this.waterFreezePatches[i];
      p.life -= dt;
      if (p.life < 2.5) {
        (p.mesh.material as THREE.MeshPhysicalMaterial).opacity = Math.max(0, (p.life / 2.5) * 0.88);
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.waterFreezePatches.splice(i, 1);
      }
    }
  }

  public dispose() {
    this.active.forEach((fx) => this.scene.remove(fx.group));
    this.active = [];
    this.decals.forEach((d) => this.scene.remove(d.mesh));
    this.decals = [];
    this.waterFreezePatches.forEach((p) => this.scene.remove(p.mesh));
    this.waterFreezePatches = [];
  }
}
