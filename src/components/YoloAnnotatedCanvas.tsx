import React, { useEffect, useRef, useState } from 'react';
import { Download, Eye, EyeOff, Layers } from 'lucide-react';
import { DetectedWasteRegion } from '../types';

interface YoloAnnotatedCanvasProps {
  imageUrl: string;
  regions: DetectedWasteRegion[];
  annotatedImageUrl?: string | null;
  title?: string;
  modelLabel?: string;
  activeRegionIdx?: number | null;
  compact?: boolean;
  showDownload?: boolean;
  className?: string;
}

export function getYoloClassSlug(region: DetectedWasteRegion): string {
  if (region.yoloClass && region.yoloClass.trim()) {
    return region.yoloClass.trim().toLowerCase().replace(/\s+/g, '_');
  }
  const cat = region.category.toLowerCase();
  if (cat.includes('plastic')) return 'plastic_waste';
  if (cat.includes('landfill')) return 'landfill_mound';
  if (cat.includes('open garbage')) return 'open_dump';
  if (cat.includes('construction')) return 'construction_debris';
  if (cat.includes('industrial')) return 'industrial_waste';
  return 'mixed_waste';
}

function getYoloBoxPalette(region: DetectedWasteRegion): { stroke: string; fill: string; text: string } {
  const slug = getYoloClassSlug(region);
  if (slug.includes('open_dump') || region.riskLevel === 'Critical') {
    return { stroke: '#ef4444', fill: 'rgba(239, 68, 68, 0.16)', text: '#ffffff' };
  }
  if (slug.includes('landfill') || region.riskLevel === 'Landfill') {
    return { stroke: '#a855f7', fill: 'rgba(168, 85, 247, 0.16)', text: '#ffffff' };
  }
  if (slug.includes('plastic')) {
    return { stroke: '#06b6d4', fill: 'rgba(6, 182, 212, 0.16)', text: '#04121d' };
  }
  if (slug.includes('construction')) {
    return { stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.16)', text: '#111827' };
  }
  if (slug.includes('industrial')) {
    return { stroke: '#ec4899', fill: 'rgba(236, 72, 153, 0.16)', text: '#ffffff' };
  }
  return { stroke: '#10b981', fill: 'rgba(16, 185, 129, 0.16)', text: '#04121d' };
}

export function YoloAnnotatedCanvas({
  imageUrl,
  regions,
  annotatedImageUrl,
  title = 'YOLO-Waste Detection Output',
  modelLabel = 'YOLOv8-Waste',
  activeRegionIdx = null,
  compact = false,
  showDownload = true,
  className = '',
}: YoloAnnotatedCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [preferServerImg, setPreferServerImg] = useState(Boolean(annotatedImageUrl));
  const [renderReady, setRenderReady] = useState(false);

  useEffect(() => {
    setPreferServerImg(Boolean(annotatedImageUrl));
  }, [annotatedImageUrl]);

  useEffect(() => {
    if (preferServerImg && annotatedImageUrl) {
      setRenderReady(true);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas || !imageUrl) return;
    let cancelled = false;

    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (cancelled) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const targetW = compact ? 640 : 960;
      const aspect = img.naturalHeight > 0 ? img.naturalHeight / img.naturalWidth : 0.75;
      const imgH = Math.round(targetW * aspect);
      const footerH = compact ? 0 : 34;

      canvas.width = targetW;
      canvas.height = imgH + footerH;

      // Draw base satellite/drone image
      ctx.drawImage(img, 0, 0, targetW, imgH);

      // Draw YOLO bounding boxes
      regions.forEach((reg, idx) => {
        const palette = getYoloBoxPalette(reg);
        const isHighlighted = activeRegionIdx === null || activeRegionIdx === idx;
        ctx.save();
        ctx.globalAlpha = isHighlighted ? 1 : 0.3;

        const bx = (reg.bbox.x / 100) * targetW;
        const by = (reg.bbox.y / 100) * imgH;
        const bw = Math.max(20, (reg.bbox.width / 100) * targetW);
        const bh = Math.max(20, (reg.bbox.height / 100) * imgH);

        // Semi-transparent interior mask
        ctx.fillStyle = palette.fill;
        ctx.fillRect(bx, by, bw, bh);

        // Main bounding rectangle
        ctx.strokeStyle = palette.stroke;
        ctx.lineWidth = compact ? 2 : 2.8;
        ctx.strokeRect(bx, by, bw, bh);

        // Tactical corner ticks
        const corner = Math.min(14, Math.min(bw, bh) * 0.28);
        ctx.lineWidth = compact ? 3 : 4;
        ctx.beginPath();
        // Top-left
        ctx.moveTo(bx, by + corner);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + corner, by);
        // Top-right
        ctx.moveTo(bx + bw - corner, by);
        ctx.lineTo(bx + bw, by);
        ctx.lineTo(bx + bw, by + corner);
        // Bottom-left
        ctx.moveTo(bx, by + bh - corner);
        ctx.lineTo(bx, by + bh);
        ctx.lineTo(bx + corner, by + bh);
        // Bottom-right
        ctx.moveTo(bx + bw - corner, by + bh);
        ctx.lineTo(bx + bw, by + bh);
        ctx.lineTo(bx + bw, by + bh - corner);
        ctx.stroke();

        // YOLO class + score tag
        if (showLabels) {
          const slug = getYoloClassSlug(reg);
          const confDecimal = (Math.min(99.9, reg.confidence) / 100).toFixed(2);
          const labelText = `${slug} ${confDecimal}`;
          const fontSize = compact ? 11 : 13;
          ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          const textMetrics = ctx.measureText(labelText);
          const padX = compact ? 6 : 8;
          const tagH = compact ? 18 : 22;
          const tagW = textMetrics.width + padX * 2;
          const tagY = by - tagH >= 2 ? by - tagH : by;

          ctx.fillStyle = palette.stroke;
          ctx.fillRect(bx, tagY, tagW, tagH);

          ctx.fillStyle = palette.text;
          ctx.textBaseline = 'middle';
          ctx.fillText(labelText, bx + padX, tagY + tagH / 2 + 0.5);
        }

        ctx.restore();
      });

      // Burn clean metadata strip into exported full-size YOLO image
      if (!compact && footerH > 0) {
        ctx.fillStyle = '#070E1A';
        ctx.fillRect(0, imgH, targetW, footerH);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, imgH + 0.5);
        ctx.lineTo(targetW, imgH + 0.5);
        ctx.stroke();

        ctx.fillStyle = '#34d399';
        ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textBaseline = 'middle';
        ctx.fillText(`NEURONEX YOLO OUTPUT · ${modelLabel}`, 14, imgH + footerH / 2);

        const rightInfo = `${regions.length} object(s) · ${title}`;
        const rightW = ctx.measureText(rightInfo).width;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(rightInfo, Math.max(260, targetW - rightW - 14), imgH + footerH / 2);
      }

      setRenderReady(true);
    };

    img.onerror = () => {
      if (!cancelled) setRenderReady(false);
    };

    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl, regions, annotatedImageUrl, preferServerImg, showLabels, activeRegionIdx, compact, modelLabel, title]);

  const handleDownloadPng = () => {
    if (preferServerImg && annotatedImageUrl) {
      const link = document.createElement('a');
      link.href = annotatedImageUrl;
      link.download = `neuronex-yolo-output-${Date.now()}.png`;
      link.click();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `neuronex-yolo-output-${Date.now()}.png`;
      link.click();
    } catch {
      // Fallback ignored if canvas tainted
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="relative rounded-lg overflow-hidden bg-slate-950 border border-slate-800">
        {preferServerImg && annotatedImageUrl ? (
          <img
            src={annotatedImageUrl}
            alt={title}
            referrerPolicy="no-referrer"
            className="w-full h-auto block object-contain"
          />
        ) : (
          <canvas
            ref={canvasRef}
            className="w-full h-auto block"
            aria-label={title}
          />
        )}

        {!renderReady && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 text-xs font-mono text-slate-400">
            Rendering YOLO boxes...
          </div>
        )}
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              disabled={Boolean(preferServerImg && annotatedImageUrl)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-emerald-500 disabled:opacity-40 transition-colors"
            >
              {showLabels ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showLabels ? 'Hide Box Labels' : 'Show Box Labels'}</span>
            </button>

            {annotatedImageUrl && (
              <button
                type="button"
                onClick={() => setPreferServerImg((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-medium text-cyan-700 dark:text-cyan-300 transition-colors"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{preferServerImg ? 'Switch to Interactive Canvas' : 'View Python Server Pic'}</span>
              </button>
            )}
          </div>

          {showDownload && (
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download YOLO Output (.png)</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
