import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GraphicsQuality, PostFxSettings } from '../types/game';

export interface GraphicsCapabilities {
  isSoftwareGl: boolean;
  hasWebGL2: boolean;
  hasWebGPU: boolean;
  label: string;
}

export function detectGraphicsCapabilities(): GraphicsCapabilities {
  const canvas = document.createElement('canvas');
  const gl2 = canvas.getContext('webgl2');
  const gl = gl2 || canvas.getContext('webgl');
  let gpu = '';
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  const isSoftwareGl = !gl || /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  const hasWebGL2 = Boolean(gl2);
  const hasWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;
  const label = isSoftwareGl
    ? 'WebGL Compatibilidad'
    : hasWebGPU
      ? 'WebGL2 + WebGPU Listo'
      : hasWebGL2
        ? 'WebGL2 Hardware'
        : 'WebGL Standard';
  return { isSoftwareGl, hasWebGL2, hasWebGPU, label };
}

const CinematicCompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSunScreen: { value: new THREE.Vector2(0.5, 0.75) },
    uSunVisible: { value: 0.7 },
    uGodRays: { value: 0.36 },
    uDof: { value: 0.0 },
    uMotionBlur: { value: 0.0 },
    uChroma: { value: 0.0 },
    uSsaoApprox: { value: 0.25 },
    uHdrContrast: { value: 1.08 },
    uSpellTint: { value: new THREE.Color('#000000') },
    uSpellTintAmt: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uSunScreen;
    uniform float uSunVisible;
    uniform float uGodRays;
    uniform float uDof;
    uniform float uMotionBlur;
    uniform float uChroma;
    uniform float uSsaoApprox;
    uniform float uHdrContrast;
    uniform vec3 uSpellTint;
    uniform float uSpellTintAmt;
    varying vec2 vUv;

    void main() {
      vec2 centerDir = vUv - vec2(0.5);
      float edgeDist = length(centerDir);

      // 1. Base / Motion Blur + Optional Chromatic Aberration + Peripheral DOF
      float blurAmp = uMotionBlur * edgeDist * 0.025 + uDof * smoothstep(0.22, 0.72, edgeDist) * 0.012;
      float chromaShift = (uChroma + uMotionBlur * 0.35) * edgeDist * 0.008;

      vec3 col = texture2D(tDiffuse, vUv).rgb;
      if (blurAmp > 0.0005 || chromaShift > 0.0002) {
        vec2 stepVec = normalize(centerDir + vec2(0.0001)) * blurAmp;
        vec3 acc = vec3(0.0);
        for (int i = -2; i <= 2; i++) {
          float fi = float(i) * 0.5;
          vec2 uvSample = clamp(vUv - stepVec * fi, 0.002, 0.998);
          float r = texture2D(tDiffuse, clamp(uvSample + centerDir * chromaShift, 0.002, 0.998)).r;
          float g = texture2D(tDiffuse, uvSample).g;
          float b = texture2D(tDiffuse, clamp(uvSample - centerDir * chromaShift, 0.002, 0.998)).b;
          acc += vec3(r, g, b);
        }
        col = acc / 5.0;
      }

      // 2. Volumetric Sun God Rays (Crepuscular Radial Light Shafts)
      if (uGodRays > 0.01 && uSunVisible > 0.02) {
        vec2 rayDelta = (vUv - uSunScreen) * (1.0 / 12.0) * 0.85;
        vec2 rayUv = vUv;
        float decay = 1.0;
        vec3 godRayAcc = vec3(0.0);
        for (int i = 0; i < 12; i++) {
          rayUv -= rayDelta;
          vec3 samp = texture2D(tDiffuse, clamp(rayUv, 0.002, 0.998)).rgb;
          float lum = dot(samp, vec3(0.299, 0.587, 0.114));
          float brightMask = smoothstep(0.62, 1.05, lum);
          godRayAcc += samp * brightMask * decay;
          decay *= 0.86;
        }
        col += godRayAcc * (uGodRays * uSunVisible * 0.085);
      }

      // 3. Screen-Space Ambient Occlusion Micro-Contrast Pass
      if (uSsaoApprox > 0.01) {
        float px = 0.0025;
        float cLum = dot(col, vec3(0.299, 0.587, 0.114));
        float nLum =
          dot(texture2D(tDiffuse, vUv + vec2(px, 0.0)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture2D(tDiffuse, vUv - vec2(px, 0.0)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture2D(tDiffuse, vUv + vec2(0.0, px)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture2D(tDiffuse, vUv - vec2(0.0, px)).rgb, vec3(0.299, 0.587, 0.114));
        float cavity = max(0.0, (nLum * 0.25) - cLum);
        col *= 1.0 - clamp(cavity * 1.4 * uSsaoApprox, 0.0, 0.24);
      }

      // 4. HDR Contrast & Subtle Cinematic Vignette + Spell Flash Tint
      col = mix(vec3(0.5), col, uHdrContrast);
      float vig = 1.0 - smoothstep(0.45, 0.95, edgeDist) * 0.26;
      col *= vig;
      col = mix(col, uSpellTint, clamp(uSpellTintAmt, 0.0, 0.35));

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

const _sunWorld = new THREE.Vector3();

export class PostProcessingPipeline {
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinematicPass: ShaderPass | null = null;
  private isSoftwareGl: boolean;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    isSoftwareGl: boolean,
  ) {
    this.isSoftwareGl = isSoftwareGl;
    if (isSoftwareGl) return;

    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.52,
      0.55,
      0.8,
    );
    this.composer.addPass(this.bloomPass);

    this.cinematicPass = new ShaderPass(CinematicCompositeShader);
    this.composer.addPass(this.cinematicPass);
    this.composer.addPass(new OutputPass());
  }

  public updateFrame(
    camera: THREE.PerspectiveCamera,
    sunDir: THREE.Vector3,
    dayFactor: number,
    fx: PostFxSettings,
    quality: GraphicsQuality,
    playerSpeed: number,
    impactPulse: number,
    spellTintHex: string,
    spellTintAmt: number,
  ) {
    if (!this.composer || !this.cinematicPass || !this.bloomPass) return;

    const qualityAllowPost = quality !== 'bajo';
    this.bloomPass.enabled = qualityAllowPost && fx.bloom;
    this.bloomPass.strength = quality === 'ultra' ? 0.68 : quality === 'alto' ? 0.5 : 0.3;

    // Project Sun position into screen UV
    _sunWorld.copy(camera.position).addScaledVector(sunDir, 200).project(camera);
    const inFront = _sunWorld.z < 1.0;
    const su = _sunWorld.x * 0.5 + 0.5;
    const sv = _sunWorld.y * 0.5 + 0.5;
    const offscreenFade =
      THREE.MathUtils.clamp(1.25 - Math.hypot(su - 0.5, sv - 0.5) * 1.1, 0, 1);

    const u = this.cinematicPass.uniforms;
    u.uSunScreen.value.set(su, sv);
    u.uSunVisible.value = inFront ? dayFactor * offscreenFade : 0.0;
    u.uGodRays.value = qualityAllowPost && fx.godRays ? (quality === 'ultra' ? 0.48 : 0.34) : 0.0;
    u.uDof.value = quality === 'ultra' && fx.dof ? 0.85 : fx.dof ? 0.55 : 0.0;
    u.uMotionBlur.value =
      qualityAllowPost && fx.motionBlur
        ? THREE.MathUtils.clamp((playerSpeed - 11) / 18, 0, 1)
        : 0.0;
    u.uChroma.value =
      (fx.chromaticAberration ? 0.55 : 0.0) + THREE.MathUtils.clamp(impactPulse, 0, 1.2);
    u.uSsaoApprox.value =
      qualityAllowPost && fx.ssao ? (quality === 'ultra' ? 0.4 : 0.25) : 0.0;
    u.uHdrContrast.value = fx.hdr ? 1.09 : 1.0;
    u.uSpellTint.value.set(spellTintHex);
    u.uSpellTintAmt.value = spellTintAmt;
  }

  public resize(width: number, height: number) {
    if (!this.composer || this.isSoftwareGl) return;
    this.composer.setSize(width, height);
    this.bloomPass?.resolution.set(width, height);
  }

  public render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  public dispose() {
    this.composer?.dispose();
  }
}
