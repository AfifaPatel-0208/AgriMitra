// Vercel Serverless Function — acknowledges offline IndexedDB scan syncs.
// Note: Vercel serverless is stateless; scans remain persisted locally in IndexedDB.

interface ReqLike {
  method?: string;
  body?: unknown;
}

interface ResLike {
  status(code: number): ResLike;
  setHeader(name: string, value: string): ResLike;
  json(body: unknown): void;
}

export default function handler(req: ReqLike, res: ResLike) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).json({});
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ detail: 'Method not allowed' });
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
    scans?: unknown[];
  };
  const scans = Array.isArray(body.scans) ? body.scans : [];

  return res.status(200).json({
    syncedCount: scans.length,
    syncedAt: new Date().toISOString(),
    totalStored: scans.length,
    storage: 'vercel-serverless',
  });
}
