import React, { useState, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { AlertCircle, RefreshCw, ShieldCheck, Palette, LogOut, Database } from 'lucide-react';

import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Filters from './components/Filters';
import TransactionTable from './components/TransactionTable';
import TransactionForm from './components/TransactionForm';
import Logo from './components/Logo';

import BankLedger from './components/BankLedger';
import BankForm from './components/BankForm';

import PartnerLedger from './components/PartnerLedger';
import PartnerForm from './components/PartnerForm';
import FinancialSummary from './components/FinancialSummary';
import CentralDashboard from './components/CentralDashboard';
import WholesaleLedger from './components/WholesaleLedger';
import WholesaleForm from './components/WholesaleForm';
import WholesalePaymentModal from './components/WholesalePaymentModal';

import DeleteConfirmation from './components/DeleteConfirmation';
import Notification from './components/Notification';
import ExportDropdown from './components/ExportDropdown';
import AuthModal from './components/AuthModal';
import ChangePasswordModal from './components/ChangePasswordModal';
import ThemeSelectorSheet from './components/ThemeSelectorSheet';
import BankAccountModal from './components/BankAccountModal';
import BankTransferModal from './components/BankTransferModal';
import SettingsBackupsPage from './components/SettingsBackupsPage';
import {
  DEFAULT_COLOR_THEME,
  getThemeConfig,
  applyColorThemeToDocument
} from './utils/themes';
import {
  getTodayLocalDate,
  toLocalDateString,
  matchesDateRange,
  cleanWholesaleDescription,
  formatWholesaleLedgerDescription,
  exportTableToExcel
} from './utils/helpers';


const API_BASE_URL = import.meta.env.VITE_API_BASE_URL !== undefined 
  ? import.meta.env.VITE_API_BASE_URL 
  : (import.meta.env.DEV ? '/api' : 'https://wellmora-ledger-1.onrender.com/api');

const safeJsonFetch = async (response) => {
  if (!response) return null;
  try {
    return await response.json();
  } catch (err) {
    console.warn("Failed to parse JSON response:", err);
    return null;
  }
};

const safeSetLocalStorage = (key, data) => {
  try {
    const serialized = typeof data === 'string' ? data : JSON.stringify(data);
    localStorage.setItem(key, serialized);
  } catch (err) {
    console.warn(`⚠️ localStorage quota warning for "${key}":`, err.message);
    try {
      if (Array.isArray(data)) {
        // Compact fallback: keep most recent 50 entries
        const compact = data.slice(0, 50).map(item => {
          if (item && typeof item === 'object') {
            const { receiptImage, ...rest } = item;
            return rest;
          }
          return item;
        });
        localStorage.setItem(key, JSON.stringify(compact));
      }
    } catch (fallbackErr) {
      console.warn(`⚠️ Storage fallback error for "${key}":`, fallbackErr.message);
    }
  }
};

const fetchWithTimeout = async (url, options = {}, timeout = 60000) => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const token = localStorage.getItem('authToken');
    const headers = {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };

    let requestUrl = url;
    const method = (options.method || 'GET').toUpperCase();
    if (method === 'GET') {
      const separator = requestUrl.includes('?') ? '&' : '?';
      requestUrl = `${requestUrl}${separator}_t=${Date.now()}`;
    }

    const response = await fetch(requestUrl, {
      ...options,
      cache: 'no-store',
      headers,
      signal: controller.signal
    });
    clearTimeout(id);
    return response;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
};

export default function App() {
  const [activePage, setActivePage] = useState(() => {
    const saved = localStorage.getItem('activePage');
    if (!saved || saved === 'orders' || saved === 'report_builder') {
      localStorage.removeItem('cached_orders');
      if (saved === 'orders' || saved === 'report_builder') localStorage.setItem('activePage', 'central');
      return 'central';
    }
    return saved;
  });
  // Mobile drawer no longer opened from mobile top bar; desktop sidebar & mobile bottom nav remain active

  // Auth State
  const [authUser, setAuthUser] = useState(() => {
    try {
      const storedUser = localStorage.getItem('authUser');
      return storedUser ? JSON.parse(storedUser) : null;
    } catch {
      return null;
    }
  });
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('authToken') || '');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isThemeSheetOpen, setIsThemeSheetOpen] = useState(false);
  const isSyncingOfflineRef = useRef(false);

  const handleAuthSuccess = (user, token) => {
    setAuthUser(user);
    setAuthToken(token);
    setIsAuthModalOpen(false);
    triggerNotification(`Welcome back, ${user.name || user.username}! You are signed in.`, 'success', 'Signed In');
  };

  const handleLogout = () => {
    localStorage.removeItem('authToken');
    localStorage.removeItem('authUser');
    localStorage.removeItem('cached_transactions');
    localStorage.removeItem('cached_bankTransactions');
    localStorage.removeItem('cached_bankAccounts');
    localStorage.removeItem('cached_partnerTransactions');
    localStorage.removeItem('cached_wholesalePurchases');
    localStorage.removeItem('cached_masters');
    setAuthUser(null);
    setAuthToken('');
    setTransactions([]);
    setBankTransactions([]);
    setBankAccounts([]);
    setPartnerTransactions([]);
    setWholesalePurchases([]);
    setIsAuthModalOpen(true);
    triggerNotification('You have been signed out securely.', 'info', 'Signed Out');
  };

  // Theme State (Default to Warm Light if not previously set)
  const [theme, setTheme] = useState(() => {
    const storedTheme = localStorage.getItem('theme');
    if (storedTheme) return storedTheme;
    return 'light';
  });

  const [colorTheme, setColorTheme] = useState(() => {
    return localStorage.getItem('colorTheme') || DEFAULT_COLOR_THEME;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
    localStorage.setItem('colorTheme', colorTheme);
    applyColorThemeToDocument(colorTheme, theme);
  }, [theme, colorTheme]);

  const handleSelectColorTheme = (nextThemeId) => {
    if (nextThemeId === colorTheme) return;
    setColorTheme(nextThemeId);
    const cfg = getThemeConfig(nextThemeId);
    triggerNotification(`${cfg.name} (${cfg.desc}) applied.`, 'theme', 'Theme Changed');
  };

  // Smooth, lag-free theme toggle using View Transitions API
  const toggleTheme = (event) => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    const nextLabel = nextTheme === 'dark' ? 'Dark' : 'Light';
    const activePalette = getThemeConfig(colorTheme);

    // Check if transition support is available or if user prefers reduced motion
    if (
      !document.startViewTransition ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setTheme(nextTheme);
      triggerNotification(`Switched to ${nextLabel} Mode (${activePalette.name}).`, 'theme', 'Display Mode Changed');
      return;
    }

    const x = event.clientX ?? window.innerWidth / 2;
    const y = event.clientY ?? window.innerHeight / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    // Set custom coordinates for clipPath keyframes
    const root = document.documentElement;
    root.style.setProperty('--ripple-x', `${x}px`);
    root.style.setProperty('--ripple-y', `${y}px`);
    root.style.setProperty('--ripple-r', `${endRadius}px`);

    // Add temporary class to disable other CSS transitions during capturing
    root.classList.add('no-transitions');

    const transition = document.startViewTransition(() => {
      flushSync(() => {
        setTheme(nextTheme);
        if (nextTheme === 'dark') {
          root.classList.add('dark');
        } else {
          root.classList.remove('dark');
        }
      });
    });

    transition.ready.then(() => {
      // Remove temporary class so transitions are re-enabled
      root.classList.remove('no-transitions');
    });

    triggerNotification(`Switched to ${nextLabel} Mode (${activePalette.name}).`, 'theme', 'Display Mode Changed');
  };

  useEffect(() => {
    localStorage.setItem('activePage', activePage);
  }, [activePage]);

  // 1. Ledger State
  const [transactions, setTransactions] = useState(() => {
    if (!localStorage.getItem('authUser')) return [];
    try {
      const cached = localStorage.getItem('cached_transactions');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [errorLedger, setErrorLedger] = useState(null);

  // 2. Bank State
  const [bankTransactions, setBankTransactions] = useState(() => {
    if (!localStorage.getItem('authUser')) return [];
    try {
      const cached = localStorage.getItem('cached_bankTransactions');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [loadingBank, setLoadingBank] = useState(false);
  const [errorBank, setErrorBank] = useState(null);

  // 3. Partner State
  const [partnerTransactions, setPartnerTransactions] = useState(() => {
    if (!localStorage.getItem('authUser')) return [];
    try {
      const cached = localStorage.getItem('cached_partnerTransactions');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [loadingPartner, setLoadingPartner] = useState(false);
  const [errorPartner, setErrorPartner] = useState(null);

  // 4. Wholesale Purchases State
  const [wholesalePurchases, setWholesalePurchases] = useState(() => {
    if (!localStorage.getItem('authUser')) return [];
    try {
      const cached = localStorage.getItem('cached_wholesalePurchases');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [loadingWholesale, setLoadingWholesale] = useState(false);
  const [errorWholesale, setErrorWholesale] = useState(null);

  // General Search / Filter for main ledger
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('All');
  const [filterCategory, setFilterCategory] = useState('All');
  const [ledgerDateRange, setLedgerDateRange] = useState('all');
  const [ledgerStartDate, setLedgerStartDate] = useState('');
  const [ledgerEndDate, setLedgerEndDate] = useState('');

  // Form modals state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);

  const [isBankFormOpen, setIsBankFormOpen] = useState(false);
  const [editingBankTransaction, setEditingBankTransaction] = useState(null);

  const [isPartnerFormOpen, setIsPartnerFormOpen] = useState(false);
  const [editingPartnerTransaction, setEditingPartnerTransaction] = useState(null);

  const [isWholesaleFormOpen, setIsWholesaleFormOpen] = useState(false);
  const [editingWholesalePurchase, setEditingWholesalePurchase] = useState(null);
  const [payingWholesalePurchase, setPayingWholesalePurchase] = useState(null);

  // Delete modal state
  const [deletingTransaction, setDeletingTransaction] = useState(null);
  const [deletingType, setDeletingType] = useState('ledger'); // 'ledger' | 'bank' | 'partner' | 'wholesale'

  // 2b. Saved Bank Accounts Master & Dynamic Masters State
  const [bankAccounts, setBankAccounts] = useState(() => {
    if (!localStorage.getItem('authUser')) return [];
    try {
      const cached = localStorage.getItem('cached_bankAccounts');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [isBankAccountModalOpen, setIsBankAccountModalOpen] = useState(false);
  const [editingBankAccount, setEditingBankAccount] = useState(null);
  const [isBankTransferOpen, setIsBankTransferOpen] = useState(false);

  const [masters, setMasters] = useState(() => {
    const defaults = {
      suppliers: ['Dev', 'Sneh'],
      partners: ['Milan Javiya', 'Krushang Prajapati', 'Umang Prajapati', 'Moksh Shah'],
      categories: ['Sales', 'Purchase', 'Logistics', 'Marketing', 'Office Expense', 'ATM Cash Withdrawal', 'Others']
    };
    try {
      const cached = localStorage.getItem('cached_masters');
      return cached ? { ...defaults, ...JSON.parse(cached) } : defaults;
    } catch {
      return defaults;
    }
  });

  // Notifications
  const [notification, setNotification] = useState(null);
  const [ledgerSubTab, setLedgerSubTab] = useState('all'); // 'all' | 'cash'

  const fetchBankAccounts = async () => {
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/bank-accounts`);
      if (response.ok) {
        const data = await safeJsonFetch(response);
        if (Array.isArray(data)) {
          setBankAccounts(data);
          safeSetLocalStorage('cached_bankAccounts', data);
        }
      }
    } catch (err) {
      console.warn('fetchBankAccounts error:', err.message);
    }
  };

  const fetchMasters = async () => {
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/masters`);
      if (response.ok) {
        const data = await safeJsonFetch(response);
        if (data && (data.suppliers || data.partners || data.categories)) {
          const next = {
            suppliers: data.suppliers || ['Dev', 'Sneh'],
            partners: data.partners || ['Milan Javiya', 'Krushang Prajapati', 'Umang Prajapati', 'Moksh Shah'],
            categories: data.categories || ['Sales', 'Purchase', 'Logistics', 'Marketing', 'Office Expense', 'ATM Cash Withdrawal', 'Others']
          };
          setMasters(next);
          safeSetLocalStorage('cached_masters', next);
        }
      }
    } catch (err) {
      console.warn('fetchMasters error:', err.message);
    }
  };

  const handleSaveBankAccount = async (payload) => {
    const isEdit = Boolean(editingBankAccount?._id);
    const url = isEdit
      ? `${API_BASE_URL}/bank-accounts/${editingBankAccount._id}`
      : `${API_BASE_URL}/bank-accounts`;
    const response = await fetchWithTimeout(url, {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify(payload)
    });
    const data = await safeJsonFetch(response);
    if (!response.ok) {
      throw new Error(data?.message || 'Failed to save bank account');
    }
    await fetchBankAccounts();
    triggerNotification(isEdit ? 'Bank account updated.' : 'New bank account saved.', 'success', 'Bank Account Saved');
  };

  const handleDeleteBankAccount = async (acc) => {
    if (!window.confirm(`Remove saved bank account "${acc.bankName} (${acc.accountNumber})"? Existing bank transactions will remain in history.`)) return;
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/bank-accounts/${acc._id}`, { method: 'DELETE' });
      const data = await safeJsonFetch(response);
      if (!response.ok) throw new Error(data?.message || 'Failed to delete bank account');
      await fetchBankAccounts();
      triggerNotification('Saved bank account removed.', 'info');
    } catch (err) {
      triggerNotification(err.message || 'Could not remove bank account', 'error');
    }
  };

  const handleBankTransfer = async (payload) => {
    const response = await fetchWithTimeout(`${API_BASE_URL}/bank-accounts/transfer`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const data = await safeJsonFetch(response);
    if (!response.ok) throw new Error(data?.message || 'Bank transfer failed');
    await Promise.all([fetchBankTransactions(), fetchBankAccounts()]);
    triggerNotification(data?.message || 'Bank-to-Bank transfer completed.', 'success', 'Transfer Complete');
  };

  const refreshAllData = async (isSilent = false) => {
    try {
      await Promise.allSettled([
        fetchTransactions(),
        fetchBankTransactions(),
        fetchBankAccounts(),
        fetchPartnerTransactions(),
        fetchWholesalePurchases(),
        fetchMasters()
      ]);
    } catch (err) {
      console.error("Auto-sync refresh error:", err);
    }
  };

  const forceHardRefresh = async () => {
    localStorage.removeItem('cached_transactions');
    localStorage.removeItem('cached_bankTransactions');
    localStorage.removeItem('cached_bankAccounts');
    localStorage.removeItem('cached_partnerTransactions');
    localStorage.removeItem('cached_wholesalePurchases');
    localStorage.removeItem('cached_masters');
    localStorage.removeItem('cached_orders');

    if ('caches' in window) {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map(name => caches.delete(name)));
      } catch (e) {}
    }

    triggerNotification('Refreshing live records from the server...', 'info', 'Syncing Data');
    await refreshAllData(false);
    triggerNotification('All financial records are now up to date.', 'success', 'Sync Complete');
  };

  // Fetch all modules on mount & run real-time auto-sync polling + focus/visibility listeners
  useEffect(() => {
    if (authUser && authToken) {
      refreshAllData();

      // Real-time cross-device auto-sync polling (every 30 seconds when tab is active)
      const syncInterval = setInterval(() => {
        if (document.visibilityState === 'visible') {
          refreshAllData(true);
        }
      }, 30000);

      // Auto-sync on window/tab focus, visibility change, and network reconnection
      const handleFocusOrVisible = () => {
        if (document.visibilityState === 'visible') {
          refreshAllData(true);
          syncOfflineOperations();
        }
      };

      const handleOnline = () => {
        refreshAllData(true);
        syncOfflineOperations();
      };

      // Multi-tab storage sync listener across all data modules
      const handleStorageChange = (e) => {
        if (e.key === 'cached_transactions' && e.newValue) {
          try { setTransactions(JSON.parse(e.newValue)); } catch (err) {}
        } else if (e.key === 'cached_bankTransactions' && e.newValue) {
          try { setBankTransactions(JSON.parse(e.newValue)); } catch (err) {}
        } else if (e.key === 'cached_partnerTransactions' && e.newValue) {
          try { setPartnerTransactions(JSON.parse(e.newValue)); } catch (err) {}
        } else if (e.key === 'cached_wholesalePurchases' && e.newValue) {
          try { setWholesalePurchases(JSON.parse(e.newValue)); } catch (err) {}
        }
      };

      window.addEventListener('storage', handleStorageChange);
      window.addEventListener('visibilitychange', handleFocusOrVisible);
      window.addEventListener('focus', handleFocusOrVisible);
      window.addEventListener('pageshow', handleFocusOrVisible);
      window.addEventListener('online', handleOnline);

      return () => {
        clearInterval(syncInterval);
        window.removeEventListener('storage', handleStorageChange);
        window.removeEventListener('visibilitychange', handleFocusOrVisible);
        window.removeEventListener('focus', handleFocusOrVisible);
        window.removeEventListener('pageshow', handleFocusOrVisible);
        window.removeEventListener('online', handleOnline);
      };
    } else {
      setTransactions([]);
      setBankTransactions([]);
      setPartnerTransactions([]);
      setWholesalePurchases([]);
      setIsAuthModalOpen(true);
    }
  }, [authUser, authToken]);

  const triggerNotification = (message, type = 'success', title = '') => {
    setNotification({
      id: Date.now() + Math.random(),
      message,
      type,
      title
    });
  };

  const queueSyncOperation = (action, type, data) => {
    try {
      const queue = JSON.parse(localStorage.getItem('unsynced_ops') || '[]');
      queue.push({ action, type, data });
      safeSetLocalStorage('unsynced_ops', queue);
    } catch (e) {
      console.warn("Failed to queue sync operation:", e);
    }
  };

  const syncOfflineOperations = async () => {
    if (isSyncingOfflineRef.current) return;
    const queue = JSON.parse(localStorage.getItem('unsynced_ops') || '[]');
    if (queue.length === 0) return;

    isSyncingOfflineRef.current = true;
    try {
      console.log(`🔄 Syncing ${queue.length} offline operations to MongoDB server...`);
      let failedOps = [];
      const workingQueue = [...queue];

    for (let i = 0; i < workingQueue.length; i++) {
      const op = workingQueue[i];
      try {
        if (op.action === 'ADD') {
          // Remove local temporary ID
          const { _id, ...cleanData } = op.data;
          let url = '';
          if (op.type === 'ledger') {
            url = `${API_BASE_URL}/transactions`;
            if (!cleanData.category || typeof cleanData.category !== 'string') {
              cleanData.category = 'Others';
            }
          }
          else if (op.type === 'bank') url = `${API_BASE_URL}/bank-transactions`;
          else if (op.type === 'partner') url = `${API_BASE_URL}/partner-flows`;
          else if (op.type === 'wholesale') url = `${API_BASE_URL}/wholesale-purchases`;

          let response = await fetchWithTimeout(url, {
            method: 'POST',
            body: JSON.stringify(cleanData)
          });

          if (response.status === 401) {
            console.warn("Session expired during offline sync.");
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to sync changes.', 'error', 'Session Expired');
            return;
          }

          if (op.type === 'wholesale' && response.status === 404) {
            const displaySeller = (cleanData.sellerName === 'Other' && cleanData.customSellerName)
              ? cleanData.customSellerName.trim()
              : (cleanData.customSellerName || cleanData.sellerName);
            const fallbackTxData = {
              date: cleanData.date,
              description: `[Wholesale: ${displaySeller}] ${cleanData.description} (${cleanData.quantity} pcs @ ₹${cleanData.unitPrice})`,
              category: 'Purchase',
              type: 'Debit',
              amount: Number(cleanData.paidAmount) || 0,
              isHandCash: (cleanData.paymentMode || '').toLowerCase().includes('cash'),
              isWholesalePurchase: true,
              sellerName: displaySeller,
              quantity: Number(cleanData.quantity) || 1,
              unitPrice: Number(cleanData.unitPrice) || 0,
              totalAmount: Number(cleanData.totalAmount) || 0,
              paidAmount: Number(cleanData.paidAmount) || 0,
              pendingAmount: Number(cleanData.pendingAmount) || 0,
              paymentStatus: cleanData.paymentStatus,
              billNumber: cleanData.billNumber || '',
              notes: cleanData.notes || ''
            };
            response = await fetchWithTimeout(`${API_BASE_URL}/transactions`, {
              method: 'POST',
              body: JSON.stringify(fallbackTxData)
            });
          }

          if (!response.ok) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `HTTP ${response.status}`);
          }

          const savedItem = await safeJsonFetch(response);
          if (savedItem && savedItem._id) {
            const oldLocalId = op.data._id;
            const newServerId = savedItem._id;

            if (op.type === 'ledger') {
              setTransactions(prev => {
                const exists = prev.some(t => t._id === oldLocalId || t._id === newServerId);
                const newL = exists 
                  ? prev.map(t => (t._id === oldLocalId || t._id === newServerId) ? savedItem : t)
                  : [savedItem, ...prev];
                safeSetLocalStorage('cached_transactions', newL);
                return newL;
              });
            } else if (op.type === 'bank') {
              setBankTransactions(prev => {
                const exists = prev.some(t => t._id === oldLocalId || t._id === newServerId);
                const newL = exists
                  ? prev.map(t => (t._id === oldLocalId || t._id === newServerId) ? savedItem : t)
                  : [savedItem, ...prev];
                safeSetLocalStorage('cached_bankTransactions', newL);
                return newL;
              });
            } else if (op.type === 'partner') {
              setPartnerTransactions(prev => {
                const exists = prev.some(t => t._id === oldLocalId || t._id === newServerId);
                const newL = exists
                  ? prev.map(t => (t._id === oldLocalId || t._id === newServerId) ? savedItem : t)
                  : [savedItem, ...prev];
                safeSetLocalStorage('cached_partnerTransactions', newL);
                return newL;
              });
            } else if (op.type === 'wholesale') {
              setWholesalePurchases(prev => {
                const exists = prev.some(t => t._id === oldLocalId || t._id === newServerId);
                const newL = exists
                  ? prev.map(t => (t._id === oldLocalId || t._id === newServerId) ? savedItem : t)
                  : [savedItem, ...prev];
                safeSetLocalStorage('cached_wholesalePurchases', newL);
                return newL;
              });
            }

            // Map old local ID to permanent server ID for subsequent queued operations
            for (let j = i + 1; j < workingQueue.length; j++) {
              if (workingQueue[j].data && workingQueue[j].data._id === oldLocalId) {
                workingQueue[j].data._id = newServerId;
              }
            }
          }
        } else if (op.action === 'EDIT') {
          if (op.data && op.data._id && op.data._id.startsWith('local_')) {
            // Associated local ADD hasn't completed yet; keep EDIT queued for next retry
            failedOps.push(op);
            continue;
          }

          let url = '';
          if (op.type === 'ledger') url = `${API_BASE_URL}/transactions/${op.data._id}`;
          else if (op.type === 'bank') url = `${API_BASE_URL}/bank-transactions/${op.data._id}`;
          else if (op.type === 'partner') url = `${API_BASE_URL}/partner-flows/${op.data._id}`;
          else if (op.type === 'wholesale') url = `${API_BASE_URL}/wholesale-purchases/${op.data._id}`;

          const response = await fetchWithTimeout(url, {
            method: 'PUT',
            body: JSON.stringify(op.data)
          });

          if (response.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }

          if (!response.ok) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `HTTP ${response.status}`);
          }
        } else if (op.action === 'DELETE') {
          if (op.data && op.data._id && op.data._id.startsWith('local_')) {
            // Local item was added and deleted entirely offline; prune any queued ADD for this local item
            failedOps = failedOps.filter(f => !(f.action === 'ADD' && f.data && f.data._id === op.data._id));
            continue;
          }

          let url = '';
          if (op.type === 'ledger') url = `${API_BASE_URL}/transactions/${op.data._id}`;
          else if (op.type === 'bank') url = `${API_BASE_URL}/bank-transactions/${op.data._id}`;
          else if (op.type === 'partner') url = `${API_BASE_URL}/partner-flows/${op.data._id}`;
          else if (op.type === 'wholesale') url = `${API_BASE_URL}/wholesale-purchases/${op.data._id}`;

          const response = await fetchWithTimeout(url, { method: 'DELETE' });

          if (response.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }

          if (!response.ok) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `HTTP ${response.status}`);
          }
        }
      } catch (err) {
        console.error('Failed to sync operation:', op, err);
        failedOps.push(op);
      }
    }

      safeSetLocalStorage('unsynced_ops', failedOps);
    } finally {
      isSyncingOfflineRef.current = false;
    }
  };

  // ==========================================
  // API Operations: Standard Ledger
  // ==========================================
  const fetchTransactions = async () => {
    if (!localStorage.getItem('cached_transactions')) {
      setLoadingLedger(true);
    }
    setErrorLedger(null);
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/transactions`);
      if (response.status === 401) {
        handleLogout();
        triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
        return;
      }
      if (!response.ok) throw new Error('Failed to fetch transactions');
      const data = await safeJsonFetch(response);
      if (!data) throw new Error('Invalid server response');

      // Preserve any pending local unsynced additions in state
      const unsyncedOps = JSON.parse(localStorage.getItem('unsynced_ops') || '[]');
      const localAddOps = unsyncedOps.filter(o => o.action === 'ADD' && o.type === 'ledger' && o.data && o.data._id);
      const localIds = new Set(localAddOps.map(o => o.data._id));

      setTransactions(prev => {
        const remainingLocal = prev.filter(t => localIds.has(t._id));
        const merged = [...remainingLocal, ...data.filter(d => !remainingLocal.some(l => l._id === d._id))];
        safeSetLocalStorage('cached_transactions', merged);
        return merged;
      });
      syncOfflineOperations();
    } catch (err) {
      console.warn("fetchTransactions error:", err.message);
      const cached = localStorage.getItem('cached_transactions');
      if (cached) {
        try { setTransactions(JSON.parse(cached)); } catch (e) {}
      }
      if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
        setErrorLedger('Backend connection offline.');
      }
    } finally {
      setLoadingLedger(false);
    }
  };

  const handleLedgerSubmit = async (formData) => {
    try {
      if (editingTransaction) {
        try {
          const response = await fetchWithTimeout(`${API_BASE_URL}/transactions/${editingTransaction._id}`, {
            method: 'PUT',
            body: JSON.stringify(formData)
          });
          if (response.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }
          if (!response.ok) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `Failed to update ledger (HTTP ${response.status})`);
          }
          const updated = await safeJsonFetch(response);
          if (!updated) throw new Error('Invalid server response');
          setTransactions(prev => {
            const newL = prev.map(t => t._id === updated._id ? updated : t);
            safeSetLocalStorage('cached_transactions', newL);
            return newL;
          });
          triggerNotification('Cash ledger entry updated.', 'success', 'Entry Updated');
        } catch (err) {
          if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
            console.warn('Network submit failed, queuing offline:', err);
            const updatedLocally = { ...editingTransaction, ...formData, updatedAt: new Date().toISOString() };
            setTransactions(prev => {
              const newL = prev.map(t => t._id === editingTransaction._id ? updatedLocally : t);
              safeSetLocalStorage('cached_transactions', newL);
              return newL;
            });
            queueSyncOperation('EDIT', 'ledger', updatedLocally);
            triggerNotification('Saved offline — changes will sync automatically when connected.', 'info', 'Saved Offline');
          } else {
            throw err;
          }
        }
      } else {
        try {
          const response = await fetchWithTimeout(`${API_BASE_URL}/transactions`, {
            method: 'POST',
            body: JSON.stringify(formData)
          });
          if (response.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }
          if (!response.ok) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `Failed to save ledger (HTTP ${response.status})`);
          }
          const saved = await safeJsonFetch(response);
          if (!saved || !saved._id) throw new Error('Invalid server response');
          setTransactions(prev => {
            const newL = [saved, ...prev];
            safeSetLocalStorage('cached_transactions', newL);
            return newL;
          });
          triggerNotification('New cash ledger entry added.', 'success', 'Entry Saved');
        } catch (err) {
          if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
            console.warn('Network submit failed, queuing offline:', err);
            const localNew = { ...formData, _id: `local_${Date.now()}`, date: formData.date || new Date().toISOString(), createdAt: new Date().toISOString() };
            setTransactions(prev => {
              const newL = [localNew, ...prev];
              safeSetLocalStorage('cached_transactions', newL);
              return newL;
            });
            queueSyncOperation('ADD', 'ledger', localNew);
            triggerNotification('Saved offline — changes will sync automatically when connected.', 'info', 'Saved Offline');
          } else {
            throw err;
          }
        }
      }
      setIsFormOpen(false);
      setEditingTransaction(null);
    } catch (err) {
      console.error('Ledger error:', err);
      triggerNotification(err.message || 'Error saving ledger record', 'error');
    }
  };

  // Exporter for Standard Ledger (XSS-safe & timezone-safe)
  const handleLedgerExport = (range, startDate, endDate) => {
    const toExport = ledgerTransactionsToDisplay.filter(t =>
      matchesDateRange(t.date || t.createdAt, range, startDate, endDate)
    );

    if (toExport.length === 0) {
      triggerNotification('No cash ledger entries match the selected date range.', 'info', 'No Records Found');
      return;
    }

    const headers = ['Date', 'Description', 'Category', 'Type', 'Amount (INR)'];
    const rows = toExport.map(t => [
      toLocalDateString(t.date || t.createdAt),
      t.description,
      t.category,
      t.type,
      t.amount
    ]);

    exportTableToExcel({
      headers,
      rows,
      filename: `wellmora_ledger_${range}.xls`,
      sheetName: 'Ledger Report',
      title: 'Wellmora Enterprise - Expenses & Cash Ledger'
    });
  };

  // ==========================================
  // API Operations: Bank Ledger
  // ==========================================
  const fetchBankTransactions = async () => {
    if (!localStorage.getItem('cached_bankTransactions')) {
      setLoadingBank(true);
    }
    setErrorBank(null);
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/bank-transactions`);
      if (response.status === 401) {
        handleLogout();
        triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
        return;
      }
      if (!response.ok) throw new Error('Failed to fetch bank transactions');
      const data = await safeJsonFetch(response);
      if (!data) throw new Error('Invalid server response');

      // Preserve any pending local unsynced additions in state
      const unsyncedOps = JSON.parse(localStorage.getItem('unsynced_ops') || '[]');
      const localAddOps = unsyncedOps.filter(o => o.action === 'ADD' && o.type === 'bank' && o.data && o.data._id);
      const localIds = new Set(localAddOps.map(o => o.data._id));

      setBankTransactions(prev => {
        const remainingLocal = prev.filter(t => localIds.has(t._id));
        const merged = [...remainingLocal, ...data.filter(d => !remainingLocal.some(l => l._id === d._id))];
        safeSetLocalStorage('cached_bankTransactions', merged);
        return merged;
      });
    } catch (err) {
      console.warn("fetchBankTransactions error:", err.message);
      const cached = localStorage.getItem('cached_bankTransactions');
      if (cached) {
        try { setBankTransactions(JSON.parse(cached)); } catch (e) {}
      }
      if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
        setErrorBank('Bank API offline.');
      }
    } finally {
      setLoadingBank(false);
    }
  };

  const handleBankSubmit = async (formData) => {
    try {
      const isAtmOrSync =
        formData.type === 'ATM Withdrawal' ||
        (formData.type === 'Withdrawal' && formData.syncToCash);
      const shouldSyncCash =
        !editingBankTransaction &&
        isAtmOrSync &&
        formData.status === 'Completed' &&
        Number(formData.amount) > 0;

      let linkedCashId = null;

      // Create linked Cash-in-Hand Credit entry BEFORE saving bank entry when online so IDs stay linked
      if (shouldSyncCash) {
        const cashTransactionData = {
          date: formData.date || getTodayLocalDate(),
          description: formData.description
            ? `ATM Cash Withdrawal (${formData.description}) - ${formData.bankName}`
            : `ATM Cash Withdrawal from ${formData.bankName} (${formData.accountNumber || 'Bank'})`,
          category: 'ATM Cash Withdrawal',
          type: 'Credit',
          amount: Number(formData.amount),
          isHandCash: true
        };
        try {
          const txRes = await fetchWithTimeout(`${API_BASE_URL}/transactions`, {
            method: 'POST',
            body: JSON.stringify(cashTransactionData)
          });
          if (txRes.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }
          if (txRes.ok) {
            const savedCashTx = await safeJsonFetch(txRes);
            if (savedCashTx && savedCashTx._id) {
              linkedCashId = savedCashTx._id;
              setTransactions(prev => {
                const newL = [savedCashTx, ...prev];
                safeSetLocalStorage('cached_transactions', newL);
                return newL;
              });
            }
          }
        } catch (cashErr) {
          if (!navigator.onLine || cashErr.name === 'AbortError' || (cashErr.message && cashErr.message.includes('Failed to fetch'))) {
            const localCash = { ...cashTransactionData, _id: `local_${Date.now()}_cash`, createdAt: new Date().toISOString() };
            setTransactions(prev => {
              const newL = [localCash, ...prev];
              safeSetLocalStorage('cached_transactions', newL);
              return newL;
            });
            queueSyncOperation('ADD', 'ledger', localCash);
          }
        }
      }

      const bankPayload = {
        ...formData,
        ...(linkedCashId ? { linkedCashTransactionId: linkedCashId } : {})
      };

      if (editingBankTransaction) {
        try {
          const response = await fetchWithTimeout(`${API_BASE_URL}/bank-transactions/${editingBankTransaction._id}`, {
            method: 'PUT',
            body: JSON.stringify(bankPayload)
          });
          if (response.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }
          if (!response.ok) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `Failed to update bank entry (HTTP ${response.status})`);
          }
          const updated = await safeJsonFetch(response);
          if (!updated) throw new Error('Invalid server response');
          setBankTransactions(prev => {
            const newL = prev.map(t => t._id === updated._id ? updated : t);
            safeSetLocalStorage('cached_bankTransactions', newL);
            return newL;
          });
          if (editingBankTransaction.linkedCashTransactionId) {
            fetchTransactions();
          }
          fetchBankAccounts();
          triggerNotification('Bank entry updated.', 'success', 'Bank Updated');
        } catch (err) {
          if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
            console.warn('Network bank submit failed, queuing offline:', err);
            const updatedLocally = { ...editingBankTransaction, ...bankPayload, updatedAt: new Date().toISOString() };
            setBankTransactions(prev => {
              const newL = prev.map(t => t._id === editingBankTransaction._id ? updatedLocally : t);
              safeSetLocalStorage('cached_bankTransactions', newL);
              return newL;
            });
            queueSyncOperation('EDIT', 'bank', updatedLocally);
            triggerNotification('Saved offline — changes will sync automatically when connected.', 'info', 'Saved Offline');
          } else {
            throw err;
          }
        }
      } else {
        try {
          const response = await fetchWithTimeout(`${API_BASE_URL}/bank-transactions`, {
            method: 'POST',
            body: JSON.stringify(bankPayload)
          });
          if (response.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }
          if (!response.ok) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `Failed to save bank entry (HTTP ${response.status})`);
          }
          const saved = await safeJsonFetch(response);
          if (!saved || !saved._id) throw new Error('Invalid server response');
          setBankTransactions(prev => {
            const newL = [saved, ...prev];
            safeSetLocalStorage('cached_bankTransactions', newL);
            return newL;
          });
          fetchBankAccounts();
          if (shouldSyncCash) {
            triggerNotification(`Bank entry saved and ₹${Number(formData.amount || 0).toLocaleString('en-IN')} synced to Cash Ledger.`, 'success', 'Bank & Cash Synced');
          } else {
            triggerNotification('New bank entry recorded.', 'success', 'Bank Saved');
          }
        } catch (err) {
          if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
            console.warn('Network bank submit failed, queuing offline:', err);
            const localNew = { ...bankPayload, _id: `local_${Date.now()}`, date: bankPayload.date || new Date().toISOString(), createdAt: new Date().toISOString() };
            setBankTransactions(prev => {
              const newL = [localNew, ...prev];
              safeSetLocalStorage('cached_bankTransactions', newL);
              return newL;
            });
            queueSyncOperation('ADD', 'bank', localNew);
            triggerNotification('Saved offline — changes will sync automatically when connected.', 'info', 'Saved Offline');
          } else {
            throw err;
          }
        }
      }

      setIsBankFormOpen(false);
      setEditingBankTransaction(null);
    } catch (err) {
      console.error('Bank error:', err);
      triggerNotification(err.message || 'Error saving bank record', 'error');
    }
  };

  // ==========================================
  // API Operations: Partner Flow
  // ==========================================
  const fetchPartnerTransactions = async () => {
    if (!localStorage.getItem('cached_partnerTransactions')) {
      setLoadingPartner(true);
    }
    setErrorPartner(null);
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/partner-flows`);
      if (response.status === 401) {
        handleLogout();
        triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
        return;
      }
      if (!response.ok) throw new Error('Failed to fetch partner transactions');
      const data = await safeJsonFetch(response);
      if (!data) throw new Error('Invalid server response');

      // Preserve any pending local unsynced additions in state
      const unsyncedOps = JSON.parse(localStorage.getItem('unsynced_ops') || '[]');
      const localAddOps = unsyncedOps.filter(o => o.action === 'ADD' && o.type === 'partner' && o.data && o.data._id);
      const localIds = new Set(localAddOps.map(o => o.data._id));

      setPartnerTransactions(prev => {
        const remainingLocal = prev.filter(t => localIds.has(t._id));
        const merged = [...remainingLocal, ...data.filter(d => !remainingLocal.some(l => l._id === d._id))];
        safeSetLocalStorage('cached_partnerTransactions', merged);
        return merged;
      });
    } catch (err) {
      console.warn("fetchPartnerTransactions error:", err.message);
      const cached = localStorage.getItem('cached_partnerTransactions');
      if (cached) {
        try { setPartnerTransactions(JSON.parse(cached)); } catch (e) {}
      }
      if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
        setErrorPartner('Partner API offline.');
      }
    } finally {
      setLoadingPartner(false);
    }
  };

  const handlePartnerSubmit = async (formData) => {
    try {
      if (editingPartnerTransaction) {
        try {
          const response = await fetchWithTimeout(`${API_BASE_URL}/partner-flows/${editingPartnerTransaction._id}`, {
            method: 'PUT',
            body: JSON.stringify(formData)
          });
          if (response.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }
          if (!response.ok) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `Failed to update partner entry (HTTP ${response.status})`);
          }
          const updated = await safeJsonFetch(response);
          if (!updated) throw new Error('Invalid server response');
          setPartnerTransactions(prev => {
            const newL = prev.map(t => t._id === updated._id ? updated : t);
            safeSetLocalStorage('cached_partnerTransactions', newL);
            return newL;
          });
          triggerNotification('Partner transaction updated.', 'success', 'Partner Updated');
        } catch (err) {
          if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
            console.warn('Network partner submit failed, queuing offline:', err);
            const updatedLocally = { ...editingPartnerTransaction, ...formData, updatedAt: new Date().toISOString() };
            setPartnerTransactions(prev => {
              const newL = prev.map(t => t._id === editingPartnerTransaction._id ? updatedLocally : t);
              safeSetLocalStorage('cached_partnerTransactions', newL);
              return newL;
            });
            queueSyncOperation('EDIT', 'partner', updatedLocally);
            triggerNotification('Saved offline — changes will sync automatically when connected.', 'info', 'Saved Offline');
          } else {
            throw err;
          }
        }
      } else {
        try {
          const response = await fetchWithTimeout(`${API_BASE_URL}/partner-flows`, {
            method: 'POST',
            body: JSON.stringify(formData)
          });
          if (response.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }
          if (!response.ok) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `Failed to save partner entry (HTTP ${response.status})`);
          }
          const saved = await safeJsonFetch(response);
          if (!saved || !saved._id) throw new Error('Invalid server response');
          setPartnerTransactions(prev => {
            const newL = [saved, ...prev];
            safeSetLocalStorage('cached_partnerTransactions', newL);
            return newL;
          });
          triggerNotification('New partner transaction recorded.', 'success', 'Partner Saved');
        } catch (err) {
          if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
            console.warn('Network partner submit failed, queuing offline:', err);
            const localNew = { ...formData, _id: `local_${Date.now()}`, date: formData.date || new Date().toISOString(), createdAt: new Date().toISOString() };
            setPartnerTransactions(prev => {
              const newL = [localNew, ...prev];
              safeSetLocalStorage('cached_partnerTransactions', newL);
              return newL;
            });
            queueSyncOperation('ADD', 'partner', localNew);
            triggerNotification('Saved offline — changes will sync automatically when connected.', 'info', 'Saved Offline');
          } else {
            throw err;
          }
        }
      }
      setIsPartnerFormOpen(false);
      setEditingPartnerTransaction(null);
    } catch (err) {
      console.error('Partner error:', err);
      triggerNotification(err.message || 'Error saving partner record', 'error');
    }
  };

  // ==========================================
  // API Operations: Wholesale Purchases
  // ==========================================
  const fetchWholesalePurchases = async () => {
    if (!localStorage.getItem('cached_wholesalePurchases')) {
      setLoadingWholesale(true);
    }
    setErrorWholesale(null);
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/wholesale-purchases`);
      if (response.status === 401) {
        handleLogout();
        triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
        return;
      }
      if (response.status === 404) {
        // Graceful extraction from transactions if route is not yet on server
        let txList = [];
        const cachedTx = localStorage.getItem('cached_transactions');
        if (cachedTx) {
          try { txList = JSON.parse(cachedTx); } catch (e) {}
        }
        if (!txList.length) {
          try {
            const txRes = await fetchWithTimeout(`${API_BASE_URL}/transactions`);
            if (txRes.ok) {
              const fetched = await safeJsonFetch(txRes);
              if (Array.isArray(fetched)) txList = fetched;
            }
          } catch (e) {}
        }
        if (txList.length) {
          const derived = txList
            .filter(t => t.isWholesalePurchase || (t.category === 'Purchase' && t.sellerName))
            .map(t => ({
              _id: t.wholesalePurchaseId || t._id,
              linkedTransactionId: t._id,
              sellerName: t.sellerName || 'Dev',
              description: (t.description || '').replace(/^\[Wholesale:\s*[^\]]+\]\s*/, ''),
              quantity: t.quantity || 1,
              unitPrice: t.unitPrice || t.amount || 0,
              totalAmount: t.totalAmount || t.amount || 0,
              paidAmount: t.paidAmount !== undefined ? t.paidAmount : (t.paymentStatus === 'Done' ? t.amount : 0),
              pendingAmount: t.pendingAmount || 0,
              paymentStatus: t.paymentStatus || 'Done',
              date: t.date,
              paymentMode: t.isHandCash ? 'Cash' : 'Bank Transfer',
              billNumber: t.billNumber || '',
              notes: t.notes || ''
            }));
          setWholesalePurchases(derived);
          safeSetLocalStorage('cached_wholesalePurchases', derived);
        }
        return;
      }

      if (!response.ok) throw new Error('Failed to fetch wholesale purchases');
      const data = await safeJsonFetch(response);
      if (!data) throw new Error('Invalid server response');

      const unsyncedOps = JSON.parse(localStorage.getItem('unsynced_ops') || '[]');
      const localAddOps = unsyncedOps.filter(o => o.action === 'ADD' && o.type === 'wholesale' && o.data && o.data._id);
      const localIds = new Set(localAddOps.map(o => o.data._id));

      setWholesalePurchases(prev => {
        const remainingLocal = prev.filter(p => localIds.has(p._id));
        const merged = [...remainingLocal, ...data.filter(d => !remainingLocal.some(l => l._id === d._id))];
        safeSetLocalStorage('cached_wholesalePurchases', merged);
        return merged;
      });
      syncOfflineOperations();
    } catch (err) {
      console.warn('fetchWholesalePurchases error:', err.message);
      const cached = localStorage.getItem('cached_wholesalePurchases');
      if (cached) {
        try { setWholesalePurchases(JSON.parse(cached)); } catch (e) {}
      }
      if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
        setErrorWholesale('Backend connection offline.');
      }
    } finally {
      setLoadingWholesale(false);
    }
  };

  const handleWholesaleSubmit = async (formData) => {
    try {
      const cleanDesc = cleanWholesaleDescription(formData.description);
      const isOther = formData.sellerName === 'Other';
      const displaySeller = (isOther && formData.customSellerName)
        ? formData.customSellerName.trim()
        : (formData.customSellerName ? formData.customSellerName.trim() : formData.sellerName);

      const formattedWholesaleData = {
        ...formData,
        sellerName: isOther ? 'Other' : formData.sellerName,
        customSellerName: isOther ? (formData.customSellerName || '').trim() : '',
        description: cleanDesc
      };

      if (editingWholesalePurchase) {
        try {
          let updated = null;
          const targetTxId = editingWholesalePurchase.linkedTransactionId || editingWholesalePurchase._id;
          const response = await fetchWithTimeout(`${API_BASE_URL}/wholesale-purchases/${editingWholesalePurchase._id}`, {
            method: 'PUT',
            body: JSON.stringify(formattedWholesaleData)
          });
          if (response.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }
          if (response.status === 404) {
            // Server hasn't updated its wholesale route yet; fallback to updating via /transactions
            const fallbackTxData = {
              date: formattedWholesaleData.date,
              description: formatWholesaleLedgerDescription(displaySeller, cleanDesc, formattedWholesaleData.quantity, formattedWholesaleData.unitPrice),
              category: 'Purchase',
              type: 'Debit',
              amount: Number(formattedWholesaleData.paidAmount) || 0,
              isHandCash: (formattedWholesaleData.paymentMode || '').toLowerCase().includes('cash'),
              isWholesalePurchase: true,
              sellerName: displaySeller,
              quantity: Number(formattedWholesaleData.quantity) || 1,
              unitPrice: Number(formattedWholesaleData.unitPrice) || 0,
              totalAmount: Number(formattedWholesaleData.totalAmount) || 0,
              paidAmount: Number(formattedWholesaleData.paidAmount) || 0,
              pendingAmount: Number(formattedWholesaleData.pendingAmount) || 0,
              paymentStatus: formattedWholesaleData.paymentStatus,
              billNumber: formattedWholesaleData.billNumber || '',
              notes: formattedWholesaleData.notes || ''
            };
            const txRes = await fetchWithTimeout(`${API_BASE_URL}/transactions/${targetTxId}`, {
              method: 'PUT',
              body: JSON.stringify(fallbackTxData)
            });
            if (txRes.status === 401) {
              handleLogout();
              triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
              return;
            }
            if (!txRes.ok) {
              const txErr = await safeJsonFetch(txRes);
              throw new Error(txErr?.message || `Failed to update purchase (HTTP ${txRes.status})`);
            }
            updated = { ...editingWholesalePurchase, ...formattedWholesaleData, updatedAt: new Date().toISOString() };
          } else if (!response.ok) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `Failed to update wholesale purchase (HTTP ${response.status})`);
          } else {
            updated = await safeJsonFetch(response);
          }
          if (!updated) throw new Error('Invalid server response');

          setWholesalePurchases(prev => {
            const newL = prev.map(p => p._id === updated._id ? updated : p);
            safeSetLocalStorage('cached_wholesalePurchases', newL);
            return newL;
          });

          // Sync into transactions state for Expenses & Main Dashboard
          setTransactions(prev => {
            const updatedDisplaySeller = (updated.sellerName === 'Other' && updated.customSellerName)
              ? updated.customSellerName.trim()
              : (updated.customSellerName ? updated.customSellerName.trim() : updated.sellerName);
            const txDesc = formatWholesaleLedgerDescription(updatedDisplaySeller, cleanWholesaleDescription(updated.description), updated.quantity, updated.unitPrice);
            const exists = prev.find(t => t.wholesalePurchaseId === updated._id || (updated.linkedTransactionId && t._id === updated.linkedTransactionId));
            if (exists) {
              const newT = prev.map(t => (t._id === exists._id) ? {
                ...t,
                date: updated.date,
                description: txDesc,
                amount: Number(updated.paidAmount) || 0,
                totalAmount: Number(updated.totalAmount) || 0,
                paidAmount: Number(updated.paidAmount) || 0,
                pendingAmount: Number(updated.pendingAmount) || 0,
                paymentStatus: updated.paymentStatus,
                sellerName: updatedDisplaySeller,
                quantity: Number(updated.quantity) || 1,
                unitPrice: Number(updated.unitPrice) || 0,
                billNumber: updated.billNumber || ''
              } : t);
              safeSetLocalStorage('cached_transactions', newT);
              return newT;
            }
            return prev;
          });

          triggerNotification('Wholesale purchase details updated.', 'success', 'Wholesale Updated');
          fetchBankTransactions();
          fetchBankAccounts();
          fetchMasters();
        } catch (err) {
          if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
            const updatedLocally = { ...editingWholesalePurchase, ...formattedWholesaleData, updatedAt: new Date().toISOString() };
            setWholesalePurchases(prev => {
              const newL = prev.map(p => p._id === editingWholesalePurchase._id ? updatedLocally : p);
              safeSetLocalStorage('cached_wholesalePurchases', newL);
              return newL;
            });
            queueSyncOperation('EDIT', 'wholesale', updatedLocally);
            triggerNotification('Saved offline — changes will sync automatically when online.', 'info', 'Saved Offline');
          } else {
            throw err;
          }
        }
      } else {
        // ADD
        try {
          let saved = null;
          const response = await fetchWithTimeout(`${API_BASE_URL}/wholesale-purchases`, {
            method: 'POST',
            body: JSON.stringify(formattedWholesaleData)
          });
          if (response.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }
          if (response.status === 404) {
            // Server hasn't updated its wholesale route yet; fallback to saving directly as a Transaction in MongoDB
            const fallbackTxData = {
              date: formattedWholesaleData.date,
              description: formatWholesaleLedgerDescription(displaySeller, cleanDesc, formattedWholesaleData.quantity, formattedWholesaleData.unitPrice),
              category: 'Purchase',
              type: 'Debit',
              amount: Number(formattedWholesaleData.paidAmount) || 0,
              isHandCash: (formattedWholesaleData.paymentMode || '').toLowerCase().includes('cash'),
              isWholesalePurchase: true,
              sellerName: displaySeller,
              quantity: Number(formattedWholesaleData.quantity) || 1,
              unitPrice: Number(formattedWholesaleData.unitPrice) || 0,
              totalAmount: Number(formattedWholesaleData.totalAmount) || 0,
              paidAmount: Number(formattedWholesaleData.paidAmount) || 0,
              pendingAmount: Number(formattedWholesaleData.pendingAmount) || 0,
              paymentStatus: formattedWholesaleData.paymentStatus,
              billNumber: formattedWholesaleData.billNumber || '',
              notes: formattedWholesaleData.notes || ''
            };
            const txRes = await fetchWithTimeout(`${API_BASE_URL}/transactions`, {
              method: 'POST',
              body: JSON.stringify(fallbackTxData)
            });
            if (txRes.status === 401) {
              handleLogout();
              triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
              return;
            }
            if (!txRes.ok) {
              const txErr = await safeJsonFetch(txRes);
              throw new Error(txErr?.message || `Failed to save wholesale purchase (HTTP ${txRes.status})`);
            }
            const savedTx = await safeJsonFetch(txRes);
            if (!savedTx) throw new Error('Invalid server response');

            saved = {
              _id: savedTx._id,
              linkedTransactionId: savedTx._id,
              ...formattedWholesaleData,
              totalAmount: Number(formattedWholesaleData.totalAmount) || 0,
              paidAmount: Number(formattedWholesaleData.paidAmount) || 0,
              pendingAmount: Number(formattedWholesaleData.pendingAmount) || 0,
              createdAt: savedTx.createdAt || new Date().toISOString(),
              updatedAt: savedTx.updatedAt || new Date().toISOString()
            };
          } else if (!response.ok) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `Failed to save wholesale purchase (HTTP ${response.status})`);
          } else {
            saved = await safeJsonFetch(response);
          }
          if (!saved) throw new Error('Invalid server response');

          setWholesalePurchases(prev => {
            const newL = [saved, ...prev];
            safeSetLocalStorage('cached_wholesalePurchases', newL);
            return newL;
          });

          // Insert into transactions state for Expenses & Main Dashboard
          const savedDisplaySeller = (saved.sellerName === 'Other' && saved.customSellerName)
            ? saved.customSellerName.trim()
            : (saved.customSellerName ? saved.customSellerName.trim() : saved.sellerName);
          const newTx = {
            _id: saved.linkedTransactionId || `local_tx_${Date.now()}`,
            date: saved.date,
            description: formatWholesaleLedgerDescription(savedDisplaySeller, cleanWholesaleDescription(saved.description), saved.quantity, saved.unitPrice),
            category: 'Purchase',
            type: 'Debit',
            amount: Number(saved.paidAmount) || 0,
            isHandCash: (saved.paymentMode || '').toLowerCase().includes('cash'),
            isWholesalePurchase: true,
            sellerName: savedDisplaySeller,
            quantity: Number(saved.quantity) || 1,
            unitPrice: Number(saved.unitPrice) || 0,
            totalAmount: Number(saved.totalAmount) || 0,
            paidAmount: Number(saved.paidAmount) || 0,
            pendingAmount: Number(saved.pendingAmount) || 0,
            paymentStatus: saved.paymentStatus,
            billNumber: saved.billNumber || '',
            wholesalePurchaseId: saved._id
          };
          setTransactions(prev => {
            const newT = [newTx, ...prev];
            safeSetLocalStorage('cached_transactions', newT);
            return newT;
          });

          triggerNotification('New wholesale purchase recorded.', 'success', 'Wholesale Saved');
          fetchBankTransactions();
          fetchBankAccounts();
          fetchMasters();
        } catch (err) {
          if (!navigator.onLine || err.name === 'AbortError' || (err.message && err.message.includes('Failed to fetch'))) {
            const tempId = `local_wp_${Date.now()}`;
            const localItem = {
              ...formData,
              _id: tempId,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            };
            setWholesalePurchases(prev => {
              const newL = [localItem, ...prev];
              safeSetLocalStorage('cached_wholesalePurchases', newL);
              return newL;
            });
            queueSyncOperation('ADD', 'wholesale', localItem);
            triggerNotification('Saved offline — changes will sync automatically when online.', 'info', 'Saved Offline');
          } else {
            throw err;
          }
        }
      }
      setIsWholesaleFormOpen(false);
      setEditingWholesalePurchase(null);
    } catch (err) {
      console.error('Wholesale submit error:', err);
      triggerNotification(err.message || 'Error saving wholesale entry', 'error');
      throw err;
    }
  };

  const handleWholesalePay = async (purchaseId, payData) => {
    try {
      let updated = null;
      const purchase = wholesalePurchases.find(p => p._id === purchaseId);
      const targetTxId = purchase?.linkedTransactionId || purchaseId;

      const response = await fetchWithTimeout(`${API_BASE_URL}/wholesale-purchases/${purchaseId}/pay`, {
        method: 'PATCH',
        body: JSON.stringify(payData)
      });
      if (response.status === 401) {
        handleLogout();
        triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
        return;
      }
      if (response.status === 404) {
        const prevPaid = Number(purchase?.paidAmount) || 0;
        const addPay = Number(payData.paymentAmount) || 0;
        const newPaid = prevPaid + addPay;
        const total = Number(purchase?.totalAmount) || 0;
        const newPending = Math.max(0, total - newPaid);
        const newStatus = newPending <= 0 ? 'Done' : 'Partial';

        const fallbackUpdate = {
          amount: newPaid,
          paidAmount: newPaid,
          pendingAmount: newPending,
          paymentStatus: newStatus,
          isHandCash: (payData.paymentMode || '').toLowerCase().includes('cash')
        };

        const txRes = await fetchWithTimeout(`${API_BASE_URL}/transactions/${targetTxId}`, {
          method: 'PUT',
          body: JSON.stringify(fallbackUpdate)
        });
        if (txRes.status === 401) {
          handleLogout();
          triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
          return;
        }
        if (!txRes.ok) {
          const txErr = await safeJsonFetch(txRes);
          throw new Error(txErr?.message || `Failed to record payment (HTTP ${txRes.status})`);
        }
        updated = { ...(purchase || {}), ...fallbackUpdate, paymentMode: payData.paymentMode || purchase?.paymentMode, updatedAt: new Date().toISOString() };
      } else if (!response.ok) {
        const errData = await safeJsonFetch(response);
        throw new Error(errData?.message || 'Failed to record payment');
      } else {
        updated = await safeJsonFetch(response);
      }
      if (!updated) throw new Error('Invalid server response');

      setWholesalePurchases(prev => {
        const newL = prev.map(p => p._id === updated._id ? updated : p);
        safeSetLocalStorage('cached_wholesalePurchases', newL);
        return newL;
      });

      const isCashMode = (updated.paymentMode || payData.paymentMode || '').toLowerCase().includes('cash');
      setTransactions(prev => {
        const hasLinked = prev.some(t => t.wholesalePurchaseId === updated._id || (updated.linkedTransactionId && t._id === updated.linkedTransactionId));
        let newT;
        if (hasLinked) {
          newT = prev.map(t => {
            if (t.wholesalePurchaseId === updated._id || (updated.linkedTransactionId && t._id === updated.linkedTransactionId)) {
              return {
                ...t,
                amount: updated.paidAmount,
                paidAmount: updated.paidAmount,
                pendingAmount: updated.pendingAmount,
                paymentStatus: updated.paymentStatus,
                isHandCash: isCashMode
              };
            }
            return t;
          });
        } else {
          const displaySeller = (updated.sellerName === 'Other' && updated.customSellerName)
            ? updated.customSellerName
            : updated.sellerName;
          newT = [{
            _id: updated.linkedTransactionId || `wp_tx_${updated._id}`,
            date: updated.date,
            description: formatWholesaleLedgerDescription(displaySeller, cleanWholesaleDescription(updated.description), updated.quantity, updated.unitPrice),
            category: 'Purchase',
            type: 'Debit',
            amount: updated.paidAmount,
            isHandCash: isCashMode,
            isWholesalePurchase: true,
            sellerName: displaySeller,
            quantity: updated.quantity,
            unitPrice: updated.unitPrice,
            totalAmount: updated.totalAmount,
            paidAmount: updated.paidAmount,
            pendingAmount: updated.pendingAmount,
            paymentStatus: updated.paymentStatus,
            billNumber: updated.billNumber || '',
            wholesalePurchaseId: updated._id
          }, ...prev];
        }
        safeSetLocalStorage('cached_transactions', newT);
        return newT;
      });

      triggerNotification(`Payment of ₹${Number(payData.paymentAmount || 0).toLocaleString('en-IN')} recorded.`, 'success', 'Payment Recorded');
      setPayingWholesalePurchase(null);
      fetchBankTransactions();
      fetchBankAccounts();
    } catch (err) {
      console.error('Record payment error:', err);
      triggerNotification(err.message || 'Error recording payment', 'error');
      throw err;
    }
  };

  const handleWholesaleSettleSeller = async (sellerName, paymentMode = 'Cash', notes = '') => {
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/wholesale-purchases/settle-seller`, {
        method: 'POST',
        body: JSON.stringify({ sellerName, paymentMode, notes })
      });
      if (response.status === 401) {
        handleLogout();
        triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
        return;
      }
      const data = await safeJsonFetch(response);
      if (!response.ok) {
        throw new Error(data?.message || `Failed to settle balance for ${sellerName}`);
      }
      await Promise.all([fetchWholesalePurchases(), fetchTransactions(), fetchBankTransactions(), fetchBankAccounts()]);
      triggerNotification(data?.message || `Pending balance settled for ${sellerName}.`, 'success', 'Balance Settled');
    } catch (err) {
      console.error('Settle seller error:', err);
      triggerNotification(err.message || 'Error settling seller balance', 'error');
      throw err;
    }
  };

  // ==========================================
  // Global Delete Handlers
  // ==========================================
  const handleDeleteTrigger = (transaction, type) => {
    setDeletingTransaction(transaction);
    setDeletingType(type);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingTransaction) return;
    const urlSegment = deletingType === 'ledger'
      ? 'transactions'
      : deletingType === 'bank'
        ? 'bank-transactions'
        : deletingType === 'wholesale'
          ? 'wholesale-purchases'
          : 'partner-flows';

    let deletedOffline = false;
    try {
      if (deletingTransaction._id && !deletingTransaction._id.startsWith('local_')) {
        try {
          let response = await fetchWithTimeout(`${API_BASE_URL}/${urlSegment}/${deletingTransaction._id}`, {
            method: 'DELETE'
          });
          if (response.status === 401) {
            handleLogout();
            triggerNotification('Your session expired. Please sign in again to continue.', 'error', 'Session Expired');
            return;
          }
          if (response.status === 404 && deletingType === 'wholesale') {
            const targetTxId = deletingTransaction.linkedTransactionId || deletingTransaction._id;
            response = await fetchWithTimeout(`${API_BASE_URL}/transactions/${targetTxId}`, {
              method: 'DELETE'
            });
          }
          if (!response.ok && response.status !== 404) {
            const errData = await safeJsonFetch(response);
            throw new Error(errData?.message || `Failed to remove entry (HTTP ${response.status})`);
          }
        } catch (netErr) {
          if (!navigator.onLine || netErr.name === 'AbortError' || (netErr.message && netErr.message.includes('Failed to fetch'))) {
            queueSyncOperation('DELETE', deletingType, deletingTransaction);
            deletedOffline = true;
          } else {
            throw netErr;
          }
        }
      } else {
        // Local temporary item: remove from offline queue if queued
        try {
          const queue = JSON.parse(localStorage.getItem('unsynced_ops') || '[]');
          const filtered = queue.filter(op => !(op.data && op.data._id === deletingTransaction._id));
          safeSetLocalStorage('unsynced_ops', filtered);
        } catch (e) {}
      }

      if (deletingType === 'ledger') {
        setTransactions(prev => {
          const newL = prev.filter(t => t._id !== deletingTransaction._id);
          safeSetLocalStorage('cached_transactions', newL);
          return newL;
        });
      } else if (deletingType === 'bank') {
        setBankTransactions(prev => {
          const newL = prev.filter(t => t._id !== deletingTransaction._id && !(deletingTransaction.transferGroupId && t.transferGroupId === deletingTransaction.transferGroupId));
          safeSetLocalStorage('cached_bankTransactions', newL);
          return newL;
        });
        fetchBankAccounts();
        if (deletingTransaction.linkedCashTransactionId) {
          setTransactions(prev => {
            const newL = prev.filter(t => t._id !== deletingTransaction.linkedCashTransactionId);
            safeSetLocalStorage('cached_transactions', newL);
            return newL;
          });
        }
      } else if (deletingType === 'wholesale') {
        setWholesalePurchases(prev => {
          const newL = prev.filter(p => p._id !== deletingTransaction._id);
          safeSetLocalStorage('cached_wholesalePurchases', newL);
          return newL;
        });
        setTransactions(prev => {
          const newL = prev.filter(t => t.wholesalePurchaseId !== deletingTransaction._id && t._id !== deletingTransaction.linkedTransactionId);
          safeSetLocalStorage('cached_transactions', newL);
          return newL;
        });
        fetchBankTransactions();
        fetchBankAccounts();
      } else {
        setPartnerTransactions(prev => {
          const newL = prev.filter(t => t._id !== deletingTransaction._id);
          safeSetLocalStorage('cached_partnerTransactions', newL);
          return newL;
        });
      }
      triggerNotification(
        deletedOffline
          ? 'Removed offline — deletion will sync once reconnected.'
          : 'Record permanently deleted.',
        deletedOffline ? 'info' : 'success',
        deletedOffline ? 'Deleted Offline' : 'Record Deleted'
      );
      setDeletingTransaction(null);
    } catch (err) {
      console.error('Delete error:', err);
      triggerNotification(err.message || 'Error deleting record', 'error');
      setDeletingTransaction(null);
    }
  };

  // Merge wholesale purchases into transactions for display in Expenses page if not already linked
  const combinedExpensesTransactions = React.useMemo(() => {
    const existingTxIds = new Set(transactions.map(t => String(t.wholesalePurchaseId || t._id)));
    const unlinkedWholesale = (wholesalePurchases || [])
      .filter(p => !existingTxIds.has(String(p._id)) && !existingTxIds.has(String(p.linkedTransactionId)))
      .map(p => {
        const cleanDesc = cleanWholesaleDescription(p.description);
        return {
          _id: p.linkedTransactionId || `wp_display_${p._id}`,
          date: p.date,
          description: formatWholesaleLedgerDescription(p.sellerName, cleanDesc, p.quantity, p.unitPrice),
          category: 'Purchase',
          type: 'Debit',
          amount: Number(p.paidAmount || 0),
          isHandCash: (p.paymentMode || '').toLowerCase().includes('cash'),
          isWholesalePurchase: true,
          sellerName: p.sellerName,
          quantity: p.quantity,
          unitPrice: p.unitPrice,
          totalAmount: p.totalAmount,
          paidAmount: p.paidAmount,
          pendingAmount: p.pendingAmount,
          paymentStatus: p.paymentStatus,
          billNumber: p.billNumber || '',
          wholesalePurchaseId: p._id
        };
      });

    return [...transactions, ...unlinkedWholesale];
  }, [transactions, wholesalePurchases]);

  // Filter main ledger locally by sub-tab (all vs hand cash)
  const ledgerTransactionsToDisplay = ledgerSubTab === 'cash'
    ? combinedExpensesTransactions.filter(t => t.isHandCash)
    : combinedExpensesTransactions;

  const handleEditLedgerItem = (t) => {
    if (t.isWholesalePurchase || t.wholesalePurchaseId || (t.category === 'Purchase' && t.sellerName)) {
      const match = wholesalePurchases.find(p => p._id === t.wholesalePurchaseId || p._id === t._id || (t.wholesalePurchaseId && String(p._id) === String(t.wholesalePurchaseId)));
      const cleanDesc = cleanWholesaleDescription(t.description);
      const wholesaleObj = match || {
        _id: t.wholesalePurchaseId || t._id,
        linkedTransactionId: t._id,
        sellerName: t.sellerName || 'Dev',
        description: cleanDesc,
        quantity: t.quantity || 1,
        unitPrice: t.unitPrice || t.amount,
        totalAmount: t.totalAmount || t.amount,
        date: t.date,
        paymentStatus: t.paymentStatus || (t.pendingAmount > 0 ? 'Pending' : 'Done'),
        paidAmount: t.paidAmount !== undefined ? t.paidAmount : (t.pendingAmount > 0 ? 0 : t.amount),
        pendingAmount: t.pendingAmount || 0,
        paymentMode: t.isHandCash ? 'Cash' : 'Bank',
        billNumber: t.billNumber || '',
        notes: t.notes || ''
      };
      setEditingWholesalePurchase(wholesaleObj);
      setIsWholesaleFormOpen(true);
      return;
    }
    setEditingTransaction(t);
    setIsFormOpen(true);
  };

  const handleDeleteLedgerItem = (t) => {
    if (t.isWholesalePurchase || t.wholesalePurchaseId || (t.category === 'Purchase' && t.sellerName)) {
      const match = wholesalePurchases.find(p => p._id === t.wholesalePurchaseId || p._id === t._id || (t.wholesalePurchaseId && String(p._id) === String(t.wholesalePurchaseId)));
      if (match) {
        handleDeleteTrigger(match, 'wholesale');
        return;
      }
      handleDeleteTrigger({ ...t, _id: t.wholesalePurchaseId || t._id, linkedTransactionId: t._id }, 'wholesale');
      return;
    }
    handleDeleteTrigger(t, 'ledger');
  };

  const filteredLedger = React.useMemo(() => {
    const sorted = [...ledgerTransactionsToDisplay].sort((a, b) => {
      const tA = new Date(a.date || a.createdAt || 0).getTime();
      const tB = new Date(b.date || b.createdAt || 0).getTime();
      return tB - tA;
    });

    return sorted.filter(t => {
      const matchesSearch = (t.description || '').toLowerCase().includes(search.toLowerCase()) ||
        (t.category || '').toLowerCase().includes(search.toLowerCase()) ||
        (t.sellerName || '').toLowerCase().includes(search.toLowerCase());
      const matchesType = filterType === 'All' || t.type === filterType;
      const matchesCategory = filterCategory === 'All' || t.category === filterCategory;

      if (!matchesSearch || !matchesType || !matchesCategory) return false;

      return matchesDateRange(t.date || t.createdAt, ledgerDateRange, ledgerStartDate, ledgerEndDate);
    });
  }, [ledgerTransactionsToDisplay, search, filterType, filterCategory, ledgerDateRange, ledgerStartDate, ledgerEndDate]);

  const isOnline = !errorLedger;

  return (
    <div className="flex flex-col md:flex-row h-[100dvh] overflow-hidden wm-app-bg transition-colors duration-300">

      {/* 1. Mobile Top Navigation Bar */}
      <div
        className="md:hidden flex items-center justify-between gap-2 px-3 pb-3 border-b z-20 shrink-0 safe-top"
        style={{ backgroundColor: 'var(--wm-surface)', borderColor: 'var(--wm-border)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Logo size={24} />
          <span className="font-black text-xs uppercase tracking-wider truncate" style={{ color: 'var(--wm-text)' }}>Wellmora</span>
          <span
            className="inline-block shrink-0 px-1.5 py-0.5 text-[8px] font-bold rounded tracking-wide uppercase"
            style={{ backgroundColor: 'var(--wm-soft)', color: 'var(--wm-accent)' }}
          >
            Enterprise
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={forceHardRefresh}
            className="p-2 rounded-xl cursor-pointer transition-colors active:scale-95"
            style={{ color: 'var(--wm-text)', backgroundColor: 'var(--wm-soft)' }}
            title="Clear Cache & Force Refresh Live Data"
            aria-label="Sync Data"
          >
            <RefreshCw size={16} className={loadingLedger || loadingBank || loadingPartner || loadingWholesale ? 'animate-spin text-emerald-500' : ''} />
          </button>

          <button
            type="button"
            onClick={() => setActivePage('settings')}
            className="p-2 rounded-xl cursor-pointer transition-colors active:scale-95"
            style={{
              color: activePage === 'settings' ? 'var(--wm-accent)' : 'var(--wm-text)',
              backgroundColor: 'var(--wm-soft)'
            }}
            title="Backups & Business Masters"
            aria-label="Backups and Masters"
          >
            <Database size={16} />
          </button>

          <button
            type="button"
            onClick={() => setIsThemeSheetOpen(true)}
            className="px-2.5 py-1.5 rounded-xl cursor-pointer transition-all active:scale-95 flex items-center gap-1.5 border text-[11px] font-bold shadow-sm"
            style={{ backgroundColor: 'var(--wm-soft)', borderColor: 'var(--wm-accent)', color: 'var(--wm-text)' }}
            title="Select Warm Theme & Mode"
            aria-label="Open Theme Selector"
          >
            <span className="w-3 h-3 rounded-full shrink-0 ring-1 ring-black/10" style={{ backgroundImage: 'var(--wm-grad)' }} />
            <Palette size={13} style={{ color: 'var(--wm-accent)' }} />
            <span>Theme</span>
          </button>

          {authUser ? (
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl cursor-pointer transition-colors active:scale-95 text-rose-500 border"
              style={{ backgroundColor: 'var(--wm-soft)', borderColor: 'var(--wm-border)' }}
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="px-2.5 py-1.5 wm-gradient-btn text-xs font-bold rounded-xl cursor-pointer shadow-sm transition-all"
            >
              Sign In
            </button>
          )}
        </div>
      </div>

      {/* 2. Responsive Sidebar Panel */}
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        isOpen={false}
        onClose={() => {}}
        theme={theme}
        toggleTheme={toggleTheme}
        colorTheme={colorTheme}
        onSelectColorTheme={handleSelectColorTheme}
        authUser={authUser}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenChangePassword={() => setIsChangePasswordOpen(true)}
        onLogout={handleLogout}
      />

      {/* 3. Main Content Scrollable Pane */}
      <main className="flex-1 h-full overflow-y-auto overflow-x-hidden p-3.5 sm:p-6 lg:p-8 pb-mobile-nav">

        {!authUser ? (
          <div className="h-full min-h-[450px] flex flex-col items-center justify-center text-center p-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-3xl shadow-2xl space-y-5 animate-slide-up">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center ring-1 ring-emerald-500/20 shadow-inner">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <div className="max-w-md space-y-2">
              <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                Authentication Required
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-relaxed">
                Your business expense and financial ledger data is strictly protected. Please sign in or create an account to view company transactions, bank entries, and financial reports.
              </p>
            </div>
            <button
              onClick={() => setIsAuthModalOpen(true)}
              className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/20 transition-all flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck size={16} />
              Sign In / Register Account
            </button>
          </div>
        ) : (
          <>
            {/* Render PAGE 0: CENTRAL COMBINED DASHBOARD */}
            {activePage === 'central' && (
              <CentralDashboard
                transactions={transactions}
                bankTransactions={bankTransactions}
                wholesalePurchases={wholesalePurchases}
                onEditLedger={handleEditLedgerItem}
                onDeleteLedger={handleDeleteLedgerItem}
                onEditBank={(t) => { setEditingBankTransaction(t); setIsBankFormOpen(true); }}
                onDeleteBank={(t) => handleDeleteTrigger(t, 'bank')}
                onEditWholesale={handleEditLedgerItem}
                onDeleteWholesale={handleDeleteLedgerItem}
                onRefresh={() => refreshAllData(false)}
                loading={loadingLedger || loadingBank || loadingWholesale}
              />
            )}

            {/* Render PAGE: WHOLESALE PURCHASES (Dev & Sneh) */}
            {activePage === 'wholesale' && (
              <div className="animate-slide-up">
                <WholesaleLedger
                  purchases={wholesalePurchases}
                  suppliers={masters.suppliers}
                  loading={loadingWholesale}
                  error={errorWholesale}
                  onRefresh={fetchWholesalePurchases}
                  onAddClick={() => { setEditingWholesalePurchase(null); setIsWholesaleFormOpen(true); }}
                  onEditClick={(p) => { setEditingWholesalePurchase(p); setIsWholesaleFormOpen(true); }}
                  onDeleteClick={(p) => handleDeleteTrigger(p, 'wholesale')}
                  onQuickPayClick={(p) => setPayingWholesalePurchase(p)}
                  onSettleSeller={handleWholesaleSettleSeller}
                />
              </div>
            )}

            {/* Render PAGE 1: LEDGER */}
            {activePage === 'ledger' && (
              <div className="space-y-5 animate-slide-up">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 tracking-tight">Expenses & Cash</h2>
                      <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800" title={isOnline ? "Server Connected" : "Connection Offline"}>
                        <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse-subtle' : 'bg-rose-500'}`} />
                        <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{isOnline ? 'Online' : 'Offline'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
                    <button
                      onClick={forceHardRefresh}
                      className="p-2 bg-slate-100/50 dark:bg-slate-900/50 hover:bg-slate-200/50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-all active:scale-95 cursor-pointer shrink-0"
                      title="Clear local cache & force refresh live database records"
                    >
                      <RefreshCw size={14} className={loadingLedger ? 'animate-spin' : ''} />
                    </button>

                    <div className="shrink-0">
                      <ExportDropdown onExport={handleLedgerExport} />
                    </div>

                    <button
                      onClick={() => { setEditingTransaction(null); setIsFormOpen(true); }}
                      className="flex-1 sm:flex-initial px-4 py-2 wm-gradient-btn active:scale-95 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-200 whitespace-nowrap"
                    >
                      Add Entry
                    </button>
                  </div>
                </div>

                {errorLedger && (
                  <div className="mb-5 p-4 rounded-xl bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-400 text-xs font-semibold flex items-center gap-3 animate-slide-up">
                    <AlertCircle size={16} className="shrink-0" />
                    <div className="flex-1">{errorLedger}</div>
                    <button onClick={fetchTransactions} className="px-3 py-1 bg-red-500/10 dark:bg-red-500/15 border border-red-500/20 rounded-lg text-xs font-bold transition-all cursor-pointer">
                      Retry
                    </button>
                  </div>
                )}

                {/* Sub Tabs */}
                <div className="flex border-b border-slate-200 dark:border-slate-800 mb-2">
                  <button
                    onClick={() => setLedgerSubTab('all')}
                    className={`py-2 px-4 font-bold text-xs border-b-2 transition-all cursor-pointer ${
                      ledgerSubTab === 'all'
                        ? 'border-violet-600 text-violet-700 dark:text-violet-400'
                        : 'border-transparent text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                    }`}
                  >
                    All Transactions
                  </button>
                  <button
                    onClick={() => setLedgerSubTab('cash')}
                    className={`py-2 px-4 font-bold text-xs border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                      ledgerSubTab === 'cash'
                        ? 'border-violet-600 text-violet-700 dark:text-violet-400'
                        : 'border-transparent text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                    }`}
                  >
                    <span>💵</span> In Hand Cash Only
                  </button>
                </div>

                {/* Metrics cards */}
                <Dashboard transactions={filteredLedger} />

                {/* Filter toolbar */}
                <Filters
                  search={search}
                  setSearch={setSearch}
                  filterType={filterType}
                  setFilterType={setFilterType}
                  filterCategory={filterCategory}
                  setFilterCategory={setFilterCategory}
                  dateRange={ledgerDateRange}
                  setDateRange={setLedgerDateRange}
                  startDate={ledgerStartDate}
                  setStartDate={setLedgerStartDate}
                  endDate={ledgerEndDate}
                  setEndDate={setLedgerEndDate}
                  categories={masters.categories}
                />

                {/* Table */}
                {loadingLedger ? (
                  <div className="glass-panel rounded-xl p-12 text-center border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center">
                    <div className="w-6 h-6 border-2 border-violet-500/20 border-t-violet-500 rounded-full animate-spin mb-3"></div>
                    <span className="text-slate-500 dark:text-slate-400 text-xs font-semibold">Loading ledger records...</span>
                  </div>
                ) : (
                  <TransactionTable
                    transactions={filteredLedger}
                    onEdit={handleEditLedgerItem}
                    onDelete={handleDeleteLedgerItem}
                  />
                )}
              </div>
            )}

            {/* Render PAGE 2: BANK */}
            {activePage === 'bank' && (
              <div className="animate-slide-up">
                <BankLedger
                  transactions={bankTransactions}
                  bankAccounts={bankAccounts}
                  loading={loadingBank}
                  onRefresh={() => { fetchBankTransactions(); fetchBankAccounts(); }}
                  onAddClick={() => { setEditingBankTransaction(null); setIsBankFormOpen(true); }}
                  onEdit={(t) => { setEditingBankTransaction(t); setIsBankFormOpen(true); }}
                  onDelete={(t) => handleDeleteTrigger(t, 'bank')}
                  onAddAccountClick={() => { setEditingBankAccount(null); setIsBankAccountModalOpen(true); }}
                  onEditAccountClick={(acc) => { setEditingBankAccount(acc); setIsBankAccountModalOpen(true); }}
                  onDeleteAccountClick={handleDeleteBankAccount}
                  onTransferClick={() => setIsBankTransferOpen(true)}
                />
              </div>
            )}

            {/* Render PAGE 3: PARTNER */}
            {activePage === 'partner' && (
              <div className="animate-slide-up">
                <PartnerLedger
                  transactions={partnerTransactions}
                  operatingTransactions={transactions}
                  partners={masters.partners}
                  loading={loadingPartner}
                  onRefresh={fetchPartnerTransactions}
                  onAddClick={() => { setEditingPartnerTransaction(null); setIsPartnerFormOpen(true); }}
                  onEdit={(t) => { setEditingPartnerTransaction(t); setIsPartnerFormOpen(true); }}
                  onDelete={(t) => handleDeleteTrigger(t, 'partner')}
                  onAddPartnerFlow={handlePartnerSubmit}
                />
              </div>
            )}

            {/* Render PAGE 4: SUMMARY */}
            {activePage === 'summary' && (
              <div className="animate-slide-up">
                <FinancialSummary
                  transactions={transactions}
                  bankTransactions={bankTransactions}
                  bankAccounts={bankAccounts}
                  partnerTransactions={partnerTransactions}
                  wholesalePurchases={wholesalePurchases}
                  partners={masters.partners}
                  apiBaseUrl={API_BASE_URL}
                />
              </div>
            )}

            {/* Render PAGE 5: BACKUPS & MASTERS */}
            {activePage === 'settings' && (
              <div className="animate-slide-up">
                <SettingsBackupsPage
                  apiBaseUrl={API_BASE_URL}
                  masters={masters}
                  onMastersChange={(next) => {
                    setMasters(next);
                    safeSetLocalStorage('cached_masters', next);
                  }}
                  onRestoreComplete={refreshAllData}
                  onNotify={triggerNotification}
                />
              </div>
            )}


          </>
        )}

      </main>

      {/* ==========================================
          MODALS & DIALOG OVERLAYS
      ========================================== */}
      {/* 1. Standard Ledger Form Modal */}
      <TransactionForm
        isOpen={isFormOpen}
        onClose={() => { setIsFormOpen(false); setEditingTransaction(null); }}
        onSubmit={handleLedgerSubmit}
        transaction={editingTransaction}
        categories={masters.categories}
      />

      {/* 2. Bank Ledger Form Modal */}
      <BankForm
        isOpen={isBankFormOpen}
        onClose={() => { setIsBankFormOpen(false); setEditingBankTransaction(null); }}
        onSubmit={handleBankSubmit}
        transaction={editingBankTransaction}
        bankAccounts={bankAccounts}
      />

      {/* 3. Partner Ledger Form Modal */}
      <PartnerForm
        isOpen={isPartnerFormOpen}
        onClose={() => { setIsPartnerFormOpen(false); setEditingPartnerTransaction(null); }}
        onSubmit={handlePartnerSubmit}
        transaction={editingPartnerTransaction}
        existingPartners={Array.from(new Set([...(masters.partners || []), ...partnerTransactions.map(p => p.partnerName).filter(Boolean)]))}
      />

      {/* 4. Global Delete Confirmation Dialog */}
      <DeleteConfirmation
        isOpen={!!deletingTransaction}
        onClose={() => setDeletingTransaction(null)}
        onConfirm={handleDeleteConfirm}
        transaction={deletingTransaction}
        type={deletingType}
      />

      {/* 5. Wholesale Purchase Form Modal */}
      <WholesaleForm
        isOpen={isWholesaleFormOpen}
        onClose={() => { setIsWholesaleFormOpen(false); setEditingWholesalePurchase(null); }}
        onSubmit={handleWholesaleSubmit}
        purchase={editingWholesalePurchase}
        suppliers={masters.suppliers}
        bankAccounts={bankAccounts}
      />

      {/* 6. Wholesale Quick Payment Modal */}
      <WholesalePaymentModal
        isOpen={!!payingWholesalePurchase}
        onClose={() => setPayingWholesalePurchase(null)}
        onRecordPayment={handleWholesalePay}
        purchase={payingWholesalePurchase}
        bankAccounts={bankAccounts}
      />

      {/* 7. Saved Bank Account Modal */}
      <BankAccountModal
        isOpen={isBankAccountModalOpen}
        onClose={() => { setIsBankAccountModalOpen(false); setEditingBankAccount(null); }}
        onSubmit={handleSaveBankAccount}
        account={editingBankAccount}
      />

      {/* 8. Bank-to-Bank Transfer Modal */}
      <BankTransferModal
        isOpen={isBankTransferOpen}
        onClose={() => setIsBankTransferOpen(false)}
        onTransfer={handleBankTransfer}
        bankAccounts={bankAccounts}
      />



      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        apiBaseUrl={API_BASE_URL}
        onOpenTheme={() => setIsThemeSheetOpen(true)}
      />

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
        apiBaseUrl={API_BASE_URL}
        onSuccess={(msg) => triggerNotification(msg, 'success')}
      />

      {/* Warm Theme Selector Bottom Sheet / Modal */}
      <ThemeSelectorSheet
        isOpen={isThemeSheetOpen}
        onClose={() => setIsThemeSheetOpen(false)}
        colorTheme={colorTheme}
        onSelectColorTheme={handleSelectColorTheme}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {/* Toast Notifications */}
      <Notification
        id={notification?.id}
        title={notification?.title}
        message={notification?.message}
        type={notification?.type}
        onClose={() => setNotification(null)}
      />
    </div>
  );
}
