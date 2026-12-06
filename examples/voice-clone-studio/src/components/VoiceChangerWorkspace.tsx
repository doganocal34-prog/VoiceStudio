import React, { useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Loader2,
  Sparkles,
  Waves,
} from 'lucide-react';
import type {
  ConvertVoiceInput,
  GeneratedTake,
  VoiceProfile,
} from '../types';
import { SUPPORTED_LANGUAGES } from '../lib/voicestudioApi';
import { AudioRecorderDropzone } from './AudioRecorderDropzone';
import { WaveformPlayer } from './WaveformPlayer';

interface VoiceChangerWorkspaceProps {
  profiles: VoiceProfile[];
  selectedProfile: VoiceProfile;
  onSelectProfile: (profile: VoiceProfile) => void;
  activeMode: 'live' | 'demo';
  onConvert: (input: ConvertVoiceInput) => Promise<GeneratedTake>;
  recentConverts: GeneratedTake[];
}

export const VoiceChangerWorkspace: React.FC<VoiceChangerWorkspaceProps> = ({
  profiles,
  selectedProfile,
  onSelectProfile,
  activeMode,
  onConvert,
  recentConverts,
}) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [language, setLanguage] = useState('Auto');
  const [keepDelivery, setKeepDelivery] = useState(true);
  const [matchDuration, setMatchDuration] = useState(true);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<GeneratedTake | null>(null);

  const handleConvert = async () => {
    setError(null);
    if (!sourceFile) {
      setError('Lütfen dönüştürülecek kaynak konuşma kaydını yükleyin veya mikrofonla kaydedin.');
      return;
    }

    setConverting(true);
    try {
      const sourceUrl = URL.createObjectURL(sourceFile);
      const result = await onConvert({
        sourceAudio: sourceFile,
        sourceAudioUrl: sourceUrl,
        profile: selectedProfile,
        language,
        matchDuration,
        keepDelivery,
      });
      setLatestResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ses dönüştürme işlemi başarısız oldu.');
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Source Clip + Conversion Controls */}
      <div className="space-y-5 lg:col-span-7">
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-zinc-100">
                Sesten Sese Dönüştürücü (`POST /convert`)
              </h3>
              <p className="text-xs text-zinc-400">
                Kendi konuşmanızı kaydedin; tonlama ve ritminizi koruyarak seçilen kişinin klonlanmış sesine dönüştürün.
              </p>
            </div>
          </div>

          <AudioRecorderDropzone
            label="1. Kaynak Konuşma Kaydı (Sizin Sesiniz veya Kaynak Klip)"
            helperText="Söylediğiniz kelimeler ve vurgular seçilen hedef ses profiline aktarılır."
            selectedFile={sourceFile}
            onSelectFile={(file) => setSourceFile(file)}
          />

          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-zinc-800/80 pt-4 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5">
              <input
                type="checkbox"
                checked={keepDelivery}
                onChange={(e) => setKeepDelivery(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-rose-500"
              />
              <div>
                <div className="text-xs font-semibold text-zinc-100">
                  Tonlama ve Ritmi Koru (`keep_delivery`)
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Metne çevirmeden doğrudan akustik konuşma aktarımını kullanır; fısıltı, vurgu ve duraklamaları korur.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5">
              <input
                type="checkbox"
                checked={matchDuration}
                onChange={(e) => setMatchDuration(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-rose-500"
              />
              <div>
                <div className="text-xs font-semibold text-zinc-100">
                  Kaynak Süresini Eşitle (`match_duration`)
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Video dublajı veya senkron projeler için çıktıyı perde bozulmadan (`atempo`) kaynak süresine hizalar.
                </p>
              </div>
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400">Kaynak Konuşma Dili:</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleConvert}
              disabled={converting}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-600 to-amber-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-rose-500/25 transition hover:brightness-110 disabled:opacity-50"
            >
              {converting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Ses Dönüştürülüyor...
                </>
              ) : (
                <>
                  <Waves className="h-4 w-4" />
                  “{selectedProfile.name.split(' ')[0]}” Sesine Dönüştür
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}
        </div>

        {latestResult && (
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/15 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
                <Sparkles className="h-4 w-4 text-emerald-400" />
                Dönüştürülmüş Ses Hazır · {latestResult.profileName}
              </div>
              <span className="text-xs text-zinc-400">
                İşlem Süresi: {latestResult.genTimeSec} sn
              </span>
            </div>

            <WaveformPlayer
              audioUrl={latestResult.audioUrl}
              compareAudioUrl={latestResult.referenceAudioUrl}
              primaryLabel="Dönüştürülmüş Ses"
              compareLabel="Kaynak Kayıt (A/B)"
              subtitle={latestResult.text}
              downloadFilename={`ses-donusum-${latestResult.id}.wav`}
              watermarked={latestResult.watermarked}
            />
          </div>
        )}
      </div>

      {/* Right: Target Voice Selector & Recent Conversions */}
      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <h4 className="mb-1 text-sm font-semibold text-zinc-100">
            2. Hedef Klon Ses Profilini Seçin
          </h4>
          <p className="mb-3 text-xs text-zinc-400">
            Kaynak sesiniz aşağıdaki seçili konuşmacının ses rengine ve formant yapısına dönüştürülür.
          </p>

          <div className="space-y-2.5">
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
                      ? 'border-rose-500/70 bg-rose-500/10'
                      : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${grad} text-xs font-bold text-white`}
                    >
                      {p.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="truncate text-sm font-semibold text-zinc-100">
                          {p.name}
                        </span>
                        {active && <CheckCircle2 className="h-4 w-4 text-rose-400" />}
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        Dil: {p.language}
                        {p.demoAcoustic?.basePitchHz
                          ? ` · Temel Perde: ~${p.demoAcoustic.basePitchHz} Hz`
                          : ''}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3 text-xs text-zinc-400">
            <strong className="text-zinc-200">Mod Bilgisi: </strong>
            {activeMode === 'live'
              ? 'Canlı VoiceStudio /convert hattı kullanılıyor (ASR + sıfır-örnekli TTS veya konuşmadan-konuşmaya vokal dönüşüm).'
              : 'Etkileşimli Demo Modunda gerçek ses kaydınız Web Audio OfflineAudioContext formant EQ + perde adaptasyonu + yayın kompresörü ile işlenerek indirilebilir WAV üretilir.'}
          </div>
        </div>

        {recentConverts.length > 0 && (
          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5 space-y-3">
            <h4 className="text-sm font-semibold text-zinc-100">
              Son Ses Dönüştürmeler ({recentConverts.length})
            </h4>
            {recentConverts.slice(0, 3).map((item) => (
              <WaveformPlayer
                key={item.id}
                audioUrl={item.audioUrl}
                compareAudioUrl={item.referenceAudioUrl}
                primaryLabel="Dönüşen"
                compareLabel="Kaynak"
                title={item.profileName}
                downloadFilename={`donusum-${item.id}.wav`}
                watermarked={item.watermarked}
                compact
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
