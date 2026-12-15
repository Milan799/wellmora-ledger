import React, { useState } from 'react';
import { Plus, Trash2, Tags, Users2, Package } from 'lucide-react';

export default function BusinessMastersPage({
  apiBaseUrl,
  masters = { suppliers: [], partners: [], categories: [] },
  onMastersChange,
  onNotify
}) {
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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 tracking-tight flex items-center gap-2">
            <Tags size={20} className="text-violet-600 dark:text-violet-400" />
            Business Masters
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage dynamic Wholesale Suppliers, Business Partners, and Expense/Income Categories across the app.
          </p>
        </div>
      </div>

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
    </div>
  );
}
