import React from 'react';
import { X, Sun, Moon, Check, Palette } from 'lucide-react';
import { COLOR_THEMES } from '../utils/themes';

export default function ThemeSelectorSheet({
  isOpen,
  onClose,
  colorTheme,
  onSelectColorTheme,
  theme,
  onToggleTheme
}) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden animate-modal wm-surface safe-bottom"
        style={{ backgroundColor: 'var(--wm-surface)', borderColor: 'var(--wm-border)', color: 'var(--wm-text)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Pill */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full opacity-30 bg-current" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b" style={{ borderColor: 'var(--wm-border)' }}>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl text-white" style={{ backgroundImage: 'var(--wm-grad)' }}>
              <Palette size={17} />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-tight">Select App Theme</h3>
              <p className="text-[11px]" style={{ color: 'var(--wm-muted)' }}>
                Warm, soft gradients &amp; comfortable viewing mode
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl cursor-pointer hover:opacity-75"
            style={{ backgroundColor: 'var(--wm-soft)', color: 'var(--wm-muted)' }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75dvh] overflow-y-auto">
          {/* Light / Dark Mode Switch */}
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider block mb-2" style={{ color: 'var(--wm-muted)' }}>
              Brightness Mode
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl border" style={{ backgroundColor: 'var(--wm-soft)', borderColor: 'var(--wm-border)' }}>
              <button
                type="button"
                onClick={(e) => theme !== 'light' && onToggleTheme(e)}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  theme === 'light' ? 'shadow-sm' : 'opacity-70'
                }`}
                style={
                  theme === 'light'
                    ? { backgroundImage: 'var(--wm-grad)', color: '#ffffff' }
                    : { color: 'var(--wm-text)' }
                }
              >
                <Sun size={14} />
                Warm Light
              </button>
              <button
                type="button"
                onClick={(e) => theme !== 'dark' && onToggleTheme(e)}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  theme === 'dark' ? 'shadow-sm' : 'opacity-70'
                }`}
                style={
                  theme === 'dark'
                    ? { backgroundImage: 'var(--wm-grad)', color: '#ffffff' }
                    : { color: 'var(--wm-text)' }
                }
              >
                <Moon size={14} />
                Soft Dark
              </button>
            </div>
          </div>

          {/* Warm Gradient Swatch Cards */}
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider block mb-2" style={{ color: 'var(--wm-muted)' }}>
              Color &amp; Gradient Palette
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {COLOR_THEMES.map((item) => {
                const isSelected = colorTheme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectColorTheme(item.id)}
                    className="p-2.5 rounded-2xl border text-left transition-all cursor-pointer active:scale-95"
                    style={{
                      backgroundColor: isSelected ? 'var(--wm-soft)' : 'var(--wm-surface)',
                      borderColor: isSelected ? item.accent : 'var(--wm-border)',
                      boxShadow: isSelected ? `0 0 0 1px ${item.accent}` : 'none'
                    }}
                  >
                    <div
                      className="h-7 w-full rounded-xl mb-2 flex items-center justify-end px-2"
                      style={{ backgroundImage: item.gradient }}
                    >
                      {isSelected && <Check size={14} className="text-white stroke-[3]" />}
                    </div>
                    <div className="text-xs font-extrabold truncate">{item.name}</div>
                    <div className="text-[10px] truncate" style={{ color: 'var(--wm-muted)' }}>{item.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
