import React, { useState } from 'react';
import { BookOpen, FlaskConical, Flame, Sparkles, TreeDeciduous, X } from 'lucide-react';
import {
  ALL_SPELLS,
  fuseSchools,
  LEGENDARY_ULTIMATES,
  MAGIC_SCHOOLS,
  SCHOOL_MAP,
  SPELL_MAP,
} from '../data/magicData';
import { SKILL_TREE_NODES } from '../data/worldData';
import { MagicTier, PlayerSaveData, SpellDef } from '../types/game';

interface GrimoireAndLabModalProps {
  initialTab: 'grimoire' | 'fusion';
  save: PlayerSaveData;
  onUnlockSchool: (schoolId: string) => void;
  onUpgradeSchool: (schoolId: string) => void;
  onEquipSpell: (slotIdx: number, spellId: string) => void;
  onEquipUltimate: (ultId: string) => void;
  onSaveFusedSpell: (spell: SpellDef) => void;
  onUnlockSkill: (skillId: string) => void;
  onClose: () => void;
}

export const GrimoireAndLabModal: React.FC<GrimoireAndLabModalProps> = ({
  initialTab,
  save,
  onUnlockSchool,
  onUpgradeSchool,
  onEquipSpell,
  onEquipUltimate,
  onSaveFusedSpell,
  onUnlockSkill,
  onClose,
}) => {
  const [tab, setTab] = useState<'grimoire' | 'fusion' | 'ultimates' | 'skills'>(initialTab);
  const [tierFilter, setTierFilter] = useState<MagicTier | 'all'>('all');
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('arcana');
  const [equipSlot, setEquipSlot] = useState<number>(0);

  // Fusion Lab State
  const [schoolA, setSchoolA] = useState<string>('fuego');
  const [schoolB, setSchoolB] = useState<string>('aire');
  const [customName, setCustomName] = useState<string>('');
  const [fusionNotice, setFusionNotice] = useState<string>('');

  const filteredSchools =
    tierFilter === 'all' ? MAGIC_SCHOOLS : MAGIC_SCHOOLS.filter((s) => s.tier === tierFilter);
  const activeSchool = SCHOOL_MAP[selectedSchoolId] || MAGIC_SCHOOLS[0];
  const mastery = save.learnedSchools[activeSchool.id] || 0;
  const schoolSpells = ALL_SPELLS.filter((s) => s.schoolId === activeSchool.id);

  const previewFusion = fuseSchools(schoolA, schoolB, customName);

  const handleFuse = () => {
    const fused = fuseSchools(schoolA, schoolB, customName);
    onSaveFusedSpell(fused);
    onEquipSpell(equipSlot, fused.id);
    setFusionNotice(`¡"${fused.name}" creado y equipado en Ranura ${equipSlot + 1}!`);
    setCustomName('');
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-6xl h-[88vh] rounded-xl bg-[#0a0f1f] border border-sky-500/45 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1428]">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-sky-400" />
            <h2 className="font-display font-bold text-lg text-sky-200 tracking-wide">
              Grimorio Supremo · 47 Escuelas & Laboratorio de Fusiones
            </h2>
            <span className="px-2.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-xs text-amber-300 font-mono-num">
              Oro: {save.stats.gold} · Puntos Hab: {save.stats.skillPoints}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-800 bg-[#0b1124] text-xs font-semibold">
          <button
            onClick={() => setTab('grimoire')}
            className={`px-5 py-3 flex items-center gap-2 border-b-2 cursor-pointer ${
              tab === 'grimoire' ? 'border-sky-400 text-sky-300 bg-[#101936]' : 'border-transparent text-slate-400'
            }`}
          >
            <BookOpen className="w-4 h-4" /> 47 Escuelas Mágicas ({Object.keys(save.learnedSchools).length}/47)
          </button>
          <button
            onClick={() => setTab('fusion')}
            className={`px-5 py-3 flex items-center gap-2 border-b-2 cursor-pointer ${
              tab === 'fusion' ? 'border-purple-400 text-purple-300 bg-[#101936]' : 'border-transparent text-slate-400'
            }`}
          >
            <FlaskConical className="w-4 h-4" /> Laboratorio de Fusiones ({save.fusedSpells.length})
          </button>
          <button
            onClick={() => setTab('ultimates')}
            className={`px-5 py-3 flex items-center gap-2 border-b-2 cursor-pointer ${
              tab === 'ultimates' ? 'border-amber-400 text-amber-300 bg-[#101936]' : 'border-transparent text-slate-400'
            }`}
          >
            <Flame className="w-4 h-4" /> 10 Habilidades Definitivas
          </button>
          <button
            onClick={() => setTab('skills')}
            className={`px-5 py-3 flex items-center gap-2 border-b-2 cursor-pointer ${
              tab === 'skills' ? 'border-emerald-400 text-emerald-300 bg-[#101936]' : 'border-transparent text-slate-400'
            }`}
          >
            <TreeDeciduous className="w-4 h-4" /> Árbol de Habilidades ({save.stats.skillPoints})
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-hidden">
          {tab === 'grimoire' && (
            <div className="h-full grid grid-cols-1 md:grid-cols-12">
              {/* Left School List */}
              <div className="md:col-span-5 border-r border-slate-800 flex flex-col min-h-0">
                <div className="p-3 border-b border-slate-800 flex gap-1.5 text-[11px]">
                  {[
                    { id: 'all', label: 'Todas (47)' },
                    { id: 'elemental', label: 'Elemental (16)' },
                    { id: 'advanced', label: 'Avanzada (20)' },
                    { id: 'legendary', label: 'Legendaria (11)' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setTierFilter(f.id as typeof tierFilter)}
                      className={`px-2.5 py-1 rounded border cursor-pointer ${
                        tierFilter === f.id
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="flex-1 overflow-y-auto arcane-scroll p-3 grid grid-cols-2 gap-2 content-start">
                  {filteredSchools.map((s) => {
                    const lv = save.learnedSchools[s.id] || 0;
                    return (
                      <button
                        key={s.id}
                        onClick={() => setSelectedSchoolId(s.id)}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          selectedSchoolId === s.id
                            ? 'bg-[#141f42] border-amber-400'
                            : 'bg-[#0d1428] border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                            {s.name}
                          </span>
                          <span className="font-mono-num text-[10px] text-amber-300">
                            {lv > 0 ? `M.${lv}` : 'Bloq'}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 capitalize mt-0.5">{s.tier}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right School Detail & Equip */}
              <div className="md:col-span-7 overflow-y-auto arcane-scroll p-5 space-y-4">
                <div className="p-4 rounded-xl bg-[#0e162e] border border-slate-700 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-4 h-4 rounded-full" style={{ backgroundColor: activeSchool.color }} />
                      <h3 className="font-display font-bold text-xl text-white">{activeSchool.name}</h3>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] uppercase tracking-wider text-sky-300">
                        {activeSchool.tier}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1.5">{activeSchool.description}</p>
                    <div className="mt-2 text-xs text-emerald-300">Pasiva: {activeSchool.passiveBonus}</div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      Fuerte contra: <span className="text-amber-300">{activeSchool.strongAgainst.join(', ')}</span> · Débil ante:{' '}
                      <span className="text-rose-300">{activeSchool.weakTo.join(', ')}</span>
                    </div>
                  </div>
                  <div>
                    {mastery === 0 ? (
                      <button
                        onClick={() => onUnlockSchool(activeSchool.id)}
                        className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        Aprender Escuela (80 Oro)
                      </button>
                    ) : (
                      <button
                        onClick={() => onUpgradeSchool(activeSchool.id)}
                        disabled={mastery >= 10}
                        className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        {mastery >= 10 ? 'Maestría Máxima (10)' : `Subir Maestría (${mastery}→${mastery + 1}) · ${mastery * 70} Oro`}
                      </button>
                    )}
                  </div>
                </div>

                {/* Slot Selector */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-400">Ranura destino para equipar:</span>
                  {save.equippedSpellIds.map((spId, idx) => {
                    const sp = save.fusedSpells.find((f) => f.id === spId) || SPELL_MAP[spId];
                    return (
                      <button
                        key={idx}
                        onClick={() => setEquipSlot(idx)}
                        className={`px-2.5 py-1.5 rounded border cursor-pointer ${
                          equipSlot === idx
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                        }`}
                      >
                        [{idx + 1}] {sp?.name || 'Vacía'}
                      </button>
                    );
                  })}
                </div>

                {/* School Spells */}
                <div className="space-y-2.5">
                  {schoolSpells.map((sp) => {
                    const isEquipped = save.equippedSpellIds.includes(sp.id);
                    return (
                      <div
                        key={sp.id}
                        className="p-3.5 rounded-lg bg-[#0d1428] border border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-slate-100">{sp.name}</span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-sky-300 uppercase">
                              {sp.category}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-1">{sp.description}</p>
                          <div className="flex gap-3 mt-1 text-[11px] font-mono-num text-slate-300">
                            <span>Daño: {sp.baseDamage}</span>
                            <span>Maná: {sp.manaCost}</span>
                            <span>CD: {sp.cooldown}s</span>
                          </div>
                        </div>
                        <button
                          disabled={mastery === 0}
                          onClick={() => onEquipSpell(equipSlot, sp.id)}
                          className={`px-3.5 py-2 rounded text-xs font-bold cursor-pointer disabled:opacity-40 ${
                            isEquipped
                              ? 'bg-sky-600/30 border border-sky-400 text-sky-200'
                              : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                          }`}
                        >
                          {isEquipped ? 'Equipado' : `Equipar en [${equipSlot + 1}]`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'fusion' && (
            <div className="h-full overflow-y-auto arcane-scroll p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-6 space-y-4">
                <div className="p-4 rounded-xl bg-[#0e162e] border border-purple-500/40 space-y-4">
                  <h3 className="font-display font-bold text-base text-purple-200 flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-purple-400" />
                    Combinador de Escuelas Mágicas
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Escuela Primaria</label>
                      <select
                        value={schoolA}
                        onChange={(e) => setSchoolA(e.target.value)}
                        className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                      >
                        {MAGIC_SCHOOLS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.tier})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Escuela Secundaria</label>
                      <select
                        value={schoolB}
                        onChange={(e) => setSchoolB(e.target.value)}
                        className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                      >
                        {MAGIC_SCHOOLS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.tier})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Nombre Personalizado (opcional)</label>
                    <input
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder={previewFusion.name}
                      className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                    />
                  </div>
                  <div className="p-3 rounded-lg bg-[#090e1f] border border-slate-800 space-y-1">
                    <div className="text-xs text-purple-300 font-semibold">Vista Previa: {previewFusion.name}</div>
                    <div className="text-[11px] text-slate-300">{previewFusion.description}</div>
                    <div className="text-[11px] font-mono-num text-amber-300 pt-1">
                      Daño Base: {previewFusion.baseDamage} · Radio: {previewFusion.radius}m · Maná: {previewFusion.manaCost}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <select
                      value={equipSlot}
                      onChange={(e) => setEquipSlot(Number(e.target.value))}
                      className="px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-amber-200"
                    >
                      {[0, 1, 2, 3, 4, 5].map((i) => (
                        <option key={i} value={i}>
                          Equipar en Ranura {i + 1}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={handleFuse}
                      className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-400 hover:to-pink-400 text-white font-bold text-xs cursor-pointer"
                    >
                      Sintetizar y Guardar Hechizo
                    </button>
                  </div>
                  {fusionNotice && <div className="text-xs text-emerald-300">{fusionNotice}</div>}
                </div>

                {/* Preset Recipes */}
                <div className="p-4 rounded-xl bg-[#0d1428] border border-slate-800">
                  <div className="text-xs font-semibold text-amber-300 mb-2">Recetas Legendarias Descubiertas</div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    {[
                      ['fuego', 'aire', 'Tormenta de Fuego'],
                      ['agua', 'rayo', 'Tormenta Eléctrica'],
                      ['hielo', 'oscuridad', 'Prisión Abismal'],
                      ['luz', 'fuego', 'Sol Celestial'],
                      ['tierra', 'lava', 'Erupción Volcánica'],
                      ['temporal', 'espacial', 'Distorsión Dimensional'],
                      ['gravitatoria', 'arcana', 'Singularidad Mágica'],
                      ['naturaleza', 'luz', 'Renacimiento Celestial'],
                    ].map(([a, b, label]) => (
                      <button
                        key={label}
                        onClick={() => {
                          setSchoolA(a);
                          setSchoolB(b);
                        }}
                        className="p-2 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-left text-slate-200 cursor-pointer"
                      >
                        <div className="font-semibold text-sky-200">{label}</div>
                        <div className="text-[10px] text-slate-400 capitalize">{a} + {b}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Saved Fused Spells */}
              <div className="md:col-span-6 space-y-3">
                <h3 className="font-display font-bold text-base text-slate-100">
                  Hechizos Fusionados Guardados ({save.fusedSpells.length})
                </h3>
                {save.fusedSpells.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-slate-700 text-xs text-slate-400 text-center">
                    Aún no has sintetizado fusiones personalizadas. Combina dos escuelas a la izquierda para crear tu propio hechizo.
                  </div>
                ) : (
                  save.fusedSpells.map((fs) => (
                    <div
                      key={fs.id}
                      className="p-3.5 rounded-lg bg-[#0d1428] border border-purple-500/35 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-semibold text-sm text-purple-200">{fs.name}</div>
                        <div className="text-[11px] text-slate-400">{fs.description}</div>
                        <div className="text-[11px] font-mono-num text-amber-300 mt-1">
                          Daño: {fs.baseDamage} · Maná: {fs.manaCost}
                        </div>
                      </div>
                      <button
                        onClick={() => onEquipSpell(equipSlot, fs.id)}
                        className="px-3 py-1.5 rounded bg-purple-500 hover:bg-purple-400 text-white text-xs font-bold cursor-pointer"
                      >
                        Equipar [{equipSlot + 1}]
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'ultimates' && (
            <div className="h-full overflow-y-auto arcane-scroll p-5 grid grid-cols-1 md:grid-cols-2 gap-3.5 content-start">
              {LEGENDARY_ULTIMATES.map((u) => {
                const isEquipped = save.equippedUltimateId === u.id;
                return (
                  <div
                    key={u.id}
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                      isEquipped ? 'bg-[#19122e] border-amber-400' : 'bg-[#0d1428] border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4" style={{ color: u.color }} />
                          <span className="font-display font-bold text-sm text-amber-200">{u.name}</span>
                        </div>
                        <span className="text-[11px] text-slate-400">{u.title}</span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1.5">{u.description}</p>
                      <div className="flex gap-3 mt-2 text-[11px] font-mono-num text-sky-300">
                        <span>Daño: {u.baseDamage}</span>
                        <span>Radio: {u.radius}m</span>
                        <span>Maná: {u.manaCost}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => onEquipUltimate(u.id)}
                      className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                        isEquipped
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      {isEquipped ? 'Definitiva Equipada (Tecla R)' : 'Equipar Habilidad Definitiva'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'skills' && (
            <div className="h-full overflow-y-auto arcane-scroll p-5 grid grid-cols-1 md:grid-cols-3 gap-4 content-start">
              {SKILL_TREE_NODES.map((node) => {
                const unlocked = save.stats.unlockedSkills.includes(node.id);
                return (
                  <div
                    key={node.id}
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                      unlocked ? 'bg-emerald-950/30 border-emerald-400/60' : 'bg-[#0d1428] border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-sky-300">{node.branch}</div>
                      <div className="font-display font-bold text-sm text-white mt-0.5">{node.name}</div>
                      <p className="text-xs text-slate-300 mt-1.5">{node.description}</p>
                      <div className="text-xs font-semibold text-amber-300 mt-2">{node.effectLabel}</div>
                    </div>
                    <button
                      disabled={unlocked || save.stats.skillPoints < node.cost}
                      onClick={() => onUnlockSkill(node.id)}
                      className={`py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 ${
                        unlocked
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      }`}
                    >
                      {unlocked ? 'Desbloqueado' : `Desbloquear (${node.cost} Punto)`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
