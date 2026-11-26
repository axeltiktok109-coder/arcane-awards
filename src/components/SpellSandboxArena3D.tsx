import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BookOpen, Play, RotateCcw, Swords } from 'lucide-react';
import {
  applyGrimoireCover,
  createGrimoireBook3D,
  GrimoireBook3D,
  triggerGrimoirePageTurn,
  triggerGrimoireReaction,
  updateGrimoireBook3D,
} from '../engine/grimoireBook3D';
import {
  buildAbsoluteSpellVisual3D,
  ProceduralSpell3DHandle,
} from '../engine/proceduralSpellBuilder';
import { AbsoluteSpellBlueprint, GrimoireCoverConfig } from '../types/game';

export interface SpellSandboxArenaHandle {
  launchTestCast: () => void;
}

interface SpellSandboxArena3DProps {
  blueprint: AbsoluteSpellBlueprint;
  coverConfig: GrimoireCoverConfig;
  powerLevel?: number;
  initialViewMode?: 'grimoire' | 'arena';
}

interface SandboxDummy {
  id: number;
  group: THREE.Group;
  hp: number;
  maxHp: number;
  hpBarFill: THREE.Mesh;
  basePos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  frozenTimer: number;
  hitFlash: number;
}

interface SandboxActiveCast {
  handle: ProceduralSpell3DHandle;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  isZone: boolean;
  hitApplied: boolean;
}

export const SpellSandboxArena3D = React.forwardRef<
  SpellSandboxArenaHandle,
  SpellSandboxArena3DProps
>(({ blueprint, coverConfig, powerLevel = 70, initialViewMode = 'grimoire' }, ref) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<'grimoire' | 'arena'>(initialViewMode);
  const [testLog, setTestLog] = useState<string>('Orbita con clic · Zoom con rueda · Pulsa Probar');

  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const bpRef = useRef(blueprint);
  bpRef.current = blueprint;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const bookRef = useRef<GrimoireBook3D | null>(null);
  const previewVisualRef = useRef<ProceduralSpell3DHandle | null>(null);
  const bookAnchorRef = useRef<THREE.Group | null>(null);
  const arenaGroupRef = useRef<THREE.Group | null>(null);
  const dummiesRef = useRef<SandboxDummy[]>([]);
  const activeCastsRef = useRef<SandboxActiveCast[]>([]);
  const burstPointsRef = useRef<Array<{ pts: THREE.Points; vel: Float32Array; life: number }>>([]);
  const lastBpIdRef = useRef<string>('');

  const spawnBurst = (pos: THREE.Vector3, colorHex: string, count = 34) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const positions = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = pos.x;
      positions[i * 3 + 1] = pos.y;
      positions[i * 3 + 2] = pos.z;
      const a = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 6;
      vel[i * 3] = Math.cos(a) * spd;
      vel[i * 3 + 1] = 2 + Math.random() * 5;
      vel[i * 3 + 2] = Math.sin(a) * spd;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pts = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.16,
        color: new THREE.Color(colorHex),
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    scene.add(pts);
    burstPointsRef.current.push({ pts, vel, life: 0.85 });
  };

  const launchTestCast = () => {
    const scene = sceneRef.current;
    const bp = bpRef.current;
    if (!scene) return;

    if (bookRef.current) {
      triggerGrimoireReaction(bookRef.current, bp.primaryColor);
      triggerGrimoirePageTurn(bookRef.current, bp.name, bp.elements.join(' · '));
    }

    if (viewModeRef.current !== 'arena') {
      setViewMode('arena');
    }

    // Clear old casts if too many
    if (activeCastsRef.current.length > 5) {
      const old = activeCastsRef.current.shift();
      if (old) {
        scene.remove(old.handle.group);
        old.handle.dispose();
      }
    }

    const handle = buildAbsoluteSpellVisual3D(bp);
    const isZone =
      bp.visualForm === 'black_hole' ||
      bp.visualForm === 'time_sphere' ||
      bp.visualForm === 'volcano' ||
      bp.visualForm === 'elemental_storm' ||
      bp.visualForm === 'magic_circle' ||
      bp.behaviors.gravityPull ||
      bp.behaviors.timeFreeze;

    if (isZone) {
      handle.group.position.set(0, 1.35, -1.6);
      handle.group.scale.multiplyScalar(0.65);
    } else {
      handle.group.position.set(0, 1.3, 3.2);
      handle.group.scale.multiplyScalar(0.5);
    }
    scene.add(handle.group);

    activeCastsRef.current.push({
      handle,
      vel: isZone ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(0, 0, -Math.max(8, bp.speed * 0.45)),
      life: isZone ? Math.min(6, bp.duration) : 2.2,
      maxLife: isZone ? Math.min(6, bp.duration) : 2.2,
      isZone,
      hitApplied: false,
    });

    spawnBurst(handle.group.position, bp.primaryColor, 36);
    setTestLog(`Lanzado "${bp.name}" · Daño base ${bp.damage} · Alcance ${bp.range}m`);
  };

  const resetDummies = () => {
    dummiesRef.current.forEach((d) => {
      d.hp = d.maxHp;
      d.pos.copy(d.basePos);
      d.vel.set(0, 0, 0);
      d.frozenTimer = 0;
      d.group.position.copy(d.basePos);
      d.hpBarFill.scale.x = 1;
    });
    setTestLog('Maniquíes restaurados al 100% de vida.');
  };

  useImperativeHandle(ref, () => ({
    launchTestCast,
  }));

  // Initialize isolated Three.js Canvas once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const testCanvas = document.createElement('canvas');
    const testGl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    const ext = testGl?.getExtension('WEBGL_debug_renderer_info');
    const gpuName = testGl
      ? String(testGl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : testGl.RENDERER) || '')
      : '';
    testGl?.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);

    const w = el.clientWidth || 440;
    const h = el.clientHeight || 360;
    const renderer = new THREE.WebGLRenderer({ antialias: !isSoft, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b18');
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 80);
    camera.position.set(0, 2.5, 5.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.85, 0);
    controls.enableDamping = !isSoft;
    controls.minDistance = 2.0;
    controls.maxDistance = 14.0;

    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.95));
    const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
    key.position.set(4, 7, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xa855f7, 1.3);
    rim.position.set(-4, 4, -4);
    scene.add(rim);

    // 1. Grimoire Book + Hovering Preview Group
    const bookAnchor = new THREE.Group();
    bookAnchorRef.current = bookAnchor;
    scene.add(bookAnchor);

    const book = createGrimoireBook3D(coverConfig, powerLevel);
    book.root.position.set(0, -0.35, 0.35);
    book.root.scale.setScalar(0.95);
    bookAnchor.add(book.root);
    bookRef.current = book;

    // 2. Sandbox Combat Testing Arena ("PRUEBA")
    const arenaGroup = new THREE.Group();
    arenaGroupRef.current = arenaGroup;
    scene.add(arenaGroup);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 6.2, 0.35, 36),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.25 }),
    );
    floor.position.y = -0.18;
    const runeFloorRing = new THREE.Mesh(
      new THREE.RingGeometry(4.8, 5.2, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      }),
    );
    runeFloorRing.rotation.x = -Math.PI / 2;
    runeFloorRing.position.y = 0.01;
    arenaGroup.add(floor, runeFloorRing);

    // 3 Target Dummies
    const dummies: SandboxDummy[] = [];
    const dummyCoords = [
      new THREE.Vector3(-2.1, 0, -2.0),
      new THREE.Vector3(0, 0, -2.5),
      new THREE.Vector3(2.1, 0, -2.0),
    ];
    dummyCoords.forEach((pos, idx) => {
      const dg = new THREE.Group();
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.22, 1.8, 10),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 }),
      );
      post.position.y = 0.9;
      const torso = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.26, 0.85, 10),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.65 }),
      );
      torso.position.y = 1.25;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 }),
      );
      head.position.y = 1.85;
      const barBg = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.1),
        new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }),
      );
      barBg.position.set(0, 2.35, 0);
      const barFill = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 0.07),
        new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }),
      );
      barFill.position.set(0, 2.35, 0.01);

      dg.add(post, torso, head, barBg, barFill);
      dg.position.copy(pos);
      arenaGroup.add(dg);
      dummies.push({
        id: idx,
        group: dg,
        hp: 500,
        maxHp: 500,
        hpBarFill: barFill,
        basePos: pos.clone(),
        pos: pos.clone(),
        vel: new THREE.Vector3(),
        frozenTimer: 0,
        hitFlash: 0,
      });
    });
    dummiesRef.current = dummies;

    const timer = new THREE.Timer();
    let frameId = 0;
    let alive = true;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (!alive) {
          gl.deleteSync(sync);
          return;
        }
        if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const loop = () => {
      if (!alive) return;
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.05);
      const elapsed = timer.getElapsed();
      controls.update();

      const inArena = viewModeRef.current === 'arena';
      bookAnchor.visible = !inArena;
      arenaGroup.visible = inArena;

      if (!inArena) {
        updateGrimoireBook3D(book, dt, elapsed);
        if (previewVisualRef.current) {
          previewVisualRef.current.update(dt, elapsed);
          previewVisualRef.current.group.position.y = 0.85 + Math.sin(elapsed * 2.1) * 0.08;
        }
      } else {
        // Step Sandbox Dummies
        const curBp = bpRef.current;
        for (const d of dummies) {
          if (d.frozenTimer > 0) d.frozenTimer -= dt;
          if (d.hitFlash > 0) d.hitFlash -= dt;
          d.pos.addScaledVector(d.vel, dt);
          d.vel.multiplyScalar(Math.max(0, 1 - dt * 5));
          // Gently return to basePos if displaced
          d.pos.lerp(d.basePos, Math.min(1, dt * 1.4));
          d.group.position.copy(d.pos);
          d.group.rotation.z = Math.sin(d.hitFlash * 28) * (d.hitFlash > 0 ? 0.16 : 0);
        }

        // Step Sandbox Active Casts
        for (let i = activeCastsRef.current.length - 1; i >= 0; i--) {
          const ac = activeCastsRef.current[i];
          ac.life -= dt;
          ac.handle.update(dt, elapsed);
          ac.handle.group.position.addScaledVector(ac.vel, dt);

          const cPos = ac.handle.group.position;
          if (ac.isZone) {
            for (const d of dummies) {
              const dist = d.pos.distanceTo(cPos);
              if (dist < 3.6) {
                if (curBp.behaviors.gravityPull) {
                  const pullDir = cPos.clone().sub(d.pos).normalize();
                  d.vel.addScaledVector(pullDir, 6 * dt);
                }
                if (curBp.behaviors.timeFreeze) d.frozenTimer = 1.5;
                if (Math.random() < dt * 2.2) {
                  const dmg = Math.max(12, Math.round(curBp.damage * 0.25));
                  d.hp = Math.max(20, d.hp - dmg);
                  d.hitFlash = 0.25;
                  d.hpBarFill.scale.x = d.hp / d.maxHp;
                }
              }
            }
          } else if (!ac.hitApplied) {
            for (const d of dummies) {
              if (d.pos.distanceTo(cPos) < 2.2) {
                ac.hitApplied = true;
                const dmg = Math.max(15, curBp.damage);
                dummies.forEach((dd) => {
                  if (dd.pos.distanceTo(cPos) < Math.max(2.4, curBp.size * 1.4)) {
                    dd.hp = Math.max(20, dd.hp - dmg);
                    dd.hitFlash = 0.35;
                    dd.vel.z -= 4.5;
                    dd.hpBarFill.scale.x = dd.hp / dd.maxHp;
                  }
                });
                spawnBurst(cPos, curBp.secondaryColor, 42);
                setTestLog(`¡Impacto de prueba! ${dmg} daño aplicado en Arena.`);
                ac.life = 0;
                break;
              }
            }
          }

          if (ac.life <= 0) {
            if (curBp.behaviors.secondaryExplosion || curBp.behaviors.transformOnEnd === 'supernova') {
              spawnBurst(cPos, curBp.accentColor, 44);
            }
            scene.remove(ac.handle.group);
            ac.handle.dispose();
            activeCastsRef.current.splice(i, 1);
          }
        }
      }

      // Step Sandbox burst particles
      for (let i = burstPointsRef.current.length - 1; i >= 0; i--) {
        const b = burstPointsRef.current[i];
        b.life -= dt;
        const attr = b.pts.geometry.attributes.position as THREE.BufferAttribute;
        for (let j = 0; j < attr.count; j++) {
          attr.setXYZ(
            j,
            attr.getX(j) + b.vel[j * 3] * dt,
            attr.getY(j) + b.vel[j * 3 + 1] * dt,
            attr.getZ(j) + b.vel[j * 3 + 2] * dt,
          );
          b.vel[j * 3 + 1] -= 9 * dt;
        }
        attr.needsUpdate = true;
        (b.pts.material as THREE.PointsMaterial).opacity = Math.max(0, b.life / 0.85);
        if (b.life <= 0) {
          scene.remove(b.pts);
          b.pts.geometry.dispose();
          (b.pts.material as THREE.Material).dispose();
          burstPointsRef.current.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
      if (isSoft) {
        afterDraw(loop);
      } else {
        frameId = requestAnimationFrame(loop);
      }
    };
    loop();

    const onResize = () => {
      if (!el) return;
      const nw = el.clientWidth || 440;
      const nh = el.clientHeight || 360;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      alive = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      book.dispose();
      previewVisualRef.current?.dispose();
      activeCastsRef.current.forEach((c) => c.handle.dispose());
      burstPointsRef.current.forEach((b) => {
        b.pts.geometry.dispose();
        (b.pts.material as THREE.Material).dispose();
      });
      timer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update 3D preview visual whenever blueprint changes
  useEffect(() => {
    const anchor = bookAnchorRef.current;
    if (!anchor) return;
    if (previewVisualRef.current) {
      anchor.remove(previewVisualRef.current.group);
      previewVisualRef.current.dispose();
      previewVisualRef.current = null;
    }
    const visual = buildAbsoluteSpellVisual3D(blueprint);
    visual.group.scale.multiplyScalar(0.45);
    visual.group.position.set(0, 0.85, 0);
    anchor.add(visual.group);
    previewVisualRef.current = visual;

    if (bookRef.current && lastBpIdRef.current !== blueprint.id) {
      lastBpIdRef.current = blueprint.id;
      triggerGrimoirePageTurn(bookRef.current, blueprint.name, blueprint.elements.join(' · '));
      triggerGrimoireReaction(bookRef.current, blueprint.primaryColor);
    }
  }, [blueprint]);

  // Update Grimoire 3D Cover live
  useEffect(() => {
    if (bookRef.current) {
      applyGrimoireCover(bookRef.current, coverConfig, powerLevel);
    }
  }, [coverConfig, powerLevel]);

  return (
    <div className="flex flex-col h-full rounded-xl border border-amber-500/35 bg-[#070b18] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 bg-[#0c1226] border-b border-amber-500/20">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode('grimoire')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
              viewMode === 'grimoire'
                ? 'bg-amber-500/20 border border-amber-400 text-amber-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" /> Libro 3D
          </button>
          <button
            type="button"
            onClick={() => setViewMode('arena')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
              viewMode === 'arena'
                ? 'bg-sky-500/20 border border-sky-400 text-sky-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Swords className="w-3.5 h-3.5" /> PRUEBA (Arena)
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          {viewMode === 'arena' && (
            <button
              type="button"
              onClick={resetDummies}
              className="px-2 py-1 rounded border border-slate-700 text-[10px] text-slate-300 hover:border-amber-400 flex items-center gap-1 cursor-pointer"
              title="Reiniciar maniquíes"
            >
              <RotateCcw className="w-3 h-3" /> Reiniciar
            </button>
          )}
          <button
            type="button"
            onClick={launchTestCast}
            className="px-3 py-1 rounded bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-[11px] uppercase tracking-wider flex items-center gap-1 cursor-pointer hover:brightness-110"
          >
            <Play className="w-3 h-3 fill-current" /> Probar Hechizo
          </button>
        </div>
      </div>

      <div ref={mountRef} className="relative flex-1 min-h-[280px] w-full" />

      <div className="px-3 py-1.5 bg-[#0a0f21] border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-300">
        <span className="truncate">{testLog}</span>
        <span className="font-mono-num text-[10px] text-amber-300 shrink-0 ml-2">
          {blueprint.visualForm}
        </span>
      </div>
    </div>
  );
});

SpellSandboxArena3D.displayName = 'SpellSandboxArena3D';
