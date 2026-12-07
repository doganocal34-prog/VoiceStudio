import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  AudioLines,
  Download,
  FolderKanban,
  Mic2,
  Radio,
  Settings2,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  BridgeHealthStatus,
  ConnectionConfig,
  ConvertVoiceInput,
  CreateCloneProfileInput,
  GeneratedTake,
  GenerateSpeechInput,
  VoiceProfile,
} from './types';
import {
  checkAudioWatermark,
  convertSpeechToClone,
  createCloneProfile,
  fetchVoiceProfiles,
  generateClonedSpeech,
  INITIAL_DEMO_PROFILES,
  loadConnectionConfig,
  loadDemoProfiles,
  probeVoiceStudioBackend,
  removeVoiceProfile,
  saveConnectionConfig,
  toggleLockVoiceProfile,
} from './lib/voicestudioApi';
import { CloneProfileWizard } from './components/CloneProfileWizard';
import { TtsCloneWorkspace } from './components/TtsCloneWorkspace';
import { VoiceChangerWorkspace } from './components/VoiceChangerWorkspace';
import { LibraryAndToolsWorkspace } from './components/LibraryAndToolsWorkspace';
import { ConnectionSettingsModal } from './components/ConnectionSettingsModal';

type ActiveTab = 'clone' | 'tts' | 'convert' | 'library';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('clone');
  const [config, setConfig] = useState<ConnectionConfig>(() => loadConnectionConfig());
  const [health, setHealth] = useState<BridgeHealthStatus>({
    reachable: false,
    activeMode: 'demo',
    upstream: 'VoiceStudio (:3900)',
    engineName: 'Baglanti Kontrol Ediliyor...',
  });
  const [profiles, setProfiles] = useState<VoiceProfile[]>(() => loadDemoProfiles());
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    () => loadDemoProfiles()[0]?.id || INITIAL_DEMO_PROFILES[0].id,
  );
  const [history, setHistory] = useState<GeneratedTake[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const selectedProfile =
    profiles.find((p) => p.id === selectedProfileId) ||
    profiles[0] ||
    INITIAL_DEMO_PROFILES[0];

  const syncBackendAndProfiles = useCallback(async (cfg: ConnectionConfig) => {
    const probe = await probeVoiceStudioBackend(cfg);
    setHealth(probe);
    try {
      const list = await fetchVoiceProfiles(cfg, probe.activeMode);
      const effectiveList = list.length > 0 ? list : INITIAL_DEMO_PROFILES;
      setProfiles(effectiveList);
      setSelectedProfileId((prev) =>
        effectiveList.some((p) => p.id === prev) ? prev : effectiveList[0].id,
      );
    } catch {
      const fallback = loadDemoProfiles();
      setProfiles(fallback);
    }
  }, []);

  useEffect(() => {
    void syncBackendAndProfiles(config);
  }, [config, syncBackendAndProfiles]);

  const handleSaveConnection = async (next: ConnectionConfig) => {
    saveConnectionConfig(next);
    setConfig(next);
    await syncBackendAndProfiles(next);
    setSettingsOpen(false);
  };

  const handleCreateProfile = async (
    input: CreateCloneProfileInput,
  ): Promise<VoiceProfile> => {
    const { profile, updatedDemoProfiles } = await createCloneProfile(
      config,
      health.activeMode,
      input,
      profiles,
    );
    if (updatedDemoProfiles) {
      setProfiles(updatedDemoProfiles);
    } else {
      const refreshed = await fetchVoiceProfiles(config, health.activeMode);
      setProfiles(refreshed);
    }
    setSelectedProfileId(profile.id);
    return profile;
  };

  const handleGenerateSpeech = async (
    input: GenerateSpeechInput,
  ): Promise<GeneratedTake> => {
    const take = await generateClonedSpeech(config, health.activeMode, input);
    setHistory((prev) => [take, ...prev]);
    return take;
  };

  const handleConvertVoice = async (
    input: ConvertVoiceInput,
  ): Promise<GeneratedTake> => {
    const converted = await convertSpeechToClone(config, health.activeMode, input);
    setHistory((prev) => [converted, ...prev]);
    return converted;
  };

  const handleToggleLock = async (profile: VoiceProfile) => {
    const updated = await toggleLockVoiceProfile(
      config,
      health.activeMode,
      profile,
      profiles,
    );
    if (updated) {
      setProfiles(updated);
    } else {
      const refreshed = await fetchVoiceProfiles(config, health.activeMode);
      setProfiles(refreshed);
    }
  };

  const handleDeleteProfile = async (profileId: string) => {
    const updated = await removeVoiceProfile(
      config,
      health.activeMode,
      profileId,
      profiles,
    );
    const nextList =
      updated || (await fetchVoiceProfiles(config, health.activeMode));
    const safeList = nextList.length > 0 ? nextList : INITIAL_DEMO_PROFILES;
    setProfiles(safeList);
    if (selectedProfileId === profileId) {
      setSelectedProfileId(safeList[0].id);
    }
  };

  const handleToggleStar = (takeId: string) => {
    setHistory((prev) =>
      prev.map((item) =>
        item.id === takeId ? { ...item, starred: !item.starred } : item,
      ),
    );
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    badge?: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'clone',
      label: '1. Yeni Ses Klonla',
      icon: <Mic2 className="h-4 w-4" />,
    },
    {
      id: 'tts',
      label: '2. Metinden Sese (TTS)',
      icon: <Wand2 className="h-4 w-4" />,
    },
    {
      id: 'convert',
      label: '3. Sesten Sese Dönüştür',
      icon: <ArrowRightLeft className="h-4 w-4" />,
    },
    {
      id: 'library',
      label: '4. Kütüphane, Filigran & API',
      badge: String(profiles.length),
      icon: <FolderKanban className="h-4 w-4" />,
    },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Ambient Studio Glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-rose-500/8 via-amber-500/4 to-transparent" />

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 via-pink-600 to-amber-500 shadow-lg shadow-rose-500/20">
              <AudioLines className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                  Voice Clone
                </h1>
                <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                  SesKlon · VoiceStudio
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                İzinli Sıfır-Örnekli (Zero-Shot) Ses Klonlama, 646 Dil TTS ve Sesten Sese Dönüştürme
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {typeof window !== 'undefined' &&
              (window.location.hostname.endsWith('.e2b.app') ||
                window.location.port === '5173') && (
                <a
                  href="/download/index.html"
                  download="index.html"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-md shadow-rose-500/20 transition hover:brightness-110"
                >
                  <Download className="h-3.5 w-3.5" />
                  HTML Dosyasını İndir (index.html)
                </a>
              )}

            <div className="hidden items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/80 px-3 py-1.5 text-xs text-zinc-300 md:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>AudioSeal Filigran & İzin Korumalı</span>
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition ${
                health.reachable
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
              }`}
            >
              <Radio
                className={`h-3.5 w-3.5 ${
                  health.reachable ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              <span>
                {health.reachable
                  ? 'Canlı VoiceStudio Bağlı'
                  : 'Etkileşimli Demo Modu'}
              </span>
              <Settings2 className="h-3.5 w-3.5 opacity-75" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <nav className="flex gap-1 overflow-x-auto pb-2.5 pt-1" aria-label="Ana sekmeler">
            {navItems.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'bg-gradient-to-r from-rose-500/20 to-amber-500/15 text-white ring-1 ring-rose-500/50'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                  }`}
                >
                  <span className={active ? 'text-rose-400' : 'text-zinc-500'}>
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Active Profile Quick Strip */}
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3">
          <div className="flex items-center gap-3">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span className="text-xs text-zinc-300">
              Aktif Seçili Ses Profili:{' '}
              <strong className="text-white">{selectedProfile.name}</strong>{' '}
              <span className="text-zinc-500">({selectedProfile.language})</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {activeTab !== 'tts' && (
              <button
                type="button"
                onClick={() => setActiveTab('tts')}
                className="rounded-lg border border-zinc-700 bg-zinc-800/90 px-3 py-1 font-medium text-zinc-200 transition hover:border-rose-500/40 hover:text-white"
              >
                Metin Seslendir →
              </button>
            )}
            {activeTab !== 'convert' && (
              <button
                type="button"
                onClick={() => setActiveTab('convert')}
                className="rounded-lg border border-zinc-700 bg-zinc-800/90 px-3 py-1 font-medium text-zinc-200 transition hover:border-rose-500/40 hover:text-white"
              >
                Sesten Sese Dönüştür →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'clone' && (
          <CloneProfileWizard
            profiles={profiles}
            activeMode={health.activeMode}
            onCreateProfile={handleCreateProfile}
            onSelectAndGoTts={(profile) => {
              setSelectedProfileId(profile.id);
              setActiveTab('tts');
            }}
          />
        )}

        {activeTab === 'tts' && (
          <TtsCloneWorkspace
            profiles={profiles}
            selectedProfile={selectedProfile}
            onSelectProfile={(p) => setSelectedProfileId(p.id)}
            onJumpToNewClone={() => setActiveTab('clone')}
            activeMode={health.activeMode}
            onGenerate={handleGenerateSpeech}
            recentTakes={history}
            onToggleStar={handleToggleStar}
          />
        )}

        {activeTab === 'convert' && (
          <VoiceChangerWorkspace
            profiles={profiles}
            selectedProfile={selectedProfile}
            onSelectProfile={(p) => setSelectedProfileId(p.id)}
            activeMode={health.activeMode}
            onConvert={handleConvertVoice}
            recentConverts={history.filter((h) => h.kind === 'convert')}
          />
        )}

        {activeTab === 'library' && (
          <LibraryAndToolsWorkspace
            profiles={profiles}
            selectedProfile={selectedProfile}
            history={history}
            upstreamUrl={config.customUpstreamUrl || health.upstream}
            onUseProfileInTts={(p) => {
              setSelectedProfileId(p.id);
              setActiveTab('tts');
            }}
            onToggleLockProfile={handleToggleLock}
            onDeleteProfile={handleDeleteProfile}
            onCheckWatermark={(file) =>
              checkAudioWatermark(config, health.activeMode, file)
            }
            onToggleStarTake={handleToggleStar}
          />
        )}
      </main>

      <ConnectionSettingsModal
        open={settingsOpen}
        config={config}
        health={health}
        onClose={() => setSettingsOpen(false)}
        onSaveAndTest={handleSaveConnection}
      />
    </div>
  );
};
export default App;
