import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { X, Sparkles, RotateCcw, Upload, Camera } from 'lucide-react';
import { MAGIC_SCHOOLS } from '../data/magicData';
import {
  applyCharacterAppearance,
  buildRiggedCharacter,
  CharacterAnimState,
  RiggedCharacter,
  triggerCharacterAction,
  updateCharacterAnimation,
} from '../engine/characterBuilder';
import { createProceduralTextures } from '../engine/proceduralTextures';
import {
  AuraStyle,
  CharacterAppearance,
  OutfitStyle,
  WeaponType,
  WingStyle,
} from '../types/game';

interface CharacterStudioModalProps {
  appearance: CharacterAppearance;
  onChange: (next: CharacterAppearance) => void;
  onClose: () => void;
}

const SKIN_TONES = ['#fce0d2', '#f1c29b', '#d99b6c', '#a86e44', '#6b442b', '#c7d2fe'];
const HAIR_COLORS = ['#0f172a', '#451a03', '#b45309', '#fde047', '#e2e8f0', '#38bdf8', '#a855f7', '#dc2626'];
const ARMOR_COLORS = ['#1e3a8a', '#7f1d1d', '#14532d', '#4c1d95', '#0f172a', '#d97706', '#f8fafc', '#be185d'];

export const CharacterStudioModal: React.FC<CharacterStudioModalProps> = ({
  appearance,
  onChange,
  onClose,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<RiggedCharacter | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const previewAnimRef = useRef<CharacterAnimState>('idle');
  const [tab, setTab] = useState<'rasgos' | 'vestimenta' | 'arcano'>('rasgos');
  const [previewAnim, setPreviewAnim] = useState<CharacterAnimState>('idle');
  const [glbUrlInput, setGlbUrlInput] = useState(
    appearance.customGlbUrl && !appearance.customGlbUrl.startsWith('blob:') ? appearance.customGlbUrl : '',
  );

  previewAnimRef.current = previewAnim;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const gpu = gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '') : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoft, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(el.clientWidth || 380, el.clientHeight || 480);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090e1f');
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, (el.clientWidth || 380) / (el.clientHeight || 480), 0.1, 50);
    camera.position.set(0, 1.4, 3.35);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.02, 0);
    controls.enableDamping = !isSoft;
    controls.minDistance = 0.85;
    controls.maxDistance = 6.0;
    controlsRef.current = controls;

    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.95));
    const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.25);
    rim.position.set(-3, 3, -3);
    scene.add(rim);

    // Pedestal
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.3, 0.16, 36),
      new THREE.MeshPhysicalMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.22, clearcoat: 0.4 }),
    );
    ped.position.y = -0.08;
    scene.add(ped);

    const textures = createProceduralTextures(isSoft ? 1 : renderer.capabilities.getMaxAnisotropy());
    const rig = buildRiggedCharacter(appearance, textures.contactShadow, textures);
    rigRef.current = rig;
    scene.add(rig.root);

    const timer = new THREE.Timer();
    let frameId = 0;
    let alive = true;

    const loop = () => {
      if (!alive) return;
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.05);
      controls.update();
      const anim = previewAnimRef.current;
      updateCharacterAnimation(
        rig,
        dt,
        anim === 'sprint' ? 13 : anim === 'run' ? 8 : 0,
        anim !== 'fly',
        anim === 'fly',
        false,
        {
          windStrength: 0.5,
          isBlocking: anim === 'block',
          overrideState: ['idle', 'run', 'sprint', 'fly', 'block'].includes(anim) ? anim : undefined,
        },
      );
      renderer.render(scene, camera);
      if (isSoft) {
        frameId = window.setTimeout(loop, 80);
      } else {
        frameId = requestAnimationFrame(loop);
      }
    };
    loop();

    const onResize = () => {
      if (!el) return;
      camera.aspect = (el.clientWidth || 380) / (el.clientHeight || 480);
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth || 380, el.clientHeight || 480);
    };
    window.addEventListener('resize', onResize);

    return () => {
      alive = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      rig.dispose();
      textures.dispose();
      timer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    if (rigRef.current) {
      applyCharacterAppearance(rigRef.current, appearance);
    }
  }, [appearance]);

  const setField = <K extends keyof CharacterAppearance>(k: K, v: CharacterAppearance[K]) => {
    onChange({ ...appearance, [k]: v });
  };

  const setCameraPreset = (preset: 'front' | 'side' | 'back' | 'face') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    if (preset === 'front') {
      cam.position.set(0, 1.4, 3.35);
      ctrl.target.set(0, 1.02, 0);
    } else if (preset === 'side') {
      cam.position.set(3.15, 1.35, 0.25);
      ctrl.target.set(0, 1.02, 0);
    } else if (preset === 'back') {
      cam.position.set(0, 1.45, -3.35);
      ctrl.target.set(0, 1.02, 0);
    } else {
      cam.position.set(0, 1.62, 1.15);
      ctrl.target.set(0, 1.56, 0);
    }
    ctrl.update();
  };

  const triggerPreview = (anim: CharacterAnimState) => {
    setPreviewAnim(anim);
    if (rigRef.current && ['cast', 'summon', 'melee', 'dodge', 'victory'].includes(anim)) {
      triggerCharacterAction(rigRef.current, anim, 0.95);
    }
  };

  const handleGlbUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setField('customGlbUrl', url);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-5xl h-[86vh] rounded-xl bg-[#0a0f1f] border border-amber-500/45 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1428]">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h2 className="font-display font-bold text-lg text-amber-200 tracking-wide">
              Vestidor 3D y Creación de Héroe
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0">
          {/* Left 3D Preview Stage */}
          <div className="md:col-span-5 relative flex flex-col border-b md:border-b-0 md:border-r border-slate-800 bg-[#070b18]">
            <div ref={mountRef} className="flex-1 min-h-[260px]" />
            <div className="absolute top-3 left-3 flex gap-1">
              {[
                { id: 'front', label: 'Frontal' },
                { id: 'side', label: 'Lateral' },
                { id: 'back', label: 'Posterior' },
                { id: 'face', label: 'Rostro' },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setCameraPreset(p.id as 'front' | 'side' | 'back' | 'face')}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900/90 border border-slate-700 hover:border-sky-400 text-[10px] text-slate-200 cursor-pointer"
                >
                  <Camera className="w-3 h-3 text-sky-400" />
                  {p.label}
                </button>
              ))}
            </div>
            <div className="p-2.5 border-t border-slate-800 flex flex-col gap-2 text-xs bg-[#090e1f]">
              <span className="text-[11px] text-slate-400">Arrastra para rotar · Rueda para zoom</span>
              <div className="flex flex-wrap gap-1">
                {(['idle', 'run', 'sprint', 'fly', 'block', 'melee', 'cast', 'dodge', 'victory'] as CharacterAnimState[]).map((a) => (
                  <button
                    key={a}
                    onClick={() => triggerPreview(a)}
                    className={`px-2 py-1 rounded border text-[10px] capitalize cursor-pointer ${
                      previewAnim === a
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    {a === 'idle'
                      ? 'Pose'
                      : a === 'run'
                        ? 'Correr'
                        : a === 'sprint'
                          ? 'Sprint'
                          : a === 'fly'
                            ? 'Volar'
                            : a === 'block'
                              ? 'Bloquear'
                              : a === 'melee'
                                ? 'Atacar'
                                : a === 'cast'
                                  ? 'Hechizo'
                                  : a === 'dodge'
                                    ? 'Esquivar'
                                    : 'Victoria'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Customization Controls */}
          <div className="md:col-span-7 flex flex-col min-h-0">
            <div className="flex border-b border-slate-800 bg-[#0b1124]">
              {[
                { id: 'rasgos', label: 'Rostro, Cabello y Cuerpo' },
                { id: 'vestimenta', label: 'Vestimenta y Armadura' },
                { id: 'arcano', label: 'Alas, Auras y Armas' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id as typeof tab)}
                  className={`flex-1 py-2.5 text-xs font-semibold tracking-wide cursor-pointer border-b-2 transition-colors ${
                    tab === t.id
                      ? 'border-amber-400 text-amber-300 bg-[#111936]'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto arcane-scroll p-5 space-y-5 text-sm">
              {tab === 'rasgos' && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Nombre del Hechicero</label>
                      <input
                        value={appearance.name}
                        maxLength={20}
                        onChange={(e) => setField('name', e.target.value)}
                        className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-slate-100 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Género y Complexión Base</label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['masculino', 'femenino'] as const).map((g) => (
                          <button
                            key={g}
                            onClick={() => setField('gender', g)}
                            className={`py-2 rounded border text-xs capitalize cursor-pointer ${
                              appearance.gender === g
                                ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                                : 'bg-slate-900 border-slate-700 text-slate-300'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Rostro ({appearance.faceStyle + 1})</label>
                      <input
                        type="range"
                        min={0}
                        max={3}
                        value={appearance.faceStyle}
                        onChange={(e) => setField('faceStyle', Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Cejas ({appearance.eyebrowStyle + 1})</label>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        value={appearance.eyebrowStyle}
                        onChange={(e) => setField('eyebrowStyle', Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Peinado ({appearance.hairStyle + 1}/6)</label>
                      <input
                        type="range"
                        min={0}
                        max={5}
                        value={appearance.hairStyle}
                        onChange={(e) => setField('hairStyle', Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Mandíbula ({(appearance.jawStyle ?? 0) + 1}/3)</label>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        value={appearance.jawStyle ?? 0}
                        onChange={(e) => setField('jawStyle', Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Tamaño de Nariz ({(appearance.noseSize ?? 1.0).toFixed(2)}x)</label>
                      <input
                        type="range"
                        min={0.75}
                        max={1.35}
                        step={0.05}
                        value={appearance.noseSize ?? 1.0}
                        onChange={(e) => setField('noseSize', Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Altura ({appearance.height.toFixed(2)}x)</label>
                      <input
                        type="range"
                        min={0.88}
                        max={1.14}
                        step={0.02}
                        value={appearance.height}
                        onChange={(e) => setField('height', Number(e.target.value))}
                        className="w-full accent-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Proporción Corporal ({appearance.build.toFixed(2)}x)</label>
                      <input
                        type="range"
                        min={0.85}
                        max={1.18}
                        step={0.02}
                        value={appearance.build}
                        onChange={(e) => setField('build', Number(e.target.value))}
                        className="w-full accent-sky-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Tono de Piel</label>
                    <div className="flex flex-wrap gap-2">
                      {SKIN_TONES.map((c) => (
                        <button
                          key={c}
                          onClick={() => setField('skinTone', c)}
                          style={{ backgroundColor: c }}
                          className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                            appearance.skinTone === c ? 'border-amber-400 scale-110' : 'border-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Color de Cabello</label>
                      <div className="flex flex-wrap gap-2">
                        {HAIR_COLORS.map((c) => (
                          <button
                            key={c}
                            onClick={() => setField('hairColor', c)}
                            style={{ backgroundColor: c }}
                            className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                              appearance.hairColor === c ? 'border-amber-400 scale-110' : 'border-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Color de Ojos</label>
                      <div className="flex flex-wrap gap-2">
                        {['#38bdf8', '#facc15', '#ef4444', '#22c55e', '#a855f7', '#ffffff'].map((c) => (
                          <button
                            key={c}
                            onClick={() => setField('eyeColor', c)}
                            style={{ backgroundColor: c }}
                            className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                              appearance.eyeColor === c ? 'border-amber-400 scale-110' : 'border-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Tatuaje Mágico ({appearance.tattooStyle})</label>
                      <input
                        type="range"
                        min={0}
                        max={3}
                        value={appearance.tattooStyle}
                        onChange={(e) => setField('tattooStyle', Number(e.target.value))}
                        className="w-full accent-purple-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Cicatriz ({appearance.scarStyle})</label>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        value={appearance.scarStyle}
                        onChange={(e) => setField('scarStyle', Number(e.target.value))}
                        className="w-full accent-rose-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Marca Arcana ({appearance.arcaneMark})</label>
                      <input
                        type="range"
                        min={0}
                        max={3}
                        value={appearance.arcaneMark}
                        onChange={(e) => setField('arcaneMark', Number(e.target.value))}
                        className="w-full accent-sky-400"
                      />
                    </div>
                  </div>

                  {/* Custom GLB / GLTF 3D Rig Loader */}
                  <div className="p-3.5 rounded-lg bg-[#0d1428] border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-sky-300">
                        Modelo Humano GLB / GLTF Personalizado (Opcional)
                      </label>
                      {appearance.customGlbUrl && (
                        <button
                          onClick={() => {
                            setGlbUrlInput('');
                            setField('customGlbUrl', undefined);
                          }}
                          className="text-[11px] text-rose-300 hover:text-rose-200 cursor-pointer"
                        >
                          Restaurar Esculpido 3D
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <label className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-100 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-amber-400" />
                        Cargar .glb / .gltf
                        <input
                          type="file"
                          accept=".glb,.gltf"
                          onChange={handleGlbUpload}
                          className="hidden"
                        />
                      </label>
                      <input
                        type="url"
                        placeholder="o URL de modelo .glb..."
                        value={glbUrlInput}
                        onChange={(e) => setGlbUrlInput(e.target.value)}
                        className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs text-slate-100"
                      />
                      <button
                        onClick={() => setField('customGlbUrl', glbUrlInput.trim() || undefined)}
                        className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-xs text-white font-semibold cursor-pointer"
                      >
                        Aplicar
                      </button>
                    </div>
                  </div>
                </>
              )}

              {tab === 'vestimenta' && (
                <>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Estilo de Armadura / Túnica</label>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      {(['tunica', 'armadura', 'cazador', 'celestial', 'abismal'] as OutfitStyle[]).map((st) => (
                        <button
                          key={st}
                          onClick={() => setField('outfitStyle', st)}
                          className={`py-2 px-2 rounded border text-xs capitalize cursor-pointer ${
                            appearance.outfitStyle === st
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                              : 'bg-slate-900 border-slate-700 text-slate-300'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Color Principal</label>
                      <div className="flex flex-wrap gap-2">
                        {ARMOR_COLORS.map((c) => (
                          <button
                            key={c}
                            onClick={() => setField('primaryColor', c)}
                            style={{ backgroundColor: c }}
                            className={`w-7 h-7 rounded-lg border-2 cursor-pointer ${
                              appearance.primaryColor === c ? 'border-amber-400 scale-110' : 'border-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Detalles Metálicos</label>
                      <div className="flex flex-wrap gap-2">
                        {['#fbbf24', '#e2e8f0', '#38bdf8', '#f43f5e', '#a855f7', '#10b981'].map((c) => (
                          <button
                            key={c}
                            onClick={() => setField('secondaryColor', c)}
                            style={{ backgroundColor: c }}
                            className={`w-7 h-7 rounded-lg border-2 cursor-pointer ${
                              appearance.secondaryColor === c ? 'border-white scale-110' : 'border-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Capa</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { v: 0, l: 'Sin Capa' },
                        { v: 1, l: 'Capa Corta' },
                        { v: 2, l: 'Manto Real' },
                      ].map((cp) => (
                        <button
                          key={cp.v}
                          onClick={() => setField('capeStyle', cp.v)}
                          className={`py-2 rounded border text-xs cursor-pointer ${
                            appearance.capeStyle === cp.v
                              ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                              : 'bg-slate-900 border-slate-700 text-slate-300'
                          }`}
                        >
                          {cp.l}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Guantes</label>
                      <div className="flex gap-2">
                        {['#334155', '#451a03', '#1e3a8a', '#7f1d1d', '#f8fafc'].map((c) => (
                          <button
                            key={c}
                            onClick={() => setField('glovesColor', c)}
                            style={{ backgroundColor: c }}
                            className={`w-6 h-6 rounded border-2 cursor-pointer ${
                              appearance.glovesColor === c ? 'border-amber-400' : 'border-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Botas</label>
                      <div className="flex gap-2">
                        {['#1e293b', '#451a03', '#0f172a', '#4c1d95', '#b45309'].map((c) => (
                          <button
                            key={c}
                            onClick={() => setField('bootsColor', c)}
                            style={{ backgroundColor: c }}
                            className={`w-6 h-6 rounded border-2 cursor-pointer ${
                              appearance.bootsColor === c ? 'border-amber-400' : 'border-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {tab === 'arcano' && (
                <>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Arma Canalizadora</label>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      {(['varita', 'baculo', 'espada', 'grimorio', 'reliquia'] as WeaponType[]).map((w) => (
                        <button
                          key={w}
                          onClick={() => setField('weaponType', w)}
                          className={`py-2 px-2 rounded border text-xs capitalize cursor-pointer ${
                            appearance.weaponType === w
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                              : 'bg-slate-900 border-slate-700 text-slate-300'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Esencia Elemental del Arma</label>
                    <select
                      value={appearance.weaponSchool}
                      onChange={(e) => setField('weaponSchool', e.target.value)}
                      className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-slate-100 text-xs"
                    >
                      {MAGIC_SCHOOLS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.tier})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Alas Mágicas</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['ninguna', 'angel', 'demonio', 'cristal', 'fenix', 'astral'] as WingStyle[]).map((w) => (
                        <button
                          key={w}
                          onClick={() => setField('wingStyle', w)}
                          className={`py-2 rounded border text-xs capitalize cursor-pointer ${
                            appearance.wingStyle === w
                              ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                              : 'bg-slate-900 border-slate-700 text-slate-300'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Aura de Poder</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['ninguna', 'arcana', 'fuego', 'rayo', 'vacio', 'celestial'] as AuraStyle[]).map((a) => (
                        <button
                          key={a}
                          onClick={() => setField('auraStyle', a)}
                          className={`py-2 rounded border text-xs capitalize cursor-pointer ${
                            appearance.auraStyle === a
                              ? 'bg-purple-500/20 border-purple-400 text-purple-200 font-semibold'
                              : 'bg-slate-900 border-slate-700 text-slate-300'
                          }`}
                        >
                          {a}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="p-4 border-t border-slate-800 bg-[#0d1428] flex justify-between items-center">
              <button
                onClick={() =>
                  onChange({
                    ...appearance,
                    hairStyle: Math.floor(Math.random() * 6),
                    primaryColor: ARMOR_COLORS[Math.floor(Math.random() * ARMOR_COLORS.length)],
                    wingStyle: (['ninguna', 'angel', 'demonio', 'cristal', 'fenix', 'astral'] as WingStyle[])[
                      Math.floor(Math.random() * 6)
                    ],
                  })
                }
                className="flex items-center gap-1.5 px-3 py-2 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Aleatorizar
              </button>
              <button
                onClick={onClose}
                className="px-6 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Guardar Apariencia
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
