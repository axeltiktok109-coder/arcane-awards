import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { groundHeightAt } from '../data/worldData';
import { ProceduralTexturePack } from './proceduralTextures';

export interface DynamicPhysicsProp {
  id: string;
  kind: 'crate' | 'barrel' | 'pillar' | 'boulder';
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
  hp: number;
  maxHp: number;
  broken: boolean;
  respawnTimer: number;
  spawnPos: { x: number; y: number; z: number };
}

interface PhysicsDebris {
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
  life: number;
}

export class PhysicsWorldManager {
  private rapier: typeof RAPIER | null = null;
  private world: RAPIER.World | null = null;
  private scene: THREE.Scene;
  private textures: ProceduralTexturePack;
  private props: DynamicPhysicsProp[] = [];
  private debris: PhysicsDebris[] = [];
  private staticGroup = new THREE.Group();
  private ready = false;
  private disposed = false;

  constructor(scene: THREE.Scene, textures: ProceduralTexturePack) {
    this.scene = scene;
    this.textures = textures;
    this.scene.add(this.staticGroup);
    void this.initAsync();
  }

  private async initAsync() {
    try {
      await RAPIER.init();
      if (this.disposed) return;
      this.rapier = RAPIER;
      this.world = new RAPIER.World({ x: 0, y: -22.0, z: 0 });
      this.buildStaticWorldColliders();
      this.spawnInteractiveProps();
      this.ready = true;
    } catch (err) {
      console.warn('[PhysicsWorld] Rapier init skipped:', err);
    }
  }

  public isReady(): boolean {
    return this.ready && this.world !== null;
  }

  public getActiveBodyCount(): number {
    if (!this.world) return 0;
    return this.props.filter((p) => !p.broken).length + this.debris.length;
  }

  private buildStaticWorldColliders() {
    if (!this.world || !this.rapier) return;
    const R = this.rapier;

    // 1. Continuous Terrain Heightfield matching worldData.ts groundHeightAt (520x520)
    const nRows = 64;
    const nCols = 64;
    const heights = new Float32Array((nRows + 1) * (nCols + 1));
    const size = 500;
    for (let r = 0; r <= nRows; r++) {
      for (let c = 0; c <= nCols; c++) {
        const x = (r / nRows - 0.5) * size;
        const z = (c / nCols - 0.5) * size;
        heights[r * (nCols + 1) + c] = groundHeightAt(x, z);
      }
    }
    const hfBody = this.world.createRigidBody(R.RigidBodyDesc.fixed());
    this.world.createCollider(
      R.ColliderDesc.heightfield(nRows, nCols, heights, { x: size, y: 1.0, z: size }),
      hfBody,
    );

    // 2. Academy Towers & Great Hall Colliders (so spells/camera/props bounce off walls)
    const addCylinderCollider = (x: number, y: number, z: number, halfH: number, rad: number) => {
      const rb = this.world!.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z));
      this.world!.createCollider(R.ColliderDesc.cylinder(halfH, rad), rb);
    };
    const addBoxCollider = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => {
      const rb = this.world!.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z));
      this.world!.createCollider(R.ColliderDesc.cuboid(hx, hy, hz), rb);
    };

    // Academy 4 corner towers
    [
      [-26, -26, 9],
      [26, -26, 9],
      [-26, 26, 7.5],
      [26, 26, 7.5],
    ].forEach(([tx, tz, hh]) => addCylinderCollider(tx, groundHeightAt(tx, tz) + hh, tz, hh, 4.7));

    // Academy Great Hall body
    addBoxCollider(0, 5.5, -34, 11, 5.5, 7);

    // Floating Islands platforms
    addCylinderCollider(0, 21.0, -135, 1.0, 18);
    addCylinderCollider(-24, 25.0, -148, 1.0, 10);
    addCylinderCollider(24, 27.0, -148, 1.0, 10);

    // Interior chamber floor
    addBoxCollider(0, 44.6, 240, 14, 0.4, 14);
  }

  private spawnInteractiveProps() {
    if (!this.world || !this.rapier) return;

    const crateMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodAlbedo,
      normalMap: this.textures.woodNormal,
      roughness: 0.78,
      metalness: 0.08,
    });
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      map: this.textures.woodAlbedo,
      roughness: 0.65,
      metalness: 0.2,
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      map: this.textures.stoneAlbedo,
      normalMap: this.textures.stoneNormal,
      roughnessMap: this.textures.stoneRoughness,
      roughness: 0.85,
    });
    const boulderMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughnessMap: this.textures.stoneRoughness,
      roughness: 0.9,
    });

    const placements: Array<{
      kind: DynamicPhysicsProp['kind'];
      x: number;
      z: number;
    }> = [
      // Academy Courtyard Training Props
      { kind: 'crate', x: 10, z: 10 },
      { kind: 'crate', x: 11.4, z: 10.2 },
      { kind: 'barrel', x: 12.6, z: 11.1 },
      { kind: 'barrel', x: -12, z: 11 },
      { kind: 'crate', x: -13.3, z: 11.4 },
      { kind: 'pillar', x: 16, z: 2 },
      { kind: 'pillar', x: -16, z: 2 },
      // Forest Outskirts
      { kind: 'crate', x: 52, z: -12 },
      { kind: 'barrel', x: 54, z: -11 },
      { kind: 'boulder', x: 64, z: -18 },
      // Volcanic / Temple Ruin Props
      { kind: 'pillar', x: 84, z: 86 },
      { kind: 'boulder', x: 96, z: 98 },
      { kind: 'pillar', x: -86, z: -84 },
      { kind: 'boulder', x: -94, z: -92 },
      // Sorcerer City Market Crates
      { kind: 'crate', x: -78, z: 32 },
      { kind: 'barrel', x: -76, z: 33.5 },
    ];

    placements.forEach((p, idx) => {
      const y = groundHeightAt(p.x, p.z) + (p.kind === 'pillar' ? 1.5 : 0.7);
      let geo: THREE.BufferGeometry;
      let mat: THREE.Material;
      let collider: RAPIER.ColliderDesc;
      let hp = 70;

      if (p.kind === 'crate') {
        geo = new THREE.BoxGeometry(1.15, 1.15, 1.15);
        mat = crateMat;
        collider = this.rapier!.ColliderDesc.cuboid(0.575, 0.575, 0.575).setRestitution(0.25);
      } else if (p.kind === 'barrel') {
        geo = new THREE.CylinderGeometry(0.48, 0.48, 1.25, 12);
        mat = barrelMat;
        collider = this.rapier!.ColliderDesc.cylinder(0.625, 0.48).setRestitution(0.35);
        hp = 55;
      } else if (p.kind === 'pillar') {
        geo = new THREE.CylinderGeometry(0.55, 0.65, 2.8, 8);
        mat = pillarMat;
        collider = this.rapier!.ColliderDesc.cylinder(1.4, 0.6).setRestitution(0.15).setDensity(2.2);
        hp = 140;
      } else {
        geo = new THREE.DodecahedronGeometry(0.85, 0);
        mat = boulderMat;
        collider = this.rapier!.ColliderDesc.ball(0.85).setRestitution(0.3).setDensity(2.5);
        hp = 120;
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.set(p.x, y, p.z);
      this.staticGroup.add(mesh);

      const rb = this.world!.createRigidBody(
        this.rapier!.RigidBodyDesc.dynamic()
          .setTranslation(p.x, y, p.z)
          .setLinearDamping(0.45)
          .setAngularDamping(0.6),
      );
      this.world!.createCollider(collider, rb);

      this.props.push({
        id: `prop_${idx}`,
        kind: p.kind,
        body: rb,
        mesh,
        hp,
        maxHp: hp,
        broken: false,
        respawnTimer: 0,
        spawnPos: { x: p.x, y, z: p.z },
      });
    });
  }

  private spawnDebrisFragments(x: number, y: number, z: number, kind: DynamicPhysicsProp['kind']) {
    if (!this.world || !this.rapier || this.debris.length > 36) return;
    const color = kind === 'crate' || kind === 'barrel' ? 0x78350f : 0x475569;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
    const geo = new THREE.DodecahedronGeometry(0.24, 0);

    for (let i = 0; i < 5; i++) {
      const ox = (Math.random() - 0.5) * 0.8;
      const oz = (Math.random() - 0.5) * 0.8;
      const rb = this.world.createRigidBody(
        this.rapier.RigidBodyDesc.dynamic()
          .setTranslation(x + ox, y + 0.3 + i * 0.15, z + oz)
          .setLinvel((Math.random() - 0.5) * 9, 5 + Math.random() * 6, (Math.random() - 0.5) * 9)
          .setAngvel({
            x: (Math.random() - 0.5) * 12,
            y: (Math.random() - 0.5) * 12,
            z: (Math.random() - 0.5) * 12,
          }),
      );
      this.world.createCollider(this.rapier.ColliderDesc.ball(0.22).setRestitution(0.45), rb);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.debris.push({ body: rb, mesh, life: 4.5 });
    }
  }

  public applyExplosionImpulse(origin: THREE.Vector3, radius: number, strength: number, damage = 45) {
    if (!this.world || !this.ready) return;

    for (const p of this.props) {
      if (p.broken) continue;
      const pos = p.body.translation();
      const dx = pos.x - origin.x;
      const dy = pos.y - origin.y;
      const dz = pos.z - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= radius + 1.5 && dist > 0.01) {
        const falloff = 1 - dist / (radius + 2.0);
        const ix = (dx / dist) * strength * falloff;
        const iy = Math.max(4, strength * 0.65 * falloff);
        const iz = (dz / dist) * strength * falloff;
        p.body.wakeUp();
        p.body.applyImpulse({ x: ix, y: iy, z: iz }, true);
        p.body.applyTorqueImpulse(
          {
            x: (Math.random() - 0.5) * strength * 0.4,
            y: (Math.random() - 0.5) * strength * 0.4,
            z: (Math.random() - 0.5) * strength * 0.4,
          },
          true,
        );

        p.hp -= damage * falloff;
        if (p.hp <= 0) {
          p.broken = true;
          p.respawnTimer = 22;
          p.mesh.visible = false;
          p.body.setTranslation({ x: 0, y: -60, z: 0 }, true);
          p.body.sleep();
          this.spawnDebrisFragments(pos.x, pos.y, pos.z, p.kind);
        }
      }
    }
  }

  public applyRadialPull(origin: THREE.Vector3, radius: number, strength: number) {
    if (!this.world || !this.ready) return;
    for (const p of this.props) {
      if (p.broken) continue;
      const pos = p.body.translation();
      const dx = origin.x - pos.x;
      const dy = origin.y + 1.2 - pos.y;
      const dz = origin.z - pos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= radius && dist > 0.6) {
        const falloff = 1 - dist / radius;
        p.body.wakeUp();
        p.body.applyImpulse(
          {
            x: (dx / dist) * strength * falloff,
            y: (dy / dist) * strength * falloff + 0.35,
            z: (dz / dist) * strength * falloff,
          },
          true,
        );
      }
    }
  }

  public raycastCamera(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): number {
    if (!this.world || !this.rapier || !this.ready) return maxDist;
    const ray = new this.rapier.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: dir.x, y: dir.y, z: dir.z },
    );
    const hit = this.world.castRay(ray, maxDist, true, this.rapier.QueryFilterFlags.EXCLUDE_DYNAMIC);
    if (hit && hit.timeOfImpact > 1.2) {
      return Math.max(1.8, hit.timeOfImpact - 0.45);
    }
    return maxDist;
  }

  public step(dt: number) {
    if (!this.world || !this.ready) return;

    this.world.timestep = Math.min(dt, 0.033);
    this.world.step();

    for (const p of this.props) {
      if (p.broken) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.broken = false;
          p.hp = p.maxHp;
          p.mesh.visible = true;
          p.body.setTranslation(p.spawnPos, true);
          p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
          p.body.wakeUp();
        }
        continue;
      }
      const pos = p.body.translation();
      const rot = p.body.rotation();
      p.mesh.position.set(pos.x, pos.y, pos.z);
      p.mesh.quaternion.set(rot.x, rot.y, rot.z, rot.w);
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      const pos = d.body.translation();
      const rot = d.body.rotation();
      d.mesh.position.set(pos.x, pos.y, pos.z);
      d.mesh.quaternion.set(rot.x, rot.y, rot.z, rot.w);
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.world.removeRigidBody(d.body);
        this.debris.splice(i, 1);
      }
    }
  }

  public dispose() {
    this.disposed = true;
    for (const d of this.debris) {
      this.scene.remove(d.mesh);
    }
    this.debris = [];
    if (this.world) {
      this.world.free();
      this.world = null;
    }
  }
}
