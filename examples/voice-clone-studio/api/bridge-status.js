function resolveExternalUpstream(headerVal) {
  const raw =
    typeof headerVal === 'string'
      ? headerVal.trim()
      : (process.env.VOICESTUDIO_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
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
    res.status(200).json({
      reachable: false,
      upstream: 'Bulut Demo Ortami',
      reason:
        'Bulut dagitiminda Etkilesimli Demo Modu aktif. Kendi uzak VoiceStudio sunucunuzu baglamak icin Baglanti Ayarlarindan HTTPS adresini girebilirsiniz.',
    });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const upstreamRes = await fetch(`${targetBase}/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const text = await upstreamRes.text();
    let parsed = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // keep raw
    }
    res.status(200).json({
      reachable: upstreamRes.status < 500,
      status: upstreamRes.status,
      upstream: targetBase,
      health: parsed,
    });
  } catch (err) {
    res.status(200).json({
      reachable: false,
      upstream: targetBase,
      reason: err instanceof Error ? err.message : 'Baglanti kurulamadi',
    });
  } finally {
    clearTimeout(timer);
  }
}
