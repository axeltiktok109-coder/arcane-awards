import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/addons/loaders/GLTFLoader.js';

export interface LoadedGlbModel {
  scene: THREE.Group;
  mixer: THREE.AnimationMixer;
  clips: Record<string, THREE.AnimationAction>;
  activeAction: THREE.AnimationAction | null;
  dispose: () => void;
}

const loader = new GLTFLoader();

function matchClipName(clipName: string): string {
  const low = clipName.toLowerCase();
  if (/idle|stand|breath/.test(low)) return 'idle';
  if (/sprint|fast/.test(low)) return 'sprint';
  if (/run|jog/.test(low)) return 'run';
  if (/walk|step/.test(low)) return 'walk';
  if (/jump|leap/.test(low)) return 'jump';
  if (/fly|hover|glide/.test(low)) return 'fly';
  if (/cast|spell|magic|summon/.test(low)) return 'cast';
  if (/attack|slash|hit|strike/.test(low)) return 'attack';
  if (/die|death/.test(low)) return 'die';
  if (/victory|celebrat|dance/.test(low)) return 'celebrate';
  return low;
}

export async function loadGlbCharacterModel(
  url: string,
  targetHeight = 1.82,
): Promise<LoadedGlbModel> {
  const gltf: GLTF = await loader.loadAsync(url);
  const model = gltf.scene;

  // Normalize bounding box to bottom-center origin at targetHeight
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const safeHeight = Math.max(0.1, size.y);
  const scale = targetHeight / safeHeight;
  model.scale.setScalar(scale);

  // Recompute bounds after scaling and seat feet at y = 0
  model.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(model);
  const center2 = new THREE.Vector3();
  box2.getCenter(center2);
  model.position.set(-center2.x, -box2.min.y, -center2.z);

  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });

  const mixer = new THREE.AnimationMixer(model);
  const clips: Record<string, THREE.AnimationAction> = {};
  gltf.animations.forEach((clip) => {
    const key = matchClipName(clip.name);
    if (!clips[key]) {
      clips[key] = mixer.clipAction(clip);
    }
  });

  let activeAction: THREE.AnimationAction | null = null;
  const startClip = clips['idle'] || Object.values(clips)[0] || null;
  if (startClip) {
    startClip.play();
    activeAction = startClip;
  }

  return {
    scene: model,
    mixer,
    clips,
    activeAction,
    dispose: () => {
      mixer.stopAllAction();
      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material?.dispose();
        }
      });
    },
  };
}

export function crossfadeGlbAction(model: LoadedGlbModel, desiredState: string) {
  const next =
    model.clips[desiredState] ||
    (desiredState === 'sprint' ? model.clips['run'] : undefined) ||
    model.clips['idle'] ||
    Object.values(model.clips)[0];
  if (!next || next === model.activeAction) return;

  if (model.activeAction) {
    model.activeAction.fadeOut(0.18);
  }
  next.reset().fadeIn(0.18).play();
  model.activeAction = next;
}
