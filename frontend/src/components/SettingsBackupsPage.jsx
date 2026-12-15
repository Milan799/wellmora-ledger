import React, { useState, useEffect } from 'react';
import {
  Database,
  Download,
  Upload,
  RotateCcw,
  Plus,
  Trash2,
  ShieldAlert,
  CheckCircle2,
  RefreshCw,
  Settings2,
  Tags,
  Users2,
  Package,
  Clock,
  Lock
} from 'lucide-react';
import { saveExportedFile } from '../utils/helpers';

export default function SettingsBackupsPage({
  apiBaseUrl,
  masters = { suppliers: [], partners: [], categories: [] },
  onMastersChange,
  onRestoreComplete,
  onNotify
}) {
  const [activeTab, setActiveTab] = useState('backups');
  const [backups, setBackups] = useState([]);
  const [settings, setSettings] = useState({
    schedule: 'daily',
    cloudWebhookUrl: '',
    autoCloudUpload: false,
    lastRun: ''
  });
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Restore modal state
  const [restoreTarget, setRestoreTarget] = useState(null); // { type: 'server'|'file', filename?, payload? }
  const [confirmPassword, setConfirmPassword] = useState('');
  const [restoring, setRestoring] = useState(false);

  // Dynamic Masters quick-add inputs
  const [newSupplier, setNewSupplier] = useState('');
  const [newPartner, setNewPartner] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [masterBusy, setMasterBusy] = useState(false);

  const authHeaders = () => {
    const token = localStorage.getItem('authToken');
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
  };

  const fetchBackups = async () => {
    setLoadingBackups(true);
    try {
      const res = await fetch(`${apiBaseUrl}/backups?_t=${Date.now()}`, {
        headers: authHeaders()
      });
      if (!res.ok) throw new Error('Failed to load backups');
      const data = await res.json();
      setBackups(Array.isArray(data.backups) ? data.backups : []);
      if (data.settings) setSettings(data.settings);
    } catch (err) {
      onNotify?.(err.message || 'Could not load server backups', 'error');
    } finally {
      setLoadingBackups(false);
    }
  };

  useEffect(() => {
    fetchBackups();
  }, []);

  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    try {
      const res = await fetch(`${apiBaseUrl}/backups/create`, {
        method: 'POST',
        headers: authHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Backup creation failed');
      onNotify?.(`Snapshot created: ${data.filename}`, 'success', 'Backup Created');
      await fetchBackups();
    } catch (err) {
      onNotify?.(err.message || 'Could not create backup', 'error');
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleDownloadBackup = async (filename) => {
    try {
      const token = localStorage.getItem('authToken');
      const res = await fetch(`${apiBaseUrl}/backups/download/${encodeURIComponent(filename)}?_t=${Date.now()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error('Failed to download backup file');
      const textData = await res.text();
      await saveExportedFile({
        filename,
        mimeType: 'application/json',
        textData
      });
      onNotify?.(`Downloaded ${filename}`, 'success', 'Backup Downloaded');
    } catch (err) {
      onNotify?.(err.message || 'Download failed', 'error');
    }
  };

  const handleFilePickForRestore = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || parsed.system !== 'Wellmora Ledger Backup' || !parsed.data) {
          onNotify?.('Invalid backup JSON file. Please select a valid Wellmora Ledger Backup.', 'error');
          return;
        }
        setRestoreTarget({ type: 'file', filename: file.name, payload: parsed });
        setConfirmPassword('');
      } catch {
        onNotify?.('Could not parse JSON backup file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = async (e) => {
    e.preventDefault();
    if (!restoreTarget || !confirmPassword) return;
    setRestoring(true);
    try {
      const body = restoreTarget.type === 'file'
        ? { backupPayload: restoreTarget.payload, confirmPassword }
        : { filename: restoreTarget.filename, confirmPassword };

      const res = await fetch(`${apiBaseUrl}/backups/restore`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Restore failed');

      onNotify?.(data.message || 'Database restored successfully.', 'success', 'Restore Complete');
      setRestoreTarget(null);
      setConfirmPassword('');
      await fetchBackups();
      await onRestoreComplete?.();
    } catch (err) {
      onNotify?.(err.message || 'Restore failed', 'error');
    } finally {
      setRestoring(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch(`${apiBaseUrl}/backups/settings`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          schedule: settings.schedule,
          cloudWebhookUrl: settings.cloudWebhookUrl,
          autoCloudUpload: Boolean(settings.autoCloudUpload)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to save settings');
      if (data.settings) setSettings(data.settings);
      onNotify?.('Auto-backup settings saved.', 'success', 'Settings Updated');
    } catch (err) {
      onNotify?.(err.message || 'Could not update settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddMaster = async (type, value, resetFn) => {
    const trimmed = value.trim();
    if (!trimmed || masterBusy) return;
    setMasterBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/masters/${type}`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ name: trimmed })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || `Failed to add to ${type}`);
      onMastersChange?.({
        suppliers: data.suppliers || masters.suppliers,
        partners: data.partners || masters.partners,
        categories: data.categories || masters.categories
      });
      resetFn('');
      onNotify?.(`Added "${trimmed}"`, 'success');
    } catch (err) {
      onNotify?.(err.message || 'Could not add item', 'error');
    } finally {
      setMasterBusy(false);
    }
  };

  const handleDeleteMaster = async (type, name) => {
    if (masterBusy) return;
    setMasterBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/masters/${type}/${encodeURIComponent(name)}`, {
        method: 'DELETE',
        headers: authHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || `Cannot remove "${name}"`);
      onMastersChange?.({
        suppliers: data.suppliers || masters.suppliers,
        partners: data.partners || masters.partners,
        categories: data.categories || masters.categories
      });
      onNotify?.(`Removed "${name}" from list`, 'info');
    } catch (err) {
      onNotify?.(err.message || 'Could not remove item', 'error');
    } finally {
      setMasterBusy(false);
    }
  };

  const formatBytes = (bytes) => {
    const b = Number(bytes || 0);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  };

  const renderMasterCard = ({ title, subtitle, icon: Icon, type, items, inputVal, setInputVal, placeholder }) => (
    <div className="glass-panel rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
            <Icon size={18} />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-slate-100">{title}</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
          {items.length}
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAddMaster(type, inputVal, setInputVal);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          placeholder={placeholder}
          className="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={masterBusy || !inputVal.trim()}
          className="px-3.5 py-2 wm-gradient-btn rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Plus size={14} /> Add
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
          >
            <span>{item}</span>
            {items.length > 1 && (
              <button
                type="button"
                onClick={() => handleDeleteMaster(type, item)}
                className="text-slate-400 hover:text-rose-500 cursor-pointer p-0.5"
                title={`Remove ${item}`}
              >
                <Trash2 size={12} />
              </button>
            )}
          </span>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-5 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 tracking-tight flex items-center gap-2">
            <Settings2 size={20} className="text-violet-600 dark:text-violet-400" />
            Backups & Business Masters
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Download/restore database snapshots and manage dynamic Suppliers, Partners & Categories.
          </p>
        </div>

        <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('backups')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'backups'
                ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Database size={14} /> Backup & Restore
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('masters')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'masters'
                ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Tags size={14} /> Dynamic Masters
          </button>
        </div>
      </div>

      {activeTab === 'backups' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Snapshots List */}
          <div className="lg:col-span-2 glass-panel rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-slate-100">Database Snapshots</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Includes Expenses, Banks, Saved Accounts, Wholesale, Partners, Orders & Masters.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={fetchBackups}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer"
                  title="Refresh backup list"
                >
                  <RefreshCw size={14} className={loadingBackups ? 'animate-spin' : ''} />
                </button>
                <label className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer">
                  <Upload size={14} />
                  <span>Restore JSON File</span>
                  <input type="file" accept=".json,application/json" onChange={handleFilePickForRestore} className="hidden" />
                </label>
                <button
                  type="button"
                  onClick={handleCreateBackup}
                  disabled={creatingBackup}
                  className="px-4 py-2 wm-gradient-btn rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Database size={14} />
                  <span>{creatingBackup ? 'Creating...' : 'Create Backup Now'}</span>
                </button>
              </div>
            </div>

            {backups.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                {loadingBackups ? 'Loading backups...' : 'No snapshots found yet. Click "Create Backup Now" to save one.'}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {backups.map((b) => (
                  <div
                    key={b.filename}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">{b.filename}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                        <span>{formatBytes(b.sizeBytes)}</span>
                        <span>•</span>
                        <span>{b.createdAt ? new Date(b.createdAt).toLocaleString('en-IN') : '—'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadBackup(b.filename)}
                        className="px-3 py-1.5 rounded-lg border border-violet-500/20 bg-violet-500/10 text-violet-600 dark:text-violet-400 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Download size={13} /> Download
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRestoreTarget({ type: 'server', filename: b.filename });
                          setConfirmPassword('');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw size={13} /> Restore
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Schedule & Cloud Settings */}
          <form onSubmit={handleSaveSettings} className="glass-panel rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-4 self-start">
            <div className="flex items-center gap-2">
              <Clock size={17} className="text-violet-600 dark:text-violet-400" />
              <h3 className="text-sm font-black text-slate-900 dark:text-slate-100">Auto-Backup Schedule</h3>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Backup Frequency</label>
              <select
                value={settings.schedule || 'daily'}
                onChange={(e) => setSettings(prev => ({ ...prev, schedule: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="daily">Daily (00:00 IST)</option>
                <option value="weekly">Weekly</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Cloud Webhook URL (Optional)</label>
              <input
                type="url"
                value={settings.cloudWebhookUrl || ''}
                onChange={(e) => setSettings(prev => ({ ...prev, cloudWebhookUrl: e.target.value }))}
                placeholder="https://your-backup-endpoint.com/hook"
                className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.autoCloudUpload)}
                onChange={(e) => setSettings(prev => ({ ...prev, autoCloudUpload: e.target.checked }))}
                className="rounded"
              />
              Auto-upload new snapshots to webhook
            </label>

            {settings.lastRun && (
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={14} className="shrink-0" />
                <span>Last backup: {new Date(settings.lastRun).toLocaleString('en-IN')}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full py-2.5 wm-gradient-btn rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {savingSettings ? 'Saving...' : 'Save Backup Settings'}
            </button>
          </form>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {renderMasterCard({
            title: 'Wholesale Suppliers',
            subtitle: 'Dynamic list used in Wholesale Purchases & Filters',
            icon: Package,
            type: 'suppliers',
            items: masters.suppliers || [],
            inputVal: newSupplier,
            setInputVal: setNewSupplier,
            placeholder: 'e.g. Patel Traders, Rajesh Wholesalers'
          })}
          {renderMasterCard({
            title: 'Business Partners',
            subtitle: 'Used in Partner Flows, Dividend Calculator & Statements',
            icon: Users2,
            type: 'partners',
            items: masters.partners || [],
            inputVal: newPartner,
            setInputVal: setNewPartner,
            placeholder: 'e.g. Rahul Sharma'
          })}
          {renderMasterCard({
            title: 'Expense & Income Categories',
            subtitle: 'Used in Expenses & Cash form and Filters',
            icon: Tags,
            type: 'categories',
            items: masters.categories || [],
            inputVal: newCategory,
            setInputVal: setNewCategory,
            placeholder: 'e.g. Staff Salary, Electricity, Rent'
          })}
        </div>
      )}

      {/* Restore Password Confirmation Modal */}
      {restoreTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmRestore}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                <ShieldAlert size={20} />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Confirm Database Restore</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Restoring from <strong>{restoreTarget.filename}</strong> replaces current collections (a pre-restore safety snapshot is taken automatically).
                </p>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Admin Password Required
              </label>
              <div className="relative">
                <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Enter your login password"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  required
                  autoFocus
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={restoring || !confirmPassword}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {restoring ? 'Restoring...' : 'Confirm Restore'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
