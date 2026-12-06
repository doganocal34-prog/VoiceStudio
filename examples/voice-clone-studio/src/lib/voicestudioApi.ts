import type {
  BridgeHealthStatus,
  ConnectionConfig,
  ConvertVoiceInput,
  CreateCloneProfileInput,
  GeneratedTake,
  GenerateSpeechInput,
  VoiceProfile,
  WatermarkDetectionResult,
} from '../types';
import {
  analyzeAudioBlob,
  type BuiltInSampleKey,
  convertVoiceDemoWav,
  getBuiltInDemoSampleUrl,
  inspectDemoWatermark,
  synthesizeDemoSpeechWav,
} from './audioDsp';

const CONFIG_STORAGE_KEY = 'sesklon_connection_config_v1';
const DEMO_PROFILES_STORAGE_KEY = 'sesklon_demo_profiles_v1';
const DEMO_HISTORY_STORAGE_KEY = 'sesklon_demo_history_v1';

export const DEFAULT_CONNECTION_CONFIG: ConnectionConfig = {
  mode: 'auto',
  customUpstreamUrl: '',
  apiKey: '',
  sharePin: '',
};

export const SUPPORTED_LANGUAGES = [
  { code: 'Auto', label: 'Otomatik Algila (646 Dil)' },
  { code: 'tr', label: 'Turkce (tr)' },
  { code: 'en', label: 'Ingilizce (en)' },
  { code: 'de', label: 'Almanca (de)' },
  { code: 'fr', label: 'Fransizca (fr)' },
  { code: 'es', label: 'Ispanyolca (es)' },
  { code: 'ar', label: 'Arapca (ar)' },
  { code: 'it', label: 'Italyanca (it)' },
  { code: 'ru', label: 'Rusca (ru)' },
  { code: 'pt', label: 'Portekizce (pt)' },
  { code: 'nl', label: 'Felemenkce (nl)' },
  { code: 'az', label: 'Azerbaycan Turkcesi (az)' },
  { code: 'ja', label: 'Japonca (ja)' },
  { code: 'ko', label: 'Korece (ko)' },
  { code: 'zh', label: 'Cince (zh)' },
] as const;

export const PERSONALITY_PRESETS = [
  { id: '', label: 'Dogal Referans Sadakati (Varsayilan)', instruct: '' },
  { id: 'news_anchor', label: 'Haber Spikeri — Net ve Otoriter', instruct: 'clear, articulate, broadcast' },
  { id: 'warm_narrator', label: 'Sicak Anlatici — Sesli Kitap & Belgesel', instruct: 'warm, calm, expressive' },
  { id: 'podcast_host', label: 'Podcast Sunucusu — Samimi ve Akici', instruct: 'conversational, natural' },
  { id: 'energetic', label: 'Enerjik Sunum — Tanitim & Reklam', instruct: 'energetic, bright' },
] as const;

export const INITIAL_DEMO_PROFILES: VoiceProfile[] = [
  {
    id: 'demo-selin-tr',
    name: 'Selin Kaya (Stüdyo Referans)',
    language: 'tr',
    ref_text: 'Merhaba, bu ses kaydı sıfır-örnekli ses klonlama kalitesini göstermek için stüdyo ortamında kaydedilmiştir.',
    instruct: 'warm, natural',
    personality: 'warm_narrator',
    kind: 'clone',
    audio_url: 'builtin:selin',
    consent_basis: 'speaker_permission',
    consent_attested_at: '2026-12-01T10:00:00Z',
    verified_own_voice: true,
    locked: true,
    created_at: 1764583200,
    isDemoSeed: true,
    demoAcoustic: {
      basePitchHz: 196,
      pitchShiftSemitones: 3,
      warmthDb: 3.5,
      presenceDb: 4.0,
      avatarGradient: 'from-rose-500 via-pink-500 to-amber-500',
      roleBadge: 'Doğrulanmış Stüdyo Sesi',
    },
  },
  {
    id: 'demo-emre-anchor',
    name: 'Emre Arslan (Haber & Belgesel)',
    language: 'tr',
    ref_text: 'Günün öne çıkan teknoloji gelişmeleriyle karşınızdayız; yerel yapay zekâ modelleri artık cihaz üzerinde çalışıyor.',
    instruct: 'clear, broadcast',
    personality: 'news_anchor',
    kind: 'clone',
    audio_url: 'builtin:emre',
    consent_basis: 'speaker_permission',
    consent_attested_at: '2026-12-02T14:30:00Z',
    verified_own_voice: true,
    locked: true,
    created_at: 1764685800,
    isDemoSeed: true,
    demoAcoustic: {
      basePitchHz: 118,
      pitchShiftSemitones: -4,
      warmthDb: 5.0,
      presenceDb: 3.0,
      avatarGradient: 'from-sky-500 via-indigo-500 to-violet-600',
      roleBadge: 'Yayın Spikeri',
    },
  },
  {
    id: 'demo-defne-story',
    name: 'Defne Yıldız (Sesli Kitap)',
    language: 'Auto',
    ref_text: 'Gece sessizce çökerken, uzak tepelerin ardındaki ışıklar birer birer parlamaya başlamıştı.',
    instruct: 'calm, storytelling',
    personality: 'warm_narrator',
    kind: 'clone',
    audio_url: 'builtin:defne',
    consent_basis: 'own_voice',
    consent_attested_at: '2026-12-03T18:15:00Z',
    verified_own_voice: false,
    locked: false,
    created_at: 1764785700,
    isDemoSeed: true,
    demoAcoustic: {
      basePitchHz: 178,
      pitchShiftSemitones: 2,
      warmthDb: 4.5,
      presenceDb: 2.2,
      avatarGradient: 'from-emerald-500 via-teal-500 to-cyan-600',
      roleBadge: 'Hikaye Anlatıcısı',
    },
  },
];

function hydrateDemoProfileUrls(profiles: VoiceProfile[]): VoiceProfile[] {
  return profiles.map((p) => {
    if (p.audio_url?.startsWith('builtin:')) {
      const key = p.audio_url.slice('builtin:'.length) as BuiltInSampleKey;
      if (key === 'selin' || key === 'emre' || key === 'defne') {
        return { ...p, audio_url: getBuiltInDemoSampleUrl(key) };
      }
    }
    if (p.audio_url?.startsWith('/repo-samples/')) {
      const key: BuiltInSampleKey = p.id.includes('emre')
        ? 'emre'
        : p.id.includes('defne')
          ? 'defne'
          : 'selin';
      return { ...p, audio_url: getBuiltInDemoSampleUrl(key) };
    }
    return p;
  });
}

export function loadConnectionConfig(): ConnectionConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONNECTION_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ConnectionConfig>;
    return {
      mode: parsed.mode === 'live' || parsed.mode === 'demo' ? parsed.mode : 'auto',
      customUpstreamUrl: typeof parsed.customUpstreamUrl === 'string' ? parsed.customUpstreamUrl : '',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      sharePin: typeof parsed.sharePin === 'string' ? parsed.sharePin : '',
    };
  } catch {
    return DEFAULT_CONNECTION_CONFIG;
  }
}

export function saveConnectionConfig(cfg: ConnectionConfig): void {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

function buildBridgeHeaders(cfg: ConnectionConfig): Record<string, string> {
  const headers: Record<string, string> = {};
  if (cfg.customUpstreamUrl.trim()) {
    headers['X-VoiceStudio-Upstream'] = cfg.customUpstreamUrl.trim();
  }
  if (cfg.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${cfg.apiKey.trim()}`;
  }
  if (cfg.sharePin.trim()) {
    headers['X-OmniVoice-Pin'] = cfg.sharePin.trim();
  }
  return headers;
}

export async function probeVoiceStudioBackend(
  cfg: ConnectionConfig,
): Promise<BridgeHealthStatus> {
  if (cfg.mode === 'demo') {
    return {
      reachable: false,
      activeMode: 'demo',
      upstream: cfg.customUpstreamUrl.trim() || 'Yerel VoiceStudio (:3900)',
      reason: 'Kullanici tarafindan Etkilesimli Demo Modu secildi.',
      engineName: 'OmniVoice Web DSP Simülasyonu',
    };
  }

  try {
    const res = await fetch('/vs-api/__bridge_status', {
      headers: buildBridgeHeaders(cfg),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      // Static cloud deployment fallback: if user entered an HTTPS VoiceStudio URL, probe it directly
      const directUrl = cfg.customUpstreamUrl.trim().replace(/\/+$/, '');
      if (/^https:\/\//i.test(directUrl)) {
        const directRes = await fetch(`${directUrl}/health`, {
          headers: buildBridgeHeaders(cfg),
        });
        if (directRes.ok) {
          return {
            reachable: true,
            activeMode: 'live',
            upstream: directUrl,
            status: directRes.status,
            engineName: 'VoiceStudio OmniVoice (Uzak HTTPS Sunucu)',
          };
        }
      }
      return {
        reachable: false,
        activeMode: cfg.mode === 'live' ? 'live' : 'demo',
        upstream: directUrl || 'Bulut Demo Ortami',
        reason:
          'Bulut dagitiminda Etkilesimli Demo Modu aktif. Kendi uzak VoiceStudio sunucunuzu baglamak icin Baglanti Ayarlarindan HTTPS adresini girebilirsiniz.',
        engineName: 'Etkilesimli Demo Motoru (Web Audio DSP)',
      };
    }

    const data = (await res.json()) as {
      reachable?: boolean;
      upstream?: string;
      status?: number;
      reason?: string;
      health?: Record<string, unknown>;
    };

    if (data.reachable) {
      return {
        reachable: true,
        activeMode: 'live',
        upstream: data.upstream || 'VoiceStudio (:3900)',
        status: data.status || 200,
        engineName: 'VoiceStudio OmniVoice (Canli Motor)',
      };
    }

    return {
      reachable: false,
      activeMode: cfg.mode === 'live' ? 'live' : 'demo',
      upstream: data.upstream || 'VoiceStudio (:3900)',
      reason:
        data.reason ||
        'VoiceStudio arka uc sunucusu su anda calismiyor; Etkilesimli Demo Modu otomatik devreye alindi.',
      engineName:
        cfg.mode === 'live'
          ? 'Baglanti Bekleniyor'
          : 'Etkilesimli Demo Motoru (Web Audio DSP)',
    };
  } catch (err) {
    return {
      reachable: false,
      activeMode: cfg.mode === 'live' ? 'live' : 'demo',
      upstream: 'VoiceStudio (:3900)',
      reason: err instanceof Error ? err.message : 'Baglanti kontrolu basarisiz',
      engineName: 'Etkilesimli Demo Motoru (Web Audio DSP)',
    };
  }
}

export function loadDemoProfiles(): VoiceProfile[] {
  try {
    const raw = localStorage.getItem(DEMO_PROFILES_STORAGE_KEY);
    if (!raw) return hydrateDemoProfileUrls(INITIAL_DEMO_PROFILES);
    const saved = JSON.parse(raw) as VoiceProfile[];
    if (!Array.isArray(saved) || saved.length === 0) {
      return hydrateDemoProfileUrls(INITIAL_DEMO_PROFILES);
    }
    return hydrateDemoProfileUrls(saved);
  } catch {
    return hydrateDemoProfileUrls(INITIAL_DEMO_PROFILES);
  }
}

function persistDemoProfiles(profiles: VoiceProfile[]): void {
  try {
    const serializable = profiles.map((p) => ({
      ...p,
      audio_url: p.audio_url?.startsWith('blob:')
        ? p.id.includes('emre')
          ? 'builtin:emre'
          : p.id.includes('defne')
            ? 'builtin:defne'
            : 'builtin:selin'
        : p.audio_url,
    }));
    localStorage.setItem(DEMO_PROFILES_STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // ignore
  }
}

export function loadDemoHistory(): GeneratedTake[] {
  try {
    const raw = localStorage.getItem(DEMO_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GeneratedTake[];
    return Array.isArray(parsed)
      ? parsed.filter((item) => !item.audioUrl.startsWith('blob:'))
      : [];
  } catch {
    return [];
  }
}

function mapBackendProfile(row: Record<string, unknown>): VoiceProfile {
  const rawAudioUrl = typeof row.audio_url === 'string' ? row.audio_url : null;
  const rawImageUrl = typeof row.image_url === 'string' ? row.image_url : null;
  return {
    id: String(row.id || ''),
    name: String(row.name || 'Isimsiz Ses Profili'),
    language: String(row.language || 'Auto'),
    ref_text: String(row.ref_text || ''),
    instruct: String(row.instruct || ''),
    personality: String(row.personality || ''),
    kind: row.kind === 'design' ? 'design' : 'clone',
    audio_url: rawAudioUrl
      ? rawAudioUrl.startsWith('http')
        ? rawAudioUrl
        : `/vs-api${rawAudioUrl}`
      : null,
    image_url: rawImageUrl
      ? rawImageUrl.startsWith('http')
        ? rawImageUrl
        : `/vs-api${rawImageUrl}`
      : null,
    consent_basis:
      row.consent_basis === 'own_voice' || row.consent_basis === 'speaker_permission'
        ? row.consent_basis
        : '',
    consent_attested_at:
      typeof row.consent_attested_at === 'string' ? row.consent_attested_at : null,
    verified_own_voice: Boolean(row.verified_own_voice),
    locked: Boolean(row.locked_audio_path),
    created_at: Number(row.created_at || Date.now() / 1000),
  };
}

export async function fetchVoiceProfiles(
  cfg: ConnectionConfig,
  activeMode: 'live' | 'demo',
): Promise<VoiceProfile[]> {
  if (activeMode === 'demo') {
    return loadDemoProfiles();
  }

  const res = await fetch('/vs-api/profiles', {
    headers: buildBridgeHeaders(cfg),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      (errBody as { detail?: string }).detail || `Profiller alinamadi (HTTP ${res.status})`,
    );
  }
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  return rows.map(mapBackendProfile);
}

const AVATAR_GRADIENTS = [
  'from-rose-500 via-fuchsia-500 to-indigo-500',
  'from-amber-500 via-orange-500 to-rose-500',
  'from-cyan-500 via-blue-500 to-indigo-600',
  'from-emerald-500 via-teal-500 to-sky-600',
];

export async function createCloneProfile(
  cfg: ConnectionConfig,
  activeMode: 'live' | 'demo',
  input: CreateCloneProfileInput,
  currentDemoProfiles: VoiceProfile[],
): Promise<{ profile: VoiceProfile; updatedDemoProfiles?: VoiceProfile[] }> {
  if (activeMode === 'demo') {
    const { estimatedPitchHz } = await analyzeAudioBlob(input.refAudioFile);
    const id = `klon-${Math.random().toString(36).slice(2, 8)}`;
    const blobUrl = URL.createObjectURL(input.refAudioFile);
    const nowIso = new Date().toISOString();
    const gradient = AVATAR_GRADIENTS[currentDemoProfiles.length % AVATAR_GRADIENTS.length];

    const created: VoiceProfile = {
      id,
      name: input.name.trim(),
      language: input.language || 'Auto',
      ref_text: input.refText.trim(),
      instruct: input.instruct.trim(),
      personality: input.personality,
      kind: 'clone',
      audio_url: blobUrl,
      consent_basis: input.consentBasis,
      consent_attested_at: nowIso,
      verified_own_voice: Boolean(input.consentAudioFile),
      locked: false,
      created_at: Math.floor(Date.now() / 1000),
      demoAcoustic: {
        basePitchHz: estimatedPitchHz,
        pitchShiftSemitones: Math.round(12 * Math.log2(estimatedPitchHz / 155)),
        warmthDb: estimatedPitchHz < 150 ? 4.2 : 2.8,
        presenceDb: 3.4,
        avatarGradient: gradient,
        roleBadge: input.consentAudioFile ? 'Sesli Onay Doğrulandı' : 'İzin Beyanlı Klon',
      },
    };

    const nextList = [created, ...currentDemoProfiles];
    persistDemoProfiles(nextList);
    return { profile: created, updatedDemoProfiles: nextList };
  }

  // 1. POST /profiles (kind=clone + ref_audio)
  const form = new FormData();
  form.append('name', input.name.trim());
  form.append('kind', 'clone');
  form.append('ref_audio', input.refAudioFile, input.refAudioFile.name || 'reference.wav');
  form.append('ref_text', input.refText.trim());
  form.append('language', input.language || 'Auto');
  if (input.instruct.trim()) form.append('instruct', input.instruct.trim());
  if (input.personality) form.append('personality', input.personality);

  const createRes = await fetch('/vs-api/profiles', {
    method: 'POST',
    headers: buildBridgeHeaders(cfg),
    body: form,
  });
  if (!createRes.ok) {
    const errBody = await createRes.json().catch(() => ({}));
    throw new Error(
      (errBody as { detail?: string }).detail ||
        `Ses profili olusturulamadi (HTTP ${createRes.status})`,
    );
  }
  const createdRow = (await createRes.json()) as Record<string, unknown>;
  const profileId = String(createdRow.id);

  // 2. POST /profiles/{id}/attestation (record speaker consent basis)
  await fetch(`/vs-api/profiles/${encodeURIComponent(profileId)}/attestation`, {
    method: 'POST',
    headers: {
      ...buildBridgeHeaders(cfg),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ basis: input.consentBasis }),
  });

  // 3. Optional POST /profiles/{id}/consent (voice consent recording)
  if (input.consentAudioFile && input.consentStatement?.trim()) {
    const consentForm = new FormData();
    consentForm.append(
      'consent_audio',
      input.consentAudioFile,
      input.consentAudioFile.name || 'consent.wav',
    );
    consentForm.append('consent_text', input.consentStatement.trim());
    await fetch(`/vs-api/profiles/${encodeURIComponent(profileId)}/consent`, {
      method: 'POST',
      headers: buildBridgeHeaders(cfg),
      body: consentForm,
    });
  }

  // Re-fetch updated profile record
  const detailRes = await fetch(`/vs-api/profiles/${encodeURIComponent(profileId)}`, {
    headers: buildBridgeHeaders(cfg),
  });
  if (detailRes.ok) {
    return { profile: mapBackendProfile((await detailRes.json()) as Record<string, unknown>) };
  }
  return { profile: mapBackendProfile(createdRow) };
}

export async function toggleLockVoiceProfile(
  cfg: ConnectionConfig,
  activeMode: 'live' | 'demo',
  profile: VoiceProfile,
  currentDemoProfiles: VoiceProfile[],
): Promise<VoiceProfile[] | null> {
  if (activeMode === 'demo') {
    const updated = currentDemoProfiles.map((p) =>
      p.id === profile.id ? { ...p, locked: !p.locked } : p,
    );
    persistDemoProfiles(updated);
    return updated;
  }

  const endpoint = profile.locked ? 'unlock' : 'lock';
  const res = await fetch(`/vs-api/profiles/${encodeURIComponent(profile.id)}/${endpoint}`, {
    method: 'POST',
    headers: buildBridgeHeaders(cfg),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      (errBody as { detail?: string }).detail || `Profil kilit islemi basarisiz (${res.status})`,
    );
  }
  return null;
}

export async function removeVoiceProfile(
  cfg: ConnectionConfig,
  activeMode: 'live' | 'demo',
  profileId: string,
  currentDemoProfiles: VoiceProfile[],
): Promise<VoiceProfile[] | null> {
  if (activeMode === 'demo') {
    const updated = currentDemoProfiles.filter((p) => p.id !== profileId);
    persistDemoProfiles(updated);
    return updated;
  }

  const res = await fetch(`/vs-api/profiles/${encodeURIComponent(profileId)}`, {
    method: 'DELETE',
    headers: buildBridgeHeaders(cfg),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      (errBody as { detail?: string }).detail || `Profil silinemedi (${res.status})`,
    );
  }
  return null;
}

export async function generateClonedSpeech(
  cfg: ConnectionConfig,
  activeMode: 'live' | 'demo',
  input: GenerateSpeechInput,
): Promise<GeneratedTake> {
  const t0 = performance.now();
  const chosenSeed =
    typeof input.seed === 'number' && !Number.isNaN(input.seed)
      ? input.seed
      : Math.floor(10000 + Math.random() * 89999);

  if (activeMode === 'demo') {
    await new Promise((r) => setTimeout(r, 420));
    const { blob, durationSec } = synthesizeDemoSpeechWav({
      text: input.text,
      profile: input.profile,
      speed: input.speed,
      effectPreset: input.effectPreset,
      wavBits: input.wavBits,
      seed: chosenSeed,
      emotion: input.emotion,
    });
    const genTimeSec = Math.round(((performance.now() - t0) / 1000) * 100) / 100;
    const url = URL.createObjectURL(blob);
    return {
      id: Math.random().toString(16).slice(2, 10),
      text: input.text,
      profileId: input.profile.id,
      profileName: input.instantRefAudio
        ? `Anlık Referans (${input.instantRefAudio.name})`
        : input.profile.name,
      language: input.language,
      audioUrl: url,
      referenceAudioUrl: input.instantRefAudio
        ? URL.createObjectURL(input.instantRefAudio)
        : input.profile.audio_url,
      durationSec,
      genTimeSec,
      seed: chosenSeed,
      speed: input.speed,
      guidanceScale: input.guidanceScale,
      effectPreset: input.effectPreset,
      emotion: input.emotion,
      starred: false,
      createdAt: Date.now(),
      sourceMode: 'demo',
      kind: 'tts',
      watermarked: true,
    };
  }

  const form = new FormData();
  form.append('text', input.text);
  if (input.language && input.language !== 'Auto') {
    form.append('language', input.language);
  }
  if (input.instantRefAudio) {
    form.append('ref_audio', input.instantRefAudio, input.instantRefAudio.name || 'instant.wav');
    if (input.instantRefText?.trim()) {
      form.append('ref_text', input.instantRefText.trim());
    }
  } else {
    form.append('profile_id', input.profile.id);
  }
  form.append('speed', String(input.speed));
  form.append('guidance_scale', String(input.guidanceScale));
  form.append('denoise', String(input.denoise));
  form.append('effect_preset', input.effectPreset);
  form.append('wav_bits', input.wavBits);
  form.append('seed', String(chosenSeed));
  if (input.emotion?.trim()) {
    form.append('emotion', input.emotion.trim());
  }

  const res = await fetch('/vs-api/generate', {
    method: 'POST',
    headers: buildBridgeHeaders(cfg),
    body: form,
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      (errBody as { detail?: string }).detail || `Ses uretimi basarisiz oldu (HTTP ${res.status})`,
    );
  }

  const wavBlob = await res.blob();
  const audioUrl = URL.createObjectURL(wavBlob);
  const audioId = res.headers.get('X-Audio-Id') || Math.random().toString(16).slice(2, 10);
  const genTimeSec =
    Number(res.headers.get('X-Gen-Time')) ||
    Math.round(((performance.now() - t0) / 1000) * 100) / 100;
  const durationSec = Number(res.headers.get('X-Audio-Duration')) || 0;
  const returnedSeed = Number(res.headers.get('X-Seed')) || chosenSeed;

  return {
    id: audioId,
    text: input.text,
    profileId: input.profile.id,
    profileName: input.instantRefAudio
      ? `Anlık Referans (${input.instantRefAudio.name})`
      : input.profile.name,
    language: input.language,
    audioUrl,
    referenceAudioUrl: input.instantRefAudio
      ? URL.createObjectURL(input.instantRefAudio)
      : input.profile.audio_url,
    durationSec: Math.round(durationSec * 10) / 10,
    genTimeSec: Math.round(genTimeSec * 100) / 100,
    seed: returnedSeed,
    speed: input.speed,
    guidanceScale: input.guidanceScale,
    effectPreset: input.effectPreset,
    emotion: input.emotion,
    starred: false,
    createdAt: Date.now(),
    sourceMode: 'live',
    kind: 'tts',
    watermarked: true,
  };
}

export async function convertSpeechToClone(
  cfg: ConnectionConfig,
  activeMode: 'live' | 'demo',
  input: ConvertVoiceInput,
): Promise<GeneratedTake> {
  const t0 = performance.now();

  if (activeMode === 'demo') {
    const { blob, durationSec } = await convertVoiceDemoWav({
      sourceFile: input.sourceAudio,
      profile: input.profile,
      matchDuration: input.matchDuration,
      keepDelivery: input.keepDelivery,
    });
    const genTimeSec = Math.round(((performance.now() - t0) / 1000) * 100) / 100;
    return {
      id: Math.random().toString(16).slice(2, 10),
      text: input.keepDelivery
        ? `[Tonlama ve Ritim Korundu] ${input.sourceAudio.name} -> ${input.profile.name}`
        : `[Sesten Sese Dönüştürüldü] ${input.sourceAudio.name} -> ${input.profile.name}`,
      profileId: input.profile.id,
      profileName: input.profile.name,
      language: input.language || 'Auto',
      audioUrl: URL.createObjectURL(blob),
      referenceAudioUrl: input.sourceAudioUrl,
      durationSec,
      genTimeSec,
      seed: 0,
      speed: 1.0,
      guidanceScale: 2.0,
      effectPreset: 'broadcast',
      starred: false,
      createdAt: Date.now(),
      sourceMode: 'demo',
      kind: 'convert',
      watermarked: true,
    };
  }

  const form = new FormData();
  form.append('audio', input.sourceAudio, input.sourceAudio.name || 'source.wav');
  form.append('profile_id', input.profile.id);
  form.append('match_duration', String(input.matchDuration));
  form.append('keep_delivery', String(input.keepDelivery));
  if (input.language && input.language !== 'Auto') {
    form.append('language', input.language);
  }

  const res = await fetch('/vs-api/convert', {
    method: 'POST',
    headers: buildBridgeHeaders(cfg),
    body: form,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      (errBody as { detail?: string }).detail ||
        `Sesten sese donusturme basarisiz (HTTP ${res.status})`,
    );
  }

  const payload = (await res.json()) as {
    id?: string;
    audio_url?: string;
    text?: string;
    duration_s?: number;
  };
  const resolvedAudioUrl = payload.audio_url
    ? payload.audio_url.startsWith('http')
      ? payload.audio_url
      : `/vs-api${payload.audio_url}`
    : '';

  return {
    id: payload.id || Math.random().toString(16).slice(2, 10),
    text: payload.text || `[Ses Dönüştürme] ${input.sourceAudio.name}`,
    profileId: input.profile.id,
    profileName: input.profile.name,
    language: input.language || 'Auto',
    audioUrl: resolvedAudioUrl,
    referenceAudioUrl: input.sourceAudioUrl,
    durationSec: Math.round((payload.duration_s || 0) * 10) / 10,
    genTimeSec: Math.round(((performance.now() - t0) / 1000) * 100) / 100,
    seed: 0,
    speed: 1.0,
    guidanceScale: 2.0,
    effectPreset: 'broadcast',
    starred: false,
    createdAt: Date.now(),
    sourceMode: 'live',
    kind: 'convert',
    watermarked: true,
  };
}

export async function checkAudioWatermark(
  cfg: ConnectionConfig,
  activeMode: 'live' | 'demo',
  file: File,
): Promise<WatermarkDetectionResult> {
  if (activeMode === 'demo') {
    return inspectDemoWatermark(file);
  }

  const form = new FormData();
  form.append('file', file, file.name || 'check.wav');
  const res = await fetch('/vs-api/watermark/detect', {
    method: 'POST',
    headers: buildBridgeHeaders(cfg),
    body: form,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      (errBody as { detail?: string }).detail ||
        `Filigran dogrulamasi yapilamadi (HTTP ${res.status})`,
    );
  }
  const data = (await res.json()) as Record<string, unknown>;
  const detected = Boolean(data.watermarked ?? data.detected);
  const confidence = Number(data.confidence ?? data.score ?? (detected ? 0.99 : 0.02));
  return {
    detected,
    confidence,
    source: String(
      data.source ||
        (detected
          ? 'VoiceStudio AudioSeal filigrani dogrulandi'
          : 'VoiceStudio filigrani bulunamadi'),
    ),
    payloadBits: data.message ? String(data.message) : undefined,
    checkedAt: new Date().toISOString(),
    mode: 'live',
  };
}

export function buildIntegrationSnippets(params: {
  baseUrl: string;
  profile: VoiceProfile;
  text: string;
  language: string;
  speed: number;
}): { curlGenerate: string; pythonCloneAndSpeak: string; openaiSdk: string } {
  const candidate = params.baseUrl.trim();
  const base = (
    /^https?:\/\//i.test(candidate)
      ? candidate
      : 'https://voicestudio.internal:3900'
  ).replace(/\/+$/, '');
  const escapedText = params.text.replace(/"/g, '\\"').replace(/\n/g, ' ');
  const langArg =
    params.language && params.language !== 'Auto'
      ? ` \\\n  -F "language=${params.language}"`
      : '';

  const curlGenerate = `# Kayitli "${params.profile.name}" ses profiliyle WAV uretimi
curl -X POST "${base}/generate" \\
  -F "profile_id=${params.profile.id}" \\
  -F "text=${escapedText}"${langArg} \\
  -F "speed=${params.speed}" \\
  -F "effect_preset=broadcast" \\
  --output klon_cikti.wav`;

  const pythonCloneAndSpeak = `import requests

BASE_URL = "${base}"

# 1. Referans sesten yeni klon profili olustur
with open("referans_ses.wav", "rb") as audio_file:
    profile = requests.post(
        f"{BASE_URL}/profiles",
        data={
            "name": "${params.profile.name}",
            "kind": "clone",
            "language": "${params.language}",
        },
        files={"ref_audio": ("referans_ses.wav", audio_file, "audio/wav")},
        timeout=120,
    ).json()

profile_id = profile["id"]

# 2. Konusmaci izin beyanini kaydet ("own_voice" veya "speaker_permission")
requests.post(
    f"{BASE_URL}/profiles/{profile_id}/attestation",
    json={"basis": "${params.profile.consent_basis || 'speaker_permission'}"},
    timeout=15,
)

# 3. Klonlanan ses ile metni seslendir
resp = requests.post(
    f"{BASE_URL}/generate",
    data={
        "profile_id": profile_id,
        "text": "${escapedText}",
        "speed": "${params.speed}",
        "effect_preset": "broadcast",
    },
    timeout=180,
)
resp.raise_for_status()
with open("klon_cikti.wav", "wb") as out:
    out.write(resp.content)
print("Ses dosyasi kaydedildi: klon_cikti.wav")`;

  const openaiSdk = `from openai import OpenAI

# VoiceStudio OpenAI uyumlu yerel/ozel uç noktasi
client = OpenAI(
    base_url="${base}/v1",
    api_key="local-voicestudio",  # Uzak sunucuda OMNIVOICE_API_KEY degerini girin
)

with client.audio.speech.with_streaming_response.create(
    model="tts-1",
    voice="${params.profile.id}",
    input="${escapedText}",
    speed=${params.speed},
    response_format="wav",
) as response:
    response.stream_to_file("openai_uyumlu_klon.wav")`;

  return { curlGenerate, pythonCloneAndSpeak, openaiSdk };
}
