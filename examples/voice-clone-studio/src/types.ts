export type ConnectionMode = 'auto' | 'live' | 'demo';

export type ConsentBasis = 'own_voice' | 'speaker_permission';

export type EffectPreset = 'broadcast' | 'studio' | 'warm' | 'raw';

export interface ConnectionConfig {
  mode: ConnectionMode;
  /** Optional external VoiceStudio server URL (routed safely via server bridge) */
  customUpstreamUrl: string;
  /** Optional OMNIVOICE_API_KEY Bearer token */
  apiKey: string;
  /** Optional 6-digit network share PIN (X-OmniVoice-Pin) */
  sharePin: string;
}

export interface BridgeHealthStatus {
  reachable: boolean;
  activeMode: 'live' | 'demo';
  upstream: string;
  status?: number;
  reason?: string;
  engineName?: string;
}

export interface AudioQualityReport {
  durationSec: number;
  sampleRate: number;
  rmsDb: number;
  peakDb: number;
  silencePercent: number;
  clipped: boolean;
  score: number;
  grade: 'Mukemmel' | 'Iyi' | 'Orta' | 'Zayif';
  tips: string[];
  peaks: number[];
}

export interface VoiceProfile {
  id: string;
  name: string;
  language: string;
  ref_text: string;
  instruct: string;
  personality: string;
  kind: 'clone' | 'design';
  audio_url: string | null;
  image_url?: string | null;
  consent_basis: ConsentBasis | '';
  consent_attested_at: string | null;
  verified_own_voice: boolean;
  locked: boolean;
  created_at: number;
  isDemoSeed?: boolean;
  /** Acoustic fingerprint used by interactive browser Demo Mode DSP */
  demoAcoustic?: {
    basePitchHz: number;
    pitchShiftSemitones: number;
    warmthDb: number;
    presenceDb: number;
    avatarGradient: string;
    roleBadge: string;
  };
}

export interface CreateCloneProfileInput {
  name: string;
  refAudioFile: File;
  refText: string;
  language: string;
  personality: string;
  instruct: string;
  consentBasis: ConsentBasis;
  consentAudioFile?: File | null;
  consentStatement?: string;
  qualityReport?: AudioQualityReport | null;
}

export interface GenerateSpeechInput {
  text: string;
  profile: VoiceProfile;
  language: string;
  speed: number;
  guidanceScale: number;
  denoise: boolean;
  effectPreset: EffectPreset;
  wavBits: '16' | '24' | '32';
  seed?: number | null;
  emotion?: string;
  instantRefAudio?: File | null;
  instantRefText?: string;
}

export interface GeneratedTake {
  id: string;
  text: string;
  profileId: string;
  profileName: string;
  language: string;
  audioUrl: string;
  referenceAudioUrl: string | null;
  durationSec: number;
  genTimeSec: number;
  seed: number;
  speed: number;
  guidanceScale: number;
  effectPreset: EffectPreset;
  emotion?: string;
  starred: boolean;
  createdAt: number;
  sourceMode: 'live' | 'demo';
  kind: 'tts' | 'convert';
  watermarked: boolean;
}

export interface ConvertVoiceInput {
  sourceAudio: File;
  sourceAudioUrl: string;
  profile: VoiceProfile;
  language: string;
  matchDuration: boolean;
  keepDelivery: boolean;
}

export interface WatermarkDetectionResult {
  detected: boolean;
  confidence: number;
  source: string;
  payloadBits?: string;
  checkedAt: string;
  mode: 'live' | 'demo';
}
