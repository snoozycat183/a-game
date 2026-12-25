import { ViewMode } from '../types/claude';

interface TopBarProps {
  activeView: ViewMode;
  onChangeView: (view: ViewMode) => void;
  onNewChat: () => void;
}

const NAV_ITEMS: Array<{ id: ViewMode; label: string }> = [
  { id: 'playground', label: 'Playground' },
  { id: 'compare', label: 'Compare' },
  { id: 'inspector', label: 'Inspector' },
  { id: 'history', label: 'History' },
];

export function TopBar({ activeView, onChangeView, onNewChat }: TopBarProps) {
  return (
    <header className="h-14 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] px-4 md:px-6 flex items-center justify-between gap-8">
      <button
        type="button"
        onClick={() => onChangeView('playground')}
        className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Claude Studio
      </button>

      <nav
        aria-label="Primary navigation"
        className="flex items-center gap-5 md:gap-7 overflow-x-auto no-scrollbar"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-blue-600 dark:bg-blue-500"
                />
              )}
            </button>
          );
        })}
      </nav>

      <div className="shrink-0">
        <button
          type="button"
          onClick={onNewChat}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          New Chat
        </button>
      </div>
    </header>
  );
}
