import React, { useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Unlock,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  GeneratedTake,
  VoiceProfile,
  WatermarkDetectionResult,
} from '../types';
import { buildIntegrationSnippets } from '../lib/voicestudioApi';
import { WaveformPlayer } from './WaveformPlayer';

interface LibraryAndToolsWorkspaceProps {
  profiles: VoiceProfile[];
  selectedProfile: VoiceProfile;
  history: GeneratedTake[];
  upstreamUrl: string;
  onUseProfileInTts: (profile: VoiceProfile) => void;
  onToggleLockProfile: (profile: VoiceProfile) => Promise<void>;
  onDeleteProfile: (profileId: string) => Promise<void>;
  onCheckWatermark: (file: File) => Promise<WatermarkDetectionResult>;
  onToggleStarTake: (takeId: string) => void;
}

export const LibraryAndToolsWorkspace: React.FC<LibraryAndToolsWorkspaceProps> = ({
  profiles,
  selectedProfile,
  history,
  upstreamUrl,
  onUseProfileInTts,
  onToggleLockProfile,
  onDeleteProfile,
  onCheckWatermark,
  onToggleStarTake,
}) => {
  const [checkingWatermark, setCheckingWatermark] = useState(false);
  const [watermarkResult, setWatermarkResult] = useState<WatermarkDetectionResult | null>(null);
  const [watermarkError, setWatermarkError] = useState<string | null>(null);
  const [activeSnippetTab, setActiveSnippetTab] = useState<'python' | 'openai' | 'curl'>('python');
  const [copied, setCopied] = useState(false);

  const snippets = buildIntegrationSnippets({
    baseUrl: upstreamUrl || 'https://voicestudio.internal:3900',
    profile: selectedProfile,
    text: 'Merhaba, bu konuşma VoiceStudio API kullanılarak klonlanmış ses profiliyle üretilmiştir.',
    language: selectedProfile.language || 'tr',
    speed: 1.0,
  });

  const currentCode =
    activeSnippetTab === 'python'
      ? snippets.pythonCloneAndSpeak
      : activeSnippetTab === 'openai'
        ? snippets.openaiSdk
        : snippets.curlGenerate;

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(currentCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleWatermarkFile = async (file: File) => {
    setCheckingWatermark(true);
    setWatermarkError(null);
    try {
      const res = await onCheckWatermark(file);
      setWatermarkResult(res);
    } catch (err) {
      setWatermarkError(err instanceof Error ? err.message : 'Filigran doğrulaması başarısız.');
    } finally {
      setCheckingWatermark(false);
    }
  };

  const handleVerifyLatestTake = async () => {
    const latest = history[0];
    if (!latest) return;
    setCheckingWatermark(true);
    setWatermarkError(null);
    try {
      const resp = await fetch(latest.audioUrl);
      const blob = await resp.blob();
      const file = new File([blob], `take-${latest.id}.wav`, { type: 'audio/wav' });
      const res = await onCheckWatermark(file);
      setWatermarkResult(res);
    } catch (err) {
      setWatermarkError(err instanceof Error ? err.message : 'Son üretim doğrulanamadı.');
    } finally {
      setCheckingWatermark(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Saved Voice Profiles Grid */}
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-zinc-100">
              Kayıtlı Klon Ses Kütüphanesi ({profiles.length})
            </h3>
            <p className="text-xs text-zinc-400">
              Referans sesleri dinleyin, yanlışlıkla silinmeye karşı kilitleyin (`/lock`) veya izin durumunu inceleyin.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {profiles.map((p) => {
            const grad =
              p.demoAcoustic?.avatarGradient || 'from-rose-500 via-pink-500 to-indigo-500';
            return (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${grad} text-xs font-bold text-white`}
                      >
                        {p.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h4 className="truncate text-sm font-semibold text-zinc-100">{p.name}</h4>
                        <p className="text-[11px] text-zinc-400">
                          ID: <code className="text-zinc-300">{p.id}</code> · Dil: {p.language}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void onToggleLockProfile(p)}
                        title={p.locked ? 'Kilidi Aç' : 'Referansı Kilitle'}
                        className={`rounded-lg border p-1.5 transition ${
                          p.locked
                            ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {p.locked ? (
                          <Lock className="h-3.5 w-3.5" />
                        ) : (
                          <Unlock className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {!p.locked && (
                        <button
                          type="button"
                          onClick={() => void onDeleteProfile(p.id)}
                          title="Profili Sil"
                          className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Consent Badges */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.verified_own_voice ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                        <ShieldCheck className="h-3 w-3" />
                        Sesli Onay Doğrulandı
                      </span>
                    ) : p.consent_basis ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-300">
                        <ShieldCheck className="h-3 w-3" />
                        {p.consent_basis === 'own_voice' ? 'Kendi Sesi Beyanlı' : 'İzin Beyanlı'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-400">
                        İzin Bekleniyor
                      </span>
                    )}
                  </div>

                  {p.ref_text && (
                    <p className="mt-2.5 line-clamp-2 text-xs italic text-zinc-400">
                      “{p.ref_text}”
                    </p>
                  )}

                  {p.audio_url && (
                    <div className="mt-3">
                      <WaveformPlayer
                        audioUrl={p.audio_url}
                        downloadFilename={`${p.id}-referans.wav`}
                        compact
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onUseProfileInTts(p)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Bu Sesle Metin Üret
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom 2-column: AudioSeal Watermark Verifier & Developer API Snippets */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Watermark Detector */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5 lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                AudioSeal Yapay Zekâ Filigran Doğrulama
              </h3>
              <p className="text-xs text-zinc-400">
                Bir ses dosyasının VoiceStudio tarafından üretilip üretilmediğini kontrol edin (`/watermark/detect`).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/90 px-4 py-2 text-xs font-semibold text-zinc-100 transition hover:border-zinc-600">
              <Upload className="h-4 w-4 text-emerald-400" />
              {checkingWatermark ? 'İnceleniyor...' : 'Ses Dosyası Yükle ve Doğrula'}
              <input
                type="file"
                accept=".wav,.mp3,.flac,.ogg,.m4a,.opus"
                className="hidden"
                disabled={checkingWatermark}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleWatermarkFile(f);
                }}
              />
            </label>

            {history.length > 0 && (
              <button
                type="button"
                disabled={checkingWatermark}
                onClick={() => void handleVerifyLatestTake()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
              >
                Son Üretilen Sesi Test Et
              </button>
            )}
          </div>

          {watermarkError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {watermarkError}
            </div>
          )}

          {watermarkResult && (
            <div
              className={`rounded-xl border p-4 ${
                watermarkResult.detected
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : 'border-zinc-700 bg-zinc-950/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold">
                  {watermarkResult.detected ? (
                    <>
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      <span className="text-emerald-200">Sentetik Filigran Tespit Edildi</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-4 w-4 text-amber-400" />
                      <span className="text-zinc-200">Filigran Bulunamadı</span>
                    </>
                  )}
                </div>
                <span className="rounded-md bg-zinc-950 px-2 py-0.5 text-[11px] font-semibold text-zinc-300">
                  Güven: %{(watermarkResult.confidence * 100).toFixed(1)}
                </span>
              </div>
              <p className="mt-2 text-xs text-zinc-300">{watermarkResult.source}</p>
              {watermarkResult.payloadBits && (
                <p className="mt-1 text-[11px] font-mono text-emerald-300/90">
                  İmza: {watermarkResult.payloadBits}
                </p>
              )}
            </div>
          )}

          {/* Starred / History Quick List */}
          {history.length > 0 && (
            <div className="border-t border-zinc-800 pt-3 space-y-2">
              <h4 className="text-xs font-semibold text-zinc-300">
                Üretim Geçmişi ({history.length})
              </h4>
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-zinc-200">
                        {h.profileName} · {h.kind === 'convert' ? 'Ses Dönüşümü' : 'TTS'}
                      </div>
                      <div className="truncate text-[11px] text-zinc-400">{h.text}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleStarTake(h.id)}
                      className={`shrink-0 rounded p-1 ${
                        h.starred ? 'text-amber-400' : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      <Star className={`h-4 w-4 ${h.starred ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* API Integration Code Generator */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5 lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-rose-400" />
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  Kendi Uygulamanızdan Çağırın (VoiceStudio API & OpenAI SDK)
                </h3>
                <p className="text-xs text-zinc-400">
                  Seçili “{selectedProfile.name}” profili için hazır entegrasyon kodu
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveSnippetTab('python')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    activeSnippetTab === 'python'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Python (Klon + TTS)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSnippetTab('openai')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    activeSnippetTab === 'openai'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  OpenAI SDK
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSnippetTab('curl')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    activeSnippetTab === 'curl'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  cURL
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Kopyalandı
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Kopyala
                  </>
                )}
              </button>
            </div>
          </div>

          <pre className="max-h-80 overflow-auto rounded-xl border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-200">
            <code>{currentCode}</code>
          </pre>
        </section>
      </div>
    </div>
  );
};
