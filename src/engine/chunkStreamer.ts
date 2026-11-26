import * as THREE from 'three';
import { groundHeightAt } from '../data/worldData';
import { GraphicsQuality } from '../types/game';
import { ProceduralTexturePack } from './proceduralTextures';

const CHUNK_SIZE = 54;

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export class WorldChunkStreamer {
  private scene: THREE.Scene;
  private textures: ProceduralTexturePack;
  private loaded = new Map<string, THREE.Group>();
  private lastCx = 9999;
  private lastCz = 9999;
  private radiusChunks = 2;

  constructor(scene: THREE.Scene, textures: ProceduralTexturePack) {
    this.scene = scene;
    this.textures = textures;
  }

  public setQuality(q: GraphicsQuality) {
    this.radiusChunks = q === 'bajo' ? 1 : 2;
    this.lastCx = 9999; // force refresh
  }

  public update(playerX: number, playerZ: number, elapsed: number) {
    const cx = Math.floor(playerX / CHUNK_SIZE);
    const cz = Math.floor(playerZ / CHUNK_SIZE);

    // Subtle animation on floating mushrooms/crystals/villagers inside visible chunks
    for (const grp of this.loaded.values()) {
      grp.children.forEach((ch) => {
        if (ch.userData.spin) ch.rotation.y += 0.012;
        if (ch.userData.bob) {
          ch.position.y = (ch.userData.baseY as number) + Math.sin(elapsed * 2.2 + (ch.userData.phase as number)) * 0.25;
        }
      });
    }

    if (cx === this.lastCx && cz === this.lastCz) return;
    this.lastCx = cx;
    this.lastCz = cz;

    const needed = new Set<string>();
    for (let dx = -this.radiusChunks; dx <= this.radiusChunks; dx++) {
      for (let dz = -this.radiusChunks; dz <= this.radiusChunks; dz++) {
        const key = `${cx + dx},${cz + dz}`;
        needed.add(key);
        if (!this.loaded.has(key)) {
          const grp = this.buildChunk(cx + dx, cz + dz);
          this.loaded.set(key, grp);
          this.scene.add(grp);
        }
      }
    }

    for (const [key, grp] of this.loaded.entries()) {
      if (!needed.has(key)) {
        this.scene.remove(grp);
        grp.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            const m = o as THREE.Mesh;
            m.geometry?.dispose();
            if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
            else m.material?.dispose();
          }
        });
        this.loaded.delete(key);
      }
    }
  }

  private buildChunk(cx: number, cz: number): THREE.Group {
    const g = new THREE.Group();
    const minX = cx * CHUNK_SIZE;
    const minZ = cz * CHUNK_SIZE;
    const centerX = minX + CHUNK_SIZE * 0.5;
    const centerZ = minZ + CHUNK_SIZE * 0.5;

    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.textures.stoneAlbedo,
      normalMap: this.textures.stoneNormal,
      roughnessMap: this.textures.stoneRoughness,
      roughness: 0.82,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodAlbedo,
      normalMap: this.textures.woodNormal,
      roughness: 0.78,
    });

    // Regional chunk decoration based on proximity to biomes
    const dAcademy = Math.hypot(centerX, centerZ);
    const dCity = Math.hypot(centerX + 95, centerZ - 35);
    const dForest = Math.hypot(centerX - 82, centerZ + 42);
    const dSky = Math.hypot(centerX, centerZ + 140);

    // 1. Academy Gardens & Arcane Lanterns
    if (dAcademy < 60) {
      for (let i = 0; i < 4; i++) {
        const h = hash2D(cx * 7 + i, cz * 13 + i);
        const lx = minX + 8 + h * (CHUNK_SIZE - 16);
        const lz = minZ + 8 + hash2D(cx * 3 + i, cz * 5) * (CHUNK_SIZE - 16);
        if (Math.hypot(lx, lz) < 12) continue;
        const ly = groundHeightAt(lx, lz);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 3.2, 8), stoneMat);
        post.position.set(lx, ly + 1.6, lz);
        const lantern = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28, 0),
          new THREE.MeshStandardMaterial({
            color: 0xfde047,
            emissive: 0xfbbf24,
            emissiveIntensity: 1.8,
          }),
        );
        lantern.position.set(lx, ly + 3.45, lz);
        lantern.userData.spin = true;
        g.add(post, lantern);
      }
    }

    // 2. Sorcerer City Market Stalls & Lamps
    if (dCity < 65) {
      for (let i = 0; i < 3; i++) {
        const sx = minX + 12 + hash2D(cx + i, cz * 11) * (CHUNK_SIZE - 24);
        const sz = minZ + 12 + hash2D(cx * 9, cz + i) * (CHUNK_SIZE - 24);
        const sy = groundHeightAt(sx, sz);
        const awningColors = [0xdc2626, 0x0284c7, 0x9333ea, 0xd97706];
        const stall = new THREE.Group();
        stall.position.set(sx, sy, sz);
        const counter = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.9, 1.3), woodMat);
        counter.position.y = 0.45;
        const canopy = new THREE.Mesh(
          new THREE.BoxGeometry(3.1, 0.16, 1.7),
          new THREE.MeshStandardMaterial({
            color: awningColors[(Math.abs(cx + cz + i)) % awningColors.length],
            roughness: 0.75,
          }),
        );
        canopy.position.y = 2.35;
        canopy.rotation.x = 0.12;
        stall.add(counter, canopy);
        g.add(stall);
      }
    }

    // 3. Enchanted Forest Bioluminescent Mushrooms, Wildflowers & Tree Roots
    if (dForest < 85 || (dAcademy > 48 && Math.hypot(centerX - 15, centerZ - 148) > 65)) {
      const shroomMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.25,
        roughness: 0.35,
      });
      const flowerColors = [0xf472b6, 0xfbbf24, 0xc084fc, 0x60a5fa];
      for (let i = 0; i < 6; i++) {
        const fx = minX + 4 + hash2D(cx * 17 + i, cz * 19) * (CHUNK_SIZE - 8);
        const fz = minZ + 4 + hash2D(cx * 23, cz * 29 + i) * (CHUNK_SIZE - 8);
        const fy = groundHeightAt(fx, fz);
        if (fy < -0.1) continue;

        if (i % 2 === 0) {
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.25, 8), shroomMat);
          cap.position.set(fx, fy + 0.42, fz);
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.36, 6), stoneMat);
          stem.position.set(fx, fy + 0.18, fz);
          g.add(cap, stem);
        } else {
          const fl = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.16, 0),
            new THREE.MeshStandardMaterial({
              color: flowerColors[i % flowerColors.length],
              emissive: flowerColors[i % flowerColors.length],
              emissiveIntensity: 0.25,
            }),
          );
          fl.position.set(fx, fy + 0.18, fz);
          g.add(fl);
        }
      }
    }

    // 4. Floating Sky / Cosmic Rift Monoliths & Asteroids
    if (dSky < 80) {
      for (let i = 0; i < 3; i++) {
        const ax = minX + 10 + hash2D(cx + i * 3, cz) * (CHUNK_SIZE - 20);
        const az = minZ + 10 + hash2D(cx, cz + i * 5) * (CHUNK_SIZE - 20);
        const ay = 26 + hash2D(cx + i, cz + i) * 14;
        const asteroid = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 + i * 0.4, 0), stoneMat);
        asteroid.position.set(ax, ay, az);
        asteroid.userData.bob = true;
        asteroid.userData.baseY = ay;
        asteroid.userData.phase = i * 2.1;
        asteroid.userData.spin = true;
        g.add(asteroid);
      }
    }

    return g;
  }

  public dispose() {
    for (const grp of this.loaded.values()) {
      this.scene.remove(grp);
    }
    this.loaded.clear();
  }
}
