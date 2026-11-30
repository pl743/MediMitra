import { Moon, Sun } from 'lucide-react';

export function ThemeToggle({ theme, onToggle, className = '' }) {
  const isDark = theme === 'dark';

  return (
    <button
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className={`focus-ring cs-theme-toggle ${className}`.trim()}
      onClick={onToggle}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      type="button"
    >
      {isDark ? <Sun aria-hidden="true" size={18} /> : <Moon aria-hidden="true" size={18} />}
    </button>
  );
}
