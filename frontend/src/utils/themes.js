/**
 * Wellmora Ledger Color & Gradient Themes
 * Warm, soft light palettes + comfortable dark counterparts
 */

export const COLOR_THEMES = [
  {
    id: 'sunlit',
    name: 'Sunlit Linen',
    desc: 'Warm Ivory & Honey',
    accent: '#b87d3b',
    gradient: 'linear-gradient(135deg, #dfbc8a 0%, #c89356 100%)',
    light: {
      bg: '#fcfaf5',
      surface: '#ffffff',
      card: 'rgba(255, 253, 249, 0.90)',
      soft: '#f6efe4',
      border: 'rgba(184, 125, 59, 0.16)',
      text: '#382c1e',
      muted: '#7d6e5d',
      glow: 'rgba(200, 147, 86, 0.14)'
    },
    dark: {
      bg: '#120f0b',
      surface: '#1a1510',
      card: 'rgba(30, 24, 18, 0.78)',
      soft: '#282018',
      border: 'rgba(223, 188, 138, 0.16)',
      text: '#faf5ec',
      muted: '#b5a796',
      glow: 'rgba(200, 147, 86, 0.20)'
    }
  },
  {
    id: 'apricot',
    name: 'Apricot Silk',
    desc: 'Soft Peach & Clay',
    accent: '#c56e58',
    gradient: 'linear-gradient(135deg, #e8ac9c 0%, #cf7d67 100%)',
    light: {
      bg: '#fdf8f5',
      surface: '#ffffff',
      card: 'rgba(255, 252, 250, 0.90)',
      soft: '#f8ece6',
      border: 'rgba(197, 110, 88, 0.16)',
      text: '#3a2722',
      muted: '#826962',
      glow: 'rgba(207, 125, 103, 0.14)'
    },
    dark: {
      bg: '#140e0c',
      surface: '#1d1411',
      card: 'rgba(34, 23, 20, 0.78)',
      soft: '#2c1e1a',
      border: 'rgba(232, 172, 156, 0.16)',
      text: '#fcf6f4',
      muted: '#ba9f98',
      glow: 'rgba(207, 125, 103, 0.20)'
    }
  },
  {
    id: 'botanical',
    name: 'Botanical Mist',
    desc: 'Warm Sage & Oat',
    accent: '#5c856d',
    gradient: 'linear-gradient(135deg, #9ec0a9 0%, #668f76 100%)',
    light: {
      bg: '#f7f9f4',
      surface: '#ffffff',
      card: 'rgba(252, 253, 249, 0.90)',
      soft: '#ecf1e7',
      border: 'rgba(92, 133, 109, 0.16)',
      text: '#243127',
      muted: '#617264',
      glow: 'rgba(102, 143, 118, 0.14)'
    },
    dark: {
      bg: '#0c120e',
      surface: '#121b15',
      card: 'rgba(20, 30, 24, 0.78)',
      soft: '#1b2820',
      border: 'rgba(158, 192, 169, 0.16)',
      text: '#f3f7f4',
      muted: '#9bb0a1',
      glow: 'rgba(102, 143, 118, 0.20)'
    }
  },
  {
    id: 'petal',
    name: 'Dusty Petal',
    desc: 'Champagne & Blush',
    accent: '#b56e7d',
    gradient: 'linear-gradient(135deg, #e3b8c1 0%, #c07b8a 100%)',
    light: {
      bg: '#fcf7f8',
      surface: '#ffffff',
      card: 'rgba(255, 251, 252, 0.90)',
      soft: '#f6eaed',
      border: 'rgba(181, 110, 125, 0.16)',
      text: '#38252b',
      muted: '#80666e',
      glow: 'rgba(192, 123, 138, 0.14)'
    },
    dark: {
      bg: '#140d10',
      surface: '#1d1317',
      card: 'rgba(33, 22, 26, 0.78)',
      soft: '#2b1c22',
      border: 'rgba(227, 184, 193, 0.16)',
      text: '#fcf5f7',
      muted: '#b89da5',
      glow: 'rgba(192, 123, 138, 0.20)'
    }
  },
  {
    id: 'creme',
    name: 'Café Crème',
    desc: 'Warm Latte & Sand',
    accent: '#9c7350',
    gradient: 'linear-gradient(135deg, #d1b296 0%, #a57c58 100%)',
    light: {
      bg: '#faf6f1',
      surface: '#ffffff',
      card: 'rgba(254, 252, 249, 0.90)',
      soft: '#f1e9df',
      border: 'rgba(156, 115, 80, 0.16)',
      text: '#362a21',
      muted: '#786759',
      glow: 'rgba(165, 124, 88, 0.14)'
    },
    dark: {
      bg: '#120f0c',
      surface: '#1a1511',
      card: 'rgba(30, 24, 20, 0.78)',
      soft: '#271f1a',
      border: 'rgba(209, 178, 150, 0.16)',
      text: '#faf6f2',
      muted: '#b2a294',
      glow: 'rgba(165, 124, 88, 0.20)'
    }
  },
  {
    id: 'morning',
    name: 'Morning Haze',
    desc: 'Cream & Lavender',
    accent: '#826fa8',
    gradient: 'linear-gradient(135deg, #c4b5df 0%, #8f7bb8 100%)',
    light: {
      bg: '#faf8fc',
      surface: '#ffffff',
      card: 'rgba(253, 252, 255, 0.90)',
      soft: '#f0ebf6',
      border: 'rgba(130, 111, 168, 0.16)',
      text: '#2d2638',
      muted: '#6e647d',
      glow: 'rgba(143, 123, 184, 0.14)'
    },
    dark: {
      bg: '#100e16',
      surface: '#171420',
      card: 'rgba(26, 22, 36, 0.78)',
      soft: '#231e30',
      border: 'rgba(196, 181, 223, 0.16)',
      text: '#f7f5fc',
      muted: '#a69db8',
      glow: 'rgba(143, 123, 184, 0.20)'
    }
  },
  {
    id: 'classic',
    name: 'Classic Slate',
    desc: 'Original Violet',
    accent: '#7c3aed',
    gradient: 'linear-gradient(135deg, #7c3aed 0%, #6366f1 100%)',
    light: {
      bg: '#f8fafc',
      surface: '#ffffff',
      card: 'rgba(255, 255, 255, 0.85)',
      soft: '#f1f5f9',
      border: 'rgba(99, 102, 241, 0.12)',
      text: '#0f172a',
      muted: '#64748b',
      glow: 'rgba(99, 102, 241, 0.12)'
    },
    dark: {
      bg: '#090d16',
      surface: '#0f172a',
      card: 'rgba(15, 23, 42, 0.70)',
      soft: '#1e293b',
      border: 'rgba(139, 92, 246, 0.14)',
      text: '#f1f5f9',
      muted: '#94a3b8',
      glow: 'rgba(139, 92, 246, 0.18)'
    }
  }
];

export const DEFAULT_COLOR_THEME = 'sunlit';

export function getThemeConfig(themeId) {
  return COLOR_THEMES.find(t => t.id === themeId) || COLOR_THEMES[0];
}

export function applyColorThemeToDocument(themeId, mode = 'light') {
  const cfg = getThemeConfig(themeId);
  const pal = mode === 'dark' ? cfg.dark : cfg.light;
  const root = document.documentElement;
  root.setAttribute('data-color-theme', cfg.id);
  root.style.setProperty('--wm-bg', pal.bg);
  root.style.setProperty('--wm-surface', pal.surface);
  root.style.setProperty('--wm-card', pal.card);
  root.style.setProperty('--wm-soft', pal.soft);
  root.style.setProperty('--wm-border', pal.border);
  root.style.setProperty('--wm-text', pal.text);
  root.style.setProperty('--wm-muted', pal.muted);
  root.style.setProperty('--wm-accent', cfg.accent);
  root.style.setProperty('--wm-grad', cfg.gradient);
  root.style.setProperty('--wm-glow', pal.glow);

  // Sync browser status bar theme-color meta tag
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', pal.surface);
  }
}
