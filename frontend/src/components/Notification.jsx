import React, { useEffect } from 'react';
import { CheckCircle2, AlertTriangle, X, Info, Palette } from 'lucide-react';

const TYPE_META = {
  success: {
    defaultTitle: 'Success',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/25',
    progressGrad: 'linear-gradient(90deg, #10b981 0%, #34d399 100%)',
    borderTint: 'rgba(16, 185, 129, 0.32)',
    Icon: CheckCircle2
  },
  error: {
    defaultTitle: 'Attention Needed',
    badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 ring-1 ring-rose-500/25',
    progressGrad: 'linear-gradient(90deg, #f43f5e 0%, #fb7185 100%)',
    borderTint: 'rgba(244, 63, 94, 0.35)',
    Icon: AlertTriangle
  },
  theme: {
    defaultTitle: 'Theme Updated',
    badgeClass: 'text-white shadow-sm',
    progressGrad: 'var(--wm-grad)',
    borderTint: 'var(--wm-accent)',
    Icon: Palette
  },
  info: {
    defaultTitle: 'Notice',
    badgeClass: '',
    progressGrad: 'var(--wm-grad)',
    borderTint: 'var(--wm-border)',
    Icon: Info
  }
};

export default function Notification({ id, message, title, type = 'success', onClose }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      onClose();
    }, 4000);
    return () => clearTimeout(timer);
  }, [id, message, type, onClose]);

  if (!message) return null;

  const meta = TYPE_META[type] || TYPE_META.info;
  const { Icon } = meta;
  const heading = title || meta.defaultTitle;

  const iconWrapperStyle =
    type === 'theme'
      ? { backgroundImage: 'var(--wm-grad)' }
      : type === 'info'
        ? { backgroundColor: 'var(--wm-soft)', color: 'var(--wm-accent)', borderColor: 'var(--wm-border)' }
        : undefined;

  return (
    <div
      key={id || message}
      className="fixed bottom-20 md:bottom-6 inset-x-4 md:inset-x-auto md:right-6 z-[70] animate-toast-in flex justify-center md:justify-end pointer-events-none"
      role="status"
      aria-live="polite"
    >
      <div
        className="pointer-events-auto relative overflow-hidden flex items-center gap-3 px-4 py-3.5 rounded-2xl border backdrop-blur-xl max-w-md w-full md:min-w-[300px] md:w-auto transition-all duration-300"
        style={{
          backgroundColor: 'var(--wm-surface)',
          borderColor: meta.borderTint,
          color: 'var(--wm-text)',
          boxShadow: '0 14px 36px -8px var(--wm-glow), 0 8px 20px -6px rgba(15, 23, 42, 0.14)'
        }}
      >
        {/* Left theme gradient bar */}
        <span
          className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full"
          style={{ backgroundImage: meta.progressGrad }}
        />

        {/* Icon Pill */}
        <div
          className={`ml-1 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.badgeClass} ${type === 'info' ? 'border' : ''}`}
          style={iconWrapperStyle}
        >
          <Icon size={17} />
        </div>

        {/* Clear Title + Message */}
        <div className="flex-1 min-w-0 pr-1">
          <div className="flex items-center gap-1.5">
            <span
              className="text-[10px] font-extrabold uppercase tracking-wider"
              style={{
                color:
                  type === 'success'
                    ? '#10b981'
                    : type === 'error'
                      ? '#f43f5e'
                      : 'var(--wm-accent)'
              }}
            >
              {heading}
            </span>
            {type === 'theme' && (
              <span
                className="w-2.5 h-2.5 rounded-full inline-block ring-1 ring-black/10 shrink-0"
                style={{ backgroundImage: 'var(--wm-grad)' }}
              />
            )}
          </div>
          <p className="text-xs sm:text-[13px] font-semibold leading-snug break-words mt-0.5" style={{ color: 'var(--wm-text)' }}>
            {message}
          </p>
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-xl transition-colors cursor-pointer shrink-0 active:scale-95"
          style={{ color: 'var(--wm-muted)', backgroundColor: 'var(--wm-soft)' }}
          aria-label="Dismiss notification"
        >
          <X size={13} />
        </button>

        {/* Smooth Auto-Dismiss Progress Bar */}
        <div
          className="absolute bottom-0 inset-x-0 h-[3px] opacity-85 animate-toast-progress"
          style={{ backgroundImage: meta.progressGrad }}
        />
      </div>
    </div>
  );
}
