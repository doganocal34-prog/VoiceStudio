import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Fingerprint,
  Loader2,
  Lock,
  Mic2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type {
  AudioQualityReport,
  ConsentBasis,
  CreateCloneProfileInput,
  VoiceProfile,
} from '../types';
import { PERSONALITY_PRESETS, SUPPORTED_LANGUAGES } from '../lib/voicestudioApi';
import { AudioRecorderDropzone } from './AudioRecorderDropzone';

interface CloneProfileWizardProps {
  profiles: VoiceProfile[];
  activeMode: 'live' | 'demo';
  onCreateProfile: (input: CreateCloneProfileInput) => Promise<VoiceProfile>;
  onSelectAndGoTts: (profile: VoiceProfile) => void;
}

export const CloneProfileWizard: React.FC<CloneProfileWizardProps> = ({
  profiles,
  activeMode,
  onCreateProfile,
  onSelectAndGoTts,
}) => {
  const [name, setName] = useState('');
  const [language, setLanguage] = useState('tr');
  const [refAudioFile, setRefAudioFile] = useState<File | null>(null);
  const [qualityReport, setQualityReport] = useState<AudioQualityReport | null>(null);
  const [refText, setRefText] = useState('');
  const [personality, setPersonality] = useState('');
  const [consentBasis, setConsentBasis] = useState<ConsentBasis>('own_voice');
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [enableVoiceConsent, setEnableVoiceConsent] = useState(false);
  const [consentAudioFile, setConsentAudioFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdProfile, setCreatedProfile] = useState<VoiceProfile | null>(null);

  const consentPhrase =
    consentBasis === 'own_voice'
      ? `Ben ${name.trim() || '[Ad Soyad]'}, sesimin VoiceStudio üzerinde klonlanmasına ve yapay zekâ ile ses üretilmesine onay veriyorum.`
      : `Ben [Konuşmacı Adı], sesimin ${name.trim() || 'bu proje'} kapsamında VoiceStudio ile klonlanmasına açıkça izin veriyorum.`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!refAudioFile) {
      setError('Lütfen klonlanacak kişiye ait temiz bir referans ses dosyası yükleyin veya kaydedin.');
      return;
    }
    if (!name.trim()) {
      setError('Lütfen ses profili için bir konuşmacı adı girin.');
      return;
    }
    if (!consentConfirmed) {
      setError('Devam etmek için konuşmacı izin ve etik kullanım beyanını onaylamanız gerekir.');
      return;
    }

    const presetObj = PERSONALITY_PRESETS.find((p) => p.id === personality);
    setSubmitting(true);
    try {
      const profile = await onCreateProfile({
        name: name.trim(),
        refAudioFile,
        refText,
        language,
        personality,
        instruct: presetObj?.instruct || '',
        consentBasis,
        consentAudioFile: enableVoiceConsent ? consentAudioFile : null,
        consentStatement: enableVoiceConsent ? consentPhrase : undefined,
        qualityReport,
      });
      setCreatedProfile(profile);
      setName('');
      setRefAudioFile(null);
      setQualityReport(null);
      setRefText('');
      setConsentConfirmed(false);
      setConsentAudioFile(null);
      setEnableVoiceConsent(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ses profili oluşturulamadı.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Main Form */}
      <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-8">
        {createdProfile && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-emerald-200">
                  “{createdProfile.name}” Ses Profili Başarıyla Klonlandı!
                </h4>
                <p className="text-xs text-emerald-300/80">
                  Referans ses parmak izi ve konuşmacı izin beyanı kaydedildi. Hemen metin seslendirmeye geçebilirsiniz.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectAndGoTts(createdProfile)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 shadow transition hover:bg-emerald-400"
            >
              Bu Sesle Metin Konuştur
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Step 1: Reference Audio */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-500/20 text-xs font-bold text-rose-400 ring-1 ring-rose-500/40">
              1
            </span>
            <h3 className="text-base font-semibold text-zinc-100">
              Referans Ses Kaydı (Zero-Shot Ses Örneği)
            </h3>
          </div>

          <AudioRecorderDropzone
            label="Klonlanacak Kişinin Referans Sesi"
            helperText="Arka plan müziği veya yankı içermeyen, tek bir kişinin konuştuğu 6–20 saniyelik temiz bir ses yükleyin veya kaydedin."
            selectedFile={refAudioFile}
            onSelectFile={(file, q, suggestedText) => {
              setRefAudioFile(file);
              setQualityReport(q);
              if (suggestedText && !refText.trim()) {
                setRefText(suggestedText);
              }
            }}
          />
        </section>

        {/* Step 2: Speaker Identity & Conditioning */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-500/20 text-xs font-bold text-rose-400 ring-1 ring-rose-500/40">
              2
            </span>
            <h3 className="text-base font-semibold text-zinc-100">
              Konuşmacı Kimliği ve Akustik Koşullandırma
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="speaker-name"
                className="mb-1.5 block text-xs font-semibold text-zinc-300"
              >
                Konuşmacı / Profil Adı *
              </label>
              <input
                id="speaker-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Örn: Ahmet Yılmaz - Podcast Sesi"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="speaker-lang"
                className="mb-1.5 block text-xs font-semibold text-zinc-300"
              >
                Ana Konuşma Dili
              </label>
              <select
                id="speaker-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="speaker-personality"
                className="mb-1.5 block text-xs font-semibold text-zinc-300"
              >
                Konuşma Üslubu / Vokal Karakter Ön Ayarı
              </label>
              <select
                id="speaker-personality"
                value={personality}
                onChange={(e) => setPersonality(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
              >
                {PERSONALITY_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="speaker-reftext"
                  className="text-xs font-semibold text-zinc-300"
                >
                  Referans Sesin Metin Dökümü (İsteğe Bağlı, Önerilir)
                </label>
                <span className="text-[11px] text-zinc-500">
                  Boş bırakılırsa VoiceStudio yerel ASR ile otomatik çözümler
                </span>
              </div>
              <textarea
                id="speaker-reftext"
                rows={2}
                value={refText}
                onChange={(e) => setRefText(e.target.value)}
                placeholder="Referans ses kaydında söylenen kelimeleri buraya yazabilirsiniz (ilk hece hizalamasını keskinleştirir)..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Step 3: Mandatory Speaker Consent & Attestation */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-300 ring-1 ring-amber-500/40">
                3
              </span>
              <h3 className="text-base font-semibold text-zinc-100">
                Konuşmacı İzin ve Yetki Doğrulaması
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              VoiceStudio Consent API
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setConsentBasis('own_voice')}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                consentBasis === 'own_voice'
                  ? 'border-rose-500/70 bg-rose-500/10'
                  : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-700'
              }`}
            >
              <Mic2
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  consentBasis === 'own_voice' ? 'text-rose-400' : 'text-zinc-500'
                }`}
              />
              <div>
                <div className="text-sm font-semibold text-zinc-100">Bu Benim Kendi Sesim</div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Kendi sesimi kişisel projelerim, içerik üretimi veya erişilebilirlik için klonluyorum (`own_voice`).
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setConsentBasis('speaker_permission')}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                consentBasis === 'speaker_permission'
                  ? 'border-rose-500/70 bg-rose-500/10'
                  : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-700'
              }`}
            >
              <UserCheck
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  consentBasis === 'speaker_permission' ? 'text-rose-400' : 'text-zinc-500'
                }`}
              />
              <div>
                <div className="text-sm font-semibold text-zinc-100">
                  Konuşmacının Açık İznine Sahibim
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Ses sahibinden yazılı veya sesli açık izin aldım (`speaker_permission`).
                </p>
              </div>
            </button>
          </div>

          {/* Optional Voice Consent Verification (`/profiles/{id}/consent`) */}
          <div className="mt-4 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                <Fingerprint className="h-4 w-4 text-emerald-400" />
                İsteğe Bağlı: Sesli Onay Kaydı Ekle (`verified_own_voice` Rozeti)
              </span>
              <input
                type="checkbox"
                checked={enableVoiceConsent}
                onChange={(e) => setEnableVoiceConsent(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-rose-500"
              />
            </label>

            {enableVoiceConsent && (
              <div className="mt-3 space-y-3 border-t border-zinc-800 pt-3">
                <div className="rounded-lg bg-zinc-900/90 p-2.5 text-xs text-zinc-300">
                  <span className="font-semibold text-emerald-300">Okunacak Onay Cümlesi: </span>
                  “{consentPhrase}”
                </div>
                <AudioRecorderDropzone
                  label="Sesli Onay Kaydı"
                  helperText="Yukarıdaki onay cümlesinin konuşmacı tarafından okunduğu ses kaydı (`/profiles/{id}/consent`)."
                  selectedFile={consentAudioFile}
                  onSelectFile={(file) => setConsentAudioFile(file)}
                  showReadingPrompts={false}
                  showQuickSamples={false}
                />
              </div>
            )}
          </div>

          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950/90 p-3.5">
            <input
              type="checkbox"
              checked={consentConfirmed}
              onChange={(e) => setConsentConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-rose-500"
            />
            <span className="text-xs leading-relaxed text-zinc-300">
              Yüklediğim sesin sahibine ait açık izne sahip olduğumu; bu ses klonunu kimlik taklidi, dolandırıcılık, yanıltıcı beyan veya izinsiz kullanım amacıyla kullanmayacağımı onaylıyorum. Üretilen tüm seslere görünmez{' '}
              <strong className="text-zinc-100">VoiceStudio AudioSeal</strong> filigranı ekleneceğini biliyorum.
            </span>
          </label>
        </section>

        {error && (
          <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-600 to-amber-500 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-rose-500/25 transition hover:brightness-110 disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Ses Klonu Oluşturuluyor...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Ses Profilini Klonla ve Kaydet
              </>
            )}
          </button>
        </div>
      </form>

      {/* Right Sidebar: Tips & Quick Existing Profiles */}
      <aside className="space-y-5 lg:col-span-4">
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Sparkles className="h-4 w-4 text-amber-400" />
            Yüksek Kaliteli Ses Klonlama Rehberi
          </h4>
          <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-zinc-400">
            <li className="flex gap-2">
              <span className="font-bold text-rose-400">01.</span>
              <span>
                <strong className="text-zinc-200">6–20 Saniye Temiz Konuşma:</strong> OmniVoice sıfır-örnekli (zero-shot) difüzyon mimarisi için tek konuşmacılı, müziksiz ve yankısız kısa bir kayıt yeterlidir.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="font-bold text-rose-400">02.</span>
              <span>
                <strong className="text-zinc-200">Doğal Mikrofon Mesafesi:</strong> Patlamalı harfleri (p, ç, t, k) önlemek için mikrofondan 15–20 cm mesafede, doğal konuşma temposunda kayıt alın.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="font-bold text-rose-400">03.</span>
              <span>
                <strong className="text-zinc-200">Çapraz Dil Klonlama (Cross-Lingual):</strong> Türkçe kaydedilen bir referans sesi 646 dilde (İngilizce, Almanca, Fransızca, Arapça vb.) aynı kişinin ses rengiyle konuşturabilirsiniz.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="font-bold text-rose-400">04.</span>
              <span>
                <strong className="text-zinc-200">Çalışma Modu:</strong>{' '}
                {activeMode === 'live'
                  ? 'Canlı VoiceStudio sunucusuna bağlısınız — profiller doğrudan yerel SQLite ve VOICES_DIR dizinine kaydedilir.'
                  : 'Etkileşimli Demo Modundasınız — yüklediğiniz sesin gerçek temel frekansı (Hz) ölçülerek tarayıcı içi vokal profil oluşturulur.'}
              </span>
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-zinc-100">
              Hazır Klon Profilleri ({profiles.length})
            </h4>
          </div>
          <div className="space-y-2.5">
            {profiles.slice(0, 5).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-semibold text-zinc-100">{p.name}</span>
                    {p.locked && <Lock className="h-3 w-3 shrink-0 text-amber-400" />}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-400">
                    <span>Dil: {p.language}</span>
                    {p.verified_own_voice && (
                      <span className="text-emerald-400">• Sesli Onaylı</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectAndGoTts(p)}
                  className="shrink-0 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-100 transition hover:border-rose-500/50 hover:bg-rose-500/20 hover:text-rose-200"
                >
                  Seç & Konuştur
                </button>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
