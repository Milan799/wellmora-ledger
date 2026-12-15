import React, { useState, useRef, useMemo } from 'react';
import { X, Download, Printer, ShieldCheck, Calendar } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { matchesDateRange, isNativeMobileApp, saveExportedFile } from '../utils/helpers';

export default function PartnerCapitalStatement({ isOpen, onClose, partnerTransactions = [], partners: masterPartners = [], initialPartnerName = 'Milan Javiya' }) {
  const [selectedPartner, setSelectedPartner] = useState(initialPartnerName);
  const [dateRange, setDateRange] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const statementRef = useRef(null);

  const defaultPartners = ['Milan Javiya', 'Krushang Prajapati', 'Umang Prajapati', 'Moksh Shah'];
  const basePartners = (masterPartners && masterPartners.length > 0) ? masterPartners : defaultPartners;
  const partners = Array.from(new Set([
    ...basePartners,
    ...partnerTransactions.map(t => t.partnerName).filter(Boolean)
  ]));

  const currentPartner = partners.includes(selectedPartner) ? selectedPartner : (partners[0] || 'Milan Javiya');

  const docId = useMemo(() => {
    return `STMT-${Date.now().toString().slice(-6)}`;
  }, [isOpen, currentPartner]);

  if (!isOpen) return null;

  const partnerFlows = partnerTransactions.filter(
    t => t.partnerName === currentPartner && matchesDateRange(t.date || t.createdAt, dateRange, startDate, endDate)
  );

  const totalContributions = partnerFlows
    .filter(t => t.type === 'Capital Contribution')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const totalDrawings = partnerFlows
    .filter(t => t.type === 'Profit Withdrawal' || t.type === 'Share Distribution')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const netEquity = totalContributions - totalDrawings;

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    }).format(val || 0);
  };

  const formatDate = (d) => {
    return new Date(d || Date.now()).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const periodLabel = dateRange === 'all'
    ? 'All Historical Flows to Date'
    : dateRange === 'custom'
      ? `${startDate || 'Start'} to ${endDate || 'Present'}`
      : `Current ${dateRange.charAt(0).toUpperCase() + dateRange.slice(1)}`;

  // Multi-page PDF Exporter with direct jsPDF fallback
  const handleDownloadPDF = async () => {
    if (!statementRef.current) return;
    setIsExporting(true);
    try {
      const element = statementRef.current;

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 800
      });

      const imgData = canvas.toDataURL('image/png', 1.0);
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const imgHeight = (canvas.height * pdfWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      const pdfFilename = `Capital_Statement_${currentPartner.replace(/\s+/g, '_')}.pdf`;
      if (isNativeMobileApp()) {
        await saveExportedFile({
          filename: pdfFilename,
          mimeType: 'application/pdf',
          base64Data: pdf.output('datauristring')
        });
      } else {
        pdf.save(pdfFilename);
      }
    } catch (err) {
      console.error('Canvas PDF Export Failed, triggering direct jsPDF fallback:', err);
      try {
        const doc = new jsPDF('p', 'mm', 'a4');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(18);
        doc.setTextColor(79, 70, 229);
        doc.text('WELLMORA ENTERPRISE', 15, 20);

        doc.setFontSize(11);
        doc.setTextColor(100, 116, 139);
        doc.text('Business Expense & Partner Ledger System', 15, 26);
        doc.text('Official Partner Capital & Equity Statement', 15, 32);
        doc.line(15, 36, 195, 36);

        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text(`Partner Name: ${currentPartner}`, 15, 45);
        doc.text(`Period: ${periodLabel}`, 15, 51);
        doc.text(`Date Generated: ${new Date().toLocaleDateString('en-IN')}`, 120, 45);

        doc.setFillColor(241, 245, 249);
        doc.rect(15, 57, 180, 24, 'F');

        doc.text(`Total Capital Contributed: ${formatCurrency(totalContributions)}`, 20, 65);
        doc.text(`Total Drawings & Dividends: ${formatCurrency(totalDrawings)}`, 20, 71);
        doc.text(`Closing Net Equity: ${formatCurrency(netEquity)}`, 20, 77);

        let y = 92;
        doc.setFont('helvetica', 'bold');
        doc.text('Itemized Transactions Log:', 15, y);
        y += 8;

        doc.setFontSize(9);
        partnerFlows.forEach((t) => {
          if (y > 270) {
            doc.addPage();
            y = 20;
          }
          doc.setFont('helvetica', 'normal');
          const line = `${formatDate(t.date || t.createdAt)}  |  ${t.type}  |  ${formatCurrency(t.amount)}  |  ${t.description || ''}`;
          doc.text(line.slice(0, 90), 15, y);
          y += 6;
        });

        const pdfFilename = `Capital_Statement_${currentPartner.replace(/\s+/g, '_')}.pdf`;
        if (isNativeMobileApp()) {
          await saveExportedFile({
            filename: pdfFilename,
            mimeType: 'application/pdf',
            base64Data: doc.output('datauristring')
          });
        } else {
          doc.save(pdfFilename);
        }
      } catch (fallbackErr) {
        alert('Could not download PDF automatically. Please click Print and choose "Save as PDF".');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fade-in">
      <div className="glass-panel max-w-3xl w-full max-h-[92vh] my-auto flex flex-col rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">

        {/* Modal Toolbar */}
        <div className="flex flex-col gap-2.5 px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold uppercase text-slate-500">Partner:</label>
              <select
                value={currentPartner}
                onChange={(e) => setSelectedPartner(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-extrabold focus:ring-2 focus:ring-violet-500"
              >
                {partners.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handlePrint}
                className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Printer size={14} /> Print
              </button>

              <button
                disabled={isExporting}
                onClick={handleDownloadPDF}
                className="px-4 py-1.5 bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md transition-all active:scale-95"
              >
                <Download size={14} />
                {isExporting ? 'Generating PDF...' : 'Download PDF Statement'}
              </button>

              <button
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg ml-2 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Statement Period Filter Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase flex items-center gap-1 shrink-0">
                <Calendar size={12} /> Period:
              </span>
              {[
                { id: 'all', label: 'All Time' },
                { id: 'month', label: 'This Month' },
                { id: 'quarter', label: 'This Quarter' },
                { id: 'year', label: 'This Year' },
                { id: 'custom', label: 'Custom' }
              ].map(r => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setDateRange(r.id)}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    dateRange === r.id
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {dateRange === 'custom' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-2 py-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px]"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-2 py-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px]"
                />
              </div>
            )}
          </div>
        </div>

        {/* Printable Statement Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 bg-slate-100 dark:bg-slate-950">
          <div
            ref={statementRef}
            className="max-w-3xl mx-auto bg-white text-slate-900 p-8 md:p-10 rounded-xl shadow-lg border border-slate-200 space-y-6"
          >
            {/* Header Letterhead */}
            <div className="flex items-start justify-between border-b-2 border-violet-600 pb-5">
              <div>
                <h1 className="text-2xl font-black tracking-tight text-violet-900">WELLMORA ENTERPRISE</h1>
                <p className="text-xs font-semibold text-slate-500">Business Expense & Partner Ledger System</p>
                <p className="text-[10px] text-slate-400 mt-1">Official Partner Capital & Equity Position Statement</p>
              </div>

              <div className="text-right">
                <div className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200 text-[10px] font-bold">
                  <ShieldCheck size={12} /> Audit Verified
                </div>
                <p className="text-[10px] text-slate-400 mt-2 font-mono">Doc ID: {docId}</p>
                <p className="text-[10px] text-slate-500">Generated: {formatDate(new Date())}</p>
              </div>
            </div>

            {/* Partner Details Banner */}
            <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Partner Full Name</span>
                <span className="text-base font-black text-slate-900">{currentPartner}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Statement Period</span>
                <span className="text-xs font-bold text-slate-800">{periodLabel}</span>
              </div>
            </div>

            {/* Capital Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-800 block">Total Capital Contributed</span>
                <span className="text-lg font-black text-emerald-700 mt-1 block">{formatCurrency(totalContributions)}</span>
              </div>

              <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-rose-800 block">Total Drawings & Dividends</span>
                <span className="text-lg font-black text-rose-700 mt-1 block">{formatCurrency(totalDrawings)}</span>
              </div>

              <div className="p-3.5 bg-violet-50/70 border border-violet-200 rounded-xl">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-violet-800 block">Closing Net Equity</span>
                <span className="text-lg font-black text-violet-900 mt-1 block">{formatCurrency(netEquity)}</span>
              </div>
            </div>

            {/* Itemized Flow Table */}
            <div>
              <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider mb-3">Itemized Activity Log</h3>
              {partnerFlows.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400 italic border border-dashed rounded-xl">No transactions recorded for this partner in the selected period.</div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600 font-bold uppercase text-[9px] border-b border-slate-200">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Flow Type</th>
                      <th className="py-2 px-3">Description</th>
                      <th className="py-2 px-3 text-right">Amount (INR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {partnerFlows.map(t => (
                      <tr key={t._id}>
                        <td className="py-2 px-3 font-semibold text-slate-700">{formatDate(t.date || t.createdAt)}</td>
                        <td className="py-2 px-3 font-bold text-slate-800">{t.type}</td>
                        <td className="py-2 px-3 text-slate-600">{t.description || '—'}</td>
                        <td className={`py-2 px-3 text-right font-bold ${
                          t.type === 'Capital Contribution' ? 'text-emerald-700' : 'text-slate-900'
                        }`}>
                          {t.type === 'Capital Contribution' ? '+' : '-'}{formatCurrency(t.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Signature & Verification Footer */}
            <div className="pt-8 border-t border-slate-200 flex items-end justify-between">
              <div>
                <div className="w-32 h-10 border-b border-slate-400 flex items-end justify-center pb-1">
                  <span className="font-serif italic text-slate-600 text-xs">Wellmora Authority</span>
                </div>
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-1 block">Authorized Stamp & Signature</span>
              </div>

              <div className="text-right">
                <p className="text-[9px] text-slate-400 italic">Confidential & Proprietary Statement</p>
                <p className="text-[9px] text-slate-400">Wellmora Ledger System</p>
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
