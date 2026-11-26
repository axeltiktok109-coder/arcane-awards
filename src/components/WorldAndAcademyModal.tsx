import React, { useState } from 'react';
import {
  Compass,
  FlaskConical,
  Hammer,
  Heart,
  MapPin,
  Package,
  ScrollText,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  ALCHEMY_RECIPES,
  FACTIONS,
  ITEMS_CATALOG,
  MOUNTS_CATALOG,
  PETS_CATALOG,
  WORLD_BIOMES,
  WORLD_NPCS,
  WORLD_QUESTS,
} from '../data/worldData';
import {
  FactionId,
  HousingStructure,
  PlayerSaveData,
} from '../types/game';

interface WorldAndAcademyModalProps {
  initialTab: 'inventory' | 'academy' | 'housing';
  save: PlayerSaveData;
  playerX: number;
  playerZ: number;
  onUseItem: (itemId: string) => void;
  onEquipItem: (itemId: string) => void;
  onCraftRecipe: (recipeId: string) => void;
  onTeleport: (x: number, y: number | undefined, z: number) => void;
  onClaimQuest: (questId: string) => void;
  onJoinFaction: (faction: FactionId) => void;
  onSelectPet: (petId: string) => void;
  onSelectMount: (mountId: string) => void;
  onPlaceHousing: (type: HousingStructure['type'], name: string, color: string) => void;
  onRemoveHousing: (id: string) => void;
  onClose: () => void;
}

export const WorldAndAcademyModal: React.FC<WorldAndAcademyModalProps> = ({
  initialTab,
  save,
  playerX,
  playerZ,
  onUseItem,
  onEquipItem,
  onCraftRecipe,
  onTeleport,
  onClaimQuest,
  onJoinFaction,
  onSelectPet,
  onSelectMount,
  onPlaceHousing,
  onRemoveHousing,
  onClose,
}) => {
  const [tab, setTab] = useState<'inventory' | 'alchemy' | 'academy' | 'world' | 'pets' | 'housing'>(
    initialTab === 'inventory' ? 'inventory' : initialTab === 'housing' ? 'housing' : 'academy',
  );
  const [houseType, setHouseType] = useState<HousingStructure['type']>('torre');
  const [houseName, setHouseName] = useState('Torre Arcana');
  const [houseColor, setHouseColor] = useState('#38bdf8');
  const [notice, setNotice] = useState('');

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-6xl h-[88vh] rounded-xl bg-[#0a0f1f] border border-amber-500/45 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1428]">
          <div className="flex items-center gap-3">
            <Compass className="w-5 h-5 text-amber-400" />
            <h2 className="font-display font-bold text-lg text-amber-200 tracking-wide">
              Reinos de Aethelgard · Academia, Equipo, Mascotas y Santuario
            </h2>
            <span className="px-2.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-xs text-amber-300 font-mono-num">
              Oro: {save.stats.gold}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap border-b border-slate-800 bg-[#0b1124] text-xs font-semibold">
          {[
            { id: 'inventory', label: 'Inventario y Equipo', icon: Package },
            { id: 'alchemy', label: 'Alquimia y Forja', icon: FlaskConical },
            { id: 'academy', label: 'Academia, Casas y Misiones', icon: ScrollText },
            { id: 'world', label: 'Mapa del Mundo y Portales', icon: MapPin },
            { id: 'pets', label: 'Mascotas y Monturas', icon: Heart },
            { id: 'housing', label: 'Constructor de Santuario', icon: Hammer },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-4 py-3 flex items-center gap-1.5 border-b-2 cursor-pointer ${
                  tab === t.id
                    ? 'border-amber-400 text-amber-300 bg-[#111936]'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {notice && (
          <div className="px-5 py-2 bg-emerald-950/80 border-b border-emerald-500/40 text-xs text-emerald-200 flex justify-between">
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="text-emerald-400 cursor-pointer">Cerrar</button>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto arcane-scroll p-5">
          {tab === 'inventory' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Equipped Slots */}
              <div className="md:col-span-4 space-y-3">
                <h3 className="font-display font-bold text-sm text-amber-300 uppercase tracking-wider">
                  Equipamiento Activo
                </h3>
                {(
                  [
                    ['weapon', 'Arma'],
                    ['relic', 'Reliquia'],
                    ['ring', 'Anillo'],
                    ['amulet', 'Amuleto'],
                  ] as const
                ).map(([slot, label]) => {
                  const id = save.equippedItems[slot];
                  const item = id ? ITEMS_CATALOG[id] : null;
                  return (
                    <div key={slot} className="p-3 rounded-lg bg-[#0d1428] border border-slate-800">
                      <div className="text-[10px] uppercase text-slate-400">{label}</div>
                      {item ? (
                        <div className="mt-1">
                          <div className="font-semibold text-sm" style={{ color: item.color }}>
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-300 mt-0.5">
                            ATQ +{item.attackBonus} · MAG +{item.magicBonus} · DEF +{item.defenseBonus}
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500 mt-1">Ranura vacía</div>
                      )}
                    </div>
                  );
                })}

                <div className="p-3 rounded-lg bg-[#0d1428] border border-slate-800 space-y-1">
                  <div className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" /> Logros y Títulos
                  </div>
                  <div className="text-[11px] text-sky-300">Título: {save.stats.activeTitle}</div>
                  <div className="text-[11px] text-slate-400">
                    Bajas: {save.stats.kills} · Jefes: {save.stats.bossesSlain} · Hechizos: {save.stats.spellsCast}
                  </div>
                </div>
              </div>

              {/* Inventory Bag */}
              <div className="md:col-span-8">
                <h3 className="font-display font-bold text-sm text-sky-300 uppercase tracking-wider mb-3">
                  Mochila Arcana ({save.inventory.length} objetos)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {save.inventory.map((entry) => {
                    const item = ITEMS_CATALOG[entry.itemId];
                    if (!item) return null;
                    const isEquippable = ['weapon', 'relic', 'ring', 'amulet', 'grimoire'].includes(item.type);
                    return (
                      <div
                        key={entry.itemId}
                        className="p-3.5 rounded-lg bg-[#0d1428] border border-slate-800 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm" style={{ color: item.color }}>
                              {item.name}
                            </span>
                            <span className="font-mono-num text-xs text-slate-300">x{entry.quantity}</span>
                          </div>
                          <div className="text-[10px] uppercase text-slate-400">
                            {item.type} · {item.rarity}
                          </div>
                          <p className="text-xs text-slate-300 mt-1">{item.description}</p>
                        </div>
                        <div className="flex justify-end">
                          {item.type === 'potion' ? (
                            <button
                              onClick={() => {
                                onUseItem(item.id);
                                setNotice(`Has consumido ${item.name}.`);
                              }}
                              className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
                            >
                              Usar Poción
                            </button>
                          ) : isEquippable ? (
                            <button
                              onClick={() => {
                                onEquipItem(item.id);
                                setNotice(`Equipado: ${item.name}.`);
                              }}
                              className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"
                            >
                              Equipar
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'alchemy' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {ALCHEMY_RECIPES.map((rec) => {
                const resItem = ITEMS_CATALOG[rec.resultItemId];
                const hasIng = rec.ingredients.every((ing) => {
                  const found = save.inventory.find((i) => i.itemId === ing.itemId);
                  return (found?.quantity || 0) >= ing.qty;
                });
                const canCraft = hasIng && save.stats.gold >= rec.costGold;
                return (
                  <div
                    key={rec.id}
                    className="p-4 rounded-xl bg-[#0d1428] border border-slate-800 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-semibold text-sm" style={{ color: resItem.color }}>
                        {resItem.name}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">{resItem.description}</p>
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                        <span className="text-amber-300 font-mono-num">{rec.costGold} Oro</span>
                        {rec.ingredients.map((ing) => {
                          const ingDef = ITEMS_CATALOG[ing.itemId];
                          const own = save.inventory.find((i) => i.itemId === ing.itemId)?.quantity || 0;
                          return (
                            <span
                              key={ing.itemId}
                              className={own >= ing.qty ? 'text-emerald-300' : 'text-rose-400'}
                            >
                              {ingDef?.name}: {own}/{ing.qty}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <button
                      disabled={!canCraft}
                      onClick={() => {
                        onCraftRecipe(rec.id);
                        setNotice(`¡Fabricado con éxito: ${resItem.name}!`);
                      }}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
                    >
                      Destilar / Forjar
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'academy' && (
            <div className="space-y-6">
              {/* Academy Houses / Factions */}
              <div>
                <h3 className="font-display font-bold text-sm text-amber-300 uppercase tracking-wider mb-2.5">
                  Casas y Facciones de la Academia Arcana
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {(Object.keys(FACTIONS) as FactionId[]).map((fid) => {
                    const f = FACTIONS[fid];
                    const active = save.stats.academyHouse === fid;
                    return (
                      <div
                        key={fid}
                        className={`p-3.5 rounded-xl border ${
                          active ? 'bg-[#131d3d] border-amber-400' : 'bg-[#0d1428] border-slate-800'
                        }`}
                      >
                        <div className="font-display font-bold text-sm" style={{ color: f.color }}>
                          {f.name}
                        </div>
                        <div className="text-[11px] italic text-slate-400 mt-0.5">"{f.motto}"</div>
                        <div className="text-xs text-emerald-300 mt-2">{f.bonus}</div>
                        <div className="text-[11px] text-slate-400 mt-1">
                          Reputación: {save.reputation[fid] || 0}
                        </div>
                        <button
                          onClick={() => onJoinFaction(fid)}
                          className={`mt-3 w-full py-1.5 rounded text-xs font-bold cursor-pointer ${
                            active
                              ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                          }`}
                        >
                          {active ? 'Tu Casa Actual' : 'Unirse a esta Casa'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quests */}
              <div>
                <h3 className="font-display font-bold text-sm text-sky-300 uppercase tracking-wider mb-2.5">
                  Misiones, Exámenes y Cacerías Legendarias
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {WORLD_QUESTS.map((q) => {
                    const prog = save.quests.find((p) => p.questId === q.id);
                    const cur = prog?.current || 0;
                    const done = prog?.completed || false;
                    const claimed = prog?.claimed || false;
                    const npc = WORLD_NPCS.find((n) => n.id === q.giverNpcId);
                    return (
                      <div
                        key={q.id}
                        className="p-4 rounded-xl bg-[#0d1428] border border-slate-800 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-display font-bold text-sm text-white">{q.title}</span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] uppercase text-amber-300">
                              {q.category}
                            </span>
                          </div>
                          <div className="text-[11px] text-sky-300 mt-0.5">Mentor: {npc?.name}</div>
                          <p className="text-xs text-slate-300 mt-1.5">{q.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                          <div className="text-xs font-mono-num text-slate-300">
                            Progreso: {Math.min(cur, q.targetCount)} / {q.targetCount} · +{q.rewardXp} XP · +{q.rewardGold} Oro
                          </div>
                          {claimed ? (
                            <span className="text-xs text-emerald-400 font-semibold">Completada</span>
                          ) : done ? (
                            <button
                              onClick={() => onClaimQuest(q.id)}
                              className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                            >
                              Reclamar Recompensa
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">En curso</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'world' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {WORLD_BIOMES.map((b) => {
                const dist = Math.round(Math.hypot(playerX - b.centerX, playerZ - b.centerZ));
                const discovered = save.discoveredBiomes.includes(b.id);
                return (
                  <div
                    key={b.id}
                    className="p-4 rounded-xl bg-[#0d1428] border border-slate-800 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: b.ambientColor }} />
                        <span className="font-display font-bold text-sm text-white">{b.name}</span>
                      </div>
                      <div className="text-[11px] text-sky-300 mt-0.5">
                        {b.subtitle} · A {dist}m · {discovered ? 'Descubierto' : 'Por explorar'}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{b.description}</p>
                    </div>
                    <button
                      onClick={() => {
                        onTeleport(b.centerX, b.spawnY, b.centerZ);
                        onClose();
                      }}
                      className="px-3.5 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      Abrir Portal
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'pets' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="font-display font-bold text-sm text-sky-300 uppercase tracking-wider mb-3">
                  Mascotas y Compañeros Mágicos
                </h3>
                <div className="space-y-3">
                  {PETS_CATALOG.map((pet) => {
                    const unlocked = save.unlockedPets.includes(pet.id);
                    const active = save.activePetId === pet.id;
                    return (
                      <div
                        key={pet.id}
                        className={`p-3.5 rounded-xl border flex items-center justify-between ${
                          active ? 'bg-[#121f3f] border-sky-400' : 'bg-[#0d1428] border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-sm text-white flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pet.color }} />
                            {pet.name}
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">{pet.description}</p>
                          <div className="text-[11px] text-emerald-300 mt-1">+{pet.bonusMagic} Poder Mágico</div>
                        </div>
                        <button
                          onClick={() => onSelectPet(pet.id)}
                          className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                            active
                              ? 'bg-sky-400 text-slate-950'
                              : unlocked
                                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          }`}
                        >
                          {active ? 'Activo' : unlocked ? 'Invocar' : 'Adoptar (150 Oro)'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="font-display font-bold text-sm text-orange-300 uppercase tracking-wider mb-3">
                  Monturas y Dragones Voladores (Tecla M)
                </h3>
                <div className="space-y-3">
                  {MOUNTS_CATALOG.map((mt) => {
                    const unlocked = save.unlockedMounts.includes(mt.id);
                    const active = save.activeMountId === mt.id;
                    return (
                      <div
                        key={mt.id}
                        className={`p-3.5 rounded-xl border flex items-center justify-between ${
                          active ? 'bg-[#211314] border-orange-400' : 'bg-[#0d1428] border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-sm text-orange-200">{mt.name}</div>
                          <p className="text-xs text-slate-400 mt-0.5">{mt.description}</p>
                          <div className="text-[11px] text-amber-300 mt-1">
                            Velocidad de Vuelo: {mt.speedMultiplier}x
                          </div>
                        </div>
                        <button
                          onClick={() => onSelectMount(mt.id)}
                          className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                            active
                              ? 'bg-orange-400 text-slate-950'
                              : unlocked
                                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          }`}
                        >
                          {active ? 'Seleccionado' : unlocked ? 'Elegir' : 'Domar (250 Oro)'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'housing' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-5 p-4 rounded-xl bg-[#0d1428] border border-teal-500/40 space-y-4">
                <h3 className="font-display font-bold text-base text-teal-200 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-teal-400" /> Construir en tu Santuario
                </h3>
                <p className="text-xs text-slate-400">
                  Coloca edificios mágicos cerca de tu posición actual o teletranspórtate a tu Parcela Privada (-65, 120).
                </p>
                <button
                  onClick={() => {
                    onTeleport(-65, 1.8, 120);
                    onClose();
                  }}
                  className="w-full py-2 rounded-lg bg-teal-600/30 border border-teal-400/50 text-teal-200 text-xs font-semibold cursor-pointer"
                >
                  Ir a mi Parcela de Vivienda
                </button>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Tipo de Estructura</label>
                  <select
                    value={houseType}
                    onChange={(e) => setHouseType(e.target.value as HousingStructure['type'])}
                    className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                  >
                    <option value="torre">Torre de Mago</option>
                    <option value="casa">Residencia Arcana</option>
                    <option value="laboratorio">Laboratorio de Hechizos</option>
                    <option value="biblioteca">Biblioteca Privada</option>
                    <option value="jardin">Jardín Encantado</option>
                    <option value="trofeo">Sala de Trofeos</option>
                    <option value="portal">Portal Privado</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Nombre de la Construcción</label>
                  <input
                    value={houseName}
                    onChange={(e) => setHouseName(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Color de Runas y Tejado</label>
                  <div className="flex gap-2">
                    {['#38bdf8', '#a855f7', '#fbbf24', '#22c55e', '#ef4444', '#ec4899'].map((c) => (
                      <button
                        key={c}
                        onClick={() => setHouseColor(c)}
                        style={{ backgroundColor: c }}
                        className={`w-7 h-7 rounded border-2 cursor-pointer ${
                          houseColor === c ? 'border-white scale-110' : 'border-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => {
                    onPlaceHousing(houseType, houseName || 'Estructura', houseColor);
                    setNotice(`¡"${houseName}" construido frente a ti en el mundo 3D!`);
                  }}
                  className="w-full py-2.5 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  Construir Aquí (Gratis en tu Reino)
                </button>
              </div>

              <div className="md:col-span-7 space-y-2.5">
                <h3 className="font-display font-bold text-sm text-slate-200">
                  Estructuras Construidas ({save.housingStructures.length})
                </h3>
                {save.housingStructures.map((st) => (
                  <div
                    key={st.id}
                    className="p-3 rounded-lg bg-[#0d1428] border border-slate-800 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-3.5 h-3.5 rounded" style={{ backgroundColor: st.color }} />
                      <div>
                        <div className="text-sm font-semibold text-white">{st.name}</div>
                        <div className="text-[11px] text-slate-400 font-mono-num">
                          Tipo: {st.type} · Pos ({Math.round(st.x)}, {Math.round(st.z)})
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          onTeleport(st.x, undefined, st.z + 6);
                          onClose();
                        }}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-sky-300 cursor-pointer"
                      >
                        Visitar
                      </button>
                      <button
                        onClick={() => onRemoveHousing(st.id)}
                        className="px-2.5 py-1 rounded bg-rose-950 hover:bg-rose-900 text-xs text-rose-300 cursor-pointer"
                      >
                        Demoler
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
