import * as THREE from 'three';

export interface ProceduralTexturePack {
  stoneAlbedo: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  stoneRoughness: THREE.CanvasTexture;
  stoneMetalness: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  skinRoughness: THREE.CanvasTexture;
  magicCircle: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  sparkSprite: THREE.CanvasTexture;
  leafSprite: THREE.CanvasTexture;
  butterflySprite: THREE.CanvasTexture;
  scorchDecal: THREE.CanvasTexture;
  frostDecal: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  terrainRoughness: THREE.CanvasTexture;
  dispose: () => void;
}

function createNoiseCanvas(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  colorSpace: THREE.ColorSpace,
  aniso: number,
  repeat?: [number, number],
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.anisotropy = aniso;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. High-Res Stone Ashlar Albedo + Vein Detail
  const stoneAlbedo = createNoiseCanvas(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#333b4d';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 8;
      const cw = s / cols;
      const ch = s / rows;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const ox = (y % 2) * (cw * 0.5);
          const bx = (x * cw + ox) % s;
          const by = y * ch;
          const shade = 54 + ((x * 23 + y * 37) % 28);
          ctx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 16})`;
          ctx.fillRect(bx + 2, by + 2, cw - 4, ch - 4);
          // Subtle bevel highlight
          ctx.strokeStyle = 'rgba(220,235,255,0.12)';
          ctx.lineWidth = 2;
          ctx.strokeRect(bx + 3, by + 3, cw - 6, ch - 6);
          ctx.strokeStyle = 'rgba(10,14,26,0.85)';
          ctx.lineWidth = 3;
          ctx.strokeRect(bx, by, cw, ch);
        }
      }
      for (let i = 0; i < 3400; i++) {
        const px = Math.random() * s;
        const py = Math.random() * s;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(px, py, 2 + Math.random() * 2, 2);
      }
    },
    THREE.SRGBColorSpace,
    aniso,
    [6, 6],
  );

  // 2. Stone Normal (linear)
  const stoneNormal = createNoiseCanvas(
    512,
    (ctx, s) => {
      ctx.fillStyle = 'rgb(128,128,255)';
      ctx.fillRect(0, 0, s, s);
      const cw = s / 8;
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const ox = (y % 2) * (cw * 0.5);
          const bx = (x * cw + ox) % s;
          const by = y * cw;
          ctx.strokeStyle = 'rgb(76,76,205)';
          ctx.lineWidth = 5;
          ctx.strokeRect(bx, by, cw, cw);
        }
      }
      for (let i = 0; i < 3200; i++) {
        const nx = 112 + Math.floor(Math.random() * 32);
        const ny = 112 + Math.floor(Math.random() * 32);
        ctx.fillStyle = `rgb(${nx},${ny},248)`;
        ctx.fillRect(Math.random() * s, Math.random() * s, 3, 3);
      }
    },
    THREE.NoColorSpace,
    aniso,
    [6, 6],
  );

  // 3. Stone Roughness & Subtle Mineral Metalness
  const stoneRoughness = createNoiseCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#c4c4c4';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2400; i++) {
        const v = 140 + Math.floor(Math.random() * 95);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.random() * s, Math.random() * s, 4, 4);
      }
    },
    THREE.NoColorSpace,
    aniso,
    [6, 6],
  );

  const stoneMetalness = createNoiseCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#181818';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 600; i++) {
        const v = 25 + Math.floor(Math.random() * 48);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.random() * s, Math.random() * s, 3, 3);
      }
    },
    THREE.NoColorSpace,
    aniso,
    [6, 6],
  );

  // 4. Wood / Bark Albedo & Normal
  const woodAlbedo = createNoiseCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#4a2e1d';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 4) {
        const v = 42 + Math.floor(Math.sin(x * 0.25) * 14 + Math.random() * 14);
        ctx.fillStyle = `rgb(${v + 24}, ${v + 4}, ${v - 8})`;
        ctx.fillRect(x, 0, 3, s);
      }
    },
    THREE.SRGBColorSpace,
    aniso,
    [2, 4],
  );

  const woodNormal = createNoiseCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = 'rgb(128,128,255)';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 4) {
        const nx = 110 + Math.floor(Math.sin(x * 0.4) * 24);
        ctx.fillStyle = `rgb(${nx},128,246)`;
        ctx.fillRect(x, 0, 2, s);
      }
    },
    THREE.NoColorSpace,
    aniso,
    [2, 4],
  );

  // 5. Woven Cloth Normal Map (Armor/Tunics/Capes)
  const fabricNormal = createNoiseCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = 'rgb(128,128,255)';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        for (let x = 0; x < s; x += 4) {
          const diag = ((x + y) / 4) % 2 === 0;
          ctx.fillStyle = diag ? 'rgb(142,136,248)' : 'rgb(114,120,248)';
          ctx.fillRect(x, y, 2, 2);
        }
      }
    },
    THREE.NoColorSpace,
    aniso,
    [8, 8],
  );

  // 6. Skin Micro-Roughness Map
  const skinRoughness = createNoiseCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#9e9e9e';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2800; i++) {
        const v = 132 + Math.floor(Math.random() * 46);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
      }
    },
    THREE.NoColorSpace,
    aniso,
  );

  // 7. Arcane Magic Circle
  const magicCircle = createNoiseCanvas(
    512,
    (ctx, s) => {
      const half = s / 2;
      ctx.clearRect(0, 0, s, s);
      ctx.translate(half, half);
      ctx.strokeStyle = '#ffffff';
      [235, 215, 165, 110, 56].forEach((r, idx) => {
        ctx.beginPath();
        ctx.lineWidth = idx === 0 ? 5 : 2.5;
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      });
      for (let st = 0; st < 2; st++) {
        ctx.beginPath();
        for (let i = 0; i <= 3; i++) {
          const a = (i * Math.PI * 2) / 3 + st * (Math.PI / 3);
          const px = Math.cos(a) * 212;
          const py = Math.sin(a) * 212;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI * 2) / 24;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3, -196, 6, 16);
        ctx.restore();
      }
    },
    THREE.SRGBColorSpace,
    aniso,
  );

  // 8. Soft Contact Shadow
  const contactShadow = createNoiseCanvas(
    128,
    (ctx) => {
      const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0, 'rgba(0,0,0,0.68)');
      grad.addColorStop(0.55, 'rgba(0,0,0,0.3)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    },
    THREE.SRGBColorSpace,
    aniso,
  );

  // 9. Spark / Glow Sprite
  const sparkSprite = createNoiseCanvas(
    128,
    (ctx) => {
      const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.28, 'rgba(255,255,255,0.85)');
      grad.addColorStop(0.6, 'rgba(255,255,255,0.22)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    },
    THREE.SRGBColorSpace,
    aniso,
  );

  // 10. Floating Leaf Sprite
  const leafSprite = createNoiseCanvas(
    64,
    (ctx) => {
      ctx.clearRect(0, 0, 64, 64);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(32, 6);
      ctx.quadraticCurveTo(56, 26, 32, 58);
      ctx.quadraticCurveTo(8, 26, 32, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(32, 10);
      ctx.lineTo(32, 56);
      ctx.stroke();
    },
    THREE.SRGBColorSpace,
    aniso,
  );

  // 11. Butterfly Wing Pair Sprite
  const butterflySprite = createNoiseCanvas(
    64,
    (ctx) => {
      ctx.clearRect(0, 0, 64, 64);
      ctx.fillStyle = '#ffffff';
      // Left & right stylized wings
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.ellipse(32 + dir * 13, 24, 14, 11, dir * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(32 + dir * 10, 40, 10, 9, -dir * 0.3, 0, Math.PI * 2);
        ctx.fill();
      });
    },
    THREE.SRGBColorSpace,
    aniso,
  );

  // 12. Scorch & Frost Ground Decals
  const scorchDecal = createNoiseCanvas(
    128,
    (ctx) => {
      const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      grad.addColorStop(0, 'rgba(12,10,9,0.92)');
      grad.addColorStop(0.45, 'rgba(124,45,18,0.55)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    },
    THREE.SRGBColorSpace,
    aniso,
  );

  const frostDecal = createNoiseCanvas(
    128,
    (ctx) => {
      const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
      grad.addColorStop(0, 'rgba(224,242,254,0.88)');
      grad.addColorStop(0.5, 'rgba(56,189,248,0.45)');
      grad.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    },
    THREE.SRGBColorSpace,
    aniso,
  );

  // 13. Water Normal Map
  const waterNormal = createNoiseCanvas(
    256,
    (ctx) => {
      const wImg = ctx.createImageData(256, 256);
      for (let y = 0; y < 256; y++) {
        for (let x = 0; x < 256; x++) {
          const u = (x / 256) * Math.PI * 2;
          const v = (y / 256) * Math.PI * 2;
          const nx = Math.sin(u * 4 + Math.cos(v * 3)) * 0.4 + Math.cos(u * 7 - v * 5) * 0.25;
          const ny = Math.cos(v * 4 + Math.sin(u * 3)) * 0.4 + Math.sin(v * 6 + u * 5) * 0.25;
          const idx = (y * 256 + x) * 4;
          wImg.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
          wImg.data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
          wImg.data[idx + 2] = 240;
          wImg.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(wImg, 0, 0);
    },
    THREE.NoColorSpace,
    aniso,
    [12, 12],
  );

  // 14. Terrain Roughness Map
  const terrainRoughness = createNoiseCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2400; i++) {
        const v = 140 + Math.floor(Math.random() * 90);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.random() * s, Math.random() * s, 4, 4);
      }
    },
    THREE.NoColorSpace,
    aniso,
    [32, 32],
  );

  const all = [
    stoneAlbedo,
    stoneNormal,
    stoneRoughness,
    stoneMetalness,
    woodAlbedo,
    woodNormal,
    fabricNormal,
    skinRoughness,
    magicCircle,
    contactShadow,
    sparkSprite,
    leafSprite,
    butterflySprite,
    scorchDecal,
    frostDecal,
    waterNormal,
    terrainRoughness,
  ];

  return {
    stoneAlbedo,
    stoneNormal,
    stoneRoughness,
    stoneMetalness,
    woodAlbedo,
    woodNormal,
    fabricNormal,
    skinRoughness,
    magicCircle,
    contactShadow,
    sparkSprite,
    leafSprite,
    butterflySprite,
    scorchDecal,
    frostDecal,
    waterNormal,
    terrainRoughness,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
