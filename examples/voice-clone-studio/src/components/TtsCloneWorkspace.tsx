import React, { useState } from 'react';
import {
  AudioWaveform,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Sliders,
  Sparkles,
  Star,
  Volume2,
  Wand2,
} from 'lucide-react';
import type {
  EffectPreset,
  GeneratedTake,
  GenerateSpeechInput,
  VoiceProfile,
} from '../types';
import { SUPPORTED_LANGUAGES } from '../lib/voicestudioApi';
import { AudioRecorderDropzone } from './AudioRecorderDropzone';
import { WaveformPlayer } from './WaveformPlayer';

interface TtsCloneWorkspaceProps {
  profiles: VoiceProfile[];
  selectedProfile: VoiceProfile;
  onSelectProfile: (profile: VoiceProfile) => void;
  onJumpToNewClone: () => void;
  activeMode: 'live' | 'demo';
  onGenerate: (input: GenerateSpeechInput) => Promise<GeneratedTake>;
  recentTakes: GeneratedTake[];
  onToggleStar: (takeId: string) => void;
}

const SCRIPT_TEMPLATES = [
  {
    label: 'Tanıtım & Hoş Geldiniz',
    lang: 'tr',
    text: 'Merhaba! VoiceStudio tabanlı ses klonlama stüdyosuna hoş geldiniz. Seçtiğiniz referans ses ile saniyeler içinde doğal ve akıcı konuşmalar üretebilirsiniz.',
  },
  {
    label: 'Sesli Kitap Anlatımı',
    lang: 'tr',
    text: 'Sabahın ilk ışıkları Boğaz sularına vururken, şehrin kalbinde yepyeni bir hikayenin ilk sayfası aralanıyordu.',
  },
  {
    label: 'Podcast Açılışı',
    lang: 'tr',
    text: 'Yeni bölümümüze hoş geldiniz! Bugün yapay zekâ destekli yerel ses teknolojilerinin içerik üreticilerine sunduğu olanakları konuşacağız.',
  },
  {
    label: 'Kurumsal Karşılama',
    lang: 'tr',
    text: 'Çağrı merkezimize hoş geldiniz. Talebinizi en hızlı şekilde ilgili uzmanımıza yönlendiriyorum, lütfen hattı kapatmayın.',
  },
  {
    label: 'Cross-Lingual (English)',
    lang: 'en',
    text: 'Hello everyone! Even when a voice profile is recorded in Turkish, OmniVoice can speak naturally in English while keeping the exact speaker identity.',
  },
];

const EMOTION_OPTIONS = [
  { value: '', label: 'Doğal (Referans Tonu)' },
  { value: 'warm', label: 'Sıcak ve Samimi' },
  { value: 'calm', label: 'Sakin ve Dengeli' },
  { value: 'energetic', label: 'Enerjik ve Canlı' },
  { value: 'serious', label: 'Ciddi / Haber Dili' },
];

export const TtsCloneWorkspace: React.FC<TtsCloneWorkspaceProps> = ({
  profiles,
  selectedProfile,
  onSelectProfile,
  onJumpToNewClone,
  activeMode,
  onGenerate,
  recentTakes,
  onToggleStar,
}) => {
  const [text, setText] = useState(SCRIPT_TEMPLATES[0].text);
  const [language, setLanguage] = useState('tr');
  const [speed, setSpeed] = useState(1.0);
  const [guidanceScale, setGuidanceScale] = useState(2.2);
  const [effectPreset, setEffectPreset] = useState<EffectPreset>('broadcast');
  const [emotion, setEmotion] = useState('');
  const [denoise, setDenoise] = useState(true);
  const [wavBits, setWavBits] = useState<'16' | '24' | '32'>('16');
  const [seedInput, setSeedInput] = useState('');
  const [useInstantRef, setUseInstantRef] = useState(false);
  const [instantRefFile, setInstantRefFile] = useState<File | null>(null);
  const [instantRefText, setInstantRefText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestTake, setLatestTake] = useState<GeneratedTake | null>(null);
  const [speakingBrowserPreview, setSpeakingBrowserPreview] = useState(false);

  const estimatedDurationSec = Math.max(
    1,
    Math.round((text.trim().length / 14 / Math.max(0.5, speed)) * 10) / 10,
  );

  const handleGenerate = async () => {
    setError(null);
    if (!text.trim()) {
      setError('Lütfen seslendirilecek bir metin girin.');
      return;
    }
    if (useInstantRef && !instantRefFile) {
      setError('Anlık referans modu açıkken bir referans ses dosyası seçmeniz gerekir.');
      return;
    }

    setGenerating(true);
    try {
      const parsedSeed = seedInput.trim() ? Number(seedInput.trim()) : null;
      const take = await onGenerate({
        text: text.trim(),
        profile: selectedProfile,
        language,
        speed,
        guidanceScale,
        denoise,
        effectPreset,
        wavBits,
        seed: parsedSeed,
        emotion: emotion || undefined,
        instantRefAudio: useInstantRef ? instantRefFile : null,
        instantRefText: useInstantRef ? instantRefText : undefined,
      });
      setLatestTake(take);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ses üretimi başarısız oldu.');
    } finally {
      setGenerating(false);
    }
  };

  const handleBrowserSpeechPreview = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingBrowserPreview) {
      window.speechSynthesis.cancel();
      setSpeakingBrowserPreview(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.trim());
    utter.lang = language === 'en' ? 'en-US' : language === 'de' ? 'de-DE' : 'tr-TR';
    utter.rate = speed;
    const basePitch = selectedProfile.demoAcoustic?.basePitchHz || 155;
    utter.pitch = Math.max(0.6, Math.min(1.5, basePitch / 155));
    utter.onend = () => setSpeakingBrowserPreview(false);
    utter.onerror = () => setSpeakingBrowserPreview(false);
    setSpeakingBrowserPreview(true);
    window.speechSynthesis.speak(utter);
  };

  const ttsTakes = recentTakes.filter((t) => t.kind === 'tts');

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Column: Voice Profile Picker */}
      <div className="space-y-4 lg:col-span-4">
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-100">Hedef Klon Ses Profili</h3>
            <button
              type="button"
              onClick={onJumpToNewClone}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
            >
              <Plus className="h-3.5 w-3.5" />
              Yeni Ses Klonla
            </button>
          </div>

          {/* Toggle Saved Profile vs Instant Zero-Shot */}
          <div className="mb-3 grid grid-cols-2 rounded-xl border border-zinc-800 bg-zinc-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => setUseInstantRef(false)}
              className={`rounded-lg py-1.5 font-semibold transition ${
                !useInstantRef ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Kayıtlı Profiller ({profiles.length})
            </button>
            <button
              type="button"
              onClick={() => setUseInstantRef(true)}
              className={`rounded-lg py-1.5 font-semibold transition ${
                useInstantRef ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Anlık Ses Dosyası
            </button>
          </div>

          {!useInstantRef ? (
            <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
              {profiles.map((p) => {
                const active = p.id === selectedProfile.id;
                const grad =
                  p.demoAcoustic?.avatarGradient || 'from-rose-500 via-pink-500 to-indigo-500';
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectProfile(p)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-rose-500/70 bg-rose-500/10 shadow-sm'
                        : 'border-zinc-800/80 bg-zinc-950/60 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${grad} text-sm font-bold text-white shadow`}
                      >
                        {p.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-sm font-semibold text-zinc-100">
                            {p.name}
                          </span>
                          {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-rose-400" />}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                          <span className="rounded bg-zinc-900 px-1.5 py-0.5">{p.language}</span>
                          {p.demoAcoustic?.basePitchHz && (
                            <span className="rounded bg-zinc-900 px-1.5 py-0.5">
                              ~{p.demoAcoustic.basePitchHz} Hz
                            </span>
                          )}
                          {p.consent_basis && (
                            <span className="text-emerald-400">
                              • {p.consent_basis === 'own_voice' ? 'Kendi Sesi' : 'İzinli'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              <AudioRecorderDropzone
                label="Anlık Zero-Shot Referans Ses"
                helperText="Profil kaydetmeden tek seferlik ses klonlamak için ses yükleyin veya kaydedin."
                selectedFile={instantRefFile}
                onSelectFile={(f, _q, tr) => {
                  setInstantRefFile(f);
                  if (tr) setInstantRefText(tr);
                }}
                showReadingPrompts={false}
              />
            </div>
          )}

          {!useInstantRef && selectedProfile.audio_url && (
            <div className="mt-4 border-t border-zinc-800/80 pt-3">
              <p className="mb-2 text-[11px] font-medium text-zinc-400">
                Seçili Konuşmacının Referans Kaydı:
              </p>
              <WaveformPlayer
                audioUrl={selectedProfile.audio_url}
                downloadFilename={`${selectedProfile.id}-referans.wav`}
                compact
              />
            </div>
          )}
        </div>

        {/* Engine Parameter Card */}
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-4 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Sliders className="h-4 w-4 text-rose-400" />
            VoiceStudio Sentez Parametreleri
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Çıktı Dili</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-rose-500 focus:outline-none"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Duygu Yönü</label>
              <select
                value={emotion}
                onChange={(e) => setEmotion(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-rose-500 focus:outline-none"
              >
                {EMOTION_OPTIONS.map((em) => (
                  <option key={em.value} value={em.value}>
                    {em.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-zinc-400">Konuşma Hızı (`speed`)</span>
              <span className="font-semibold text-rose-300">{speed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.8}
              step={0.05}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-zinc-400">Ses Benzerliği (`guidance_scale`)</span>
              <span className="font-semibold text-rose-300">{guidanceScale.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={4.5}
              step={0.1}
              value={guidanceScale}
              onChange={(e) => setGuidanceScale(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Stüdyo Efekti (`effect_preset`)
              </label>
              <select
                value={effectPreset}
                onChange={(e) => setEffectPreset(e.target.value as EffectPreset)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
              >
                <option value="broadcast">Yayın (Broadcast)</option>
                <option value="studio">Stüdyo Netlik</option>
                <option value="warm">Sıcak Vokal</option>
                <option value="raw">Ham Çıktı (Raw)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                WAV Bit Derinliği
              </label>
              <select
                value={wavBits}
                onChange={(e) => setWavBits(e.target.value as '16' | '24' | '32')}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
              >
                <option value="16">16-bit PCM</option>
                <option value="24">24-bit Studio PCM</option>
                <option value="32">32-bit IEEE Float</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={denoise}
                onChange={(e) => setDenoise(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-rose-500"
              />
              Referans Gürültü Temizleme (`denoise`)
            </label>

            <input
              type="number"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              placeholder="Seed (Rastgele)"
              className="w-32 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-200 placeholder:text-zinc-500"
            />
          </div>
        </div>
      </div>

      {/* Right Column: Script Editor & Generated Output */}
      <div className="space-y-5 lg:col-span-8">
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-zinc-100">
                Seslendirilecek Metin ({useInstantRef ? 'Anlık Klon' : selectedProfile.name})
              </h3>
              <p className="text-xs text-zinc-400">
                Uzun metinler cümle sınırlarından otomatik bölünüp 50 ms çapraz geçişle (`crossfade_ms`) birleştirilir.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Clock className="h-3.5 w-3.5 text-zinc-500" />
              <span>
                {text.length} karakter · Tahmini ~{estimatedDurationSec} sn
              </span>
            </div>
          </div>

          {/* Quick Templates */}
          <div className="mb-3 flex flex-wrap gap-1.5">
            {SCRIPT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setText(tpl.text);
                  setLanguage(tpl.lang);
                }}
                className="rounded-lg border border-zinc-800 bg-zinc-950/90 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-rose-500/40 hover:text-rose-200"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <textarea
            rows={5}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Seçilen kişinin sesiyle okunmasını istediğiniz metni buraya yazın..."
            className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
          />

          {error && (
            <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {activeMode === 'demo' &&
                typeof window !== 'undefined' &&
                'speechSynthesis' in window && (
                  <button
                    type="button"
                    onClick={handleBrowserSpeechPreview}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3.5 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-amber-500/50 hover:text-amber-200"
                  >
                    <Volume2 className="h-4 w-4 text-amber-400" />
                    {speakingBrowserPreview
                      ? 'Sesli Okumayı Durdur'
                      : 'Tarayıcı Sesiyle Metni Dinle'}
                  </button>
                )}
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-600 to-amber-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-rose-500/25 transition hover:brightness-110 disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Klonlanmış Ses Üretiliyor...
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  Klonlanmış Ses Üret (`POST /generate`)
                </>
              )}
            </button>
          </div>
        </div>

        {/* Latest Output Card with A/B Compare */}
        {latestTake && (
          <div className="rounded-2xl border border-rose-500/30 bg-gradient-to-b from-rose-950/20 to-zinc-900/70 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-rose-400" />
                <span className="text-sm font-semibold text-zinc-100">
                  Son Üretilen Ses Çıktısı · {latestTake.profileName}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span className="rounded-md bg-zinc-950 px-2 py-0.5">
                  Üretim: {latestTake.genTimeSec} sn
                </span>
                <span className="rounded-md bg-zinc-950 px-2 py-0.5">
                  Seed: {latestTake.seed}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onToggleStar(latestTake.id);
                    setLatestTake((prev) =>
                      prev ? { ...prev, starred: !prev.starred } : null,
                    );
                  }}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 transition ${
                    latestTake.starred
                      ? 'border-amber-500/50 bg-amber-500/20 text-amber-300'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Star
                    className={`h-3.5 w-3.5 ${latestTake.starred ? 'fill-current' : ''}`}
                  />
                  Favori
                </button>
              </div>
            </div>

            <WaveformPlayer
              audioUrl={latestTake.audioUrl}
              compareAudioUrl={latestTake.referenceAudioUrl}
              primaryLabel="Klonlanan Çıktı"
              compareLabel="Referans Ses (A/B)"
              subtitle={`"${latestTake.text.slice(0, 110)}${
                latestTake.text.length > 110 ? '...' : ''
              }"`}
              downloadFilename={`klon-${latestTake.profileId}-${latestTake.id}.wav`}
              watermarked={latestTake.watermarked}
            />
          </div>
        )}

        {/* Recent Takes Rail */}
        {ttsTakes.length > 0 && (
          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5">
            <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <AudioWaveform className="h-4 w-4 text-zinc-400" />
              Bu Oturumdaki Üretimler ({ttsTakes.length})
            </h4>
            <div className="space-y-3">
              {ttsTakes.slice(0, 4).map((take) => (
                <WaveformPlayer
                  key={take.id}
                  audioUrl={take.audioUrl}
                  title={`${take.profileName} · ${take.language.toUpperCase()}`}
                  subtitle={take.text}
                  downloadFilename={`klon-${take.id}.wav`}
                  watermarked={take.watermarked}
                  compact
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
