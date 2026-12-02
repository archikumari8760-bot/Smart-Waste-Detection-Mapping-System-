import { GoogleGenAI, Type } from '@google/genai';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length === 0) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets. Please set it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface DetectedWasteRegion {
  label: string;
  yoloClass?: string;
  category:
    | 'Plastic Waste'
    | 'Construction Waste'
    | 'Industrial Waste'
    | 'Open Garbage Dumps'
    | 'Landfill Areas'
    | 'Mixed Waste';
  riskLevel: 'Low' | 'Moderate' | 'Critical' | 'Landfill';
  confidence: number;
  areaSqm: number;
  bbox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  notes: string;
}

export interface SatelliteAnalysisOutput {
  modelUsed: string;
  detectedRegions: DetectedWasteRegion[];
  landfillExpansionDetected: boolean;
  landfillExpansionSummary: string;
  overallConfidence: number;
  totalEstimatedAreaSqm: number;
  environmentalSummary: string;
  recommendedAction: string;
}

export async function analyzeSatelliteImageWithGemini(params: {
  base64Data: string;
  mimeType: string;
  cityName: string;
  locationName: string;
}): Promise<SatelliteAnalysisOutput> {
  const ai = getGeminiClient();
  const modelName = 'gemini-4-hydrogen';

  const prompt = `You are a remote-sensing geospatial AI model analyzing overhead satellite/aerial imagery for solid waste accumulation, illegal open dumping, and landfill expansion in ${params.cityName} (Location: ${params.locationName}).

Carefully inspect the attached satellite image and identify visible waste accumulation zones, open garbage dumps, plastic debris clusters, construction rubble, industrial waste yards, or sanitary landfill boundaries.

Rules:
- For each distinct visible waste zone, output a bounding box in percentage coordinates (0 to 100) relative to image width (x, width) and height (y, height).
- Classify each zone into one of: 'Plastic Waste', 'Construction Waste', 'Industrial Waste', 'Open Garbage Dumps', 'Landfill Areas', 'Mixed Waste'.
- Assign riskLevel: 'Low', 'Moderate', 'Critical', or 'Landfill'.
- Provide realistic confidence (0-100) and estimated affected surface area in square meters (areaSqm).
- Assess whether landfill perimeter expansion or illegal dumping encroachment is visible.
- Provide a concise environmental impact summary and concrete municipal action recommendation.
- If the image appears clean with no visible waste, return an empty detectedRegions array and explain that no significant surface waste was detected.`;

  const response = await ai.models.generateContent({
    model: modelName,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.base64Data,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedRegions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                category: { type: Type.STRING },
                riskLevel: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
                areaSqm: { type: Type.NUMBER },
                bbox: {
                  type: Type.OBJECT,
                  properties: {
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    width: { type: Type.NUMBER },
                    height: { type: Type.NUMBER },
                  },
                  required: ['x', 'y', 'width', 'height'],
                },
                notes: { type: Type.STRING },
              },
              required: ['label', 'category', 'riskLevel', 'confidence', 'areaSqm', 'bbox', 'notes'],
            },
          },
          landfillExpansionDetected: { type: Type.BOOLEAN },
          landfillExpansionSummary: { type: Type.STRING },
          overallConfidence: { type: Type.NUMBER },
          totalEstimatedAreaSqm: { type: Type.NUMBER },
          environmentalSummary: { type: Type.STRING },
          recommendedAction: { type: Type.STRING },
        },
        required: [
          'detectedRegions',
          'landfillExpansionDetected',
          'landfillExpansionSummary',
          'overallConfidence',
          'totalEstimatedAreaSqm',
          'environmentalSummary',
          'recommendedAction',
        ],
      },
    },
  });

  const text = (response.text ?? '{}').trim();
  const parsed = JSON.parse(text);

  const validCategories = new Set([
    'Plastic Waste',
    'Construction Waste',
    'Industrial Waste',
    'Open Garbage Dumps',
    'Landfill Areas',
    'Mixed Waste',
  ]);
  const validRisks = new Set(['Low', 'Moderate', 'Critical', 'Landfill']);

  const regions: DetectedWasteRegion[] = Array.isArray(parsed.detectedRegions)
    ? parsed.detectedRegions.map((r: any) => ({
        label: String(r.label || 'Detected Waste Zone'),
        category: validCategories.has(r.category) ? r.category : 'Mixed Waste',
        riskLevel: validRisks.has(r.riskLevel) ? r.riskLevel : 'Moderate',
        confidence: Math.min(99.9, Math.max(10, Number(r.confidence || 82))),
        areaSqm: Math.max(50, Number(r.areaSqm || 1200)),
        bbox: {
          x: Math.min(92, Math.max(0, Number(r.bbox?.x ?? 20))),
          y: Math.min(92, Math.max(0, Number(r.bbox?.y ?? 20))),
          width: Math.min(98, Math.max(6, Number(r.bbox?.width ?? 25))),
          height: Math.min(98, Math.max(6, Number(r.bbox?.height ?? 25))),
        },
        notes: String(r.notes || 'Surface spectral anomaly detected.'),
      }))
    : [];

  return {
    modelUsed: modelName,
    detectedRegions: regions,
    landfillExpansionDetected: Boolean(parsed.landfillExpansionDetected),
    landfillExpansionSummary: String(parsed.landfillExpansionSummary || 'No active landfill boundary drift observed.'),
    overallConfidence: Number(parsed.overallConfidence || (regions.length ? regions[0].confidence : 92)),
    totalEstimatedAreaSqm: Number(
      parsed.totalEstimatedAreaSqm || regions.reduce((sum, item) => sum + item.areaSqm, 0)
    ),
    environmentalSummary: String(parsed.environmentalSummary || 'Satellite scan completed.'),
    recommendedAction: String(parsed.recommendedAction || 'Continue periodic satellite monitoring.'),
  };
}

export async function chatWithNeuronexAssistant(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  systemContext: string;
  roleScopeDescription: string;
}): Promise<{ reply: string; modelUsed: string }> {
  const ai = getGeminiClient();
  const modelName = 'gemini-4-hydrogen';

  const conversationSnippet = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'Neuronex AI'}: ${m.text}`)
    .join('\n');

  const fullPrompt = `${conversationSnippet ? `Previous conversation:\n${conversationSnippet}\n\n` : ''}User question: ${params.message}`;

  const response = await ai.models.generateContent({
    model: modelName,
    contents: fullPrompt,
    config: {
      systemInstruction: `You are "Neuronex AI", the Pan-India environmental and satellite geospatial intelligence assistant built by Team Neuronex ("ONE INDIA. ONE INTELLIGENT WASTE MONITORING NETWORK.").
Respect the user's current authorization scope: ${params.roleScopeDescription}.
Use ONLY the live authorized Pan-India SQLite database records provided below when citing states, districts, cities, municipal wards, officer contacts/helplines, factories, garbage collections, sensors, or rankings.
CRITICAL INTEGRITY RULES:
- Never fabricate telephone numbers, officer names, factory quantities, or statistics. If an officer's personal number/name is "Not Available" in the database, state "Not Available" and provide the verified official Municipal Helpline or Portal listed in the record.
- Clearly distinguish Demo Simulation / Estimated values from Verified Reports when citing metrics.
- Format responses cleanly using short paragraphs and plain bullet points (no raw markdown tables or code fences).

Authorized Pan-India Database Telemetry:
${params.systemContext}`,
    },
  });

  const reply = (response.text ?? '').trim();
  if (!reply) {
    throw new Error('Empty response received from Gemini AI.');
  }

  return { reply, modelUsed: modelName };
}
