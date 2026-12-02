import type { Response } from 'express';

export interface LiveStreamEvent {
  type:
    | 'connected'
    | 'detection:created'
    | 'detection:updated'
    | 'report:created'
    | 'report:updated'
    | 'vehicle:gps'
    | 'sensor:reading'
    | 'collection:updated'
    | 'demo:pulse';
  timestamp: string;
  source: string;
  isSimulated: boolean;
  payload: Record<string, any>;
}

const clients = new Set<Response>();
let lastSyncTimestamp: string | null = null;
let liveHardwareFeedActive = false;

export function registerSseClient(res: Response) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  clients.add(res);

  const initEvent: LiveStreamEvent = {
    type: 'connected',
    timestamp: new Date().toISOString(),
    source: liveHardwareFeedActive ? 'Live Hardware & Municipal Stream' : 'Server SSE Ready (Awaiting Hardware Feed)',
    isSimulated: false,
    payload: {
      connectedClients: clients.size,
      liveHardwareFeedActive,
      lastSyncTimestamp,
    },
  };

  res.write(`event: ${initEvent.type}\ndata: ${JSON.stringify(initEvent)}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${new Date().toISOString()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      clients.delete(res);
    }
  }, 25000);

  res.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(res);
  });
}

export function broadcastLiveEvent(event: Omit<LiveStreamEvent, 'timestamp'>, markHardwareLive = false) {
  const full: LiveStreamEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  lastSyncTimestamp = full.timestamp;
  if (markHardwareLive && !event.isSimulated) {
    liveHardwareFeedActive = true;
  }

  const serialized = `event: ${full.type}\ndata: ${JSON.stringify(full)}\n\n`;
  for (const client of clients) {
    try {
      client.write(serialized);
    } catch {
      clients.delete(client);
    }
  }
}

export function getLiveStreamStatus() {
  return {
    connectedClients: clients.size,
    liveHardwareFeedActive,
    lastSyncTimestamp,
  };
}
