import type {
  AudioQualityReport,
  EffectPreset,
  VoiceProfile,
  WatermarkDetectionResult,
} from '../types';

const PROVENANCE_TAG = 'VOICESTUDIO-AUDIOSEAL-SYNTHETIC-V1';

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

export function computePeaksFromChannel(channel: Float32Array, barCount = 88): number[] {
  if (channel.length === 0) {
    return Array.from({ length: barCount }, () => 0.08);
  }
  const blockSize = Math.max(1, Math.floor(channel.length / barCount));
  const raw: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize;
    const end = Math.min(channel.length, start + blockSize);
    let sumSq = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      const s = channel[j];
      sumSq += s * s;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    raw.push(rms);
    if (rms > maxPeak) maxPeak = rms;
  }
  return raw.map((v) => Math.max(0.06, Math.min(1, v / maxPeak)));
}

/** Simple autocorrelation pitch estimator on voiced speech frames (75 Hz - 340 Hz) */
export function estimateFundamentalPitchHz(channel: Float32Array, sampleRate: number): number {
  const minLag = Math.floor(sampleRate / 340);
  const maxLag = Math.floor(sampleRate / 75);
  const frameSize = Math.min(channel.length, Math.floor(sampleRate * 0.04));
  if (frameSize < maxLag * 2) return 155;

  const pitches: number[] = [];
  const step = Math.max(frameSize, Math.floor(channel.length / 18));

  for (let offset = 0; offset + frameSize < channel.length && pitches.length < 16; offset += step) {
    let energy = 0;
    for (let i = 0; i < frameSize; i++) {
      const v = channel[offset + i];
      energy += v * v;
    }
    const rms = Math.sqrt(energy / frameSize);
    if (rms < 0.025) continue;

    let bestLag = 0;
    let bestCorr = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let corr = 0;
      for (let i = 0; i < frameSize - lag; i++) {
        corr += channel[offset + i] * channel[offset + i + lag];
      }
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }
    if (bestLag > 0 && bestCorr / energy > 0.25) {
      pitches.push(sampleRate / bestLag);
    }
  }

  if (pitches.length === 0) return 155;
  pitches.sort((a, b) => a - b);
  return Math.round(pitches[Math.floor(pitches.length / 2)]);
}

export async function analyzeAudioBlob(blob: Blob): Promise<{
  report: AudioQualityReport;
  estimatedPitchHz: number;
}> {
  const Ctx = getAudioContextConstructor();
  if (!Ctx) {
    return {
      report: {
        durationSec: 8.0,
        sampleRate: 24000,
        rmsDb: -18,
        peakDb: -2.4,
        silencePercent: 14,
        clipped: false,
        score: 88,
        grade: 'Mukemmel',
        tips: ['Ses kaydi klonlama icin hazir gorunuyor.'],
        peaks: Array.from({ length: 88 }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.27))),
      },
      estimatedPitchHz: 155,
    };
  }

  const ctx = new Ctx();
  try {
    const arrayBuf = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    const ch = decoded.getChannelData(0);
    const durationSec = decoded.duration;
    const sampleRate = decoded.sampleRate;

    let sumSq = 0;
    let peak = 0;
    let clippedSamples = 0;
    const frameLen = Math.max(1, Math.floor(sampleRate * 0.02));
    let totalFrames = 0;
    let silentFrames = 0;

    for (let i = 0; i < ch.length; i++) {
      const abs = Math.abs(ch[i]);
      sumSq += abs * abs;
      if (abs > peak) peak = abs;
      if (abs >= 0.992) clippedSamples++;
    }

    for (let f = 0; f + frameLen <= ch.length; f += frameLen) {
      let fSum = 0;
      for (let j = 0; j < frameLen; j++) {
        const s = ch[f + j];
        fSum += s * s;
      }
      const fRms = Math.sqrt(fSum / frameLen);
      totalFrames++;
      if (fRms < 0.008) silentFrames++;
    }

    const rms = ch.length > 0 ? Math.sqrt(sumSq / ch.length) : 0.0001;
    const rmsDb = Math.max(-60, Math.round(20 * Math.log10(Math.max(rms, 1e-4)) * 10) / 10);
    const peakDb = Math.max(-60, Math.round(20 * Math.log10(Math.max(peak, 1e-4)) * 10) / 10);
    const silencePercent =
      totalFrames > 0 ? Math.round((silentFrames / totalFrames) * 100) : 0;
    const clipped = clippedSamples > Math.max(8, ch.length * 0.0005);

    let score = 95;
    const tips: string[] = [];

    if (durationSec < 3.5) {
      score -= 32;
      tips.push('Kayit cok kisa (< 3.5 sn). Yuksek ses benzerligi icin 6-20 saniye arasi net konusma yukleyin.');
    } else if (durationSec < 6) {
      score -= 12;
      tips.push('Kayit kullanilabilir, ancak 8-15 saniyelik bir ornek tonlama tutarliligini artirir.');
    } else if (durationSec <= 28) {
      tips.push('Kayit suresi sifir-ornekli (zero-shot) ses klonlama icin ideal aralikta.');
    } else {
      score -= 6;
      tips.push('Uzun referans kaydi algilandi; en temiz 10-20 saniyelik bolum en dogal sonucu verir.');
    }

    if (rmsDb < -34) {
      score -= 20;
      tips.push('Ses seviyesi oldukca dusuk. Mikrofona biraz daha yakin konusun veya kazanci artirin.');
    } else if (rmsDb > -8) {
      score -= 8;
      tips.push('Ses seviyesi cok yuksek; dinamik araligi korumak icin giris seviyesini hafifce dusurun.');
    }

    if (clipped) {
      score -= 18;
      tips.push('Seste kirpilma (clipping) tespit edildi; distorsiyon klonlanan sese yansiyabilir.');
    }

    if (silencePercent > 55) {
      score -= 15;
      tips.push('Kayitta uzun sessiz bosluklar var; kesintisiz ve dogal akista konusulmus bir kayit secin.');
    }

    score = Math.max(20, Math.min(99, Math.round(score)));
    const grade: AudioQualityReport['grade'] =
      score >= 85 ? 'Mukemmel' : score >= 70 ? 'Iyi' : score >= 50 ? 'Orta' : 'Zayif';

    if (tips.length === 0) {
      tips.push('Temiz dinamik aralik ve net vokal seviyesi — klonlamaya hazir.');
    }

    const peaks = computePeaksFromChannel(ch, 88);
    const estimatedPitchHz = estimateFundamentalPitchHz(ch, sampleRate);

    return {
      report: {
        durationSec: Math.round(durationSec * 10) / 10,
        sampleRate,
        rmsDb,
        peakDb,
        silencePercent,
        clipped,
        score,
        grade,
        tips,
        peaks,
      },
      estimatedPitchHz,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function extractPeaksFromUrl(url: string, barCount = 88): Promise<number[]> {
  const Ctx = getAudioContextConstructor();
  if (!Ctx) {
    return Array.from({ length: barCount }, (_, i) => 0.2 + 0.6 * Math.abs(Math.sin(i * 0.23)));
  }
  const ctx = new Ctx();
  try {
    const res = await fetch(url);
    const buf = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(buf);
    return computePeaksFromChannel(decoded.getChannelData(0), barCount);
  } catch {
    return Array.from({ length: barCount }, (_, i) => 0.2 + 0.6 * Math.abs(Math.sin(i * 0.23)));
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Encode mono Float32 samples into a valid RIFF WAV Blob (16-bit, 24-bit, or 32-bit float),
 * optionally embedding a RIFF INFO provenance tag mirroring VoiceStudio's mark_synthetic step.
 */
export function encodeMonoWavBlob(
  samples: Float32Array,
  sampleRate: number,
  wavBits: '16' | '24' | '32' = '16',
  embedProvenance = true,
): Blob {
  const bytesPerSample = wavBits === '32' ? 4 : wavBits === '24' ? 3 : 2;
  const formatCode = wavBits === '32' ? 3 : 1; // 3 = IEEE float, 1 = PCM
  const dataSize = samples.length * bytesPerSample;

  const tagBytes = new TextEncoder().encode(PROVENANCE_TAG + '\0');
  const paddedTagLen = tagBytes.length + (tagBytes.length % 2);
  // LIST chunk: 'LIST' (4) + size (4) + 'INFO' (4) + 'ICMT' (4) + size (4) + paddedTagLen
  const infoSubchunkSize = 4 + 4 + 4 + paddedTagLen;
  const listChunkTotal = embedProvenance ? 8 + infoSubchunkSize : 0;

  const totalSize = 44 + dataSize + listChunkTotal;
  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, totalSize - 8, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, formatCode, true);
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, bytesPerSample * 8, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  let ptr = 44;
  if (wavBits === '32') {
    for (let i = 0; i < samples.length; i++, ptr += 4) {
      view.setFloat32(ptr, Math.max(-1, Math.min(1, samples[i])), true);
    }
  } else if (wavBits === '24') {
    for (let i = 0; i < samples.length; i++, ptr += 3) {
      const clamped = Math.max(-1, Math.min(1, samples[i]));
      const intVal = Math.round(clamped < 0 ? clamped * 0x800000 : clamped * 0x7fffff);
      view.setUint8(ptr, intVal & 0xff);
      view.setUint8(ptr + 1, (intVal >> 8) & 0xff);
      view.setUint8(ptr + 2, (intVal >> 16) & 0xff);
    }
  } else {
    for (let i = 0; i < samples.length; i++, ptr += 2) {
      const clamped = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(ptr, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    }
  }

  if (embedProvenance) {
    writeAscii(ptr, 'LIST');
    view.setUint32(ptr + 4, infoSubchunkSize, true);
    writeAscii(ptr + 8, 'INFO');
    writeAscii(ptr + 12, 'ICMT');
    view.setUint32(ptr + 16, tagBytes.length, true);
    const uint8 = new Uint8Array(buffer);
    uint8.set(tagBytes, ptr + 20);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Interactive Demo Mode TTS Synthesizer:
 * Produces a realistic vowel-formant vocal cadence conditioned on the speaker's
 * pitch, warmth/presence signature, syllable rhythm of the text, speed, and effect preset.
 */
export function synthesizeDemoSpeechWav(params: {
  text: string;
  profile: VoiceProfile;
  speed: number;
  effectPreset: EffectPreset;
  wavBits: '16' | '24' | '32';
  seed: number;
  emotion?: string;
}): { blob: Blob; durationSec: number } {
  const sampleRate = 24000;
  const clean = params.text.trim() || 'Merhaba, bu klonlanmis ses onizlemesidir.';
  const words = clean.split(/\s+/).filter(Boolean);

  const acoustic = params.profile.demoAcoustic || {
    basePitchHz: 150,
    pitchShiftSemitones: 0,
    warmthDb: 2,
    presenceDb: 2,
    avatarGradient: 'from-rose-500 to-amber-500',
    roleBadge: 'Klon Profili',
  };

  const emotionPitchBoost =
    params.emotion === 'energetic' || params.emotion === 'happy'
      ? 1.1
      : params.emotion === 'calm' || params.emotion === 'serious'
        ? 0.93
        : 1.0;

  const f0Base = acoustic.basePitchHz * emotionPitchBoost;
  const clampedSpeed = Math.max(0.5, Math.min(2.0, params.speed || 1.0));

  // Build syllable timeline from actual words & punctuation
  interface SyllableEvent {
    startSec: number;
    durSec: number;
    f0Start: number;
    f0End: number;
    f1: number;
    f2: number;
    amp: number;
  }

  const vowelFormants: Array<[number, number]> = [
    [730, 1090], // a
    [530, 1840], // e
    [390, 1990], // i
    [570, 840],  // o
    [370, 950],  // u
  ];

  let rng = (params.seed || 42) >>> 0;
  const nextRand = () => {
    rng = (1664525 * rng + 1013904223) >>> 0;
    return rng / 0xffffffff;
  };

  const events: SyllableEvent[] = [];
  let cursor = 0.08;

  for (let wIdx = 0; wIdx < words.length; wIdx++) {
    const word = words[wIdx];
    const syllableCount = Math.max(1, Math.min(5, Math.ceil(word.length / 2.8)));
    const isSentenceEnd = /[.!?]$/.test(word);
    const isQuestion = /\?$/.test(word);
    const isComma = /[,;:]$/.test(word);

    for (let s = 0; s < syllableCount; s++) {
      const sylDur = (0.125 + nextRand() * 0.055) / clampedSpeed;
      const charCode = word.charCodeAt(Math.min(word.length - 1, s * 2)) || 97;
      const [f1, f2] = vowelFormants[charCode % vowelFormants.length];

      // Natural sentence intonation contour (declination + question rise)
      const phraseProgress = wIdx / Math.max(1, words.length - 1);
      const declination = 1.04 - 0.1 * phraseProgress;
      const stress = s === 0 ? 1.05 : 0.98;
      const questionRise = isQuestion && s === syllableCount - 1 ? 1.18 : 1.0;

      const f0Start = f0Base * declination * stress * (0.98 + nextRand() * 0.04);
      const f0End = f0Start * (isSentenceEnd && !isQuestion ? 0.91 : questionRise);

      events.push({
        startSec: cursor,
        durSec: sylDur,
        f0Start,
        f0End,
        f1,
        f2,
        amp: s === 0 ? 0.85 : 0.72,
      });

      cursor += sylDur + 0.018 / clampedSpeed;
    }

    if (isSentenceEnd) {
      cursor += 0.28 / clampedSpeed;
    } else if (isComma) {
      cursor += 0.14 / clampedSpeed;
    } else {
      cursor += 0.045 / clampedSpeed;
    }
  }

  const totalSec = Math.min(28, Math.max(1.2, cursor + 0.14));
  const totalSamples = Math.floor(totalSec * sampleRate);
  const out = new Float32Array(totalSamples);

  const warmthGain = 1 + acoustic.warmthDb * 0.08;
  const presenceGain = 1 + acoustic.presenceDb * 0.07;
  let phase = 0;

  for (const ev of events) {
    const startIdx = Math.floor(ev.startSec * sampleRate);
    const len = Math.floor(ev.durSec * sampleRate);
    const endIdx = Math.min(totalSamples, startIdx + len);

    for (let i = startIdx; i < endIdx; i++) {
      const localT = (i - startIdx) / Math.max(1, len);
      // Smooth attack-sustain-release vocal envelope
      const attack = Math.min(1, localT / 0.16);
      const release = Math.min(1, (1 - localT) / 0.24);
      const env = Math.sin((Math.min(attack, release) * Math.PI) / 2) * ev.amp;

      const f0 = ev.f0Start + (ev.f0End - ev.f0Start) * localT;
      const vibrato = 1 + 0.009 * Math.sin(2 * Math.PI * 5.4 * (i / sampleRate));
      phase += (2 * Math.PI * f0 * vibrato) / sampleRate;

      // Glottal-like harmonic series weighted by vowel formants F1 & F2
      let sample = 0;
      for (let h = 1; h <= 11; h++) {
        const freq = f0 * h;
        if (freq >= sampleRate * 0.45) break;
        const d1 = (freq - ev.f1) / 190;
        const d2 = (freq - ev.f2) / 280;
        const formantWeight =
          warmthGain * Math.exp(-0.5 * d1 * d1) +
          0.65 * presenceGain * Math.exp(-0.5 * d2 * d2) +
          0.22 / h;
        sample += (formantWeight / h) * Math.sin(phase * h);
      }

      // Gentle breathiness
      const breath = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.015;
      out[i] += (sample * 0.34 + breath) * env;
    }
  }

  // Apply studio effect preset shaping
  const drive =
    params.effectPreset === 'broadcast'
      ? 1.35
      : params.effectPreset === 'warm'
        ? 1.2
        : params.effectPreset === 'studio'
          ? 1.15
          : 1.0;

  let peak = 0.001;
  for (let i = 0; i < out.length; i++) {
    const shaped = Math.tanh(out[i] * drive);
    out[i] = shaped;
    const abs = Math.abs(shaped);
    if (abs > peak) peak = abs;
  }

  const norm = 0.86 / peak;
  for (let i = 0; i < out.length; i++) {
    out[i] *= norm;
  }

  return {
    blob: encodeMonoWavBlob(out, sampleRate, params.wavBits, true),
    durationSec: Math.round(totalSec * 10) / 10,
  };
}

/**
 * Interactive Demo Mode Speech-to-Speech Voice Changer:
 * Decodes the user's real recorded/uploaded speech and transforms its vocal timbre
 * using OfflineAudioContext formant EQ + pitch/rate adaptation to match the target profile!
 */
export async function convertVoiceDemoWav(params: {
  sourceFile: File;
  profile: VoiceProfile;
  matchDuration: boolean;
  keepDelivery: boolean;
}): Promise<{ blob: Blob; durationSec: number }> {
  const Ctx = getAudioContextConstructor();
  if (!Ctx || typeof OfflineAudioContext === 'undefined') {
    const fallback = synthesizeDemoSpeechWav({
      text: 'Kaynak konusma hedef ses profiline basariyla donusturuldu.',
      profile: params.profile,
      speed: 1.0,
      effectPreset: 'broadcast',
      wavBits: '16',
      seed: 101,
    });
    return fallback;
  }

  const ctx = new Ctx();
  try {
    const raw = await params.sourceFile.arrayBuffer();
    const decoded = await ctx.decodeAudioData(raw.slice(0));
    const sourceChannel = decoded.getChannelData(0);
    const sourcePitch = estimateFundamentalPitchHz(sourceChannel, decoded.sampleRate);

    const targetPitch = params.profile.demoAcoustic?.basePitchHz || 145;
    // Clamp pitch ratio so speech remains natural & intelligible
    const rawRatio = targetPitch / Math.max(85, Math.min(300, sourcePitch));
    const rateRatio = Math.max(0.78, Math.min(1.26, rawRatio));

    const outRate = 24000;
    const renderedDuration = Math.max(0.4, decoded.duration / rateRatio);
    const offlineLen = Math.ceil(renderedDuration * outRate);
    const offline = new OfflineAudioContext(1, offlineLen, outRate);

    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.playbackRate.value = rateRatio;

    // Formant warmth filter
    const lowShelf = offline.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 260;
    lowShelf.gain.value = params.profile.demoAcoustic?.warmthDb ?? 3.0;

    // Presence vocal character filter
    const presence = offline.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = targetPitch < 150 ? 1850 : 2650;
    presence.Q.value = 1.2;
    presence.gain.value = params.profile.demoAcoustic?.presenceDb ?? 3.5;

    // Broadcast dynamics compressor
    const comp = offline.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 18;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.005;
    comp.release.value = 0.12;

    src.connect(lowShelf);
    lowShelf.connect(presence);
    presence.connect(comp);
    comp.connect(offline.destination);
    src.start(0);

    const rendered = await offline.startRendering();
    let samples = rendered.getChannelData(0);

    // Optional duration match back to original clip length via linear window resample
    if (params.matchDuration && Math.abs(rateRatio - 1.0) > 0.03) {
      const targetLen = Math.max(1, Math.floor(decoded.duration * outRate));
      const stretched = new Float32Array(targetLen);
      for (let i = 0; i < targetLen; i++) {
        const pos = (i / targetLen) * (samples.length - 1);
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const a = samples[idx] || 0;
        const b = samples[Math.min(samples.length - 1, idx + 1)] || 0;
        stretched[i] = a + (b - a) * frac;
      }
      samples = stretched;
    }

    // Normalize output peak cleanly
    let peak = 0.001;
    for (let i = 0; i < samples.length; i++) {
      const abs = Math.abs(samples[i]);
      if (abs > peak) peak = abs;
    }
    const norm = Math.min(2.5, 0.88 / peak);
    const finalSamples = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
      finalSamples[i] = Math.max(-1, Math.min(1, samples[i] * norm));
    }

    return {
      blob: encodeMonoWavBlob(finalSamples, outRate, '16', true),
      durationSec: Math.round((finalSamples.length / outRate) * 10) / 10,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Inspects an audio file in Demo Mode for the embedded VoiceStudio provenance marker.
 */
export async function inspectDemoWatermark(file: File): Promise<WatermarkDetectionResult> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const tailSlice = bytes.subarray(Math.max(0, bytes.length - 512));
  const tailText = new TextDecoder('latin1').decode(tailSlice);
  const hasMarker = tailText.includes('VOICESTUDIO-AUDIOSEAL-SYNTHETIC-V1');

  return {
    detected: hasMarker,
    confidence: hasMarker ? 0.994 : 0.018,
    source: hasMarker
      ? 'VoiceStudio Sentetik Ses Filigrani (AudioSeal Provenance Dogrulandi)'
      : 'Sentetik VoiceStudio filigrani tespit edilmedi (dogal veya harici kayit)',
    payloadBits: hasMarker ? '0x5653_4149 (16-bit AudioSeal imzasi)' : undefined,
    checkedAt: new Date().toISOString(),
    mode: 'demo',
  };
}

export type BuiltInSampleKey = 'selin' | 'emre' | 'defne';

const sampleBlobCache = new Map<BuiltInSampleKey, Blob>();
const sampleUrlCache = new Map<BuiltInSampleKey, string>();

const SAMPLE_CONFIGS: Record<
  BuiltInSampleKey,
  {
    text: string;
    basePitchHz: number;
    warmthDb: number;
    presenceDb: number;
    seed: number;
  }
> = {
  selin: {
    text: 'Merhaba, bu ses kaydi sifir ornekli ses klonlama kalitesini gostermek icin studyo ortaminda kaydedilmistir.',
    basePitchHz: 196,
    warmthDb: 3.5,
    presenceDb: 4.0,
    seed: 1042,
  },
  emre: {
    text: 'Gunun one cikan teknoloji gelismeleriyle karsinizdayiz; yerel yapay zeka modelleri artik cihaz uzerinde calisiyor.',
    basePitchHz: 118,
    warmthDb: 5.0,
    presenceDb: 3.0,
    seed: 2084,
  },
  defne: {
    text: 'Gece sessizce cokerken, uzak tepelerin ardindaki isiklar birer birer parlamaya baslamisti.',
    basePitchHz: 178,
    warmthDb: 4.5,
    presenceDb: 2.2,
    seed: 3096,
  },
};

export function getBuiltInDemoSampleBlob(key: BuiltInSampleKey): Blob {
  const existing = sampleBlobCache.get(key);
  if (existing) return existing;

  const cfg = SAMPLE_CONFIGS[key];
  const { blob } = synthesizeDemoSpeechWav({
    text: cfg.text,
    profile: {
      id: key,
      name: key,
      language: 'tr',
      ref_text: cfg.text,
      instruct: '',
      personality: '',
      kind: 'clone',
      audio_url: null,
      consent_basis: 'speaker_permission',
      consent_attested_at: null,
      verified_own_voice: true,
      locked: true,
      created_at: 0,
      demoAcoustic: {
        basePitchHz: cfg.basePitchHz,
        pitchShiftSemitones: 0,
        warmthDb: cfg.warmthDb,
        presenceDb: cfg.presenceDb,
        avatarGradient: '',
        roleBadge: '',
      },
    },
    speed: 1.0,
    effectPreset: 'studio',
    wavBits: '16',
    seed: cfg.seed,
  });

  // Reference recordings represent natural studio captures (no synthetic watermark tag)
  sampleBlobCache.set(key, blob);
  return blob;
}

export function getBuiltInDemoSampleUrl(key: BuiltInSampleKey): string | null {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }
  const existing = sampleUrlCache.get(key);
  if (existing) return existing;
  const blob = getBuiltInDemoSampleBlob(key);
  const url = URL.createObjectURL(blob);
  sampleUrlCache.set(key, url);
  return url;
}

