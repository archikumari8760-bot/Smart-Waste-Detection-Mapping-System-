# Neuronex — AI-Powered Satellite-Based Smart Waste Detection & Mapping System

> **"Intelligence from Space. Solutions for Earth."**

## Overview
Neuronex is a full-stack geospatial smart-city intelligence platform built for municipal corporations, environmental researchers, and urban administrators to detect illegal dumping sites, monitor landfill expansion, compare historical satellite imagery, and coordinate cleanup responses across **Patna (Bihar)**, **Delhi NCR**, and **Varanasi (Uttar Pradesh)**.

## Key Features
- **Home & 6-Step Pipeline**: Orbital showcase, live telemetry KPI strip, and end-to-end satellite detection workflow.
- **Intelligence Dashboard**: 6 real-time KPI cards, monthly accumulation curves, city comparisons, severity distribution, and recent detection logs.
- **AI Satellite Image Analysis**: Upload satellite/aerial imagery or test Sentinel-2 sample presets using server-side **Gemini Vision AI (`gemini-4-hydrogen`)** with bounding-box overlays, confidence scoring, area estimation, and clearly labeled Demo Simulation mode.
- **Interactive Smart Waste Map**: Full-viewport Leaflet map with Satellite & Street tile switching, 5 color-coded severity markers (Green/Yellow/Red/Purple/Blue), city/category/risk filtering, search, and detail popups.
- **Geographical Monitoring**: Dedicated monitoring for Patna, Delhi, Varanasi + onboarding for additional Indian cities and remediation status updates.
- **AI Waste Hotspot Prediction**: Predicted hotspot corridor map and risk scoring distinguishing empirical historical growth from simulated spatial forecasts.
- **Before & After Satellite Comparison**: Interactive draggable comparison slider with area delta and boundary shift metrics.
- **Neuronex AI Assistant**: Conversational environmental assistant grounded in live SQLite telemetry.
- **Smart Alert & Notification System**: Severity-filtered alerts with authority acknowledgement and map jump.
- **Advanced Analytics**: Interactive Chart.js visualizations across accumulation, landfill growth, and category footprints.
- **Report Generation**: Create municipal action briefs, download formatted PDFs (`jsPDF`), export CSV archives, and copy shareable briefs.
- **Role-Based User Management**: Administrator first-run setup/claim, Municipal Authority, and Environmental Researcher accounts backed by `bcryptjs` + HMAC Bearer sessions.

## Installation & Running Locally
```bash
npm install
# Set GEMINI_API_KEY in environment or AI Studio Secrets panel
npm run dev
```
The server runs on `http://localhost:3000` with SQLite persistence stored in `data/neuronex.db`.
