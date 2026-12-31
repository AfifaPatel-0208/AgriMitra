// Vercel Serverless Function — protected Gemini proxy for AgriMitra online chat
// Keeps GEMINI_API_KEY strictly server-side (add it in Vercel Project Settings -> Env Vars).

interface ReqLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
  body?: unknown;
}

interface ResLike {
  status(code: number): ResLike;
  setHeader(name: string, value: string): ResLike;
  json(body: unknown): void;
}

const PER_IP_RPM = Number(process.env.RATE_LIMIT_PER_MINUTE || '10');
const PER_IP_COOLDOWN_MS = Number(process.env.PER_IP_COOLDOWN_SECONDS || '5') * 1000;
const CACHE_TTL_MS = Number(process.env.CACHE_TTL_SECONDS || '600') * 1000;

const ipBuckets = new Map<string, number[]>();
const ipLastHit = new Map<string, number>();
const responseCache = new Map<string, { expiresAt: number; payload: { answer: string; model: string; source: string } }>();

function getClientIp(req: ReqLike): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) return xff.split(',')[0].trim();
  if (Array.isArray(xff) && xff[0]) return xff[0].split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function makeCacheKey(crop?: string, diagnosis?: string, region?: string, question?: string): string {
  return [crop, diagnosis, region, question]
    .map((s) => (s || '').trim().toLowerCase().replace(/\s+/g, ' '))
    .join('|');
}

export default async function handler(req: ReqLike, res: ResLike) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).json({});
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ detail: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      detail: 'GEMINI_API_KEY is not configured in Vercel Environment Variables.',
    });
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
    question?: string;
    crop?: string;
    diagnosis?: string;
    regionLabel?: string;
  };
  const question = (body.question || '').trim();
  if (question.length < 2 || question.length > 1000) {
    return res.status(400).json({ detail: 'Question must be between 2 and 1000 characters.' });
  }

  // 1) Serve identical repeated questions from TTL cache (0 API calls)
  const now = Date.now();
  const cacheKey = makeCacheKey(body.crop, body.diagnosis, body.regionLabel, question);
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return res.status(200).json({ ...cached.payload, cached: true });
  }

  // 2) Per-IP cooldown + sliding-window RPM limit
  const ip = getClientIp(req);
  const last = ipLastHit.get(ip) || 0;
  const remainingMs = PER_IP_COOLDOWN_MS - (now - last);
  if (remainingMs > 0) {
    const retrySec = Math.max(1, Math.ceil(remainingMs / 1000));
    res.setHeader('Retry-After', String(retrySec));
    return res.status(429).json({
      detail: `Cooling down — please wait ${retrySec}s before asking again.`,
    });
  }

  const cutoff = now - 60_000;
  const hits = (ipBuckets.get(ip) || []).filter((ts) => ts > cutoff);
  if (hits.length >= PER_IP_RPM) {
    const retrySec = Math.max(1, Math.ceil((60_000 - (now - hits[0])) / 1000));
    res.setHeader('Retry-After', String(retrySec));
    return res.status(429).json({
      detail: `Too many requests — please wait ${retrySec}s or use your saved offline plan.`,
    });
  }
  hits.push(now);
  ipBuckets.set(ip, hits);
  ipLastHit.set(ip, now);

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const promptParts = [
    'You are AgriMitra, an agricultural assistant for Indian farmers.',
    'Give concise, practical, safety-first advice and advise consulting local KVK/agri-officers for severe outbreaks.',
  ];
  if (body.crop) promptParts.push(`Crop: ${body.crop}`);
  if (body.diagnosis) promptParts.push(`Offline model diagnosis: ${body.diagnosis}`);
  if (body.regionLabel) promptParts.push(`Region: ${body.regionLabel}`);
  promptParts.push(`Farmer question: ${question}`);

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  try {
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptParts.join('\n') }] }],
      }),
    });

    if (!upstream.ok) {
      return res.status(upstream.status === 429 ? 429 : 502).json({
        detail: 'Upstream Gemini service is temporarily busy. Please use your offline plan.',
      });
    }

    const data = (await upstream.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const answer =
      data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'No response returned.';
    const payload = { answer, model, source: 'gemini-vercel' };

    if (responseCache.size > 300) {
      const oldestKey = responseCache.keys().next().value;
      if (oldestKey) responseCache.delete(oldestKey);
    }
    responseCache.set(cacheKey, { expiresAt: now + CACHE_TTL_MS, payload });

    return res.status(200).json({ ...payload, cached: false });
  } catch {
    return res.status(502).json({
      detail: 'Could not reach Gemini right now. Please use your offline plan.',
    });
  }
}
