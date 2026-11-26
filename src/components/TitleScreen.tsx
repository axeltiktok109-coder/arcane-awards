import React, { useEffect } from 'react';
import { Sparkles, Swords, User, Users, Volume2, VolumeX } from 'lucide-react';

interface TitleScreenProps {
  characterName: string;
  rank: string;
  level: number;
  muted: boolean;
  onToggleMute: () => void;
  onStartGame: () => void;
  onOpenCharacterStudio: () => void;
  onOpenMultiplayer: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  characterName,
  rank,
  level,
  muted,
  onToggleMute,
  onStartGame,
  onOpenCharacterStudio,
  onOpenMultiplayer,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartGame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStartGame]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none p-6 md:p-10 bg-gradient-to-t from-[#050814]/85 via-transparent to-[#050814]/70">
      {/* Top Bar */}
      <div className="flex items-center justify-between pointer-events-auto">
        <div className="flex items-center gap-3 px-4 py-2 rounded-lg bg-[#0b1022]/90 border border-amber-500/35 text-xs tracking-wider uppercase text-amber-200">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span>Master Edition · Mundo Abierto 3D</span>
        </div>
        <button
          onClick={onToggleMute}
          className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0b1022]/90 border border-slate-700 hover:border-amber-400/60 text-slate-200 text-xs transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
          <span>{muted ? 'Audio Silenciado' : 'Audio Activo'}</span>
        </button>
      </div>

      {/* Center / Left Hero Lockup over negative space */}
      <div className="my-auto max-w-xl pointer-events-auto">
        <svg
          viewBox="0 0 540 155"
          className="w-full max-w-[490px] drop-shadow-[0_8px_28px_rgba(0,0,0,0.85)]"
          aria-label="Arcane Wars: Legends of Magic"
        >
          <defs>
            <linearGradient id="goldTitle" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#fb923c" />
            </linearGradient>
            <linearGradient id="arcaneLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(56,189,248,0)" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="rgba(56,189,248,0)" />
            </linearGradient>
          </defs>
          <g transform="translate(26, 20)">
            <polygon points="24,0 44,24 24,48 4,24" fill="none" stroke="#38bdf8" strokeWidth="2.5" />
            <circle cx="24" cy="24" r="9" fill="url(#goldTitle)" />
            <circle cx="24" cy="24" r="18" fill="none" stroke="url(#goldTitle)" strokeWidth="1.2" strokeDasharray="4 4" />
          </g>
          <text
            x="92"
            y="66"
            fill="url(#goldTitle)"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="900"
            fontSize="46"
            letterSpacing="4"
          >
            ARCANE WARS
          </text>
          <rect x="92" y="80" width="415" height="2" fill="url(#arcaneLine)" />
          <text
            x="95"
            y="112"
            fill="#e2e8f0"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="700"
            fontSize="20"
            letterSpacing="6"
          >
            LEGENDS OF MAGIC
          </text>
          <text
            x="95"
            y="138"
            fill="#94a3b8"
            fontFamily="Inter, sans-serif"
            fontSize="12"
            letterSpacing="2"
          >
            47 ESCUELAS · FUSIÓN ARCANA · JEFES · ACADEMIA · ONLINE
          </text>
        </svg>

        <div className="mt-4 mb-6 inline-flex items-center gap-3 px-4 py-2 rounded-lg bg-[#0b1022]/90 border border-sky-500/30 text-sm text-slate-200">
          <span className="text-sky-300 font-semibold">{characterName}</span>
          <span className="text-slate-500">·</span>
          <span className="text-amber-300 font-display text-xs uppercase tracking-wider">{rank}</span>
          <span className="text-slate-500">·</span>
          <span className="font-mono-num text-xs text-slate-300">Nv. {level}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={onStartGame}
            className="flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-display font-bold tracking-wider uppercase shadow-[0_0_24px_rgba(245,158,11,0.45)] transition-transform active:scale-95 cursor-pointer"
          >
            <Swords className="w-5 h-5" />
            <span>Entrar al Reino</span>
          </button>

          <button
            onClick={onOpenCharacterStudio}
            className="flex items-center gap-2 px-5 py-3.5 rounded-lg bg-[#0d1428]/95 hover:bg-[#152040] border border-sky-400/45 text-sky-100 font-medium text-sm transition-colors cursor-pointer"
          >
            <User className="w-4 h-4 text-sky-400" />
            <span>Vestidor 3D</span>
          </button>

          <button
            onClick={onOpenMultiplayer}
            className="flex items-center gap-2 px-5 py-3.5 rounded-lg bg-[#0d1428]/95 hover:bg-[#152040] border border-purple-400/45 text-purple-100 font-medium text-sm transition-colors cursor-pointer"
          >
            <Users className="w-4 h-4 text-purple-400" />
            <span>Multijugador</span>
          </button>
        </div>
      </div>

      {/* Bottom Flat Control Hint Line */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300/90 font-mono-num">
        <div className="px-4 py-2 rounded-lg bg-[#0b1022]/88 border border-slate-800">
          WASD Mover · Ctrl Correr · Doble Espacio Volar · Ratón Apuntar / Shift Lock · Clic Izq/1-6 Hechizos · Clic Der Rotar Cámara/Escudo · R Definitiva · V 1ª/3ª · M Dragón · F Interactuar
        </div>
        <div className="text-amber-300/90 font-medium">Pulsa Enter o Espacio para comenzar</div>
      </div>
    </div>
  );
};
