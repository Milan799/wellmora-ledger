import React from 'react';
import {
  BookOpen,
  Building2,
  Users2,
  X,
  BarChart3,
  Sun,
  Moon,
  LogOut,
  ShieldCheck,
  LayoutDashboard,
  Package,
  KeyRound,
  Check,
  Settings
} from 'lucide-react';
import Logo from './Logo';
import { COLOR_THEMES, getThemeConfig } from '../utils/themes';

export default function Sidebar({
  activePage,
  setActivePage,
  isOpen,
  onClose,
  theme,
  toggleTheme,
  colorTheme = 'sunlit',
  onSelectColorTheme,
  authUser,
  onOpenAuth,
  onOpenChangePassword,
  onLogout
}) {
  const activeCfg = getThemeConfig(colorTheme);

  const menuItems = [
    { id: 'central', label: 'Main Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
    { id: 'wholesale', label: 'Wholesale Purchases', shortLabel: 'Wholesale', icon: Package },
    { id: 'ledger', label: 'Expenses & Cash', shortLabel: 'Expenses', icon: BookOpen },
    { id: 'bank', label: 'Bank Accounts', shortLabel: 'Banks', icon: Building2 },
    { id: 'partner', label: 'Partner Investments', shortLabel: 'Partners', icon: Users2 },
    { id: 'summary', label: 'Financial Overview', shortLabel: 'Overview', icon: BarChart3 },
    { id: 'settings', label: 'Backups & Masters', shortLabel: 'Settings', icon: Settings }
  ];

  const renderThemeControls = () => (
    <div className="p-3 rounded-2xl border space-y-2.5" style={{ backgroundColor: 'var(--wm-soft)', borderColor: 'var(--wm-border)' }}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: 'var(--wm-muted)' }}>
          Theme
        </span>
        <span className="text-[10px] font-extrabold truncate max-w-[120px]" style={{ color: 'var(--wm-accent)' }}>
          {activeCfg.name}
        </span>
      </div>

      {/* Gradient Theme Swatches */}
      <div className="grid grid-cols-7 gap-1.5">
        {COLOR_THEMES.map((item) => {
          const isSelected = colorTheme === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectColorTheme?.(item.id)}
              title={`${item.name} (${item.desc})`}
              className={`h-6 rounded-lg cursor-pointer transition-transform flex items-center justify-center ${
                isSelected ? 'scale-110 shadow-sm' : 'opacity-80 hover:opacity-100'
              }`}
              style={{
                backgroundImage: item.gradient,
                outline: isSelected ? `2px solid ${item.accent}` : 'none',
                outlineOffset: '1px'
              }}
            >
              {isSelected && <Check size={11} className="text-white stroke-[3]" />}
            </button>
          );
        })}
      </div>

      {/* Light / Dark Toggle */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl border" style={{ backgroundColor: 'var(--wm-surface)', borderColor: 'var(--wm-border)' }}>
        <button
          type="button"
          onClick={(e) => theme !== 'light' && toggleTheme(e)}
          className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
          style={
            theme === 'light'
              ? { backgroundImage: 'var(--wm-grad)', color: '#ffffff' }
              : { color: 'var(--wm-muted)' }
          }
        >
          <Sun size={13} />
          Light
        </button>
        <button
          type="button"
          onClick={(e) => theme !== 'dark' && toggleTheme(e)}
          className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
          style={
            theme === 'dark'
              ? { backgroundImage: 'var(--wm-grad)', color: '#ffffff' }
              : { color: 'var(--wm-muted)' }
          }
        >
          <Moon size={13} />
          Dark
        </button>
      </div>
    </div>
  );

  const renderUserSection = (closeDrawerOnAction = false) => (
    <div className="pt-3 border-t space-y-3 shrink-0" style={{ borderColor: 'var(--wm-border)' }}>
      {authUser ? (
        <div className="p-3 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--wm-soft)', borderColor: 'var(--wm-border)' }}>
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-full text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-sm"
              style={{ backgroundImage: 'var(--wm-grad)' }}
            >
              {(authUser.username || authUser.name || 'W').charAt(0).toUpperCase()}
            </div>
            <div className="overflow-hidden flex-1">
              <div className="text-xs font-bold truncate" style={{ color: 'var(--wm-text)' }}>
                {authUser.username || authUser.name}
              </div>
              <div className="text-[10px] truncate" style={{ color: 'var(--wm-muted)' }}>
                Enterprise Administrator
              </div>
            </div>
          </div>
          <div className="flex gap-1.5">
            {onOpenChangePassword && (
              <button
                type="button"
                onClick={() => {
                  onOpenChangePassword();
                  if (closeDrawerOnAction) onClose();
                }}
                className="flex-1 py-1.5 px-2.5 rounded-lg border text-[11px] font-bold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--wm-surface)', borderColor: 'var(--wm-border)', color: 'var(--wm-text)' }}
                title="Change Password"
              >
                <KeyRound size={12} />
                Password
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onLogout();
                if (closeDrawerOnAction) onClose();
              }}
              className="flex-1 py-1.5 px-2.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-[11px] font-bold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
            >
              <LogOut size={12} />
              Sign Out
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            onOpenAuth();
            if (closeDrawerOnAction) onClose();
          }}
          className="w-full py-2.5 px-4 wm-gradient-btn font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all"
        >
          <ShieldCheck size={16} />
          Sign In / Register
        </button>
      )}

      {renderThemeControls()}
    </div>
  );

  return (
    <>
      {/* 1. DESKTOP PC SIDEBAR */}
      <aside
        className="hidden md:flex w-72 h-screen border-r flex-col p-5 shrink-0 space-y-5 transition-colors duration-300"
        style={{ backgroundColor: 'var(--wm-surface)', borderColor: 'var(--wm-border)', color: 'var(--wm-text)' }}
      >
        {/* Brand Logo */}
        <div className="flex items-center gap-3">
          <Logo size={32} />
          <div className="flex items-center gap-1.5">
            <span className="text-base font-black uppercase tracking-wider">Wellmora</span>
            <span
              className="px-2 py-0.5 text-[9px] font-bold rounded-md tracking-wide uppercase"
              style={{ backgroundColor: 'var(--wm-soft)', color: 'var(--wm-accent)' }}
            >
              Enterprise
            </span>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1.5 flex-1 overflow-y-auto pr-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-xs transition-all duration-200 cursor-pointer border-l-4"
                style={
                  isActive
                    ? {
                        borderLeftColor: 'var(--wm-accent)',
                        backgroundColor: 'var(--wm-soft)',
                        color: 'var(--wm-accent)'
                      }
                    : {
                        borderLeftColor: 'transparent',
                        color: 'var(--wm-muted)'
                      }
                }
              >
                <Icon size={16} style={{ color: isActive ? 'var(--wm-accent)' : 'var(--wm-muted)' }} />
                {item.label}
              </button>
            );
          })}
        </nav>

        {renderUserSection(false)}
      </aside>

      {/* 2. MOBILE DRAWER OVERLAY & SIDE PANEL */}
      {isOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-sm transition-opacity"
            onClick={onClose}
          />

          <aside
            className="fixed inset-y-0 left-0 w-72 max-w-[86vw] border-r flex flex-col p-5 space-y-5 shadow-2xl z-50 overflow-y-auto safe-top safe-bottom"
            style={{ backgroundColor: 'var(--wm-surface)', borderColor: 'var(--wm-border)', color: 'var(--wm-text)' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Logo size={28} />
                <div className="flex items-center gap-1.5">
                  <span className="text-base font-black uppercase tracking-wider">Wellmora</span>
                  <span
                    className="px-2 py-0.5 text-[9px] font-bold rounded-md tracking-wide uppercase"
                    style={{ backgroundColor: 'var(--wm-soft)', color: 'var(--wm-accent)' }}
                  >
                    Enterprise
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg cursor-pointer"
                style={{ color: 'var(--wm-muted)' }}
                title="Close Menu"
              >
                <X size={20} />
              </button>
            </div>

            <nav className="space-y-1.5 flex-1">
              {menuItems.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={`drawer_${item.id}`}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      onClose();
                    }}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-xs transition-all duration-200 cursor-pointer border-l-4"
                    style={
                      isActive
                        ? {
                            borderLeftColor: 'var(--wm-accent)',
                            backgroundColor: 'var(--wm-soft)',
                            color: 'var(--wm-accent)'
                          }
                        : {
                            borderLeftColor: 'transparent',
                            color: 'var(--wm-muted)'
                          }
                    }
                  >
                    <Icon size={16} style={{ color: isActive ? 'var(--wm-accent)' : 'var(--wm-muted)' }} />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {renderUserSection(true)}
          </aside>
        </div>
      )}

      {/* 3. NATIVE MOBILE BOTTOM NAVIGATION BAR */}
      <div
        className="fixed bottom-0 inset-x-0 z-40 backdrop-blur-lg border-t flex items-center justify-around pt-2 px-1 md:hidden shadow-2xl safe-bottom"
        style={{ backgroundColor: 'var(--wm-surface)', borderColor: 'var(--wm-border)' }}
      >
        {[
          { id: 'central', label: 'Home', icon: LayoutDashboard },
          { id: 'wholesale', label: 'Wholesale', icon: Package },
          { id: 'ledger', label: 'Expenses', icon: BookOpen },
          { id: 'bank', label: 'Banks', icon: Building2 },
          { id: 'partner', label: 'Partners', icon: Users2 },
          { id: 'summary', label: 'Overview', icon: BarChart3 }
        ].map((nav) => {
          const Icon = nav.icon;
          const isActive = activePage === nav.id;
          return (
            <button
              key={`bottom_nav_${nav.id}`}
              type="button"
              onClick={() => setActivePage(nav.id)}
              className={`flex flex-col items-center justify-center py-1 px-1.5 rounded-xl transition-all cursor-pointer min-w-0 ${
                isActive ? 'font-extrabold scale-105' : 'font-bold opacity-75 hover:opacity-100'
              }`}
              style={{
                color: isActive ? 'var(--wm-accent)' : 'var(--wm-muted)',
                backgroundColor: isActive ? 'var(--wm-soft)' : 'transparent'
              }}
            >
              <Icon size={18} className={isActive ? 'stroke-[2.5]' : 'stroke-[1.8]'} />
              <span className="text-[10px] font-bold mt-0.5 tracking-tight truncate max-w-[54px]">{nav.label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
