import { describe, expect, it } from 'vitest';
import {
  computePeaksFromChannel,
  encodeMonoWavBlob,
  estimateFundamentalPitchHz,
  inspectDemoWatermark,
  synthesizeDemoSpeechWav,
} from './lib/audioDsp';
import {
  buildIntegrationSnippets,
  INITIAL_DEMO_PROFILES,
} from './lib/voicestudioApi';

describe('SesKlon Stüdyo — Audio DSP & VoiceStudio API entegrasyon testleri', () => {
  it('mono WAV kodlaması geçerli RIFF/WAVE başlığı ve AudioSeal izi üretir', async () => {
    const sampleRate = 24000;
    const samples = new Float32Array(sampleRate / 2);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = 0.4 * Math.sin((2 * Math.PI * 180 * i) / sampleRate);
    }

    const blob = encodeMonoWavBlob(samples, sampleRate, '16', true);
    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBeGreaterThan(44 + samples.length * 2);

    const file = new File([blob], 'test.wav', { type: 'audio/wav' });
    const wm = await inspectDemoWatermark(file);
    expect(wm.detected).toBe(true);
    expect(wm.confidence).toBeGreaterThan(0.95);
  });

  it('harici işaretsiz ses dosyasında yanlış pozitif filigran döndürmez', async () => {
    const samples = new Float32Array(4000);
    const cleanBlob = encodeMonoWavBlob(samples, 16000, '16', false);
    const file = new File([cleanBlob], 'dogal_ses.wav', { type: 'audio/wav' });
    const wm = await inspectDemoWatermark(file);
    expect(wm.detected).toBe(false);
  });

  it('otokorelasyon temel vokal frekansını doğru tahmin eder', () => {
    const sr = 24000;
    const targetHz = 160;
    const signal = new Float32Array(sr);
    for (let i = 0; i < sr; i++) {
      signal[i] = 0.5 * Math.sin((2 * Math.PI * targetHz * i) / sr);
    }
    const estimated = estimateFundamentalPitchHz(signal, sr);
    expect(Math.abs(estimated - targetHz)).toBeLessThanOrEqual(4);
  });

  it('demo TTS sentezleyici konuşmacı profiline göre oynatılabilir WAV üretir', () => {
    const profile = INITIAL_DEMO_PROFILES[0];
    const { blob, durationSec } = synthesizeDemoSpeechWav({
      text: 'Merhaba dünya, bu bir ses klonlama testidir.',
      profile,
      speed: 1.0,
      effectPreset: 'broadcast',
      wavBits: '16',
      seed: 42,
    });
    expect(durationSec).toBeGreaterThan(1.0);
    expect(blob.size).toBeGreaterThan(10000);
  });

  it('dalga formu tepe noktalarını normalize eder ve API kod parçacıklarını üretir', () => {
    const ch = new Float32Array(1000);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.sin(i * 0.1) * 0.5;
    const peaks = computePeaksFromChannel(ch, 32);
    expect(peaks).toHaveLength(32);
    expect(Math.max(...peaks)).toBeCloseTo(1, 2);

    const snippets = buildIntegrationSnippets({
      baseUrl: 'https://voicestudio.example.internal:3900',
      profile: INITIAL_DEMO_PROFILES[0],
      text: 'Test metni',
      language: 'tr',
      speed: 1.1,
    });
    expect(snippets.curlGenerate).toContain('/generate');
    expect(snippets.pythonCloneAndSpeak).toContain('/profiles');
    expect(snippets.pythonCloneAndSpeak).toContain('/attestation');
    expect(snippets.openaiSdk).toContain('/v1');
  });
});
