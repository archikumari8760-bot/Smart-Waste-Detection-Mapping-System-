import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { DetectedWasteRegion, SatelliteAnalysisOutput } from './gemini';

export interface YoloStatus {
  configured: boolean;
  apiKeyConfigured: boolean;
  endpointHost: string | null;
  provider: 'roboflow' | 'custom-yolo' | 'none';
  modelLabel: string;
}

export interface YoloAnalysisOutput extends SatelliteAnalysisOutput {
  annotatedImageUrl?: string | null;
}

function getRawYoloUrlFromEnv(): string {
  return (
    process.env.YOLO_INFERENCE_URL ||
    process.env.ROBOFLOW_INFERENCE_URL ||
    process.env.ROBOFLOW_MODEL_URL ||
    process.env.ROBOFLOW_URL ||
    process.env.YOLO_URL ||
    ''
  ).trim();
}

function getRawYoloApiKeyFromEnv(): string {
  return (
    process.env.YOLO_API_KEY ||
    process.env.ROBOFLOW_API_KEY ||
    process.env.ROBOFLOW_KEY ||
    process.env.YOLO_KEY ||
    ''
  ).trim();
}

function normalizeInferenceUrl(raw: string): URL | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }

    // If someone pasted a Roboflow Universe web URL like https://universe.roboflow.com/ws/project/model/2
    if (parsed.hostname === 'universe.roboflow.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      const modelIdx = parts.indexOf('model');
      if (modelIdx >= 1 && parts[modelIdx + 1]) {
        const projectSlug = parts[modelIdx - 1];
        const version = parts[modelIdx + 1];
        return new URL(`https://detect.roboflow.com/${projectSlug}/${version}`);
      }
    }

    return parsed;
  } catch {
    return null;
  }
}

export function getYoloStatus(): YoloStatus {
  const parsed = normalizeInferenceUrl(getRawYoloUrlFromEnv());
  const apiKeyConfigured = getRawYoloApiKeyFromEnv().length > 0;

  if (!parsed) {
    return {
      configured: false,
      apiKeyConfigured,
      endpointHost: null,
      provider: 'none',
      modelLabel: 'External YOLOv8 / Roboflow (Not Configured)',
    };
  }

  const isRoboflow = parsed.hostname.toLowerCase().includes('roboflow.com');
  return {
    configured: true,
    apiKeyConfigured: apiKeyConfigured || parsed.searchParams.has('api_key'),
    endpointHost: parsed.host,
    provider: isRoboflow ? 'roboflow' : 'custom-yolo',
    modelLabel: isRoboflow ? `Roboflow YOLO (${parsed.host})` : `External YOLOv8 (${parsed.host})`,
  };
}

function mapYoloClassToCategory(rawClass: string): {
  category: DetectedWasteRegion['category'];
  riskLevel: DetectedWasteRegion['riskLevel'];
} {
  const key = rawClass.toLowerCase();
  if (key.includes('plastic') || key.includes('bottle') || key.includes('poly') || key.includes('wrapper')) {
    return { category: 'Plastic Waste', riskLevel: 'Moderate' };
  }
  if (key.includes('landfill') || key.includes('mound') || key.includes('leachate')) {
    return { category: 'Landfill Areas', riskLevel: 'Landfill' };
  }
  if (key.includes('construction') || key.includes('rubble') || key.includes('debris') || key.includes('concrete')) {
    return { category: 'Construction Waste', riskLevel: 'Moderate' };
  }
  if (key.includes('industrial') || key.includes('chemical') || key.includes('sludge') || key.includes('hazard')) {
    return { category: 'Industrial Waste', riskLevel: 'Critical' };
  }
  if (
    key.includes('dump') ||
    key.includes('garbage') ||
    key.includes('trash') ||
    key.includes('litter') ||
    key.includes('rubbish')
  ) {
    return { category: 'Open Garbage Dumps', riskLevel: 'Critical' };
  }
  return { category: 'Mixed Waste', riskLevel: 'Moderate' };
}

function saveAnnotatedBase64Image(rawBase64: string, uploadDir: string): string | null {
  const cleaned = rawBase64.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/i, '').trim();
  if (!cleaned) return null;

  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length < 32 || buffer.length > 10 * 1024 * 1024) {
    return null;
  }

  let ext = '.png';
  const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (isJpeg) ext = '.jpg';
  else if (isWebp) ext = '.webp';
  else if (!isPng) return null;

  const resolvedBase = path.resolve(uploadDir);
  fs.mkdirSync(resolvedBase, { recursive: true });
  const filename = `yolo_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
  const targetPath = path.resolve(resolvedBase, filename);
  if (!targetPath.startsWith(resolvedBase + path.sep)) {
    return null;
  }

  fs.writeFileSync(targetPath, buffer);
  return `/uploads/${filename}`;
}

export async function analyzeWithYoloServer(params: {
  imageBuffer: Buffer;
  mimeType: string;
  cityName: string;
  locationName: string;
  uploadDir: string;
}): Promise<YoloAnalysisOutput> {
  const parsedUrl = normalizeInferenceUrl(getRawYoloUrlFromEnv());
  if (!parsedUrl) {
    throw new Error(
      'YOLO_INFERENCE_URL is not configured in server secrets. Add your Roboflow Hosted API URL or Python FastAPI /detect URL in Settings > Secrets and restart/reload.'
    );
  }

  const targetUrl = new URL(parsedUrl.toString());
  const apiKey = getRawYoloApiKeyFromEnv();
  const isRoboflow = targetUrl.hostname.toLowerCase().includes('roboflow.com');
  const isRoboflowWorkflow = isRoboflow && targetUrl.pathname.toLowerCase().includes('/workflows/');

  if (isRoboflow && apiKey && !targetUrl.searchParams.has('api_key') && !isRoboflowWorkflow) {
    targetUrl.searchParams.set('api_key', apiKey);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25000);

  let payload: any;
  try {
    let response: Response;

    if (isRoboflowWorkflow) {
      response = await fetch(targetUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          api_key: apiKey || targetUrl.searchParams.get('api_key') || '',
          inputs: {
            image: {
              type: 'base64',
              value: params.imageBuffer.toString('base64'),
            },
          },
        }),
        signal: controller.signal,
      });
    } else if (isRoboflow) {
      // Roboflow Hosted Inference API standard base64 POST
      response = await fetch(targetUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.imageBuffer.toString('base64'),
        signal: controller.signal,
      });
    } else {
      // Custom Python FastAPI/Flask Ultralytics endpoint (multipart/form-data)
      const form = new FormData();
      const ext = params.mimeType === 'image/png' ? 'png' : params.mimeType === 'image/webp' ? 'webp' : 'jpg';
      const blob = new Blob([new Uint8Array(params.imageBuffer)], { type: params.mimeType });
      form.append('file', blob, `satellite_frame.${ext}`);
      form.append('city', params.cityName);
      form.append('location', params.locationName);

      const headers: Record<string, string> = {};
      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
        headers['X-API-Key'] = apiKey;
      }

      response = await fetch(targetUrl.toString(), {
        method: 'POST',
        headers,
        body: form,
        signal: controller.signal,
      });
    }

    if (!response.ok) {
      const errorSnippet = await response.text().catch(() => '');
      throw new Error(
        `YOLO endpoint returned HTTP ${response.status}${errorSnippet ? `: ${errorSnippet.slice(0, 160)}` : ''}`
      );
    }

    payload = await response.json();
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('YOLO inference request timed out after 25 seconds.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  // Normalize Workflow nested predictions vs standard Roboflow vs Ultralytics FastAPI
  let workingPayload = payload;
  if (Array.isArray(payload?.outputs) && payload.outputs[0]) {
    const out0 = payload.outputs[0];
    workingPayload = out0?.predictions?.predictions ? out0.predictions : out0;
  }

  const imgWidth = Number(
    workingPayload?.image?.width || workingPayload?.image_width || workingPayload?.width || 1000
  );
  const imgHeight = Number(
    workingPayload?.image?.height || workingPayload?.image_height || workingPayload?.height || 750
  );

  const rawList: any[] = Array.isArray(workingPayload?.detections)
    ? workingPayload.detections
    : Array.isArray(workingPayload?.predictions)
    ? workingPayload.predictions
    : [];

  const detectedRegions: DetectedWasteRegion[] = rawList.slice(0, 40).map((item: any, index: number) => {
    const rawClass = String(item.class_name || item.class || item.label || `waste_zone_${index + 1}`);
    const mapped = mapYoloClassToCategory(rawClass);
    const rawConf = Number(item.confidence ?? item.score ?? 0.85);
    const confidence =
      rawConf <= 1 ? Number((rawConf * 100).toFixed(1)) : Math.min(99.9, Number(rawConf.toFixed(1)));

    let xPct = 15;
    let yPct = 15;
    let wPct = 24;
    let hPct = 22;

    if (Array.isArray(item.bbox) && item.bbox.length >= 4) {
      const [x1, y1, x2, y2] = item.bbox.map(Number);
      const isNormalized = x2 <= 1.05 && y2 <= 1.05 && x1 >= 0 && y1 >= 0;
      if (isNormalized) {
        xPct = x1 * 100;
        yPct = y1 * 100;
        wPct = Math.max(4, (x2 - x1) * 100);
        hPct = Math.max(4, (y2 - y1) * 100);
      } else {
        xPct = (x1 / Math.max(1, imgWidth)) * 100;
        yPct = (y1 / Math.max(1, imgHeight)) * 100;
        wPct = Math.max(4, ((x2 - x1) / Math.max(1, imgWidth)) * 100);
        hPct = Math.max(4, ((y2 - y1) / Math.max(1, imgHeight)) * 100);
      }
    } else if (item.bbox && typeof item.bbox === 'object') {
      xPct = Number(item.bbox.x ?? 15);
      yPct = Number(item.bbox.y ?? 15);
      wPct = Number(item.bbox.width ?? 24);
      hPct = Number(item.bbox.height ?? 22);
    } else if (typeof item.x === 'number' && typeof item.y === 'number') {
      const bw = Number(item.width || 120);
      const bh = Number(item.height || 100);
      xPct = ((item.x - bw / 2) / Math.max(1, imgWidth)) * 100;
      yPct = ((item.y - bh / 2) / Math.max(1, imgHeight)) * 100;
      wPct = (bw / Math.max(1, imgWidth)) * 100;
      hPct = (bh / Math.max(1, imgHeight)) * 100;
    }

    const clampedX = Math.max(0, Math.min(94, Number(xPct.toFixed(2))));
    const clampedY = Math.max(0, Math.min(94, Number(yPct.toFixed(2))));
    const clampedW = Math.max(5, Math.min(100 - clampedX, Number(wPct.toFixed(2))));
    const clampedH = Math.max(5, Math.min(100 - clampedY, Number(hPct.toFixed(2))));

    const estimatedAreaSqm = Number(
      item.area_sqm || Math.max(180, Math.round((clampedW / 100) * (clampedH / 100) * 48000))
    );

    return {
      label: `${rawClass} (YOLO #${index + 1})`,
      yoloClass: rawClass,
      category: mapped.category,
      riskLevel: mapped.riskLevel,
      confidence,
      areaSqm: estimatedAreaSqm,
      bbox: {
        x: clampedX,
        y: clampedY,
        width: clampedW,
        height: clampedH,
      },
      notes: `${isRoboflow ? 'Roboflow YOLO' : 'YOLOv8'} class "${rawClass}" at ${confidence.toFixed(1)}% confidence.`,
    };
  });

  const rawAnnotated =
    typeof workingPayload?.annotated_image_base64 === 'string'
      ? workingPayload.annotated_image_base64
      : typeof workingPayload?.annotatedImageBase64 === 'string'
      ? workingPayload.annotatedImageBase64
      : typeof payload?.outputs?.[0]?.output_image?.value === 'string'
      ? payload.outputs[0].output_image.value
      : null;

  const annotatedImageUrl = rawAnnotated ? saveAnnotatedBase64Image(rawAnnotated, params.uploadDir) : null;

  const avgConf = detectedRegions.length
    ? Number(
        (detectedRegions.reduce((acc, r) => acc + r.confidence, 0) / detectedRegions.length).toFixed(1)
      )
    : 0;
  const totalSqm = detectedRegions.reduce((acc, r) => acc + r.areaSqm, 0);
  const landfillDetected = detectedRegions.some(
    (r) => r.category === 'Landfill Areas' || r.riskLevel === 'Critical'
  );

  return {
    modelUsed: String(
      workingPayload?.model_name ||
        workingPayload?.model ||
        (isRoboflow ? `Roboflow YOLO (${targetUrl.host})` : 'External YOLOv8 Custom Weights')
    ),
    detectedRegions,
    landfillExpansionDetected: landfillDetected,
    landfillExpansionSummary: landfillDetected
      ? `YOLO object detector flagged ${detectedRegions.filter((r) => r.riskLevel === 'Critical' || r.category === 'Landfill Areas').length} high-priority surface dump/landfill cluster(s).`
      : 'No landfill boundary expansion flagged by external YOLO detector.',
    overallConfidence: avgConf || 90,
    totalEstimatedAreaSqm: totalSqm,
    environmentalSummary:
      detectedRegions.length > 0
        ? `${isRoboflow ? 'Roboflow YOLO' : 'External YOLOv8'} (${targetUrl.host}) detected ${detectedRegions.length} waste bounding box(es) across ${params.locationName}, covering ~${totalSqm.toLocaleString()} m².`
        : `${isRoboflow ? 'Roboflow YOLO' : 'External YOLOv8'} (${targetUrl.host}) completed scan with zero above-threshold waste bounding boxes.`,
    recommendedAction:
      detectedRegions.length > 0
        ? 'Dispatch municipal sanitation inspection unit to verify highest-confidence YOLO bounding boxes and initiate containment.'
        : 'Continue scheduled orbital/UAV monitoring passes.',
    annotatedImageUrl,
  };
}
