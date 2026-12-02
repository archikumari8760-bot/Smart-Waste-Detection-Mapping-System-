import React, { useState, useEffect } from 'react';
import {
  Upload,
  ScanSearch,
  Save,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Cpu,
  Info,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../api';
import { AnalysisResponse, AuthUser, City, DetectedWasteRegion } from '../types';
import { YoloAnnotatedCanvas } from './YoloAnnotatedCanvas';

interface SatelliteAnalysisViewProps {
  cities: City[];
  user: AuthUser | null;
  onRequireAuth: () => void;
  onSavedDetection: () => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface YoloGalleryPreset {
  id: string;
  label: string;
  cityMatch: string;
  location: string;
  url: string;
  sampleModel: string;
  sampleRegions: DetectedWasteRegion[];
}

const SAMPLE_PRESETS: YoloGalleryPreset[] = [
  {
    id: 'patna-2026',
    label: 'Patna · Bairiya Dumping Yard (2026)',
    cityMatch: 'Patna',
    location: 'Bairiya / Ramachak Riverbank',
    url: '/src/assets/images/sat_patna_after_1796221440827.jpg',
    sampleModel: 'YOLOv8x-Waste (Sample Preview)',
    sampleRegions: [
      {
        label: 'Primary Riverbank Open Dump',
        yoloClass: 'open_dump',
        category: 'Open Garbage Dumps',
        riskLevel: 'Critical',
        confidence: 94.2,
        areaSqm: 14800,
        bbox: { x: 16, y: 20, width: 42, height: 38 },
        notes: 'High-density mixed municipal dump adjacent to floodplain.',
      },
      {
        label: 'Polymer & Bag Drift Cluster',
        yoloClass: 'plastic_waste',
        category: 'Plastic Waste',
        riskLevel: 'Moderate',
        confidence: 88.6,
        areaSqm: 5400,
        bbox: { x: 60, y: 46, width: 26, height: 28 },
        notes: 'Concentrated low-density plastic sheets and packaging.',
      },
    ],
  },
  {
    id: 'patna-2024',
    label: 'Patna · Bairiya Baseline (2024)',
    cityMatch: 'Patna',
    location: 'Bairiya Peri-Urban Plain',
    url: '/src/assets/images/sat_patna_before_1796221440315.jpg',
    sampleModel: 'YOLOv8x-Waste (Baseline Preview)',
    sampleRegions: [
      {
        label: 'Early Fringe Debris Pocket',
        yoloClass: 'mixed_waste',
        category: 'Mixed Waste',
        riskLevel: 'Low',
        confidence: 81.5,
        areaSqm: 1950,
        bbox: { x: 48, y: 54, width: 20, height: 18 },
        notes: 'Small pre-expansion tipping footprint.',
      },
    ],
  },
  {
    id: 'delhi-ghazipur',
    label: 'Delhi · Ghazipur Landfill Mound',
    cityMatch: 'Delhi',
    location: 'Ghazipur Eastern Terrace',
    url: '/src/assets/images/sat_delhi_landfill_1796221440852.jpg',
    sampleModel: 'YOLOv8x-Waste (Landfill Preview)',
    sampleRegions: [
      {
        label: 'Active Landfill Terrace Crest',
        yoloClass: 'landfill_mound',
        category: 'Landfill Areas',
        riskLevel: 'Landfill',
        confidence: 96.1,
        areaSqm: 38200,
        bbox: { x: 14, y: 14, width: 58, height: 52 },
        notes: 'Elevated legacy solid waste terrace and haul tracks.',
      },
      {
        label: 'Perimeter Rubble & Leachate',
        yoloClass: 'construction_debris',
        category: 'Construction Waste',
        riskLevel: 'Moderate',
        confidence: 84.7,
        areaSqm: 7600,
        bbox: { x: 64, y: 58, width: 24, height: 24 },
        notes: 'Inert demolition rubble lining eastern access road.',
      },
    ],
  },
  {
    id: 'varanasi-shivpur',
    label: 'Varanasi · Shivpur Riverbank Corridor',
    cityMatch: 'Varanasi',
    location: 'Shivpur Bypass Overpass',
    url: '/src/assets/images/sat_varanasi_riverbank_1796221441266.jpg',
    sampleModel: 'YOLOv8x-Waste (Corridor Preview)',
    sampleRegions: [
      {
        label: 'Highway Roadside Tipping',
        yoloClass: 'open_dump',
        category: 'Open Garbage Dumps',
        riskLevel: 'Critical',
        confidence: 90.4,
        areaSqm: 8900,
        bbox: { x: 26, y: 36, width: 32, height: 28 },
        notes: 'Unregulated roadside dumping along embankment.',
      },
    ],
  },
  {
    id: 'drone-riverbank-uav',
    label: 'UAV Drone · Urban Riverfront Plastic Hotspot',
    cityMatch: 'Kanpur',
    location: 'Riverfront Ward Drone Survey',
    url: '/src/assets/images/drone_waste_survey_india_1796230871837.jpg',
    sampleModel: 'YOLOv8-UAV (Drone Preview)',
    sampleRegions: [
      {
        label: 'Dense Riverfront Plastic Mat',
        yoloClass: 'plastic_waste',
        category: 'Plastic Waste',
        riskLevel: 'Critical',
        confidence: 93.8,
        areaSqm: 4600,
        bbox: { x: 18, y: 26, width: 44, height: 42 },
        notes: 'High-resolution UAV detection of bottle & film accumulation.',
      },
      {
        label: 'Mixed Organic & Packaging Pile',
        yoloClass: 'open_dump',
        category: 'Open Garbage Dumps',
        riskLevel: 'Moderate',
        confidence: 87.3,
        areaSqm: 2900,
        bbox: { x: 64, y: 40, width: 24, height: 30 },
        notes: 'Secondary riverbank accumulation pocket.',
      },
    ],
  },
  {
    id: 'drone-nadir-landfill',
    label: 'UAV Drone · Nadir Landfill Orthophoto Scan',
    cityMatch: 'Mumbai',
    location: 'Deonar / Perimeter Terrace Scan',
    url: '/src/assets/images/drone_thermal_landfill_scan_1796230872168.jpg',
    sampleModel: 'YOLOv8-UAV (Nadir Preview)',
    sampleRegions: [
      {
        label: 'Compacted Landfill Cell',
        yoloClass: 'landfill_mound',
        category: 'Landfill Areas',
        riskLevel: 'Landfill',
        confidence: 95.4,
        areaSqm: 22400,
        bbox: { x: 22, y: 18, width: 48, height: 46 },
        notes: 'Nadir orthomosaic cell boundary and compaction face.',
      },
      {
        label: 'Industrial Drum & Sludge Zone',
        yoloClass: 'industrial_waste',
        category: 'Industrial Waste',
        riskLevel: 'Critical',
        confidence: 89.2,
        areaSqm: 5100,
        bbox: { x: 12, y: 66, width: 28, height: 22 },
        notes: 'Requires hazmat & leachate containment verification.',
      },
    ],
  },
];

const PYTHON_YOLO_SNIPPET = `# FastAPI + Ultralytics YOLOv8 reference server (run on GPU/Colab/Cloud Run)
from fastapi import FastAPI, UploadFile, File
from ultralytics import YOLO
import cv2, numpy as np, base64

app = FastAPI()
model = YOLO("best.pt")  # Your waste-trained YOLOv8/YOLO11 weights

@app.post("/detect")
async def detect(file: UploadFile = File(...)):
    img_bytes = await file.read()
    img = cv2.imdecode(np.frombuffer(img_bytes, np.uint8), cv2.IMREAD_COLOR)
    h, w = img.shape[:2]
    res = model.predict(img, conf=0.25)[0]

    detections = []
    for box in res.boxes:
        x1, y1, x2, y2 = box.xyxy[0].tolist()
        detections.append({
            "class_name": model.names[int(box.cls[0])],
            "confidence": float(box.conf[0]),
            "bbox": [x1, y1, x2, y2],
        })

    plotted = res.plot()  # Generates annotated YOLO output image
    _, buf = cv2.imencode(".png", plotted)
    return {
        "model_name": "YOLOv8-Waste (best.pt)",
        "image_width": w,
        "image_height": h,
        "detections": detections,
        "annotated_image_base64": base64.b64encode(buf).decode("utf-8"),
    }`;

const RISK_STYLES: Record<string, { stroke: string; fill: string; text: string }> = {
  Critical: { stroke: '#ef4444', fill: 'rgba(239, 68, 68, 0.20)', text: 'text-rose-400' },
  Landfill: { stroke: '#a855f7', fill: 'rgba(168, 85, 247, 0.20)', text: 'text-purple-400' },
  Moderate: { stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.20)', text: 'text-amber-400' },
  Low: { stroke: '#10b981', fill: 'rgba(16, 185, 129, 0.20)', text: 'text-emerald-400' },
};

export function SatelliteAnalysisView({
  cities,
  user,
  onRequireAuth,
  onSavedDetection,
  notify,
}: SatelliteAnalysisViewProps) {
  const [selectedCityId, setSelectedCityId] = useState<number>(cities[0]?.id ?? 1);
  const [locationName, setLocationName] = useState<string>('Bairiya / Ramachak Riverbank');
  const [selectedPresetUrl, setSelectedPresetUrl] = useState<string>(SAMPLE_PRESETS[0].url);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>(SAMPLE_PRESETS[0].url);
  const [mode, setMode] = useState<'gemini' | 'yolo' | 'demo'>('gemini');
  const [outputView, setOutputView] = useState<'yolo-pic' | 'interactive'>('yolo-pic');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [activeRegionIdx, setActiveRegionIdx] = useState<number | null>(null);
  const [recentAnalyses, setRecentAnalyses] = useState<any[]>([]);
  const [yoloStatus, setYoloStatus] = useState<{
    configured: boolean;
    apiKeyConfigured?: boolean;
    endpointHost: string | null;
    provider?: 'roboflow' | 'custom-yolo' | 'none';
    modelLabel: string;
  }>({ configured: false, apiKeyConfigured: false, endpointHost: null, provider: 'none', modelLabel: 'External YOLOv8 / Roboflow' });
  const [showYoloGuide, setShowYoloGuide] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  useEffect(() => {
    if (cities.length && !cities.some((c) => c.id === selectedCityId)) {
      setSelectedCityId(cities[0].id);
    }
  }, [cities, selectedCityId]);

  const loadRecentAnalyses = () => {
    apiFetch<{ analyses: any[] }>('/api/analyses')
      .then((res) => setRecentAnalyses(res.analyses))
      .catch(() => {});
  };

  const refreshYoloStatus = (autoSwitch = false) => {
    apiFetch<{
      configured: boolean;
      apiKeyConfigured?: boolean;
      endpointHost: string | null;
      provider?: 'roboflow' | 'custom-yolo' | 'none';
      modelLabel: string;
    }>('/api/yolo/status')
      .then((st) => {
        setYoloStatus(st);
        if (autoSwitch && st.configured) {
          setMode('yolo');
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadRecentAnalyses();
    refreshYoloStatus(true);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPEG, PNG, or WebP satellite image.');
      return;
    }
    setError(null);
    setUploadedFile(file);
    setSelectedPresetUrl('');
    const objUrl = URL.createObjectURL(file);
    setPreviewUrl(objUrl);
    setResult(null);
  };

  const handleSelectPreset = (preset: YoloGalleryPreset) => {
    setUploadedFile(null);
    setSelectedPresetUrl(preset.url);
    setPreviewUrl(preset.url);
    setLocationName(preset.location);
    const matchedCity = cities.find((c) => c.name.toLowerCase() === preset.cityMatch.toLowerCase());
    if (matchedCity) setSelectedCityId(matchedCity.id);
    setResult(null);
    setError(null);
  };

  const handleRunAnalysis = async () => {
    setError(null);
    setAnalyzing(true);
    setActiveRegionIdx(null);
    try {
      const formData = new FormData();
      formData.append('cityId', String(selectedCityId));
      formData.append('locationName', locationName.trim() || 'Target Orbital Sector');
      formData.append('mode', mode);
      if (uploadedFile) {
        formData.append('image', uploadedFile);
      } else if (selectedPresetUrl) {
        formData.append('presetImageUrl', selectedPresetUrl);
      } else {
        throw new Error('Select a sample satellite image or upload an image file.');
      }

      const data = await apiFetch<AnalysisResponse>('/api/analyze', {
        method: 'POST',
        body: formData,
      });
      setResult(data);
      setOutputView('yolo-pic');
      loadRecentAnalyses();
      notify(
        data.isSimulated
          ? 'Demo YOLO simulation completed (clearly labeled simulated output).'
          : `${mode === 'yolo' ? 'YOLOv8 Endpoint' : 'Gemini Vision AI'} generated ${data.detectedRegions.length} YOLO bounding box(es).`,
        'success'
      );
    } catch (err: any) {
      setError(err.message || 'Analysis failed.');
      if (mode === 'yolo' && !yoloStatus.configured) {
        setShowYoloGuide(true);
      }
      notify(err.message || 'Satellite analysis failed.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCopySnippet = () => {
    navigator.clipboard?.writeText(PYTHON_YOLO_SNIPPET).then(() => {
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1800);
      notify('Python FastAPI YOLOv8 server snippet copied.', 'info');
    });
  };

  const handleSaveToHotspots = async () => {
    if (!result) return;
    if (!user) {
      onRequireAuth();
      notify('Please sign in to persist detections to the geospatial hotspot database.', 'info');
      return;
    }
    setSaving(true);
    try {
      const city = cities.find((c) => c.id === selectedCityId);
      const baseLat = city?.latitude ?? 25.5941;
      const baseLng = city?.longitude ?? 85.1376;

      const primaryRegion: DetectedWasteRegion | undefined = result.detectedRegions[0];
      const offsetLat = (Math.random() - 0.5) * 0.03;
      const offsetLng = (Math.random() - 0.5) * 0.03;

      await apiFetch('/api/detections', {
        method: 'POST',
        body: JSON.stringify({
          cityId: selectedCityId,
          title: `${locationName} — ${primaryRegion?.label || 'AI Satellite Detection'}`,
          category: primaryRegion?.category || 'Mixed Waste',
          riskLevel: primaryRegion?.riskLevel || 'Moderate',
          latitude: Number((baseLat + offsetLat).toFixed(5)),
          longitude: Number((baseLng + offsetLng).toFixed(5)),
          confidenceScore: result.overallConfidence,
          affectedAreaSqm: result.totalEstimatedAreaSqm,
          notes: result.environmentalSummary,
          isSimulated: result.isSimulated,
          imageUrl: result.annotatedImageUrl || result.imageUrl,
        }),
      });
      onSavedDetection();
      notify('Analysis saved to SQLite Waste_Detections & Smart Waste Map.', 'success');
    } catch (err: any) {
      notify(err.message || 'Failed to save detection.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const activePreset = SAMPLE_PRESETS.find((p) => p.url === selectedPresetUrl && !uploadedFile);
  const displayRegions = result ? result.detectedRegions : activePreset?.sampleRegions || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            AI Satellite & YOLO Waste Detection Lab
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Run Gemini Vision AI, connect a custom Python YOLOv8/YOLO11 server, and export annotated YOLO bounding-box output pictures.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMode('gemini')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'gemini'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Gemini Vision AI</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('yolo');
                if (!yoloStatus.configured) setShowYoloGuide(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'yolo'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>YOLOv8 Endpoint</span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                  yoloStatus.configured
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : mode === 'yolo'
                    ? 'bg-slate-900/40 text-amber-200'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
              >
                {yoloStatus.configured ? 'Connected' : 'Setup Needed'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMode('demo')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'demo'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Demo Simulation
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowYoloGuide((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors"
          >
            <Info className="w-3.5 h-3.5" />
            <span>YOLO Setup Guide</span>
            {showYoloGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Collapsible Setup Checklist explaining what works automatically vs where user configuration is needed */}
      {showYoloGuide && (
        <div className="rounded-xl border border-cyan-500/30 bg-white dark:bg-[#0D1526] p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-500" />
                <span>YOLOv8 / Roboflow Integration Status & Setup Guide</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Current Endpoint Status:{' '}
                <strong className={yoloStatus.configured ? 'text-emerald-500' : 'text-amber-500'}>
                  {yoloStatus.configured
                    ? `Connected (${yoloStatus.endpointHost} · ${yoloStatus.apiKeyConfigured ? 'API Key Loaded' : 'No Key'})`
                    : 'Not Configured in Running Server — Verify Secret Names (YOLO_INFERENCE_URL, YOLO_API_KEY) & Restart'}
                </strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start">
              <button
                type="button"
                onClick={() => refreshYoloStatus(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Status</span>
              </button>
              <button
                type="button"
                onClick={handleCopySnippet}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500 transition-colors"
              >
                {copiedSnippet ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSnippet ? 'Copied Python Server' : 'Copy Python FastAPI Code'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="space-y-3">
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 p-3.5">
                <div className="font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
                  Already Ready Inside NEURONEX (No Extra Work Needed)
                </div>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                  <li>
                    <strong>YOLO Annotated Output Images (.png):</strong> Every scan draws YOLO class tags (
                    <code>open_dump</code>, <code>plastic_waste</code>, <code>landfill_mound</code>), confidence scores, and boxes onto a downloadable PNG picture.
                  </li>
                  <li>
                    <strong>Gemini Vision AI Mode:</strong> Works immediately out of the box on any uploaded drone/satellite frame to produce structured bounding boxes.
                  </li>
                  <li>
                    <strong>Backend YOLO Webhook Adapter:</strong> Automatically accepts standard Ultralytics <code>detections</code>, Roboflow <code>predictions</code>, and optional server-rendered <code>annotated_image_base64</code> images.
                  </li>
                </ul>
              </div>

              <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-3.5">
                <div className="font-semibold text-amber-700 dark:text-amber-300 mb-1">
                  Where Your Own Work / Setup Is Needed (For Custom Python YOLOv8)
                </div>
                <ol className="space-y-1.5 text-slate-600 dark:text-slate-300 list-decimal pl-4">
                  <li>
                    <strong>Train or Provide Weights (<code>best.pt</code>):</strong> Train Ultralytics YOLOv8/YOLO11 on your waste dataset (e.g., TACO, TrashNet, or local UAV drone imagery) or pick a hosted Roboflow waste model.
                  </li>
                  <li>
                    <strong>Host the Python Inference API:</strong> Deploy the FastAPI snippet on the right (on Google Colab + ngrok, HuggingFace Spaces, Render, or Cloud Run) because this Node.js app cannot run Python PyTorch weights locally.
                  </li>
                  <li>
                    <strong>Set Environment Secrets:</strong> Open AI Studio <strong>Settings → Secrets</strong> and add{' '}
                    <code>YOLO_INFERENCE_URL</code> (e.g. <code>https://your-yolo-host/detect</code>) and optional{' '}
                    <code>YOLO_API_KEY</code>.
                  </li>
                </ol>
              </div>
            </div>

            <div className="rounded-lg bg-slate-950 border border-slate-800 p-3.5 overflow-x-auto">
              <div className="text-[11px] font-mono text-cyan-400 mb-2">
                Python Ultralytics YOLOv8 Endpoint Contract (POST /detect)
              </div>
              <pre className="text-[11px] font-mono text-slate-300 leading-relaxed whitespace-pre">
                {PYTHON_YOLO_SNIPPET}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Controls & Upload Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Target Monitored City
            </label>
            <select
              value={selectedCityId}
              onChange={(e) => setSelectedCityId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}, {c.state}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Sector / Location Name
            </label>
            <input
              type="text"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="e.g., Bairiya Riverbank Sector"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Upload Satellite or Drone Image (JPEG / PNG / WebP)
            </label>
            <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 bg-slate-50 dark:bg-slate-900/60 p-4 cursor-pointer transition-colors text-center">
              <Upload className="w-5 h-5 text-emerald-500 mb-1.5" />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {uploadedFile ? uploadedFile.name : 'Choose satellite or aerial image'}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Max 10 MB · Generates downloadable YOLO output image
              </span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} className="hidden" />
            </label>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Or Select Sentinel-2 / UAV Drone Imagery
            </div>
            <div className="space-y-1.5">
              {SAMPLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs border transition-colors flex items-center gap-2.5 ${
                    selectedPresetUrl === preset.url && !uploadedFile
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  <img
                    src={preset.url}
                    alt={preset.label}
                    referrerPolicy="no-referrer"
                    className="w-11 h-8 rounded object-cover shrink-0 bg-slate-900 border border-slate-300/30 dark:border-slate-700"
                  />
                  <span className="truncate">{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleRunAnalysis}
            disabled={analyzing}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-3 text-sm font-semibold text-white transition-colors"
          >
            <ScanSearch className="w-4 h-4" />
            <span>
              {analyzing
                ? 'Running Detection Pipeline...'
                : mode === 'yolo'
                ? 'Run Custom YOLOv8 Endpoint'
                : mode === 'demo'
                ? 'Run Demo YOLO Simulation'
                : 'Analyze & Generate YOLO Output'}
            </span>
          </button>
        </div>

        {/* Visual Comparison Viewport */}
        <div className="lg:col-span-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Original Satellite Frame */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Original Input Frame
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Optical / UAV RGB
                </span>
              </div>
              <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-slate-900 border border-slate-800">
                <img
                  src={previewUrl}
                  alt="Original satellite imagery input"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* YOLO Annotated Output Picture */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    YOLO Annotated Output Picture
                  </span>
                  <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                    {result
                      ? result.annotatedImageUrl
                        ? 'Python YOLOv8 Server Pic'
                        : result.isSimulated
                        ? 'Simulated YOLO Box Output'
                        : 'Live Gemini + YOLO Box Output'
                      : activePreset
                      ? 'Preset YOLO Sample Preview (Run Scan to Update)'
                      : 'Awaiting Scan'}
                  </div>
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setOutputView('yolo-pic')}
                    className={`px-2 py-1 rounded-md font-medium transition-colors ${
                      outputView === 'yolo-pic'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    YOLO Output Pic
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutputView('interactive')}
                    className={`px-2 py-1 rounded-md font-medium transition-colors ${
                      outputView === 'interactive'
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Interactive Boxes
                  </button>
                </div>
              </div>

              {outputView === 'yolo-pic' ? (
                <div className="relative">
                  <YoloAnnotatedCanvas
                    imageUrl={result?.imageUrl || previewUrl}
                    regions={displayRegions}
                    annotatedImageUrl={result?.annotatedImageUrl}
                    title={result ? `${result.cityName} — ${result.locationName}` : activePreset?.label || locationName}
                    modelLabel={result ? result.modelUsed : activePreset?.sampleModel || 'YOLO-Waste'}
                    activeRegionIdx={activeRegionIdx}
                  />
                  {analyzing && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center rounded-lg bg-slate-950/60 backdrop-blur-[2px]">
                      <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                      <span className="mt-2 text-xs font-mono text-emerald-300">
                        Detecting YOLO bounding boxes...
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-slate-950 border border-slate-800">
                  <img
                    src={result?.imageUrl || previewUrl}
                    alt="AI waste detection overlay"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${analyzing ? 'opacity-50' : ''}`}
                  />
                  {analyzing && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/50 backdrop-blur-[2px]">
                      <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                      <span className="mt-2 text-xs font-mono text-emerald-300">
                        Scanning multispectral textures...
                      </span>
                    </div>
                  )}

                  {displayRegions.map((reg, idx) => {
                    const st = RISK_STYLES[reg.riskLevel] || RISK_STYLES.Moderate;
                    const highlighted = activeRegionIdx === null || activeRegionIdx === idx;
                    return (
                      <div
                        key={idx}
                        onMouseEnter={() => setActiveRegionIdx(idx)}
                        onMouseLeave={() => setActiveRegionIdx(null)}
                        style={{
                          left: `${reg.bbox.x}%`,
                          top: `${reg.bbox.y}%`,
                          width: `${reg.bbox.width}%`,
                          height: `${reg.bbox.height}%`,
                          borderColor: st.stroke,
                          backgroundColor: st.fill,
                          opacity: highlighted ? 1 : 0.35,
                        }}
                        className="absolute border-2 rounded transition-opacity cursor-pointer"
                      >
                        <div
                          style={{ backgroundColor: st.stroke }}
                          className="absolute -top-5 left-0 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-white whitespace-nowrap rounded-t"
                        >
                          {reg.yoloClass || reg.category} · {(reg.confidence / 100).toFixed(2)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Analysis Results Summary */}
          {result && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                    {result.mode} · {result.modelUsed}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                    {result.cityName} — {result.locationName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleSaveToHotspots}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Result to Map & DB'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Regions Detected</div>
                  <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {result.detectedRegions.length}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Overall Confidence</div>
                  <div className="text-xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {result.overallConfidence.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Affected Area</div>
                  <div className="text-xl font-mono font-bold tabular-nums text-cyan-600 dark:text-cyan-400 mt-0.5">
                    {Math.round(result.totalEstimatedAreaSqm).toLocaleString()} m²
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Landfill Expansion</div>
                  <div className="text-sm font-semibold mt-1 flex items-center gap-1">
                    {result.landfillExpansionDetected ? (
                      <span className="text-rose-500">▲ Expansion Flagged</span>
                    ) : (
                      <span className="text-emerald-500">● Stable Perimeter</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3.5 border border-slate-200 dark:border-slate-800">
                  <div className="font-semibold text-slate-900 dark:text-white mb-1">
                    Environmental Assessment
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {result.environmentalSummary}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 mt-2">
                    <strong>Expansion Note:</strong> {result.landfillExpansionSummary}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3.5 border border-slate-200 dark:border-slate-800">
                  <div className="font-semibold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Recommended Municipal Action</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {result.recommendedAction}
                  </p>
                </div>
              </div>

              {/* Detected Regions Table */}
              {result.detectedRegions.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2 pr-3 font-medium">Region Label</th>
                        <th className="py-2 pr-3 font-medium">Category</th>
                        <th className="py-2 pr-3 font-medium">Severity</th>
                        <th className="py-2 pr-3 font-medium text-right">Est. Area</th>
                        <th className="py-2 font-medium text-right">Confidence</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                      {result.detectedRegions.map((reg, idx) => (
                        <tr
                          key={idx}
                          onMouseEnter={() => setActiveRegionIdx(idx)}
                          onMouseLeave={() => setActiveRegionIdx(null)}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-2 pr-3 font-medium text-slate-900 dark:text-slate-100">
                            {reg.label}
                          </td>
                          <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{reg.category}</td>
                          <td className="py-2 pr-3 font-medium text-slate-700 dark:text-slate-200">{reg.riskLevel}</td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {Math.round(reg.areaSqm).toLocaleString()} m²
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                            {reg.confidence.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* YOLO Sample Output Gallery */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  YOLO Annotated Detection Gallery (Satellite & UAV Drone Outputs)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Preview pre-annotated YOLO bounding-box images across Indian dumping yards and click any card to load & inspect.
                </p>
              </div>
              <span className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 shrink-0">
                4 Annotated Frames
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[SAMPLE_PRESETS[0], SAMPLE_PRESETS[2], SAMPLE_PRESETS[4], SAMPLE_PRESETS[5]].map((preset) => (
                <div
                  key={preset.id}
                  onClick={() => handleSelectPreset(preset)}
                  className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                    selectedPresetUrl === preset.url && !uploadedFile
                      ? 'border-emerald-500 bg-emerald-500/5'
                      : 'border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 bg-slate-50/70 dark:bg-slate-900/40'
                  }`}
                >
                  <YoloAnnotatedCanvas
                    imageUrl={preset.url}
                    regions={preset.sampleRegions}
                    compact
                    showDownload={false}
                    title={preset.label}
                    modelLabel={preset.sampleModel}
                  />
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {preset.label}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {preset.sampleRegions.length} boxes · {preset.sampleModel}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                      Inspect →
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Saved AI_Analysis History */}
          {recentAnalyses.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Recent Satellite AI Analyses Log
              </h3>
              <div className="space-y-2">
                {recentAnalyses.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs py-2 border-b last:border-b-0 border-slate-200/70 dark:border-slate-800/70"
                  >
                    <div>
                      <span className="font-medium text-slate-900 dark:text-slate-100">{item.city_name}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-600 dark:text-slate-300">{item.mode}</span>
                    </div>
                    <div className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {Math.round(item.total_affected_sqm).toLocaleString()} m² · {Number(item.confidence_avg).toFixed(1)}% · {item.created_at}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
