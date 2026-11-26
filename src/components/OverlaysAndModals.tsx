import React from 'react';
import { Camera, Download, Save, Sliders, Sparkles, X } from 'lucide-react';
import { FACTIONS, WORLD_NPCS } from '../data/worldData';
import {
  GraphicsQuality,
  PostFxSettings,
  SeasonType,
  WeatherType,
} from '../types/game';

interface DialogueModalProps {
  npcId: string;
  onTrainSchool: (schoolId: string) => void;
  onClose: () => void;
}

export const DialogueModal: React.FC<DialogueModalProps> = ({
  npcId,
  onTrainSchool,
  onClose,
}) => {
  const npc = WORLD_NPCS.find((n) => n.id === npcId);
  if (!npc) return null;
  const faction = FACTIONS[npc.faction];

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 p-6">
      <div className="w-full max-w-2xl rounded-xl bg-[#0a0f1f]/95 border border-amber-500/50 shadow-2xl p-5 space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <div className="font-display font-bold text-lg text-amber-200">{npc.name}</div>
            <div className="text-xs text-sky-300">
              {npc.role} · <span style={{ color: faction.color }}>{faction.name}</span>
            </div>
            <div className="text-[11px] text-slate-400 italic">Personalidad: {npc.personality}</div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-100 leading-relaxed bg-[#0f172a] p-3.5 rounded-lg border border-slate-800">
          “{npc.dialogueGreeting}”
        </p>
        <p className="text-xs text-amber-200/90 bg-amber-950/30 p-3 rounded-lg border border-amber-500/30">
          {npc.dialogueLesson}
        </p>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button
            onClick={() => {
              onTrainSchool(npc.schoolId);
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Recibir Entrenamiento (+35 XP)
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            Despedirse
          </button>
        </div>
      </div>
    </div>
  );
};

interface SettingsModalProps {
  quality: GraphicsQuality;
  postFx: PostFxSettings;
  graphicsBackend: string;
  weather: WeatherType;
  season: SeasonType;
  timeOfDay: number;
  autoCycleTime: boolean;
  volume: number;
  onChangeQuality: (q: GraphicsQuality) => void;
  onChangePostFx: (fx: PostFxSettings) => void;
  onChangeWeather: (w: WeatherType) => void;
  onChangeSeason: (s: SeasonType) => void;
  onChangeTime: (t: number, auto: boolean) => void;
  onChangeVolume: (v: number) => void;
  onSaveGame: () => void;
  onReturnToTitle: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  quality,
  postFx,
  graphicsBackend,
  weather,
  season,
  timeOfDay,
  autoCycleTime,
  volume,
  onChangeQuality,
  onChangePostFx,
  onChangeWeather,
  onChangeSeason,
  onChangeTime,
  onChangeVolume,
  onSaveGame,
  onReturnToTitle,
  onClose,
}) => {
  const toggleFx = (k: keyof PostFxSettings) => {
    onChangePostFx({ ...postFx, [k]: !postFx[k] });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-xl bg-[#0a0f1f] border border-amber-500/45 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1428]">
          <div className="flex items-center gap-2 font-display font-bold text-base text-amber-200">
            <Sliders className="w-4 h-4 text-amber-400" /> Pausa, Gráficos y Clima
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-sky-950 border border-sky-500/40 text-[10px] text-sky-300 font-mono-num">
              {graphicsBackend}
            </span>
            <button onClick={onClose} className="p-1 rounded bg-slate-800 text-slate-200 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 text-xs overflow-y-auto arcane-scroll">
          <div>
            <label className="block text-slate-400 mb-1.5">Calidad Gráfica Adaptable</label>
            <div className="grid grid-cols-4 gap-2">
              {(['bajo', 'medio', 'alto', 'ultra'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  onClick={() => onChangeQuality(q)}
                  className={`py-2 rounded border capitalize font-semibold cursor-pointer ${
                    quality === q
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Advanced Post-Processing Toggles */}
          <div>
            <label className="block text-slate-400 mb-1.5">Efectos Cinematográficos & Post-Procesado</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: 'bloom' as const, label: 'Bloom' },
                { key: 'godRays' as const, label: 'God Rays' },
                { key: 'ssao' as const, label: 'Oclusión AO' },
                { key: 'hdr' as const, label: 'HDR Contrast' },
                { key: 'dof' as const, label: 'Depth of Field' },
                { key: 'motionBlur' as const, label: 'Motion Blur' },
                { key: 'chromaticAberration' as const, label: 'Aberración' },
                { key: 'cinematicsEnabled' as const, label: 'Cinemáticas' },
              ].map((item) => (
                <label
                  key={item.key}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border cursor-pointer select-none ${
                    postFx[item.key]
                      ? 'bg-sky-500/15 border-sky-400/60 text-sky-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={postFx[item.key]}
                    onChange={() => toggleFx(item.key)}
                    className="accent-sky-400"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Clima Dinámico</label>
              <select
                value={weather}
                onChange={(e) => onChangeWeather(e.target.value as WeatherType)}
                className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-white"
              >
                <option value="despejado">Despejado</option>
                <option value="lluvia">Lluvia Arcana</option>
                <option value="nieve">Nieve Invernal</option>
                <option value="tormenta">Tormenta Eléctrica</option>
                <option value="niebla">Niebla Mística</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Estación</label>
              <select
                value={season}
                onChange={(e) => onChangeSeason(e.target.value as SeasonType)}
                className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-white"
              >
                <option value="primavera">Primavera</option>
                <option value="verano">Verano</option>
                <option value="otono">Otoño</option>
                <option value="invierno">Invierno</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-slate-400 mb-1">
              <span>Ciclo Día/Noche ({Math.floor(timeOfDay)}:00h)</span>
              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCycleTime}
                  onChange={(e) => onChangeTime(timeOfDay, e.target.checked)}
                />
                Automático
              </label>
            </div>
            <input
              type="range"
              min={0}
              max={23.9}
              step={0.5}
              value={timeOfDay}
              onChange={(e) => onChangeTime(Number(e.target.value), autoCycleTime)}
              className="w-full accent-amber-400"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Volumen Maestro ({Math.round(volume * 100)}%)</label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              className="w-full accent-sky-400"
            />
          </div>

          <div className="pt-2 flex flex-wrap gap-2 justify-between border-t border-slate-800">
            <button
              onClick={onSaveGame}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
            >
              <Save className="w-4 h-4" /> Guardar Partida
            </button>
            <div className="flex gap-2">
              <button
                onClick={onReturnToTitle}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 font-semibold cursor-pointer"
              >
                Menú Principal
              </button>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
              >
                Reanudar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface PhotoModeOverlayProps {
  onCapture: () => void;
  onClose: () => void;
}

export const PhotoModeOverlay: React.FC<PhotoModeOverlayProps> = ({ onCapture, onClose }) => (
  <div className="fixed inset-x-0 bottom-6 z-30 flex justify-center pointer-events-none">
    <div className="pointer-events-auto flex items-center gap-3 px-5 py-3 rounded-xl bg-[#090e1f]/92 border border-amber-400/50 shadow-2xl text-xs">
      <Camera className="w-4 h-4 text-amber-400" />
      <span className="text-slate-200">Modo Fotografía · Arrastra para encuadrar · Rueda para zoom</span>
      <button
        onClick={onCapture}
        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" /> Capturar PNG
      </button>
      <button
        onClick={onClose}
        className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
      >
        Salir
      </button>
    </div>
  </div>
);
