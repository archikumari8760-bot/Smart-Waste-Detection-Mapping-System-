import { useEffect, useRef } from 'react';
import {
  Chart,
  ChartConfiguration,
  registerables,
} from 'chart.js';

Chart.register(...registerables);

interface ChartCanvasProps {
  config: ChartConfiguration<any, any, any>;
  height?: number;
  darkMode: boolean;
}

export function ChartCanvas({ config, height = 260, darkMode }: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const textColor = darkMode ? '#94a3b8' : '#475569';
    const gridColor = darkMode ? 'rgba(51, 65, 85, 0.35)' : 'rgba(203, 213, 225, 0.6)';

    const themedOptions: any = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: textColor,
            font: { family: "'Plus Jakarta Sans', sans-serif", size: 12 },
            boxWidth: 10,
            usePointStyle: true,
          },
          ...(config.options?.plugins?.legend || {}),
        },
        tooltip: {
          backgroundColor: darkMode ? '#0f172a' : '#ffffff',
          titleColor: darkMode ? '#f8fafc' : '#0f172a',
          bodyColor: darkMode ? '#cbd5e1' : '#334155',
          borderColor: darkMode ? '#334155' : '#cbd5e1',
          borderWidth: 1,
          padding: 10,
          cornerRadius: 8,
        },
        ...(config.options?.plugins || {}),
      },
      scales:
        config.type === 'doughnut' || config.type === 'pie' || config.type === 'polarArea'
          ? undefined
          : {
              x: {
                ticks: { color: textColor, font: { family: "'IBM Plex Mono', monospace", size: 11 } },
                grid: { color: gridColor },
                ...(config.options?.scales?.x || {}),
              },
              y: {
                ticks: { color: textColor, font: { family: "'IBM Plex Mono', monospace", size: 11 } },
                grid: { color: gridColor },
                ...(config.options?.scales?.y || {}),
              },
            },
    };

    chartRef.current = new Chart(canvas, {
      ...config,
      options: {
        ...config.options,
        ...themedOptions,
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [config, darkMode]);

  return (
    <div style={{ height }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
