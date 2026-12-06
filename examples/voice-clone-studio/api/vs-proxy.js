export const config = {
  api: {
    bodyParser: false,
  },
};

function resolveExternalUpstream(headerVal) {
  const raw =
    typeof headerVal === 'string'
      ? headerVal.trim()
      : (process.env.VOICESTUDIO_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    const h = parsed.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h.startsWith('127.') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.') ||
      h === 'metadata.google.internal'
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  const targetBase = resolveExternalUpstream(req.headers['x-voicestudio-upstream']);
  if (!targetBase) {
    res.status(503).json({
      detail: 'Uzak HTTPS VoiceStudio sunucu adresi yapilandirilmadi.',
      bridge_offline: true,
    });
    return;
  }

  const rawPath = Array.isArray(req.query.path)
    ? req.query.path.join('/')
    : String(req.query.path || '');
  const targetUrl = new URL(`/${rawPath.replace(/^\/+/, '')}`, targetBase);

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const bodyBuf = chunks.length > 0 ? Buffer.concat(chunks) : undefined;

  const forwardHeaders = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (!v) continue;
    const lower = k.toLowerCase();
    if (
      lower === 'host' ||
      lower === 'connection' ||
      lower === 'content-length' ||
      lower === 'x-voicestudio-upstream'
    ) {
      continue;
    }
    forwardHeaders[k] = Array.isArray(v) ? v.join(', ') : v;
  }

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: req.method || 'GET',
      headers: forwardHeaders,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : bodyBuf,
    });

    res.status(upstreamRes.status);
    upstreamRes.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (lower !== 'transfer-encoding' && lower !== 'content-encoding') {
        res.setHeader(key, val);
      }
    });
    const arrayBuf = await upstreamRes.arrayBuffer();
    res.send(Buffer.from(arrayBuf));
  } catch (err) {
    res.status(503).json({
      detail: err instanceof Error ? err.message : 'Uzak VoiceStudio sunucusuna erisilemedi.',
      bridge_offline: true,
    });
  }
}
