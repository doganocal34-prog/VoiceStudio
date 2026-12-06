import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileAudio,
  Mic,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AudioQualityReport } from '../types';
import {
  analyzeAudioBlob,
  type BuiltInSampleKey,
  encodeMonoWavBlob,
  getBuiltInDemoSampleBlob,
} from '../lib/audioDsp';
import { WaveformPlayer } from './WaveformPlayer';

interface AudioRecorderDropzoneProps {
  label: string;
  helperText: string;
  selectedFile: File | null;
  onSelectFile: (file: File | null, quality: AudioQualityReport | null, suggestedTranscript?: string) => void;
  showReadingPrompts?: boolean;
  showQuickSamples?: boolean;
}

const READING_PROMPTS = [
  {
    lang: 'Türkçe (Doğal Tonlama)',
    text: 'Merhaba, bugün hava oldukça açık ve güneşli. Teknoloji dünyasındaki yenilikler hayatımızı her geçen gün biraz daha kolaylaştırıyor; siz bu konuda ne düşünüyorsunuz?',
  },
  {
    lang: 'Türkçe (Haber & Anlatım)',
    text: 'Bilim insanları, yerel cihazlarda çalışan yapay zekâ sistemlerinin hem veri gizliliğini koruduğunu hem de gecikmeyi en aza indirdiğini vurguluyor.',
  },
  {
    lang: 'English (Balanced Phonemes)',
    text: 'When sunlight strikes raindrops in the air, they act as a prism and form a rainbow, creating a vivid arch of color across the horizon.',
  },
];

const BUNDLED_STUDIO_SAMPLES: Array<{
  label: string;
  sampleKey: BuiltInSampleKey;
  filename: string;
  transcript: string;
}> = [
  {
    label: 'Stüdyo Kadın Referans',
    sampleKey: 'selin',
    filename: 'studyo_kadin_referans.wav',
    transcript: 'Merhaba, bu ses kaydı sıfır-örnekli ses klonlama kalitesini göstermek için stüdyo ortamında kaydedilmiştir.',
  },
  {
    label: 'Belgesel / Haber Erkek Referans',
    sampleKey: 'emre',
    filename: 'haber_erkek_referans.wav',
    transcript: 'Günün öne çıkan teknoloji gelişmeleriyle karşınızdayız; yerel yapay zekâ modelleri artık cihaz üzerinde çalışıyor.',
  },
  {
    label: 'Sesli Kitap Anlatıcı Referans',
    sampleKey: 'defne',
    filename: 'anlatici_referans.wav',
    transcript: 'Gece sessizce çökerken, uzak tepelerin ardındaki ışıklar birer birer parlamaya başlamıştı.',
  },
];

export const AudioRecorderDropzone: React.FC<AudioRecorderDropzoneProps> = ({
  label,
  helperText,
  selectedFile,
  onSelectFile,
  showReadingPrompts = true,
  showQuickSamples = true,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [meterBars, setMeterBars] = useState<number[]>(() => Array(20).fill(8));
  const [quality, setQuality] = useState<AudioQualityReport | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [promptIndex, setPromptIndex] = useState(0);
  const [loadingSample, setLoadingSample] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      setQuality(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  useEffect(() => {
    return () => {
      stopRecordingCleanup();
    };
  }, []);

  const stopRecordingCleanup = () => {
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (timerRef.current) window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close().catch(() => {});
    streamRef.current = null;
    audioCtxRef.current = null;
  };

  const processChosenFile = async (file: File, suggestedTranscript?: string) => {
    setErrorMsg(null);
    try {
      const { report } = await analyzeAudioBlob(file);
      setQuality(report);
      onSelectFile(file, report, suggestedTranscript);
    } catch {
      setQuality(null);
      onSelectFile(file, null, suggestedTranscript);
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Tarayıcınız mikrofon erişimini desteklemiyor. Ses dosyası yükleyebilirsiniz.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const freqData = new Uint8Array(analyser.frequencyBinCount);

      const updateMeter = () => {
        analyser.getByteFrequencyData(freqData);
        const bars = Array.from({ length: 20 }, (_, i) => {
          const v = freqData[i % freqData.length] || 0;
          return Math.max(8, Math.round((v / 255) * 100));
        });
        setMeterBars(bars);
        animFrameRef.current = requestAnimationFrame(updateMeter);
      };
      updateMeter();

      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        stopRecordingCleanup();
        setRecording(false);
        const rawBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        // Re-encode to clean WAV for maximum cross-engine VoiceStudio compatibility
        try {
          const decodeCtx = new AudioContext();
          const decoded = await decodeCtx.decodeAudioData(await rawBlob.arrayBuffer());
          const wavBlob = encodeMonoWavBlob(
            decoded.getChannelData(0),
            decoded.sampleRate,
            '16',
            false,
          );
          await decodeCtx.close().catch(() => {});
          const wavFile = new File([wavBlob], `mikrofon_kaydi_${Date.now()}.wav`, {
            type: 'audio/wav',
          });
          await processChosenFile(
            wavFile,
            showReadingPrompts ? READING_PROMPTS[promptIndex].text : undefined,
          );
        } catch {
          const fallbackFile = new File([rawBlob], `mikrofon_kaydi_${Date.now()}.webm`, {
            type: rawBlob.type || 'audio/webm',
          });
          await processChosenFile(fallbackFile);
        }
      };

      setRecordSeconds(0);
      setRecording(true);
      recorder.start(200);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg(
        'Mikrofon izni alınamadı. Tarayıcı izinlerini kontrol edin veya hazır ses dosyası yükleyin.',
      );
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingCleanup();
      setRecording(false);
    }
  };

  const handleLoadStudioSample = async (sample: (typeof BUNDLED_STUDIO_SAMPLES)[number]) => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const blob = getBuiltInDemoSampleBlob(sample.sampleKey);
      const file = new File([blob], sample.filename, { type: 'audio/wav' });
      await processChosenFile(file, sample.transcript);
    } catch {
      setErrorMsg('Hazır stüdyo örneği yüklenemedi.');
    } finally {
      setLoadingSample(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="block text-sm font-semibold text-zinc-100">{label}</label>
          <p className="text-xs text-zinc-400">{helperText}</p>
        </div>
        {selectedFile && (
          <button
            type="button"
            onClick={() => {
              setQuality(null);
              onSelectFile(null, null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Kaydı Temizle
          </button>
        )}
      </div>

      {!selectedFile && !recording && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void processChosenFile(dropped);
          }}
          className={`rounded-2xl border-2 border-dashed p-5 transition ${
            dragActive
              ? 'border-rose-500 bg-rose-500/10'
              : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".wav,.mp3,.m4a,.flac,.ogg,.opus,.aac,.webm,audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void processChosenFile(f);
            }}
          />

          <div className="flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500/20 to-amber-500/20 ring-1 ring-rose-500/30">
              <FileAudio className="h-6 w-6 text-rose-400" />
            </div>
            <p className="text-sm font-medium text-zinc-200">
              Ses dosyasını buraya sürükleyin veya mikrofonla kaydedin
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              WAV, MP3, M4A, FLAC, OGG veya WebM · En iyi klon kalitesi için 6–20 sn tek kişilik net konuşma
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/90 px-4 py-2 text-xs font-semibold text-zinc-100 transition hover:border-zinc-600 hover:bg-zinc-800"
              >
                <Upload className="h-4 w-4 text-zinc-300" />
                Ses Dosyası Seç
              </button>

              <button
                type="button"
                onClick={handleStartRecording}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-pink-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-rose-500/20 transition hover:from-rose-400 hover:to-pink-500"
              >
                <Mic className="h-4 w-4" />
                Mikrofonla Kaydet
              </button>
            </div>

            {showQuickSamples && (
              <div className="mt-4 border-t border-zinc-800/80 pt-3.5 w-full">
                <p className="mb-2 flex items-center justify-center gap-1.5 text-[11px] font-medium text-zinc-400">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  Hızlı Test İçin Hazır Stüdyo Referans Sesleri:
                </p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {BUNDLED_STUDIO_SAMPLES.map((s) => (
                    <button
                      key={s.filename}
                      type="button"
                      disabled={loadingSample}
                      onClick={() => void handleLoadStudioSample(s)}
                      className="rounded-lg border border-zinc-800 bg-zinc-950/90 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-amber-500/40 hover:text-amber-200 disabled:opacity-50"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {recording && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/20 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-rose-500" />
              </span>
              <span className="text-sm font-semibold text-rose-200">
                Mikrofon Kaydediliyor · {recordSeconds} sn
              </span>
            </div>
            <button
              type="button"
              onClick={handleStopRecording}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow hover:bg-rose-400"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Kaydı Bitir
            </button>
          </div>

          <div className="my-3 flex h-12 items-end justify-center gap-1 rounded-xl bg-zinc-950/80 px-3 py-2">
            {meterBars.map((h, i) => (
              <div
                key={i}
                className="w-2 rounded-full bg-gradient-to-t from-rose-500 to-amber-400 transition-all duration-75"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>

          {showReadingPrompts && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-3">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-medium text-amber-300">
                  Örnek Okuma Metni ({READING_PROMPTS[promptIndex].lang})
                </span>
                <button
                  type="button"
                  onClick={() => setPromptIndex((p) => (p + 1) % READING_PROMPTS.length)}
                  className="text-[11px] text-zinc-400 underline hover:text-zinc-200"
                >
                  Başka Metin Göster
                </button>
              </div>
              <p className="text-sm leading-relaxed text-zinc-200">
                “{READING_PROMPTS[promptIndex].text}”
              </p>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {selectedFile && previewUrl && (
        <div className="space-y-2.5">
          <WaveformPlayer
            audioUrl={previewUrl}
            title={selectedFile.name}
            subtitle={`${(selectedFile.size / 1024).toFixed(0)} KB${
              quality ? ` · ${quality.durationSec} sn · ${quality.sampleRate} Hz` : ''
            }`}
            downloadFilename={selectedFile.name}
            compact
          />

          {quality && (
            <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      quality.score >= 80
                        ? 'text-emerald-400'
                        : quality.score >= 60
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  />
                  <span className="text-xs font-semibold text-zinc-200">
                    Referans Ses Kalite Puanı: {quality.score}/100 ({quality.grade})
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px] text-zinc-400">
                  <span className="rounded-md bg-zinc-950 px-2 py-0.5">
                    Süre: {quality.durationSec} sn
                  </span>
                  <span className="rounded-md bg-zinc-950 px-2 py-0.5">
                    RMS: {quality.rmsDb} dB
                  </span>
                  <span className="rounded-md bg-zinc-950 px-2 py-0.5">
                    Sessizlik: %{quality.silencePercent}
                  </span>
                </div>
              </div>
              <ul className="mt-2 space-y-1 text-xs text-zinc-400">
                {quality.tips.map((tip, i) => (
                  <li key={i}>• {tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
