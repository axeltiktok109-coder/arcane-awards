import React, { useEffect, useRef, useState } from 'react';
import { Eraser, RotateCcw, Sparkles } from 'lucide-react';
import { RuneStroke } from '../types/game';

interface RuneDrawingCanvasProps {
  strokes: RuneStroke[];
  onChange: (next: RuneStroke[]) => void;
  defaultColor?: string;
}

const BRUSH_COLORS = ['#38bdf8', '#fbbf24', '#a855f7', '#ef4444', '#4ade80', '#f8fafc'];

export const RuneDrawingCanvas: React.FC<RuneDrawingCanvasProps> = ({
  strokes,
  onChange,
  defaultColor = '#38bdf8',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [brushColor, setBrushColor] = useState(defaultColor);
  const [brushWidth, setBrushWidth] = useState(3);
  const [showGuide, setShowGuide] = useState(true);
  const drawingRef = useRef(false);
  const activePointsRef = useRef<Array<{ x: number; y: number }>>([]);

  useEffect(() => {
    setBrushColor(defaultColor);
  }, [defaultColor]);

  // Redraw strokes + optional sacred guide ring
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark arcane slate backdrop
    const bg = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.6);
    bg.addColorStop(0, '#131936');
    bg.addColorStop(1, '#070a14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (showGuide) {
      ctx.save();
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w / 2, 10);
      ctx.lineTo(w / 2, h - 10);
      ctx.moveTo(10, h / 2);
      ctx.lineTo(w - 10, h / 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const st of strokes) {
      if (st.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = st.color;
      ctx.shadowColor = st.color;
      ctx.shadowBlur = 10;
      ctx.lineWidth = st.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      st.points.forEach((pt, i) => {
        const px = pt.x * w;
        const py = pt.y * h;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }
  }, [strokes, showGuide]);

  const getNormCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    activePointsRef.current = [getNormCoords(e)];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = getNormCoords(e);
    const pts = activePointsRef.current;
    const last = pts[pts.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.008) return;
    pts.push(pt);

    // Live immediate canvas preview of current stroke
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx && last) {
      ctx.save();
      ctx.strokeStyle = brushColor;
      ctx.shadowColor = brushColor;
      ctx.shadowBlur = 10;
      ctx.lineWidth = brushWidth;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(last.x * canvas.width, last.y * canvas.height);
      ctx.lineTo(pt.x * canvas.width, pt.y * canvas.height);
      ctx.stroke();
      ctx.restore();
    }
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (activePointsRef.current.length >= 2) {
      onChange([
        ...strokes,
        {
          color: brushColor,
          width: brushWidth,
          points: [...activePointsRef.current],
        },
      ]);
    }
    activePointsRef.current = [];
  };

  const applyPresetStar = () => {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI * 2) / 5;
      pts.push({ x: 0.5 + Math.cos(a) * 0.34, y: 0.5 + Math.sin(a) * 0.34 });
    }
    onChange([...strokes, { color: brushColor, width: brushWidth, points: pts }]);
  };

  return (
    <div className="rounded-lg border border-amber-500/30 bg-[#080c1c] p-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-display font-bold text-amber-200 uppercase tracking-wider">
          Lienzo de Runas y Círculos Mágicos
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowGuide((g) => !g)}
            className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer ${
              showGuide
                ? 'border-amber-400/60 bg-amber-950/50 text-amber-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            Guía
          </button>
          <button
            type="button"
            onClick={applyPresetStar}
            className="px-2 py-0.5 rounded text-[10px] border border-sky-500/40 bg-sky-950/40 text-sky-200 flex items-center gap-1 cursor-pointer"
            title="Sello Estelar"
          >
            <Sparkles className="w-3 h-3" /> Sello
          </button>
          <button
            type="button"
            onClick={() => onChange(strokes.slice(0, -1))}
            disabled={strokes.length === 0}
            className="p-1 rounded border border-slate-700 text-slate-300 hover:border-amber-400 disabled:opacity-40 cursor-pointer"
            title="Deshacer trazo"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onChange([])}
            disabled={strokes.length === 0}
            className="p-1 rounded border border-slate-700 text-rose-300 hover:border-rose-400 disabled:opacity-40 cursor-pointer"
            title="Limpiar lienzo"
          >
            <Eraser className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <canvas
          ref={canvasRef}
          width={240}
          height={240}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="w-44 h-44 rounded-lg border border-amber-500/40 cursor-crosshair touch-none shrink-0"
        />
        <div className="flex flex-col gap-2 text-[11px] flex-1">
          <div className="text-slate-300 leading-snug">
            Dibuja runas, símbolos o círculos. Se proyectarán en 3D sobre los sellos, portales y núcleos de tu hechizo.
          </div>
          <div>
            <div className="text-[10px] text-slate-400 mb-1">Tinta Arcana</div>
            <div className="flex flex-wrap gap-1.5">
              {BRUSH_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setBrushColor(c)}
                  className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                    brushColor === c ? 'border-white scale-110' : 'border-slate-700'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
              <span>Grosor</span>
              <span className="font-mono-num text-amber-200">{brushWidth}px</span>
            </div>
            <input
              type="range"
              min={2}
              max={9}
              value={brushWidth}
              onChange={(e) => setBrushWidth(Number(e.target.value))}
              className="w-full accent-amber-400"
            />
          </div>
          <div className="text-[10px] text-slate-400 font-mono-num">
            Trazos guardados: {strokes.length}
          </div>
        </div>
      </div>
    </div>
  );
};
