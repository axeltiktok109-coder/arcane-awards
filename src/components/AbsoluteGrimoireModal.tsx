import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Crown,
  Flame,
  Heart,
  Layers,
  Palette,
  RefreshCw,
  Share2,
  Shield,
  Sparkles,
  Star,
  Sword,
  Trash2,
  Wand2,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_GRIMOIRE_COVER,
  evolveAbsoluteBlueprint,
  fuseAbsoluteBlueprints,
  parseDescriptionLocally,
  validateAndNormalizeBlueprint,
} from '../engine/spellBlueprintValidator';
import { MultiplayerClient } from '../network/MultiplayerClient';
import {
  AbsoluteMaterialFinish,
  AbsoluteSpellBlueprint,
  AbsoluteVisualForm,
  GrimoireCoverConfig,
  GrimoireCoverStyle,
  GrimoirePageTab,
  PlayerSaveData,
  RuneStroke,
  SharedGrimoireSpell,
} from '../types/game';
import { RuneDrawingCanvas } from './RuneDrawingCanvas';
import { SpellSandboxArena3D, SpellSandboxArenaHandle } from './SpellSandboxArena3D';

interface AbsoluteGrimoireModalProps {
  save: PlayerSaveData;
  mpClient: MultiplayerClient;
  isCompetitiveRoom: boolean;
  onUpdateSave: (updater: (prev: PlayerSaveData) => PlayerSaveData) => void;
  onCastInWorld: (bp: AbsoluteSpellBlueprint) => void;
  onPlaceStructureInWorld: (bp: AbsoluteSpellBlueprint) => void;
  onClearReality: () => void;
  onShowToast: (msg: string) => void;
  onClose: () => void;
}

const EXAMPLE_PROMPTS = [
  'Quiero crear un dragón gigantesco de fuego negro que pueda volar, perseguir enemigos, lanzar rayos y explotar cuando desaparezca',
  'Quiero crear una espada de energía cósmica que corte dimensiones y deje una grieta espacial',
  'Quiero crear un hechizo que convierta el suelo en lava y haga aparecer volcanes',
  'Quiero crear una lluvia de estrellas que persiga a todos mis enemigos',
  'Quiero crear una esfera que detenga el tiempo y permita moverme mientras los demás están congelados',
  'Quiero crear un agujero negro que absorba enemigos, edificios y proyectiles, y después se convierta en una galaxia',
  'Quiero crear alas de dragón de luz que me permitan volar a velocidad extrema',
  'Quiero crear una tormenta que mezcle fuego, hielo, electricidad, oscuridad y gravedad',
  'Quiero crear una copia de mí mismo que utilice mis poderes y luche conmigo',
  'Quiero crear una dimensión donde yo sea el dios y pueda cambiar el universo',
];

const ASSISTANT_PRESETS = [
  'Hazlo más poderoso',
  'Hazlo más oscuro y prohibido',
  'Añade una segunda explosión',
  'Haz que persiga enemigos',
  'Combínalo con magia de tiempo',
  'Haz una versión definitiva',
  'Invoca diez entidades',
];

const COVER_PRESETS: Record<GrimoireCoverStyle, Partial<GrimoireCoverConfig>> = {
  arcano: { primaryColor: '#1e1b4b', trimColor: '#d4af37', runeColor: '#38bdf8', emblem: 'estrella' },
  abismal: { primaryColor: '#1f0826', trimColor: '#9f1239', runeColor: '#e879f9', emblem: 'vacio' },
  celestial: { primaryColor: '#1e3a5f', trimColor: '#fde047', runeColor: '#fef08a', emblem: 'corona' },
  draconico: { primaryColor: '#450a0a', trimColor: '#f59e0b', runeColor: '#fb7185', emblem: 'dragon' },
  cosmico: { primaryColor: '#09092b', trimColor: '#38bdf8', runeColor: '#c084fc', emblem: 'eclipse' },
};

const LIBRARY_TABS: Array<{ id: GrimoirePageTab; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'favoritos', label: 'Favoritos' },
  { id: 'legendarios', label: 'Legendarios+' },
  { id: 'prohibidos', label: 'Prohibidos' },
  { id: 'invocaciones', label: 'Invocaciones' },
  { id: 'transformaciones', label: 'Transformaciones' },
  { id: 'combinados', label: 'Combinados' },
  { id: 'definitivos', label: 'Definitivos' },
  { id: 'objetos_estructuras', label: 'Objetos y Estructuras' },
  { id: 'compartidos', label: 'Compartidos Online' },
];

const VISUAL_FORMS: Array<{ id: AbsoluteVisualForm; label: string }> = [
  { id: 'energy_sphere', label: 'Esfera de Energía' },
  { id: 'black_hole', label: 'Agujero Negro' },
  { id: 'galaxy', label: 'Galaxia Espiral' },
  { id: 'cosmic_sword', label: 'Espada Cósmica' },
  { id: 'spatial_rift', label: 'Grieta Espacial' },
  { id: 'dragon_entity', label: 'Dragón Invocado' },
  { id: 'player_clone', label: 'Clon / Reflejo' },
  { id: 'time_sphere', label: 'Esfera de Tiempo' },
  { id: 'star_rain', label: 'Lluvia Estelar' },
  { id: 'volcano', label: 'Volcán / Magma' },
  { id: 'elemental_storm', label: 'Tormenta Caótica' },
  { id: 'wings', label: 'Alas de Energía' },
  { id: 'shield_dome', label: 'Cúpula Escudo' },
  { id: 'castle_tower', label: 'Castillo / Torre' },
  { id: 'floating_island', label: 'Isla Flotante' },
  { id: 'portal', label: 'Portal Dimensional' },
  { id: 'magic_circle', label: 'Círculo Rúnico' },
  { id: 'beam', label: 'Haz de Energía' },
];

const MATERIAL_FINISHES: Array<{ id: AbsoluteMaterialFinish; label: string }> = [
  { id: 'energy', label: 'Energía Pura' },
  { id: 'cosmic', label: 'Cósmico Estelar' },
  { id: 'plasma', label: 'Plasma Ígneo' },
  { id: 'crystal', label: 'Cristal Etéreo' },
  { id: 'metal', label: 'Metal Forjado' },
  { id: 'shadow', label: 'Sombra Abismal' },
];

const RARITY_STYLES: Record<string, string> = {
  comun: 'border-slate-600 text-slate-300 bg-slate-900/80',
  raro: 'border-sky-500/60 text-sky-300 bg-sky-950/60',
  epico: 'border-purple-500/60 text-purple-300 bg-purple-950/60',
  legendario: 'border-amber-400/70 text-amber-300 bg-amber-950/60',
  mitico: 'border-rose-400/80 text-rose-300 bg-rose-950/60',
  absoluto: 'border-fuchsia-400 text-fuchsia-200 bg-fuchsia-950/70',
};

export const AbsoluteGrimoireModal: React.FC<AbsoluteGrimoireModalProps> = ({
  save,
  mpClient,
  isCompetitiveRoom,
  onUpdateSave,
  onCastInWorld,
  onPlaceStructureInWorld,
  onClearReality,
  onShowToast,
  onClose,
}) => {
  const spells = save.absoluteSpells || [];
  const cover = save.grimoireCover || DEFAULT_GRIMOIRE_COVER;
  const creativeActive = Boolean(save.creativeMode) && !isCompetitiveRoom;

  const [mainTab, setMainTab] = useState<'crear' | 'editor' | 'fusion' | 'biblioteca'>('crear');
  const [selectedId, setSelectedId] = useState<string>(spells[0]?.id || '');
  const activeSpell = useMemo(
    () => spells.find((s) => s.id === selectedId) || spells[0] || parseDescriptionLocally('Orbe Arcano Primordial'),
    [spells, selectedId],
  );

  // Creation state
  const [promptInput, setPromptInput] = useState('');
  const [runeStrokes, setRuneStrokes] = useState<RuneStroke[]>([]);
  const [creating, setCreating] = useState(false);
  const [aiStatusNotice, setAiStatusNotice] = useState<{
    kind: 'gemini' | 'semantic' | 'error';
    message: string;
    fallbackBlueprint?: AbsoluteSpellBlueprint;
  } | null>(null);
  const [showCoverStudio, setShowCoverStudio] = useState(false);

  // Editor & AI Assistant state
  const [draftBp, setDraftBp] = useState<AbsoluteSpellBlueprint>(activeSpell);
  const [assistantPrompt, setAssistantPrompt] = useState('');
  const [refining, setRefining] = useState(false);
  const [pendingRefine, setPendingRefine] = useState<{
    blueprint: AbsoluteSpellBlueprint;
    summary: string;
    source: string;
  } | null>(null);

  // Fusion state
  const [fusionIds, setFusionIds] = useState<string[]>(() =>
    spells.slice(0, 2).map((s) => s.id),
  );
  const [fusionName, setFusionName] = useState('');

  // Library & Shared Online state
  const [libraryTab, setLibraryTab] = useState<GrimoirePageTab>('todos');
  const [sharedSpells, setSharedSpells] = useState<SharedGrimoireSpell[]>([]);
  const [loadingShared, setLoadingShared] = useState(false);
  const [equipSlotMenuId, setEquipSlotMenuId] = useState<string | null>(null);

  const arenaRef = useRef<SpellSandboxArenaHandle>(null);

  useEffect(() => {
    setDraftBp(activeSpell);
    setPendingRefine(null);
  }, [activeSpell]);

  useEffect(() => {
    if (mainTab === 'biblioteca' && libraryTab === 'compartidos') {
      setLoadingShared(true);
      mpClient
        .fetchSharedGrimoire()
        .then(setSharedSpells)
        .finally(() => setLoadingShared(false));
    }
  }, [mainTab, libraryTab, mpClient]);

  const saveBlueprintIntoLibrary = (bp: AbsoluteSpellBlueprint, selectAndOpenEditor = false) => {
    onUpdateSave((prev) => {
      const existing = prev.absoluteSpells || [];
      const idx = existing.findIndex((s) => s.id === bp.id);
      const nextList =
        idx >= 0 ? existing.map((s) => (s.id === bp.id ? bp : s)) : [bp, ...existing];
      return { ...prev, absoluteSpells: nextList };
    });
    setSelectedId(bp.id);
    if (selectAndOpenEditor) setMainTab('editor');
  };

  const handleMaterialize = async () => {
    if (!promptInput.trim()) {
      onShowToast('Escribe la descripción de tu poder o hechizo primero.');
      return;
    }
    setCreating(true);
    setAiStatusNotice(null);
    try {
      const res = await mpClient.interpretGrimoireSpell(
        promptInput,
        creativeActive,
        save.appearance.name,
        runeStrokes,
      );
      if (res.source === 'gemini_error') {
        setAiStatusNotice({
          kind: 'error',
          message:
            res.error ||
            'Error al consultar Gemini IA. Puedes aplicar la interpretación semántica local abajo.',
          fallbackBlueprint: res.blueprint,
        });
      } else {
        saveBlueprintIntoLibrary(res.blueprint, true);
        setAiStatusNotice({
          kind: res.source === 'gemini' ? 'gemini' : 'semantic',
          message:
            res.source === 'gemini'
              ? `"${res.blueprint.name}" materializado con IA Gemini.`
              : res.warning || `"${res.blueprint.name}" materializado mediante analizador local.`,
        });
        onShowToast(`¡Hechizo "${res.blueprint.name}" inscrito en el Grimorio!`);
      }
    } catch (err) {
      setAiStatusNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Fallo de red al interpretar el hechizo.',
        fallbackBlueprint: parseDescriptionLocally(promptInput, {
          creativeMode: creativeActive,
          authorName: save.appearance.name,
          runeStrokes,
        }),
      });
    } finally {
      setCreating(false);
    }
  };

  const handleAssistantRefine = async (instructionText?: string) => {
    const inst = (instructionText ?? assistantPrompt).trim();
    if (!inst) return;
    setRefining(true);
    try {
      const res = await mpClient.refineGrimoireSpell(draftBp, inst, creativeActive);
      setPendingRefine({
        blueprint: res.blueprint,
        summary: res.summary,
        source: res.source,
      });
      setAssistantPrompt('');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'No se pudo consultar al asistente.');
    } finally {
      setRefining(false);
    }
  };

  const handleUpdateCover = (patch: Partial<GrimoireCoverConfig>) => {
    onUpdateSave((prev) => ({
      ...prev,
      grimoireCover: { ...(prev.grimoireCover || DEFAULT_GRIMOIRE_COVER), ...patch },
    }));
  };

  const handleEquipHotbarSlot = (bp: AbsoluteSpellBlueprint, slotIdx: number) => {
    onUpdateSave((prev) => {
      const nextSlots = [...prev.equippedSpellIds];
      nextSlots[slotIdx] = bp.id;
      return { ...prev, equippedSpellIds: nextSlots };
    });
    setEquipSlotMenuId(null);
    onShowToast(`"${bp.name}" equipado en ranura ${slotIdx + 1}.`);
  };

  const handleToggleArtifactEquip = (bp: AbsoluteSpellBlueprint, role: 'wings' | 'weapon' | 'shield') => {
    onUpdateSave((prev) => {
      if (role === 'wings') {
        const nextVal = prev.equippedWingsSpellId === bp.id ? null : bp.id;
        return { ...prev, equippedWingsSpellId: nextVal };
      }
      if (role === 'weapon') {
        const nextVal = prev.equippedWeaponSpellId === bp.id ? null : bp.id;
        return { ...prev, equippedWeaponSpellId: nextVal };
      }
      const nextVal = prev.equippedShieldSpellId === bp.id ? null : bp.id;
      return { ...prev, equippedShieldSpellId: nextVal };
    });
  };

  const handleFuseSelected = () => {
    const chosen = spells.filter((s) => fusionIds.includes(s.id));
    if (chosen.length < 2) {
      onShowToast('Selecciona al menos 2 poderes del Grimorio para fusionarlos.');
      return;
    }
    const fused = fuseAbsoluteBlueprints(chosen, fusionName, creativeActive);
    saveBlueprintIntoLibrary(fused, true);
    setFusionName('');
    onShowToast(`¡Fusión Absoluta creada: "${fused.name}"!`);
  };

  const filteredSpells = useMemo(() => {
    return spells.filter((s) => {
      if (libraryTab === 'favoritos') return s.isFavorite;
      if (libraryTab === 'legendarios')
        return s.rarity === 'legendario' || s.rarity === 'mitico' || s.rarity === 'absoluto';
      if (libraryTab === 'prohibidos') return s.isForbidden;
      if (libraryTab === 'invocaciones')
        return s.category === 'invocacion' || s.behaviors.summonCount > 0;
      if (libraryTab === 'transformaciones')
        return s.category === 'transformacion' || s.visualForm === 'wings';
      if (libraryTab === 'combinados') return s.isCombined;
      if (libraryTab === 'definitivos')
        return s.category === 'definitivo' || s.powerLevel >= 90;
      if (libraryTab === 'objetos_estructuras')
        return s.category === 'objeto' || s.category === 'estructura' || s.forgedArtifact.kind !== 'none';
      return true;
    });
  }, [spells, libraryTab]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 md:p-5">
      <div className="w-full max-w-[1320px] h-[92vh] rounded-2xl bg-[#0b0e1c] border-2 border-amber-500/50 shadow-[0_0_60px_rgba(217,119,6,0.2)] flex flex-col overflow-hidden">
        {/* Ornate Grimoire Header */}
        <div className="px-5 py-3 bg-gradient-to-r from-[#171128] via-[#12162b] to-[#171128] border-b border-amber-500/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500/25 to-purple-600/30 border border-amber-400/50 flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-amber-200 tracking-wide">
                GRIMORIO DE CREACIÓN ABSOLUTA
              </h2>
              <p className="text-[11px] text-slate-300">
                {cover.title} · {spells.length} creaciones inscritas · Poder Arcano {save.stats.arcanePower}
              </p>
            </div>
          </div>

          {/* Primary Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'crear' as const, label: '1. Crear Poder (IA)', icon: Sparkles },
              { id: 'editor' as const, label: '2. Editor 3D & Arena', icon: Wand2 },
              { id: 'fusion' as const, label: '3. Fusión Ilimitada', icon: Layers },
              { id: 'biblioteca' as const, label: `4. Biblioteca (${spells.length})`, icon: Crown },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMainTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 border cursor-pointer transition-colors ${
                    mainTab === t.id
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-900/60 border-slate-700/80 text-slate-300 hover:border-amber-500/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClearReality}
              className="px-2.5 py-1.5 rounded-lg border border-sky-500/40 bg-sky-950/40 text-[11px] text-sky-200 hover:border-sky-300 cursor-pointer"
              title="Restaura clima, cielo y gravedad alterados"
            >
              Restaurar Realidad
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:border-amber-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* MAIN CONTENT AREA */}
        <div className="flex-1 overflow-hidden p-4">
          {/* ================= TAB 1: CREATE ANY SPELL (AI + DRAWING + COVER) ================= */}
          {mainTab === 'crear' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full overflow-y-auto pr-1">
              {/* Left: Open Grimoire Manuscript Input */}
              <div className="lg:col-span-7 flex flex-col gap-3">
                <div className="rounded-xl border border-amber-500/40 bg-gradient-to-b from-[#1b1526] to-[#0f1324] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-sm text-amber-300 uppercase tracking-wider">
                      Escribe Cualquier Idea, Poder, Criatura o Fenómeno
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCoverStudio((v) => !v)}
                      className="px-2.5 py-1 rounded border border-amber-400/40 bg-amber-950/40 text-[11px] text-amber-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Palette className="w-3 h-3" /> {showCoverStudio ? 'Ocultar Portada' : 'Personalizar Portada 3D'}
                    </button>
                  </div>

                  {showCoverStudio && (
                    <div className="p-3 rounded-lg bg-[#090d1c] border border-amber-500/30 space-y-2.5">
                      <div className="text-[11px] font-display font-bold text-amber-200">
                        Estilo de Portada del Grimorio 3D
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-1.5">
                        {(Object.keys(COVER_PRESETS) as GrimoireCoverStyle[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleUpdateCover({ style: st, ...COVER_PRESETS[st] })}
                            className={`px-2 py-1.5 rounded text-[11px] capitalize border cursor-pointer ${
                              cover.style === st
                                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                : 'border-slate-700 text-slate-300'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px]">
                        <label className="flex items-center justify-between gap-2 bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
                          <span>Cubierta</span>
                          <input
                            type="color"
                            value={cover.primaryColor}
                            onChange={(e) => handleUpdateCover({ primaryColor: e.target.value })}
                            className="w-6 h-5 cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
                          <span>Oro / Borde</span>
                          <input
                            type="color"
                            value={cover.trimColor}
                            onChange={(e) => handleUpdateCover({ trimColor: e.target.value })}
                            className="w-6 h-5 cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
                          <span>Runas</span>
                          <input
                            type="color"
                            value={cover.runeColor}
                            onChange={(e) => handleUpdateCover({ runeColor: e.target.value })}
                            className="w-6 h-5 cursor-pointer"
                          />
                        </label>
                        <input
                          type="text"
                          value={cover.title}
                          maxLength={40}
                          onChange={(e) => handleUpdateCover({ title: e.target.value })}
                          placeholder="Título del libro..."
                          className="bg-slate-900 px-2 py-1 rounded border border-slate-700 text-amber-100 text-[11px]"
                        />
                      </div>
                    </div>
                  )}

                  <textarea
                    rows={4}
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    placeholder="Ej.: Quiero crear un dragón gigantesco de fuego negro que pueda volar, perseguir enemigos, lanzar rayos y explotar cuando desaparezca..."
                    className="w-full rounded-lg bg-[#090c18] border border-amber-500/35 px-3.5 py-2.5 text-sm text-amber-50 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />

                  <div className="space-y-1">
                    <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                      Inspiraciones Ilimitadas (clic para cargar o combina tus propias palabras):
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                      {EXAMPLE_PROMPTS.map((ex, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setPromptInput(ex)}
                          className="px-2 py-1 rounded bg-slate-900/90 border border-slate-700/80 hover:border-amber-400/60 text-[10px] text-slate-200 text-left cursor-pointer line-clamp-1 max-w-[280px]"
                        >
                          {ex}
                        </button>
                      ))}
                    </div>
                  </div>

                  {aiStatusNotice && (
                    <div
                      className={`p-3 rounded-lg border text-xs flex flex-col gap-2 ${
                        aiStatusNotice.kind === 'error'
                          ? 'bg-rose-950/60 border-rose-500/60 text-rose-200'
                          : aiStatusNotice.kind === 'gemini'
                            ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-200'
                            : 'bg-amber-950/50 border-amber-500/50 text-amber-200'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{aiStatusNotice.message}</span>
                      </div>
                      {aiStatusNotice.fallbackBlueprint && (
                        <button
                          type="button"
                          onClick={() => {
                            saveBlueprintIntoLibrary(aiStatusNotice.fallbackBlueprint!, true);
                            setAiStatusNotice(null);
                          }}
                          className="self-start px-3 py-1 rounded bg-amber-500 text-slate-950 font-bold text-[11px] cursor-pointer"
                        >
                          Materializar con Analizador Semántico Local
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div className="text-[11px] text-slate-400">
                      {creativeActive
                        ? 'Modo Creativo activo: límites elevados y sin coste de maná.'
                        : 'Modo Aventura equilibrado (puedes activar Modo Creativo en Biblioteca).'}
                    </div>
                    <button
                      type="button"
                      disabled={creating}
                      onClick={handleMaterialize}
                      className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-slate-950 font-display font-bold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer disabled:opacity-60 hover:brightness-110 shadow-lg"
                    >
                      <Sparkles className="w-4 h-4" />
                      {creating ? 'Interpretando Magia...' : 'Materializar en el Grimorio'}
                    </button>
                  </div>
                </div>

                {/* Drawing Pad */}
                <RuneDrawingCanvas
                  strokes={runeStrokes}
                  onChange={setRuneStrokes}
                  defaultColor={cover.runeColor}
                />
              </div>

              {/* Right: Live 3D Floating Grimoire + Last Materialized Spell Preview */}
              <div className="lg:col-span-5 flex flex-col gap-3 min-h-[380px]">
                <SpellSandboxArena3D
                  ref={arenaRef}
                  blueprint={activeSpell}
                  coverConfig={cover}
                  powerLevel={Math.round(save.stats.arcanePower / 3)}
                  initialViewMode="grimoire"
                />
                {activeSpell.limitationsNote && (
                  <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-700 text-[11px] text-slate-300">
                    <span className="font-bold text-amber-300">Nota técnica del motor 3D: </span>
                    {activeSpell.limitationsNote}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= TAB 2: LIVE 3D EDITOR, TEST ARENA & AI ASSISTANT ================= */}
          {mainTab === 'editor' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
              {/* Left: 3D Sandbox Arena & Floating Grimoire Preview */}
              <div className="lg:col-span-6 flex flex-col gap-2.5 h-full min-h-[320px]">
                <SpellSandboxArena3D
                  ref={arenaRef}
                  blueprint={draftBp}
                  coverConfig={cover}
                  powerLevel={draftBp.powerLevel}
                  initialViewMode="arena"
                />
                {/* Quick Equip & Cast in Real World Bar */}
                <div className="p-2.5 rounded-xl bg-[#0e1428] border border-amber-500/30 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-300 font-medium mr-1">Equipar ranura:</span>
                    {[0, 1, 2, 3, 4, 5].map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          saveBlueprintIntoLibrary(draftBp);
                          handleEquipHotbarSlot(draftBp, idx);
                        }}
                        className={`w-7 h-7 rounded border text-xs font-mono-num cursor-pointer ${
                          save.equippedSpellIds[idx] === draftBp.id
                            ? 'border-amber-400 bg-amber-500/25 text-amber-200 font-bold'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400/50'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(draftBp.forgedArtifact.kind === 'wings' || draftBp.visualForm === 'wings') && (
                      <button
                        type="button"
                        onClick={() => {
                          saveBlueprintIntoLibrary(draftBp);
                          handleToggleArtifactEquip(draftBp, 'wings');
                        }}
                        className={`px-2.5 py-1 rounded border text-[11px] flex items-center gap-1 cursor-pointer ${
                          save.equippedWingsSpellId === draftBp.id
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-slate-700 text-slate-300'
                        }`}
                      >
                        <Wind className="w-3.5 h-3.5" />{' '}
                        {save.equippedWingsSpellId === draftBp.id ? 'Alas Equipadas' : 'Equipar Alas'}
                      </button>
                    )}
                    {(draftBp.forgedArtifact.kind === 'weapon' || draftBp.visualForm === 'cosmic_sword') && (
                      <button
                        type="button"
                        onClick={() => {
                          saveBlueprintIntoLibrary(draftBp);
                          handleToggleArtifactEquip(draftBp, 'weapon');
                        }}
                        className={`px-2.5 py-1 rounded border text-[11px] flex items-center gap-1 cursor-pointer ${
                          save.equippedWeaponSpellId === draftBp.id
                            ? 'border-purple-400 bg-purple-500/20 text-purple-200'
                            : 'border-slate-700 text-slate-300'
                        }`}
                      >
                        <Sword className="w-3.5 h-3.5" />{' '}
                        {save.equippedWeaponSpellId === draftBp.id ? 'Arma Equipada' : 'Equipar Arma'}
                      </button>
                    )}
                    {(draftBp.forgedArtifact.kind === 'shield' || draftBp.visualForm === 'shield_dome') && (
                      <button
                        type="button"
                        onClick={() => {
                          saveBlueprintIntoLibrary(draftBp);
                          handleToggleArtifactEquip(draftBp, 'shield');
                        }}
                        className={`px-2.5 py-1 rounded border text-[11px] flex items-center gap-1 cursor-pointer ${
                          save.equippedShieldSpellId === draftBp.id
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-slate-700 text-slate-300'
                        }`}
                      >
                        <Shield className="w-3.5 h-3.5" />{' '}
                        {save.equippedShieldSpellId === draftBp.id ? 'Escudo Activo' : 'Equipar Escudo'}
                      </button>
                    )}
                    {(draftBp.forgedArtifact.kind === 'structure' || draftBp.category === 'estructura') && (
                      <button
                        type="button"
                        onClick={() => {
                          saveBlueprintIntoLibrary(draftBp);
                          onPlaceStructureInWorld(draftBp);
                        }}
                        className="px-2.5 py-1 rounded border border-emerald-400/60 bg-emerald-950/50 text-[11px] text-emerald-200 cursor-pointer"
                      >
                        Construir en Mundo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        saveBlueprintIntoLibrary(draftBp);
                        onCastInWorld(draftBp);
                      }}
                      className="px-3 py-1 rounded bg-sky-500 text-slate-950 font-bold text-[11px] cursor-pointer"
                    >
                      Lanzar en Mundo
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: AI Assistant + Sliders + Behavior Toggles + Versions */}
              <div className="lg:col-span-6 overflow-y-auto pr-1 space-y-3">
                {/* Grimoire AI Assistant */}
                <div className="p-3 rounded-xl border border-purple-500/40 bg-[#131029] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-display font-bold text-purple-200 uppercase tracking-wider flex items-center gap-1.5">
                      <Wand2 className="w-4 h-4 text-purple-400" /> Asistente IA del Grimorio
                    </span>
                    <span className="text-[10px] text-slate-400">Edita con instrucciones naturales</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={assistantPrompt}
                      onChange={(e) => setAssistantPrompt(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAssistantRefine()}
                      placeholder="Ej.: Hazlo más oscuro, añade segunda explosión y que persiga..."
                      className="flex-1 rounded-lg bg-[#080a16] border border-purple-500/35 px-3 py-1.5 text-xs text-slate-100"
                    />
                    <button
                      type="button"
                      disabled={refining}
                      onClick={() => handleAssistantRefine()}
                      className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {refining ? '...' : 'Aplicar'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {ASSISTANT_PRESETS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handleAssistantRefine(p)}
                        className="px-2 py-0.5 rounded bg-slate-900/90 border border-slate-700 hover:border-purple-400 text-[10px] text-purple-200 cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                  {pendingRefine && (
                    <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-500/50 text-xs space-y-2">
                      <div className="text-emerald-200 font-medium">{pendingRefine.summary}</div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDraftBp(pendingRefine.blueprint);
                            saveBlueprintIntoLibrary(pendingRefine.blueprint);
                            setPendingRefine(null);
                            onShowToast('Modificación del Asistente confirmada y guardada.');
                          }}
                          className="px-3 py-1 rounded bg-emerald-500 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Confirmar Cambios
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingRefine(null)}
                          className="px-3 py-1 rounded border border-slate-600 text-slate-300 text-[11px] cursor-pointer"
                        >
                          Descartar
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Core Identity & Colors */}
                <div className="p-3 rounded-xl border border-slate-800 bg-[#0d1224] space-y-2.5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Nombre del Poder</label>
                      <input
                        type="text"
                        value={draftBp.name}
                        onChange={(e) => setDraftBp({ ...draftBp, name: e.target.value })}
                        className="w-full rounded bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-amber-100"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[10px] text-slate-400 flex flex-col gap-1">
                        <span>Color 1</span>
                        <input
                          type="color"
                          value={draftBp.primaryColor}
                          onChange={(e) => setDraftBp({ ...draftBp, primaryColor: e.target.value })}
                          className="w-full h-7 rounded cursor-pointer"
                        />
                      </label>
                      <label className="text-[10px] text-slate-400 flex flex-col gap-1">
                        <span>Color 2</span>
                        <input
                          type="color"
                          value={draftBp.secondaryColor}
                          onChange={(e) => setDraftBp({ ...draftBp, secondaryColor: e.target.value })}
                          className="w-full h-7 rounded cursor-pointer"
                        />
                      </label>
                      <label className="text-[10px] text-slate-400 flex flex-col gap-1">
                        <span>Acento</span>
                        <input
                          type="color"
                          value={draftBp.accentColor}
                          onChange={(e) => setDraftBp({ ...draftBp, accentColor: e.target.value })}
                          className="w-full h-7 rounded cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Forma 3D Principal</label>
                      <select
                        value={draftBp.visualForm}
                        onChange={(e) =>
                          setDraftBp({ ...draftBp, visualForm: e.target.value as AbsoluteVisualForm })
                        }
                        className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1.5 text-[11px] text-slate-100"
                      >
                        {VISUAL_FORMS.map((vf) => (
                          <option key={vf.id} value={vf.id}>
                            {vf.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Material</label>
                      <select
                        value={draftBp.materialFinish}
                        onChange={(e) =>
                          setDraftBp({
                            ...draftBp,
                            materialFinish: e.target.value as AbsoluteMaterialFinish,
                          })
                        }
                        className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1.5 text-[11px] text-slate-100"
                      >
                        {MATERIAL_FINISHES.map((mf) => (
                          <option key={mf.id} value={mf.id}>
                            {mf.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Animación</label>
                      <select
                        value={draftBp.animationStyle}
                        onChange={(e) =>
                          setDraftBp({
                            ...draftBp,
                            animationStyle: e.target.value as AbsoluteSpellBlueprint['animationStyle'],
                          })
                        }
                        className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1.5 text-[11px] text-slate-100"
                      >
                        {['orbit', 'pulse', 'vortex', 'slash', 'soar', 'erupt', 'radiate'].map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Numeric Sliders */}
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-[11px]">
                    {[
                      { key: 'damage' as const, label: 'Daño Base', min: 0, max: creativeActive ? 1500 : 420, step: 5 },
                      { key: 'size' as const, label: 'Tamaño', min: 0.6, max: creativeActive ? 7.0 : 5.0, step: 0.1 },
                      { key: 'speed' as const, label: 'Velocidad', min: 6, max: creativeActive ? 80 : 52, step: 1 },
                      { key: 'range' as const, label: 'Alcance (m)', min: 6, max: creativeActive ? 80 : 50, step: 1 },
                      { key: 'duration' as const, label: 'Duración (s)', min: 1, max: creativeActive ? 35 : 20, step: 0.5 },
                      { key: 'particleDensity' as const, label: 'Partículas', min: 16, max: 200, step: 5 },
                    ].map((sl) => (
                      <div key={sl.key}>
                        <div className="flex justify-between text-slate-300 mb-0.5">
                          <span>{sl.label}</span>
                          <span className="font-mono-num text-amber-300">{draftBp[sl.key]}</span>
                        </div>
                        <input
                          type="range"
                          min={sl.min}
                          max={sl.max}
                          step={sl.step}
                          value={Number(draftBp[sl.key])}
                          onChange={(e) =>
                            setDraftBp({ ...draftBp, [sl.key]: Number(e.target.value) })
                          }
                          className="w-full accent-amber-400"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Behavior Toggles */}
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-1.5">
                      Comportamientos y Físicas Especiales
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {(
                        [
                          ['homing', 'Perseguir'],
                          ['bounce', 'Rebotar'],
                          ['splitOnHit', 'Dividirse'],
                          ['orbitRings', 'Anillos Orbitales'],
                          ['absorbProjectiles', 'Absorber Proyectiles'],
                          ['growOnHit', 'Crecer'],
                          ['secondaryExplosion', '2ª Explosión'],
                          ['timeFreeze', 'Detener Tiempo'],
                          ['gravityPull', 'Atracción Gravitatoria'],
                          ['spatialRift', 'Grieta Espacial'],
                          ['chainLightning', 'Rayo Encadenado'],
                        ] as Array<[keyof AbsoluteSpellBlueprint['behaviors'], string]>
                      ).map(([bk, lbl]) => {
                        const active = Boolean(draftBp.behaviors[bk]);
                        return (
                          <button
                            key={bk}
                            type="button"
                            onClick={() =>
                              setDraftBp({
                                ...draftBp,
                                behaviors: { ...draftBp.behaviors, [bk]: !active },
                              })
                            }
                            className={`px-2 py-1 rounded border cursor-pointer ${
                              active
                                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                : 'border-slate-700 bg-slate-900 text-slate-400'
                            }`}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => setDraftBp({ ...draftBp, isFavorite: !draftBp.isFavorite })}
                      className={`px-3 py-1.5 rounded-lg border text-xs flex items-center gap-1 cursor-pointer ${
                        draftBp.isFavorite
                          ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : 'border-slate-700 text-slate-300'
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5" /> Favorito
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const normalized = validateAndNormalizeBlueprint(
                          {
                            ...draftBp,
                            versions: [
                              ...draftBp.versions,
                              {
                                version: draftBp.versions.length + 1,
                                savedAt: Date.now(),
                                label: `Edición v${draftBp.versions.length + 1}`,
                                powerLevel: draftBp.powerLevel,
                                damage: draftBp.damage,
                                radius: Math.round(draftBp.size * 3.2),
                                primaryColor: draftBp.primaryColor,
                                secondaryColor: draftBp.secondaryColor,
                                note: 'Ajuste manual en Editor 3D',
                              },
                            ],
                          },
                          { creativeMode: creativeActive },
                        );
                        setDraftBp(normalized);
                        saveBlueprintIntoLibrary(normalized);
                        onShowToast(`Cambios guardados en "${normalized.name}".`);
                      }}
                      className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
                    >
                      Guardar Cambios
                    </button>
                  </div>
                </div>

                {/* Version History */}
                {draftBp.versions.length > 0 && (
                  <div className="p-3 rounded-xl border border-slate-800 bg-[#0b1020] space-y-1.5">
                    <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                      Historial de Evolución y Versiones ({draftBp.versions.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {draftBp.versions.map((ver) => (
                        <button
                          key={ver.version}
                          type="button"
                          onClick={() =>
                            setDraftBp({
                              ...draftBp,
                              damage: ver.damage,
                              powerLevel: ver.powerLevel,
                              primaryColor: ver.primaryColor,
                              secondaryColor: ver.secondaryColor,
                            })
                          }
                          className="px-2 py-1 rounded bg-slate-900 border border-slate-700 hover:border-amber-400 text-[10px] text-slate-300 cursor-pointer"
                          title={ver.note}
                        >
                          v{ver.version} · {ver.label} ({ver.damage} dmg)
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= TAB 3: UNLIMITED N-SPELL FUSION ================= */}
          {mainTab === 'fusion' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
              <div className="lg:col-span-7 flex flex-col gap-3 overflow-y-auto pr-1">
                <div className="p-4 rounded-xl border border-purple-500/40 bg-[#120e24] space-y-3">
                  <div>
                    <h3 className="font-display font-bold text-sm text-purple-200 uppercase tracking-wider">
                      Fusión Ilimitada del Grimorio (2 hasta N Hechizos)
                    </h3>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Selecciona cualquier cantidad de hechizos, invocaciones, alas o poderes de realidad para fusionarlos en una nueva creación compuesta.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={fusionName}
                      onChange={(e) => setFusionName(e.target.value)}
                      placeholder="Nombre personalizado de la fusión (opcional)..."
                      className="flex-1 rounded-lg bg-[#090b18] border border-purple-500/40 px-3 py-2 text-xs text-purple-100"
                    />
                    <button
                      type="button"
                      onClick={handleFuseSelected}
                      className="px-4 py-2 rounded-lg bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer hover:brightness-110"
                    >
                      <Layers className="w-4 h-4" /> Fusionar ({fusionIds.length})
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {spells.map((sp) => {
                    const checked = fusionIds.includes(sp.id);
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() =>
                          setFusionIds((prev) =>
                            checked ? prev.filter((id) => id !== sp.id) : [...prev, sp.id],
                          )
                        }
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          checked
                            ? 'border-fuchsia-400 bg-fuchsia-950/40'
                            : 'border-slate-800 bg-[#0d1222] hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-xs text-amber-200 truncate">
                            {sp.name}
                          </span>
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/40"
                            style={{ backgroundColor: sp.primaryColor }}
                          />
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          {sp.elements.join(' + ')} · Daño {sp.damage} · {sp.visualForm}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col gap-3 min-h-[340px]">
                <SpellSandboxArena3D
                  blueprint={fuseAbsoluteBlueprints(
                    spells.filter((s) => fusionIds.includes(s.id)),
                    fusionName || 'Vista Previa de Fusión',
                    creativeActive,
                  )}
                  coverConfig={cover}
                  powerLevel={90}
                  initialViewMode="grimoire"
                />
              </div>
            </div>
          )}

          {/* ================= TAB 4: INFINITE ORGANIZED LIBRARY & SHARED ONLINE ================= */}
          {mainTab === 'biblioteca' && (
            <div className="flex flex-col gap-3 h-full">
              {/* Sub-tabs + Creative Mode Banner */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                <div className="flex flex-wrap gap-1.5">
                  {LIBRARY_TABS.map((lt) => (
                    <button
                      key={lt.id}
                      type="button"
                      onClick={() => setLibraryTab(lt.id)}
                      className={`px-2.5 py-1 rounded text-[11px] border cursor-pointer ${
                        libraryTab === lt.id
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200 font-medium'
                          : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lt.label}
                    </button>
                  ))}
                </div>

                {/* Creative Mode Switch */}
                <button
                  type="button"
                  disabled={isCompetitiveRoom}
                  onClick={() =>
                    onUpdateSave((prev) => ({ ...prev, creativeMode: !prev.creativeMode }))
                  }
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    creativeActive
                      ? 'border-fuchsia-400 bg-fuchsia-950/60 text-fuchsia-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300'
                  }`}
                  title={
                    isCompetitiveRoom
                      ? 'Modo Creativo bloqueado en salas competitivas PvP'
                      : 'Maná infinito, sin enfriamiento y límites máximos ampliados'
                  }
                >
                  <Zap className="w-3.5 h-3.5" />
                  {isCompetitiveRoom
                    ? 'Modo Creativo (Bloqueado en PvP)'
                    : creativeActive
                      ? 'Modo Creativo: ACTIVO'
                      : 'Activar Modo Creativo'}
                </button>
              </div>

              {/* Cards Grid */}
              <div className="flex-1 overflow-y-auto pr-1">
                {libraryTab === 'compartidos' ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-300">
                        Creaciones compartidas por hechiceros del servidor multijugador:
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setLoadingShared(true);
                          mpClient
                            .fetchSharedGrimoire()
                            .then(setSharedSpells)
                            .finally(() => setLoadingShared(false));
                        }}
                        className="px-2.5 py-1 rounded border border-slate-700 text-xs text-slate-300 flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Actualizar
                      </button>
                    </div>
                    {loadingShared ? (
                      <div className="text-xs text-slate-400 py-6 text-center">
                        Consultando Grimorio Público Online...
                      </div>
                    ) : sharedSpells.length === 0 ? (
                      <div className="text-xs text-slate-400 py-8 text-center">
                        Aún no hay hechizos publicados. ¡Comparte cualquiera de tus creaciones desde la Biblioteca!
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {sharedSpells.map((entry) => (
                          <div
                            key={entry.shareId}
                            className="p-3.5 rounded-xl border border-amber-500/35 bg-[#0e1326] flex flex-col justify-between gap-2.5"
                          >
                            <div>
                              <div className="flex items-center justify-between">
                                <span className="font-display font-bold text-sm text-amber-200">
                                  {entry.blueprint.name}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] border uppercase ${
                                    RARITY_STYLES[entry.blueprint.rarity] || RARITY_STYLES.epico
                                  }`}
                                >
                                  {entry.blueprint.rarity}
                                </span>
                              </div>
                              <div className="text-[10px] text-sky-300 mt-0.5">
                                Autor: {entry.author} · {entry.blueprint.elements.join(' · ')}
                              </div>
                              <p className="text-[11px] text-slate-300 mt-1.5 line-clamp-2">
                                {entry.blueprint.description}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const imported: AbsoluteSpellBlueprint = {
                                  ...entry.blueprint,
                                  id: `abs_imp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                                };
                                saveBlueprintIntoLibrary(imported, true);
                                onShowToast(`"${imported.name}" importado a tu Grimorio.`);
                              }}
                              className="w-full py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
                            >
                              Importar a mi Grimorio
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredSpells.map((sp) => {
                      const xpPct = Math.min(100, (sp.xp / (sp.evolutionLevel * 80)) * 100);
                      return (
                        <div
                          key={sp.id}
                          className="p-3.5 rounded-xl border border-slate-800 bg-[#0d1224] hover:border-amber-500/45 flex flex-col justify-between gap-2.5"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="w-3 h-3 rounded-full shrink-0"
                                    style={{ backgroundColor: sp.primaryColor }}
                                  />
                                  <h4 className="font-display font-bold text-sm text-amber-100 leading-tight">
                                    {sp.name}
                                  </h4>
                                </div>
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  {sp.category.toUpperCase()} · {sp.elements.join(' + ')}
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[9px] border uppercase shrink-0 ${
                                  RARITY_STYLES[sp.rarity] || RARITY_STYLES.epico
                                }`}
                              >
                                {sp.rarity}
                              </span>
                            </div>

                            <p className="text-[11px] text-slate-300 mt-2 line-clamp-2">
                              {sp.description}
                            </p>

                            {/* Stats + Evolution Bar */}
                            <div className="mt-2.5 space-y-1">
                              <div className="flex justify-between text-[10px] font-mono-num text-slate-300">
                                <span>Daño: {sp.damage} · Poder: {sp.powerLevel}</span>
                                <span className="text-amber-300">Evolución Nv.{sp.evolutionLevel}</span>
                              </div>
                              <div className="h-1.5 rounded bg-slate-900 overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-amber-500 to-fuchsia-500"
                                  style={{ width: `${xpPct}%` }}
                                />
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedId(sp.id);
                                  setMainTab('editor');
                                }}
                                className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-amber-200 font-medium cursor-pointer"
                              >
                                Editar / Probar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const evolved = evolveAbsoluteBlueprint(sp, creativeActive);
                                  saveBlueprintIntoLibrary(evolved);
                                  onShowToast(`¡"${sp.name}" evolucionó a Rango ${evolved.evolutionLevel}!`);
                                }}
                                className="px-2.5 py-1 rounded bg-purple-950/70 border border-purple-500/50 text-[11px] text-purple-200 hover:border-purple-300 cursor-pointer flex items-center gap-1"
                              >
                                <Star className="w-3 h-3" /> Evolucionar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEquipSlotMenuId((prev) => (prev === sp.id ? null : sp.id))
                                }
                                className="px-2.5 py-1 rounded bg-sky-950/70 border border-sky-500/50 text-[11px] text-sky-200 cursor-pointer"
                              >
                                Equipar
                              </button>
                            </div>

                            {equipSlotMenuId === sp.id && (
                              <div className="flex items-center gap-1 pt-1">
                                <span className="text-[10px] text-slate-400 mr-1">Slot:</span>
                                {[0, 1, 2, 3, 4, 5].map((idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => handleEquipHotbarSlot(sp, idx)}
                                    className="w-6 h-6 rounded bg-slate-900 border border-amber-400/50 text-[11px] font-mono-num text-amber-200 cursor-pointer"
                                  >
                                    {idx + 1}
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center justify-between text-[10px]">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    saveBlueprintIntoLibrary({ ...sp, isFavorite: !sp.isFavorite })
                                  }
                                  className={`flex items-center gap-1 cursor-pointer ${
                                    sp.isFavorite ? 'text-rose-400' : 'text-slate-400 hover:text-rose-300'
                                  }`}
                                >
                                  <Flame className="w-3 h-3" /> {sp.isFavorite ? 'Favorito' : 'Marcar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await mpClient.shareGrimoireSpell(sp);
                                      onShowToast(`"${sp.name}" compartido en el Grimorio Online.`);
                                    } catch (err) {
                                      onShowToast(
                                        err instanceof Error ? err.message : 'No se pudo compartir.',
                                      );
                                    }
                                  }}
                                  className="flex items-center gap-1 text-emerald-300 hover:text-emerald-200 cursor-pointer"
                                >
                                  <Share2 className="w-3 h-3" /> Compartir
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateSave((prev) => ({
                                    ...prev,
                                    absoluteSpells: (prev.absoluteSpells || []).filter(
                                      (item) => item.id !== sp.id,
                                    ),
                                  }));
                                }}
                                className="text-slate-500 hover:text-rose-400 cursor-pointer"
                                title="Eliminar del Grimorio"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
