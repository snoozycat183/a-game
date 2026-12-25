import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Preset, ServerStatus } from '../types/claude';

interface PresetSidebarProps {
  presets: Preset[];
  activePresetId: string;
  isDirty: boolean;
  theme: 'light' | 'dark';
  serverStatus: ServerStatus;
  onSelectPreset: (preset: Preset) => void;
  onSaveAsPreset: (name: string, category: string) => void;
  onUpdateActivePreset: () => void;
  onDuplicatePreset: (preset: Preset) => void;
  onDeletePreset: (id: string) => void;
  onImportPresets: (presets: Preset[]) => void;
  onToggleTheme: () => void;
  onCloseMobile?: () => void;
}

export function PresetSidebar({
  presets,
  activePresetId,
  isDirty,
  theme,
  serverStatus,
  onSelectPreset,
  onSaveAsPreset,
  onUpdateActivePreset,
  onDuplicatePreset,
  onDeletePreset,
  onImportPresets,
  onToggleTheme,
  onCloseMobile,
}: PresetSidebarProps) {
  const [query, setQuery] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Custom');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activePreset = useMemo(
    () => presets.find((p) => p.id === activePresetId),
    [presets, activePresetId]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return presets;
    return presets.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [presets, query]);

  const builtIns = filtered.filter((p) => p.isBuiltIn);
  const customs = filtered.filter((p) => !p.isBuiltIn);

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;
    onSaveAsPreset(cleanName, newCategory.trim() || 'Custom');
    setNewName('');
    setNewCategory('Custom');
    setShowSaveForm(false);
  };

  const handleExport = () => {
    const exportList = presets.filter((p) => !p.isBuiltIn);
    const payload = exportList.length > 0 ? exportList : presets;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'claude-studio-presets.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const valid = arr.filter(
        (item) => item && typeof item.name === 'string' && item.config && typeof item.config === 'object'
      ) as Preset[];
      if (valid.length === 0) {
        setImportFeedback('No valid presets found in file.');
      } else {
        onImportPresets(valid);
        setImportFeedback(`Imported ${valid.length} preset${valid.length === 1 ? '' : 's'}.`);
      }
    } catch {
      setImportFeedback('Could not parse JSON file.');
    } finally {
      e.target.value = '';
      setTimeout(() => setImportFeedback(null), 3000);
    }
  };

  return (
    <aside className="h-full w-full flex flex-col bg-slate-50 dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Presets</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowSaveForm((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close presets sidebar"
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white lg:hidden cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter presets..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 dark:focus:border-blue-500"
          />
        </div>

        {showSaveForm && (
          <form
            onSubmit={handleSaveSubmit}
            className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] space-y-2.5"
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Preset name"
              autoFocus
              className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Category (e.g. Support, Coding)"
              className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-transparent text-xs text-slate-700 dark:text-slate-300 placeholder:text-slate-400"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSaveForm(false)}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newName.trim()}
                className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-medium cursor-pointer"
              >
                Save preset
              </button>
            </div>
          </form>
        )}

        {isDirty && activePreset && !activePreset.isBuiltIn && (
          <button
            type="button"
            onClick={onUpdateActivePreset}
            className="w-full py-1.5 px-3 rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
          >
            Update &ldquo;{activePreset.name}&rdquo;
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-3 space-y-5">
        {customs.length > 0 && (
          <div>
            <div className="px-2 mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              Saved presets ({customs.length})
            </div>
            <div className="space-y-0.5">
              {customs.map((preset) => {
                const isSelected = preset.id === activePresetId;
                return (
                  <div
                    key={preset.id}
                    className={`group rounded-lg transition-colors ${
                      isSelected
                        ? 'bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700'
                        : 'border border-transparent hover:bg-slate-200/50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPreset(preset)}
                      className="w-full text-left px-3 py-2.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {preset.name}
                        </span>
                        {isSelected && isDirty && (
                          <span className="text-[11px] text-amber-700 dark:text-amber-400 shrink-0">
                            Edited
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {preset.category} · {preset.config.useCustomModel && preset.config.customModelId
                          ? preset.config.customModelId
                          : preset.config.model.replace('claude-', '').replace(/-\d{8}$/, '')}
                      </div>
                    </button>
                    <div className="px-3 pb-2 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => onDuplicatePreset(preset)}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePreset(preset.id)}
                        className="inline-flex items-center gap-1 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <div className="px-2 mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Starter profiles
          </div>
          <div className="space-y-0.5">
            {builtIns.map((preset) => {
              const isSelected = preset.id === activePresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700'
                      : 'border border-transparent hover:bg-slate-200/50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {preset.name}
                    </span>
                    {isSelected && isDirty && (
                      <span className="text-[11px] text-amber-700 dark:text-amber-400 shrink-0">
                        Edited
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {preset.category} · {preset.config.thinkingEnabled ? 'Thinking' : `Temp ${preset.config.temperature}`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {filtered.length === 0 && (
          <p className="px-2 py-4 text-xs text-slate-500 dark:text-slate-400">
            No presets match &ldquo;{query}&rdquo;.
          </p>
        )}
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>

        {importFeedback && (
          <p className="text-xs text-blue-700 dark:text-blue-400">{importFeedback}</p>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 dark:border-slate-800 text-xs">
          <span
            className={
              serverStatus.configured
                ? 'text-green-700 dark:text-green-400 font-medium'
                : 'text-amber-700 dark:text-amber-400 font-medium'
            }
          >
            {serverStatus.configured ? 'API key connected' : 'API key missing'}
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
