import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { Download, FileSpreadsheet, Share2, Plus, Sparkles, FileCheck2 } from 'lucide-react';
import { apiFetch } from '../api';
import { AuthUser, City, FactoryRecord, ReportItem, StateInfo, WasteDetection } from '../types';

interface ReportsViewProps {
  cities: City[];
  user: AuthUser | null;
  prefillDetection?: WasteDetection | null;
  onRequireAuth: () => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function ReportsView({
  cities,
  user,
  prefillDetection,
  onRequireAuth,
  notify,
}: ReportsViewProps) {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [states, setStates] = useState<StateInfo[]>([]);
  const [factories, setFactories] = useState<FactoryRecord[]>([]);

  // Automated Multi-Scope Report Generator state
  const [autoScope, setAutoScope] = useState<'Entire India' | 'State' | 'District' | 'City' | 'Factory' | 'Waste Category'>('Entire India');
  const [autoStateId, setAutoStateId] = useState<string>('');
  const [autoCityId, setAutoCityId] = useState<string>(cities[0]?.id ? String(cities[0].id) : '1');
  const [autoFactoryId, setAutoFactoryId] = useState<string>('');
  const [autoCategory, setAutoCategory] = useState<string>('Plastic Waste');
  const [autoGenerating, setAutoGenerating] = useState(false);

  // Manual Custom Report form state
  const [cityId, setCityId] = useState<number>(prefillDetection?.city_id || cities[0]?.id || 1);
  const [title, setTitle] = useState(
    prefillDetection ? `${prefillDetection.title} — Action Brief` : ''
  );
  const [wasteCategory, setWasteCategory] = useState<string>(
    prefillDetection?.category || 'Open Garbage Dumps'
  );
  const [riskLevel, setRiskLevel] = useState<string>(prefillDetection?.risk_level || 'Critical');
  const [coordinates, setCoordinates] = useState(
    prefillDetection
      ? `${prefillDetection.latitude.toFixed(4)}° N, ${prefillDetection.longitude.toFixed(4)}° E`
      : '25.5528° N, 85.1955° E'
  );
  const [aiConfidence, setAiConfidence] = useState(String(prefillDetection?.confidence_score ?? 94.5));
  const [affectedAreaSqm, setAffectedAreaSqm] = useState(
    String(prefillDetection?.affected_area_sqm ?? 14500)
  );
  const [suggestedAction, setSuggestedAction] = useState(
    'Dispatch municipal cleanup crew, install perimeter deterrent fencing, and route segregated plastics to nearest MRF hub.'
  );
  const [saving, setSaving] = useState(false);

  const loadReports = () => {
    apiFetch<{ reports: ReportItem[] }>('/api/reports')
      .then((res) => setReports(res.reports))
      .catch(() => {});
  };

  useEffect(() => {
    loadReports();
    apiFetch<{ states: StateInfo[] }>('/api/india/states')
      .then((res) => {
        setStates(res.states);
        if (res.states.length) setAutoStateId(String(res.states[0].id));
      })
      .catch(() => {});
    apiFetch<{ factories: FactoryRecord[] }>('/api/factories')
      .then((res) => {
        setFactories(res.factories);
        if (res.factories.length) setAutoFactoryId(String(res.factories[0].id));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (prefillDetection) {
      setCityId(prefillDetection.city_id);
      setTitle(`${prefillDetection.title} — Municipal Brief`);
      setWasteCategory(prefillDetection.category);
      setRiskLevel(prefillDetection.risk_level);
      setCoordinates(
        `${prefillDetection.latitude.toFixed(4)}° N, ${prefillDetection.longitude.toFixed(4)}° E`
      );
      setAiConfidence(String(prefillDetection.confidence_score));
      setAffectedAreaSqm(String(prefillDetection.affected_area_sqm));
    }
  }, [prefillDetection]);

  const handleAutoGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      notify('Please sign in to compile and save automated Pan-India reports.', 'info');
      return;
    }
    setAutoGenerating(true);
    try {
      const res = await apiFetch<{ report: ReportItem }>('/api/reports/auto-generate', {
        method: 'POST',
        body: JSON.stringify({
          scopeType: autoScope,
          stateId: autoScope === 'State' ? Number(autoStateId) : undefined,
          cityId: autoScope === 'City' || autoScope === 'District' ? Number(autoCityId) : undefined,
          factoryId: autoScope === 'Factory' ? Number(autoFactoryId) : undefined,
          wasteCategory: autoScope === 'Waste Category' ? autoCategory : undefined,
        }),
      });
      notify(`Compiled automated report: ${res.report.title}`, 'success');
      loadReports();
    } catch (err: any) {
      notify(err.message || 'Failed to auto-generate report.', 'error');
    } finally {
      setAutoGenerating(false);
    }
  };

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      notify('Please sign in to save new reports to the archive.', 'info');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          cityId,
          detectionId: prefillDetection?.id ?? null,
          title,
          wasteCategory,
          riskLevel,
          coordinates,
          aiConfidence: Number(aiConfidence),
          affectedAreaSqm: Number(affectedAreaSqm),
          suggestedAction,
        }),
      });
      setTitle('');
      loadReports();
      notify('Environmental report generated and stored in SQLite.', 'success');
    } catch (err: any) {
      notify(err.message || 'Failed to generate report.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const downloadPdf = (report: ReportItem) => {
    const doc = new jsPDF();
    doc.setFillColor(6, 11, 22);
    doc.rect(0, 0, 210, 36, 'F');
    doc.setTextColor(16, 185, 129);
    doc.setFontSize(10);
    doc.text('NEURONEX PAN-INDIA · SATELLITE WASTE INTELLIGENCE REPORT', 14, 14);
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.text(report.title.slice(0, 62), 14, 25);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    let y = 50;
    const rows = [
      ['Scope Type', report.scope_type || 'City'],
      ['Region / City', `${report.city_name}, ${report.city_state}`],
      ['Timestamp', report.created_at],
      ['Waste Category', report.waste_category],
      ['Risk Level', report.risk_level],
      ['Coordinates', report.coordinates],
      ['AI Confidence Score', `${Number(report.ai_confidence).toFixed(1)}%`],
      ['Mapped Surface Area', `${Number(report.affected_area_sqm).toLocaleString()} m²`],
    ];

    for (const [k, v] of rows) {
      doc.setFont('helvetica', 'bold');
      doc.text(`${k}:`, 14, y);
      doc.setFont('helvetica', 'normal');
      doc.text(String(v), 72, y);
      y += 9;
    }

    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.text('Telemetry Summary & Suggested Action:', 14, y);
    y += 7;
    doc.setFont('helvetica', 'normal');
    const wrapped = doc.splitTextToSize(report.suggested_action, 180);
    doc.text(wrapped, 14, y);

    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Neuronex — "Intelligence from Space. Solutions for Earth." · Data includes Verified & Demo Telemetry.', 14, 282);
    doc.save(`neuronex-report-${report.id}.pdf`);
    notify(`Downloaded PDF for report #${report.id}.`, 'success');
  };

  const exportAllCsv = () => {
    const headers = [
      'ID',
      'Scope',
      'City',
      'State',
      'Title',
      'Waste Category',
      'Risk Level',
      'Coordinates',
      'AI Confidence (%)',
      'Affected Area (sqm)',
      'Suggested Action',
      'Created At',
    ];
    const escapeCell = (val: unknown) => {
      const str = String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };
    const lines = [
      headers.join(','),
      ...reports.map((r) =>
        [
          r.id,
          r.scope_type || 'City',
          r.city_name,
          r.city_state,
          r.title,
          r.waste_category,
          r.risk_level,
          r.coordinates,
          r.ai_confidence,
          r.affected_area_sqm,
          r.suggested_action,
          r.created_at,
        ]
          .map(escapeCell)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `neuronex-pan-india-reports-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported all historical reports as CSV.', 'success');
  };

  const exportAllExcel = () => {
    const sheetRows = reports.map((r) => ({
      ID: r.id,
      Scope: r.scope_type || 'City',
      City: r.city_name,
      State: r.city_state,
      Title: r.title,
      'Waste Category': r.waste_category,
      'Risk Level': r.risk_level,
      Coordinates: r.coordinates,
      'AI Confidence (%)': Number(r.ai_confidence),
      'Affected Area (sqm)': Number(r.affected_area_sqm),
      'Suggested Action': r.suggested_action,
      'Created At': r.created_at,
    }));
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Neuronex Reports');
    XLSX.writeFile(wb, `neuronex-pan-india-reports-${new Date().toISOString().slice(0, 10)}.xlsx`);
    notify('Exported Pan-India environmental reports as Excel (.xlsx).', 'success');
  };

  const shareReport = async (r: ReportItem) => {
    const summary = `Neuronex Municipal Alert Report\nScope: ${r.scope_type || 'City'}\nTitle: ${r.title}\nCity: ${r.city_name}, ${r.city_state}\nCoordinates: ${r.coordinates}\nCategory: ${r.waste_category} (${r.risk_level})\nArea: ${r.affected_area_sqm.toLocaleString()} m² · AI Confidence: ${r.ai_confidence}%\nAction: ${r.suggested_action}`;
    try {
      await navigator.clipboard.writeText(summary);
      notify('Report brief copied to clipboard for authority sharing.', 'success');
    } catch {
      notify('Clipboard unavailable in this browser context.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Automated Environmental Reports &amp; Exports
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Generate multi-scope Pan-India audits and export official briefs in PDF, Excel (.xlsx), or CSV format.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={exportAllExcel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={exportAllCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-cyan-500" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Automatic Multi-Scope Report Generator */}
      <form
        onSubmit={handleAutoGenerate}
        className="rounded-xl border border-emerald-500/40 bg-white dark:bg-[#0D1526] p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-500" />
              <span>Automatic Multi-Scope Report Generator</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aggregates live SQLite hotspot footprints, collection counts, and industrial outputs with clear Measured vs Demo labeling.
            </p>
          </div>
          <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
            6 SCOPES · PAN-INDIA READY
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Report Scope
            </label>
            <select
              value={autoScope}
              onChange={(e) => setAutoScope(e.target.value as any)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="Entire India">Entire India (36 States &amp; UTs)</option>
              <option value="State">State / Union Territory</option>
              <option value="District">District Level</option>
              <option value="City">City / Municipal Body</option>
              <option value="Factory">Industrial Factory Compliance</option>
              <option value="Waste Category">Waste Category Audit</option>
            </select>
          </div>

          {autoScope === 'State' && (
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select State / UT
              </label>
              <select
                value={autoStateId}
                onChange={(e) => setAutoStateId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {states.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.type})
                  </option>
                ))}
              </select>
            </div>
          )}

          {(autoScope === 'City' || autoScope === 'District') && (
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select Monitored City / District HQ
              </label>
              <select
                value={autoCityId}
                onChange={(e) => setAutoCityId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.state}
                  </option>
                ))}
              </select>
            </div>
          )}

          {autoScope === 'Factory' && (
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select Industrial Facility
              </label>
              <select
                value={autoFactoryId}
                onChange={(e) => setAutoFactoryId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {factories.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.city_name}, {f.state_name})
                  </option>
                ))}
              </select>
            </div>
          )}

          {autoScope === 'Waste Category' && (
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select Waste Stream
              </label>
              <select
                value={autoCategory}
                onChange={(e) => setAutoCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="Plastic Waste">Plastic Waste</option>
                <option value="Solid Waste">Solid Waste</option>
                <option value="Industrial Waste">Industrial Waste</option>
                <option value="Landfill Areas">Landfill Areas</option>
                <option value="Construction Waste">Construction Waste</option>
                <option value="Open Garbage Dumps">Open Garbage Dumps</option>
              </select>
            </div>
          )}

          {autoScope === 'Entire India' && (
            <div className="lg:col-span-2 text-xs text-slate-500 dark:text-slate-400 py-2">
              Compiles nationwide satellite surface area, critical alerts, and collection ratios across all 36 States &amp; UTs.
            </div>
          )}

          <button
            type="submit"
            disabled={autoGenerating}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-white transition-colors"
          >
            <FileCheck2 className="w-4 h-4" />
            <span>{autoGenerating ? 'Compiling...' : 'Auto-Compile Report'}</span>
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Manual Custom Report Form */}
        <form
          onSubmit={handleCreateReport}
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 space-y-3.5"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Custom Municipal Action Brief
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Report Title
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Ward 42 Emergency Cleanup Order"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                City
              </label>
              <select
                value={cityId}
                onChange={(e) => setCityId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.state}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Risk Level
              </label>
              <select
                value={riskLevel}
                onChange={(e) => setRiskLevel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="Critical">Critical</option>
                <option value="Moderate">Moderate</option>
                <option value="Low">Low</option>
                <option value="Landfill">Landfill</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Waste Category
              </label>
              <select
                value={wasteCategory}
                onChange={(e) => setWasteCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="Open Garbage Dumps">Open Garbage Dumps</option>
                <option value="Plastic Waste">Plastic Waste</option>
                <option value="Solid Waste">Solid Waste</option>
                <option value="Construction Waste">Construction Waste</option>
                <option value="Industrial Waste">Industrial Waste</option>
                <option value="Landfill Areas">Landfill Areas</option>
                <option value="Mixed Waste">Mixed Waste</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Coordinates
              </label>
              <input
                required
                value={coordinates}
                onChange={(e) => setCoordinates(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                AI Confidence (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={aiConfidence}
                onChange={(e) => setAiConfidence(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Affected Area (m²)
              </label>
              <input
                type="number"
                value={affectedAreaSqm}
                onChange={(e) => setAffectedAreaSqm(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Suggested Action Plan
            </label>
            <textarea
              rows={3}
              required
              value={suggestedAction}
              onChange={(e) => setSuggestedAction(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-white transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Saving Report...' : 'Save Custom Action Report'}</span>
          </button>
        </form>

        {/* Historical Reports Archive */}
        <div className="lg:col-span-7 space-y-3">
          {reports.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                    {r.scope_type || 'City'} · {r.city_name}, {r.city_state} · {r.risk_level} · {r.created_at}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                    {r.title}
                  </h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadPdf(r)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => shareReport(r)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <span>Category: {r.waste_category}</span>
                <span>Coords: {r.coordinates}</span>
                <span>Area: {Number(r.affected_area_sqm).toLocaleString()} m²</span>
                <span>Confidence: {Number(r.ai_confidence).toFixed(1)}%</span>
              </div>

              <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {r.suggested_action}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
