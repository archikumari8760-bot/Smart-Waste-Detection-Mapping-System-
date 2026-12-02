import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Info } from 'lucide-react';
import { apiFetch } from '../api';
import { PredictionZone } from '../types';

export function PredictionsView() {
  const [predictions, setPredictions] = useState<PredictionZone[]>([]);
  const [methodologyNote, setMethodologyNote] = useState<string>('');
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    apiFetch<{ predictions: PredictionZone[]; methodologyNote: string }>('/api/predictions')
      .then((res) => {
        setPredictions(res.predictions);
        setMethodologyNote(res.methodologyNote);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, { center: [26.6, 81.2], zoom: 6 });
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { attribution: 'Imagery © Esri', maxZoom: 18 }
    ).addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !predictions.length) return;

    const layer = L.layerGroup().addTo(map);
    for (const p of predictions) {
      const color = p.priority === 'Immediate' ? '#ef4444' : p.priority === 'High' ? '#f59e0b' : '#06b6d4';
      const popupNode = document.createElement('div');
      popupNode.style.fontSize = '12px';
      const titleLine = document.createElement('div');
      const strongZone = document.createElement('strong');
      strongZone.textContent = p.zoneName;
      titleLine.appendChild(strongZone);
      titleLine.appendChild(document.createTextNode(` (${p.cityName})`));
      popupNode.appendChild(titleLine);

      const riskLine = document.createElement('div');
      riskLine.textContent = `Risk Score: ${p.riskPct}% · ${p.category}`;
      popupNode.appendChild(riskLine);

      const prioLine = document.createElement('div');
      prioLine.textContent = `Priority: ${p.priority}`;
      popupNode.appendChild(prioLine);

      L.circle([p.latitude, p.longitude], {
        radius: 2600,
        color,
        weight: 2,
        dashArray: '6 4',
        fillColor: color,
        fillOpacity: 0.22,
      })
        .bindPopup(popupNode)
        .addTo(layer);
    }
    return () => {
      map.removeLayer(layer);
    };
  }, [predictions]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          AI Waste Hotspot Prediction
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Forecasting future dumping corridors, landfill expansion boundaries, and high-priority monitoring zones.
        </p>
      </div>

      {methodologyNote && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Prediction Transparency Notice (Simulated Spatial Demonstration):</strong> {methodologyNote}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
          <div ref={mapElRef} className="w-full h-[460px]" />
        </div>

        <div className="lg:col-span-6 space-y-3">
          {predictions.map((p) => (
            <div
              key={p.id}
              onClick={() => mapRef.current?.flyTo([p.latitude, p.longitude], 12, { duration: 0.7 })}
              className="cursor-pointer rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4 hover:border-emerald-500/50 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {p.cityName} · {p.category} · Simulated Forecast
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {p.zoneName}
                  </h3>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-mono font-bold tabular-nums text-rose-500">
                    {p.riskPct}%
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Priority: {p.priority}
                  </div>
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {p.rationale}
              </p>
              <div className="mt-2 text-[11px] font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                {p.latitude.toFixed(4)}° N, {p.longitude.toFixed(4)}° E
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
