import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api';
import { ChartCanvas } from './ChartCanvas';

interface AnalyticsViewProps {
  darkMode: boolean;
}

export function AnalyticsView({ darkMode }: AnalyticsViewProps) {
  const [data, setData] = useState<{
    monthlyByCity: any[];
    categoryDistribution: any[];
    citySummary: any[];
  } | null>(null);

  useEffect(() => {
    apiFetch<any>('/api/analytics')
      .then((res) => setData(res))
      .catch(() => {});
  }, []);

  const multiCityTrendConfig = useMemo(() => {
    const rows = data?.monthlyByCity ?? [];
    const months = Array.from(new Set(rows.map((r) => r.month_label)));
    const seriesFor = (city: string) =>
      months.map((m) => rows.find((r) => r.city_name === city && r.month_label === m)?.total_hotspots ?? 0);

    return {
      type: 'line' as const,
      data: {
        labels: months,
        datasets: [
          {
            label: 'Patna Hotspots',
            data: seriesFor('Patna'),
            borderColor: '#10b981',
            backgroundColor: 'rgba(16,185,129,0.12)',
            tension: 0.35,
            borderWidth: 2,
          },
          {
            label: 'Delhi Hotspots',
            data: seriesFor('Delhi'),
            borderColor: '#ef4444',
            backgroundColor: 'rgba(239,68,68,0.12)',
            tension: 0.35,
            borderWidth: 2,
          },
          {
            label: 'Varanasi Hotspots',
            data: seriesFor('Varanasi'),
            borderColor: '#06b6d4',
            backgroundColor: 'rgba(6,182,212,0.12)',
            tension: 0.35,
            borderWidth: 2,
          },
        ],
      },
    };
  }, [data]);

  const landfillGrowthConfig = useMemo(() => {
    const rows = data?.monthlyByCity ?? [];
    const months = Array.from(new Set(rows.map((r) => r.month_label)));
    const growthFor = (city: string) =>
      months.map((m) => rows.find((r) => r.city_name === city && r.month_label === m)?.landfill_growth_pct ?? 0);

    return {
      type: 'bar' as const,
      data: {
        labels: months,
        datasets: [
          { label: 'Patna Growth (%)', data: growthFor('Patna'), backgroundColor: '#10b981', borderRadius: 4 },
          { label: 'Delhi Growth (%)', data: growthFor('Delhi'), backgroundColor: '#a855f7', borderRadius: 4 },
          { label: 'Varanasi Growth (%)', data: growthFor('Varanasi'), backgroundColor: '#06b6d4', borderRadius: 4 },
        ],
      },
    };
  }, [data]);

  const categoryAreaConfig = useMemo(() => {
    const cats = data?.categoryDistribution ?? [];
    return {
      type: 'bar' as const,
      data: {
        labels: cats.map((c) => c.category),
        datasets: [
          {
            label: 'Affected Surface Area (m²)',
            data: cats.map((c) => c.total_sqm),
            backgroundColor: ['#a855f7', '#ef4444', '#f59e0b', '#06b6d4', '#3b82f6', '#10b981', '#64748b'],
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: 'y' as const,
      },
    };
  }, [data]);

  const cityHectaresConfig = useMemo(() => {
    const cities = data?.citySummary ?? [];
    return {
      type: 'doughnut' as const,
      data: {
        labels: cities.map((c) => `${c.name} (${c.affected_hectares} ha)`),
        datasets: [
          {
            data: cities.map((c) => c.affected_hectares),
            backgroundColor: ['#10b981', '#ef4444', '#06b6d4', '#f59e0b'],
            borderWidth: 0,
          },
        ],
      },
      options: { cutout: '60%' },
    };
  }, [data]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          Advanced Geospatial Analytics
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Multi-city accumulation trends, landfill expansion velocity, and waste category surface area metrics powered by Chart.js.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            City-Wise Monthly Waste Accumulation Trend
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Active hotspot progression across Patna, Delhi, and Varanasi
          </p>
          <ChartCanvas config={multiCityTrendConfig} height={280} darkMode={darkMode} />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Landfill Boundary Growth Analysis (%)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Monthly lateral expansion index detected via orbital imagery
          </p>
          <ChartCanvas config={landfillGrowthConfig} height={280} darkMode={darkMode} />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Waste Category Surface Area Footprint (m²)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Cumulative affected surface area per classified waste type
          </p>
          <ChartCanvas config={categoryAreaConfig} height={280} darkMode={darkMode} />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Regional Hotspot Affected Area (Hectares)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Total waste-impacted land share by monitored city
          </p>
          <ChartCanvas config={cityHectaresConfig} height={280} darkMode={darkMode} />
        </div>
      </div>
    </div>
  );
}
