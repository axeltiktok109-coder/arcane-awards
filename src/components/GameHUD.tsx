import React, { useEffect, useRef } from 'react';
import {
  BookOpen,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Flame,
  Hammer,
  Package,
  Settings,
  Shield,
  Sparkles,
  User,
  Users,
  Volume2,
  VolumeX,
  Wind,
  Camera,
  Wand2,
  Zap,
} from 'lucide-react';
import { SCHOOL_MAP, SPELL_MAP, ULTIMATE_MAP } from '../data/magicData';
import {
  AbsoluteSpellBlueprint,
  DamageNumberEvent,
  PlayerStats,
  SpellDef,
  WorldHudSnapshot,
} from '../types/game';

interface GameHUDProps {
  hud: WorldHudSnapshot;
  stats: PlayerStats;
  equippedSpellIds: string[];
  fusedSpells: SpellDef[];
  absoluteSpells?: AbsoluteSpellBlueprint[];
  creativeMode?: boolean;
  equippedUltimateId: string;
  damageNumbers: DamageNumberEvent[];
  mpConnected: boolean;
  mpRoomName: string;
  muted: boolean;
  zenMode: boolean;
  onToggleZenMode: () => void;
  onToggleMute: () => void;
  onCastSlot: (idx: number) => void;
  onCastUltimate: () => void;
  onTogglePerspective: () => void;
  onToggleShiftLock?: () => void;
  onToggleMount: () => void;
  onToggleGrimoireBook?: () => void;
  onInteract: () => void;
  onOpenPanel: (
    panel:
      | 'character'
      | 'grimoire'
      | 'absolute_grimoire'
      | 'fusion'
      | 'inventory'
      | 'academy'
      | 'housing'
      | 'multiplayer'
      | 'settings'
      | 'photo',
  ) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  stats,
  equippedSpellIds,
  fusedSpells,
  absoluteSpells = [],
  creativeMode = false,
  equippedUltimateId,
  damageNumbers,
  mpConnected,
  mpRoomName,
  muted,
  zenMode,
  onToggleZenMode,
  onToggleMute,
  onCastSlot,
  onCastUltimate,
  onTogglePerspective,
  onToggleShiftLock,
  onToggleMount,
  onToggleGrimoireBook,
  onInteract,
  onOpenPanel,
}) => {
  const reticleRef = useRef<HTMLDivElement | null>(null);
  const isCenteredAim = Boolean(hud.shiftLock || hud.perspective === 'first' || hud.pointerLocked);

  useEffect(() => {
    const el = reticleRef.current;
    if (!el) return;
    if (isCenteredAim) {
      el.style.left = '50%';
      el.style.top = '50%';
      return;
    }
    const onMove = (e: PointerEvent) => {
      if (!reticleRef.current) return;
      reticleRef.current.style.left = `${e.clientX}px`;
      reticleRef.current.style.top = `${e.clientY}px`;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [isCenteredAim]);

  const fusedMap = Object.fromEntries(fusedSpells.map((s) => [s.id, s]));
  const absMap = Object.fromEntries(absoluteSpells.map((a) => [a.id, a]));
  const equippedSpells = equippedSpellIds
    .map((id) => {
      const abs = absMap[id];
      if (abs) {
        return {
          id: abs.id,
          name: abs.name,
          schoolId: abs.schoolId,
          category: 'projectile',
          manaCost: abs.manaCost,
          cooldown: abs.cooldown,
          baseDamage: abs.damage,
          range: abs.range,
          radius: abs.size * 2,
          speed: abs.speed,
          description: abs.description,
          customColor: abs.primaryColor,
        } as SpellDef & { customColor?: string };
      }
      return fusedMap[id] || SPELL_MAP[id];
    })
    .filter(Boolean) as Array<SpellDef & { customColor?: string }>;
  const ultimate = ULTIMATE_MAP[equippedUltimateId];

  const hour = Math.floor(hud.timeOfDay);
  const min = Math.floor((hud.timeOfDay - hour) * 60);
  const timeStr = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;

  if (zenMode) {
    return (
      <div className="fixed inset-0 pointer-events-none z-20 p-4 flex items-end justify-center">
        <button
          onClick={onToggleZenMode}
          className="pointer-events-auto flex items-center gap-2 px-4 py-2 rounded-lg bg-[#090e1f]/90 border border-amber-500/40 text-xs text-amber-200 cursor-pointer"
        >
          <Eye className="w-4 h-4" />
          <span>Mostrar HUD (H)</span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 pointer-events-none z-20 select-none">
      {/* Floating 3D-Projected Damage Numbers */}
      {damageNumbers.map((dn) => (
        <div
          key={dn.id}
          style={{ left: `${dn.x}%`, top: `${dn.y}%`, color: dn.color }}
          className="absolute -translate-x-1/2 -translate-y-1/2 font-display font-black drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] transition-transform duration-300"
        >
          {dn.label && <div className="text-[11px] text-center uppercase tracking-wider">{dn.label}</div>}
          {dn.value > 0 && (
            <div className={`${dn.isCrit ? 'text-2xl' : 'text-lg'} font-mono-num`}>
              {dn.isHeal ? `+${dn.value}` : dn.value}
            </div>
          )}
        </div>
      ))}

      {/* Dynamic Aim Reticle: tracks Mouse Cursor in free-aim or locks to Center in Shift Lock / 1st-person */}
      <div
        ref={reticleRef}
        style={{
          left: isCenteredAim ? '50%' : `${hud.aimScreenX ?? 50}%`,
          top: isCenteredAim ? '50%' : `${hud.aimScreenY ?? 50}%`,
        }}
        className={`fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none transition-transform duration-75 ${
          hud.hoveredTarget ? 'scale-115 opacity-95' : hud.shiftLock ? 'opacity-90' : 'opacity-80'
        }`}
      >
        <svg width="30" height="30" viewBox="0 0 30 30">
          {hud.shiftLock && (
            <circle
              cx="15"
              cy="15"
              r="11"
              fill="none"
              stroke={hud.hoveredTarget ? '#f43f5e' : '#34d399'}
              strokeWidth="1.3"
              strokeDasharray="4 3"
            />
          )}
          <circle
            cx="15"
            cy="15"
            r={hud.hoveredTarget ? '4.5' : '3.2'}
            fill="none"
            stroke={hud.hoveredTarget ? '#fbbf24' : '#e2e8f0'}
            strokeWidth="1.4"
          />
          <line
            x1="15"
            y1="2"
            x2="15"
            y2="8"
            stroke={hud.hoveredTarget ? '#f43f5e' : hud.shiftLock ? '#34d399' : '#38bdf8'}
            strokeWidth="1.4"
          />
          <line
            x1="15"
            y1="22"
            x2="15"
            y2="28"
            stroke={hud.hoveredTarget ? '#f43f5e' : hud.shiftLock ? '#34d399' : '#38bdf8'}
            strokeWidth="1.4"
          />
          <line
            x1="2"
            y1="15"
            x2="8"
            y2="15"
            stroke={hud.hoveredTarget ? '#f43f5e' : hud.shiftLock ? '#34d399' : '#38bdf8'}
            strokeWidth="1.4"
          />
          <line
            x1="22"
            y1="15"
            x2="28"
            y2="15"
            stroke={hud.hoveredTarget ? '#f43f5e' : hud.shiftLock ? '#34d399' : '#38bdf8'}
            strokeWidth="1.4"
          />
        </svg>
      </div>

      {/* TOP-LEFT: Player Vitals, Rank & Level */}
      <div className="absolute top-4 left-4 flex flex-col gap-2 w-72 pointer-events-auto">
        <div className="p-3 rounded-lg bg-[#090e1f]/90 border border-amber-500/35 shadow-lg">
          <div className="flex items-center justify-between mb-1.5">
            <div>
              <div className="text-xs font-display font-bold text-amber-300 tracking-wider uppercase">
                {stats.rank} · Nv.{stats.level}
              </div>
              <div className="text-[11px] text-slate-300">Poder Arcano: <span className="font-mono-num text-sky-300">{stats.arcanePower}</span></div>
            </div>
            <div className="text-right font-mono-num text-xs text-amber-300">
              {stats.gold} Oro
            </div>
          </div>

          {/* HP */}
          <div className="mb-1.5">
            <div className="flex justify-between text-[10px] text-rose-200 font-mono-num mb-0.5">
              <span>VIDA</span>
              <span>{hud.hp} / {hud.maxHp}</span>
            </div>
            <div className="h-2 rounded-sm bg-slate-900 overflow-hidden border border-rose-950">
              <div
                className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all duration-150"
                style={{ width: `${Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100))}%` }}
              />
            </div>
          </div>

          {/* MANA */}
          <div className="mb-1.5">
            <div className="flex justify-between text-[10px] text-sky-200 font-mono-num mb-0.5">
              <span>MANÁ</span>
              <span>{hud.mana} / {hud.maxMana}</span>
            </div>
            <div className="h-2 rounded-sm bg-slate-900 overflow-hidden border border-sky-950">
              <div
                className="h-full bg-gradient-to-r from-blue-600 to-cyan-400 transition-all duration-150"
                style={{ width: `${Math.max(0, Math.min(100, (hud.mana / hud.maxMana) * 100))}%` }}
              />
            </div>
          </div>

          {/* STAMINA + XP */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="h-1.5 rounded-sm bg-slate-900 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-100"
                  style={{ width: `${Math.max(0, Math.min(100, (hud.stamina / hud.maxStamina) * 100))}%` }}
                />
              </div>
              <div className="text-[9px] text-emerald-300/90 mt-0.5 font-mono-num">ENERGÍA {hud.stamina}</div>
            </div>
            <div>
              <div className="h-1.5 rounded-sm bg-slate-900 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-200"
                  style={{ width: `${Math.max(0, Math.min(100, (stats.xp / stats.xpToNext) * 100))}%` }}
                />
              </div>
              <div className="text-[9px] text-amber-300/90 mt-0.5 font-mono-num">XP {stats.xp}/{stats.xpToNext}</div>
            </div>
          </div>
        </div>

        {/* Status tags */}
        <div className="flex flex-wrap gap-1.5 text-[10px]">
          {hud.flying && (
            <span className="px-2 py-0.5 rounded bg-sky-950/90 border border-sky-400/50 text-sky-200 flex items-center gap-1">
              <Wind className="w-3 h-3" /> Vuelo Mágico
            </span>
          )}
          {hud.mounted && (
            <span className="px-2 py-0.5 rounded bg-orange-950/90 border border-orange-400/50 text-orange-200 flex items-center gap-1">
              <Flame className="w-3 h-3" /> Dragón Montado
            </span>
          )}
          {hud.shielding && (
            <span className="px-2 py-0.5 rounded bg-cyan-950/90 border border-cyan-400/50 text-cyan-200 flex items-center gap-1">
              <Shield className="w-3 h-3" /> Escudo Activo
            </span>
          )}
          {creativeMode && (
            <span className="px-2 py-0.5 rounded bg-fuchsia-950/90 border border-fuchsia-400/60 text-fuchsia-200 flex items-center gap-1">
              <Zap className="w-3 h-3" /> Modo Creativo
            </span>
          )}
          {hud.shiftLock && (
            <span className="px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-400/60 text-emerald-200 flex items-center gap-1">
              <Crosshair className="w-3 h-3" /> Shift Lock
            </span>
          )}
        </div>
      </div>

      {/* TOP-CENTER: Boss Health Bar or Locked Target */}
      {(hud.activeBoss || hud.lockedTarget) && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 w-[380px] max-w-[90vw]">
          {hud.activeBoss ? (
            <div className="p-2.5 rounded-lg bg-[#140814]/92 border border-rose-500/60 shadow-xl">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-display font-bold text-rose-300 tracking-wide">
                  {hud.activeBoss.name} · Fase {hud.activeBoss.phase}
                </span>
                <span className="font-mono-num text-rose-200">
                  {hud.activeBoss.hp} / {hud.activeBoss.maxHp}
                </span>
              </div>
              <div className="h-2.5 rounded-sm bg-slate-950 overflow-hidden border border-rose-900">
                <div
                  className="h-full bg-gradient-to-r from-red-700 via-rose-500 to-amber-400 transition-all duration-150"
                  style={{ width: `${(hud.activeBoss.hp / hud.activeBoss.maxHp) * 100}%` }}
                />
              </div>
            </div>
          ) : hud.lockedTarget ? (
            <div className="p-2 rounded-lg bg-[#090e1f]/90 border border-amber-400/50">
              <div className="flex justify-between text-xs text-amber-200 mb-1">
                <span>Objetivo: {hud.lockedTarget.name}</span>
                <span className="font-mono-num">{hud.lockedTarget.hp}/{hud.lockedTarget.maxHp}</span>
              </div>
              <div className="h-1.5 rounded-sm bg-slate-900 overflow-hidden">
                <div
                  className="h-full bg-amber-400"
                  style={{ width: `${(hud.lockedTarget.hp / hud.lockedTarget.maxHp) * 100}%` }}
                />
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* TOP-RIGHT: Minimap Radar + Biome + Environment + Quick System Buttons */}
      <div className="absolute top-4 right-4 flex flex-col items-end gap-2 pointer-events-auto">
        <div className="p-2.5 rounded-lg bg-[#090e1f]/90 border border-slate-700/80 flex items-center gap-3">
          {/* Circular Radar Minimap */}
          <div className="relative w-20 h-20 rounded-full bg-[#060a16] border border-amber-500/45 overflow-hidden shrink-0">
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-10 h-10 rounded-full border border-slate-800" />
            </div>
            {/* Player dot */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white" />
            {hud.minimapEntities.map((e, i) => {
              const dx = ((e.x - hud.playerX) / 90) * 38;
              const dz = ((e.z - hud.playerZ) / 90) * 38;
              if (Math.hypot(dx, dz) > 38) return null;
              return (
                <div
                  key={i}
                  style={{
                    left: `${40 + dx}px`,
                    top: `${40 + dz}px`,
                    backgroundColor: e.color,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full"
                />
              );
            })}
          </div>

          <div className="text-right text-[11px] space-y-0.5">
            <div className="font-display font-bold text-amber-200 max-w-[150px] truncate">
              {hud.biomeName}
            </div>
            <div className="text-slate-300 font-mono-num">
              {timeStr} · {hud.weather.toUpperCase()} · {hud.season}
            </div>
            <div className="text-slate-400 font-mono-num">
              X:{Math.round(hud.playerX)} Z:{Math.round(hud.playerZ)} · {hud.fps} FPS
            </div>
            {hud.graphicsBackend && (
              <div className="text-[10px] text-sky-300/90 font-mono-num">
                {hud.graphicsBackend} · Físicas:{hud.physicsBodiesCount ?? 0}
              </div>
            )}
            <div className="text-[10px] text-emerald-300">
              {mpConnected ? `Online: ${mpRoomName.slice(0, 22)}` : 'Modo Local (Conectando...)'}
            </div>
          </div>
        </div>

        {/* Compact Utility Controls */}
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {onToggleShiftLock && (
            <button
              onClick={onToggleShiftLock}
              title="Alternar Puntería por Ratón o Shift Lock (Shift)"
              className={`px-2.5 py-1.5 rounded border text-[11px] flex items-center gap-1 cursor-pointer ${
                hud.shiftLock
                  ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200 font-semibold'
                  : 'bg-[#090e1f]/90 border-slate-700 hover:border-sky-400 text-slate-200'
              }`}
            >
              <Crosshair className="w-3 h-3" />
              {hud.shiftLock ? 'Shift Lock (Shift)' : 'Puntería Ratón (Shift)'}
            </button>
          )}
          <button
            onClick={onTogglePerspective}
            title="Cambiar Cámara 1ª/3ª Persona (V)"
            className="px-2.5 py-1.5 rounded bg-[#090e1f]/90 border border-slate-700 hover:border-sky-400 text-[11px] text-slate-200 cursor-pointer"
          >
            {hud.perspective === 'third' ? '3ª Pers (V)' : '1ª Pers (V)'}
          </button>
          <button
            onClick={onToggleMount}
            title="Montar Dragón (M)"
            className="px-2.5 py-1.5 rounded bg-[#090e1f]/90 border border-slate-700 hover:border-orange-400 text-[11px] text-orange-200 cursor-pointer"
          >
            Dragón (M)
          </button>
          {onToggleGrimoireBook && (
            <button
              onClick={onToggleGrimoireBook}
              title="Invocar / Guardar Libro Mágico 3D (K)"
              className="px-2.5 py-1.5 rounded bg-[#090e1f]/90 border border-amber-500/50 hover:border-amber-300 text-[11px] text-amber-200 cursor-pointer"
            >
              Libro 3D (K)
            </button>
          )}
          <button
            onClick={() => onOpenPanel('photo')}
            title="Modo Fotografía"
            className="p-1.5 rounded bg-[#090e1f]/90 border border-slate-700 hover:border-amber-400 text-slate-200 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleMute}
            title="Silenciar Audio"
            className="p-1.5 rounded bg-[#090e1f]/90 border border-slate-700 hover:border-amber-400 text-slate-200 cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-amber-300" />}
          </button>
          <button
            onClick={onToggleZenMode}
            title="Ocultar HUD (H)"
            className="p-1.5 rounded bg-[#090e1f]/90 border border-slate-700 hover:border-amber-400 text-slate-200 cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onOpenPanel('settings')}
            title="Configuración y Pausa (Esc)"
            className="p-1.5 rounded bg-[#090e1f]/90 border border-slate-700 hover:border-amber-400 text-slate-200 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* CINEMATIC SKIP BANNER */}
      {hud.cinematicActive && (
        <div className="absolute bottom-48 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-lg bg-[#090e1f]/90 border border-amber-400/60 text-xs text-amber-200">
          Cinemática activa · Pulsa <span className="font-mono-num font-bold">Espacio</span> para saltar
        </div>
      )}

      {/* INTERACTION PROMPT [F] */}
      {hud.nearbyPrompt && (
        <div className="absolute bottom-36 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            onClick={onInteract}
            className="px-4 py-2 rounded-lg bg-[#090e1f]/95 border border-amber-400 text-amber-200 text-xs font-medium shadow-lg flex items-center gap-2 cursor-pointer"
          >
            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono-num font-bold">F</span>
            <span>{hud.nearbyPrompt.label}</span>
          </button>
        </div>
      )}

      {/* BOTTOM-CENTER: 6 Spell Hotbar + Ultimate + Compact Menu Tabs */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-auto max-w-[96vw]">
        {/* Spell & Ultimate Row */}
        <div className="flex items-center gap-2 p-2 rounded-lg bg-[#090e1f]/92 border border-amber-500/35 shadow-2xl">
          {equippedSpells.map((sp, idx) => {
            const school = SCHOOL_MAP[sp.schoolId];
            const slotColor = sp.customColor || school?.color || '#38bdf8';
            const cd = hud.cooldowns[sp.id] || 0;
            return (
              <button
                key={sp.id}
                onClick={() => onCastSlot(idx)}
                className="relative w-14 h-14 rounded-lg bg-[#0f172a] border hover:brightness-125 flex flex-col items-center justify-center p-1 transition-transform active:scale-95 cursor-pointer"
                style={{ borderColor: slotColor }}
                title={`${sp.name} (${sp.manaCost} Maná)`}
              >
                <span className="absolute top-0.5 left-1 font-mono-num text-[10px] text-slate-400">
                  {idx + 1}
                </span>
                <span
                  className="w-3 h-3 rounded-full mb-0.5"
                  style={{ backgroundColor: slotColor }}
                />
                <span className="text-[9px] text-slate-200 text-center leading-tight line-clamp-2">
                  {sp.name}
                </span>
                {cd > 0 && (
                  <div className="absolute inset-0 rounded-lg bg-slate-950/85 flex items-center justify-center font-mono-num text-xs text-amber-300 font-bold">
                    {cd.toFixed(1)}
                  </div>
                )}
              </button>
            );
          })}

          {/* Ultimate Slot R */}
          <button
            onClick={onCastUltimate}
            disabled={hud.ultimateCharge < 100}
            className="relative w-16 h-14 rounded-lg bg-gradient-to-b from-amber-950 to-slate-950 border-2 flex flex-col items-center justify-center p-1 cursor-pointer disabled:opacity-60"
            style={{ borderColor: hud.ultimateCharge >= 100 ? ultimate?.color || '#fbbf24' : '#475569' }}
            title={`${ultimate?.name}: ${ultimate?.description}`}
          >
            <span className="absolute top-0.5 left-1 font-mono-num text-[10px] text-amber-300 font-bold">
              R
            </span>
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span className="text-[9px] font-display font-bold text-amber-200 text-center leading-tight">
              {hud.ultimateCharge >= 100 ? ultimate?.name.split(' ')[0] : `${hud.ultimateCharge}%`}
            </span>
          </button>
        </div>

        {/* Navigation Menu Dock */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#090e1f]/90 border border-slate-800 text-[11px]">
          <button
            onClick={() => onOpenPanel('absolute_grimoire')}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/15 border border-amber-400/50 hover:bg-amber-500/25 text-amber-200 font-semibold cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5 text-amber-300" /> Grimorio Absoluto (N)
          </button>
          <button onClick={() => onOpenPanel('grimoire')} className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-slate-800 text-sky-200 cursor-pointer">
            <BookOpen className="w-3.5 h-3.5 text-sky-400" /> 47 Escuelas (G)
          </button>
          <button onClick={() => onOpenPanel('fusion')} className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-slate-800 text-purple-200 cursor-pointer">
            <Sparkles className="w-3.5 h-3.5 text-purple-400" /> Laboratorio Fusión (L)
          </button>
          <button onClick={() => onOpenPanel('character')} className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-slate-800 text-amber-200 cursor-pointer">
            <User className="w-3.5 h-3.5 text-amber-400" /> Vestidor 3D (C)
          </button>
          <button onClick={() => onOpenPanel('inventory')} className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-slate-800 text-emerald-200 cursor-pointer">
            <Package className="w-3.5 h-3.5 text-emerald-400" /> Inventario & Alquimia (I)
          </button>
          <button onClick={() => onOpenPanel('academy')} className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-slate-800 text-yellow-200 cursor-pointer">
            <Compass className="w-3.5 h-3.5 text-yellow-400" /> Mundo & Academia (Q)
          </button>
          <button onClick={() => onOpenPanel('housing')} className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-slate-800 text-teal-200 cursor-pointer">
            <Hammer className="w-3.5 h-3.5 text-teal-400" /> Santuario (B)
          </button>
          <button onClick={() => onOpenPanel('multiplayer')} className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-slate-800 text-rose-200 cursor-pointer">
            <Users className="w-3.5 h-3.5 text-rose-400" /> Multijugador (U)
          </button>
        </div>
      </div>
    </div>
  );
};
