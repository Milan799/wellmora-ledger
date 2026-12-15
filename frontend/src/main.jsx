import React, { StrictMode, Component } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { initSavedThemeOnBoot } from './utils/themes'

initSavedThemeOnBoot();

// In Capacitor native mobile app, ensure any stray service workers or caches are completely cleared
try {
  const isNative = (
    (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) ||
    window.location.hostname === 'localhost' ||
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'file:'
  );
  if (isNative && 'serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(regs => {
      for (const r of regs) r.unregister();
    }).catch(() => {});
    if ('caches' in window) {
      caches.keys().then(keys => {
        for (const k of keys) caches.delete(k);
      }).catch(() => {});
    }
  }
} catch (_) {}

// Global window event listeners to swallow non-fatal browser extension message channel errors
const isExtensionMsgError = (err) => {
  const str = String(err?.message || err?.reason?.message || err || '').toLowerCase();
  return (
    str.includes('message channel closed before a response was received') ||
    str.includes('listener indicated an asynchronous response') ||
    str.includes('asynchronous response by returning true')
  );
};

window.addEventListener('unhandledrejection', (event) => {
  if (isExtensionMsgError(event?.reason) || isExtensionMsgError(event)) {
    event.preventDefault();
    event.stopImmediatePropagation?.();
  }
}, true);

window.addEventListener('error', (event) => {
  if (isExtensionMsgError(event?.error) || isExtensionMsgError(event?.message) || isExtensionMsgError(event)) {
    event.preventDefault();
    event.stopImmediatePropagation?.();
  }
}, true);

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Wellmora Ledger Error Caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: '24px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          textAlign: 'center',
          backgroundColor: 'var(--wm-bg, #120f0b)',
          color: 'var(--wm-text, #faf5ec)',
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          <h1 style={{ fontSize: '22px', fontWeight: '900', color: 'var(--wm-text, #faf5ec)', marginBottom: '8px' }}>
            Wellmora Ledger
          </h1>
          <p style={{ fontSize: '12px', color: 'var(--wm-muted, #b5a796)', maxWidth: '320px', lineHeight: '1.5', marginBottom: '16px' }}>
            An unexpected error prevented the page from displaying.
          </p>
          <pre style={{
            background: 'var(--wm-soft, #282018)',
            padding: '12px',
            borderRadius: '10px',
            fontSize: '11px',
            maxWidth: '90%',
            overflow: 'auto',
            color: '#f43f5e',
            border: '1px solid rgba(244, 63, 94, 0.3)'
          }}>
            {String(this.state.error?.message || this.state.error || 'Unknown Error')}
          </pre>
          <button
            onClick={() => {
              localStorage.clear();
              sessionStorage.clear();
              window.location.reload();
            }}
            style={{
              marginTop: '20px',
              padding: '12px 24px',
              background: 'var(--wm-grad, #d97706)',
              color: 'white',
              border: 'none',
              borderRadius: '12px',
              fontWeight: '800',
              fontSize: '12px',
              cursor: 'pointer'
            }}
          >
            Clear Cache & Reload App
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
