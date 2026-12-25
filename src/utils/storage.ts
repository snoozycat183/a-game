import { BUILT_IN_PRESETS, DEFAULT_CONFIG } from '../data/presets';
import { ClaudeConfig, HistoryRun, Preset } from '../types/claude';

const STORAGE_KEYS = {
  theme: 'claude_studio_theme_v1',
  customPresets: 'claude_studio_presets_v1',
  activeConfig: 'claude_studio_active_config_v1',
  history: 'claude_studio_history_v1',
};

export function loadTheme(): 'light' | 'dark' {
  try {
    const val = localStorage.getItem(STORAGE_KEYS.theme);
    if (val === 'dark' || val === 'light') return val;
    return 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  } catch {
    // ignore storage errors
  }
}

export function loadCustomPresets(): Preset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.customPresets);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((p: Preset) => ({
      ...p,
      isBuiltIn: false,
      config: { ...DEFAULT_CONFIG, ...p.config },
    }));
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: Preset[]): void {
  try {
    localStorage.setItem(
      STORAGE_KEYS.customPresets,
      JSON.stringify(presets.filter((p) => !p.isBuiltIn))
    );
  } catch {
    // ignore storage errors
  }
}

export function loadActiveConfig(): ClaudeConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.activeConfig);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<ClaudeConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      variables: parsed.variables && typeof parsed.variables === 'object' ? parsed.variables : {},
      stopSequences: Array.isArray(parsed.stopSequences) ? parsed.stopSequences : [],
      tools: Array.isArray(parsed.tools) ? parsed.tools : [],
      betaFlags: Array.isArray(parsed.betaFlags) ? parsed.betaFlags : [],
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveActiveConfig(config: ClaudeConfig): void {
  try {
    localStorage.setItem(STORAGE_KEYS.activeConfig, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function loadHistory(): HistoryRun[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryRun[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(runs: HistoryRun[]): void {
  try {
    const trimmed = runs.slice(0, 60).map((run) => ({
      ...run,
      // Avoid filling localStorage quota with large base64 images
      messages: run.messages.map((m) => ({
        ...m,
        content: m.content.filter((b) => b.type !== 'image'),
      })),
    }));
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(trimmed));
  } catch {
    // ignore quota errors gracefully
  }
}

export function getAllPresets(customPresets: Preset[]): Preset[] {
  return [...BUILT_IN_PRESETS, ...customPresets];
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
