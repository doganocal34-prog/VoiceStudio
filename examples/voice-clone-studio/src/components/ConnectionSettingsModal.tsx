import React, { useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  Server,
  Terminal,
  Wifi,
  X,
} from 'lucide-react';
import type { BridgeHealthStatus, ConnectionConfig, ConnectionMode } from '../types';

interface ConnectionSettingsModalProps {
  open: boolean;
  config: ConnectionConfig;
  health: BridgeHealthStatus;
  onClose: () => void;
  onSaveAndTest: (next: ConnectionConfig) => Promise<void>;
}

export const ConnectionSettingsModal: React.FC<ConnectionSettingsModalProps> = ({
  open,
  config,
  health,
  onClose,
  onSaveAndTest,
}) => {
  const [mode, setMode] = useState<ConnectionMode>(config.mode);
  const [customUpstreamUrl, setCustomUpstreamUrl] = useState(config.customUpstreamUrl);
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [sharePin, setSharePin] = useState(config.sharePin);
  const [testing, setTesting] = useState(false);

  if (!open) return null;

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    try {
      await onSaveAndTest({
        mode,
        customUpstreamUrl: customUpstreamUrl.trim(),
        apiKey: apiKey.trim(),
        sharePin: sharePin.trim(),
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Server className="h-5 w-5 text-rose-400" />
            <h3 className="text-base font-bold text-zinc-100">
              VoiceStudio Arka Uç (Backend) Bağlantı Ayarları
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Current Status Banner */}
        <div
          className={`mb-5 flex items-start gap-3 rounded-xl border p-3.5 text-xs ${
            health.reachable
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
          }`}
        >
          {health.reachable ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          )}
          <div>
            <div className="font-semibold">
              {health.reachable
                ? `Canlı VoiceStudio Sunucusu Bağlı (${health.upstream})`
                : `Aktif Çalışma Modu: ${
                    health.activeMode === 'demo'
                      ? 'Etkileşimli Tarayıcı Demo Modu'
                      : 'Canlı Sunucu Bekleniyor'
                  }`}
            </div>
            {health.reason && <p className="mt-0.5 opacity-90">{health.reason}</p>}
          </div>
        </div>

        <form onSubmit={handleApply} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Çalışma Modu Seçimi
            </label>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {(
                [
                  { id: 'auto', label: 'Otomatik (Önerilen)' },
                  { id: 'live', label: 'Yalnızca Canlı API' },
                  { id: 'demo', label: 'Demo Modu' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`rounded-xl border py-2.5 font-semibold transition ${
                    mode === opt.id
                      ? 'border-rose-500 bg-rose-500/15 text-rose-200'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">
              Özel VoiceStudio Sunucu Adresi (Boş bırakılırsa varsayılan port 3900 köprüsü kullanılır)
            </label>
            <input
              type="text"
              value={customUpstreamUrl}
              onChange={(e) => setCustomUpstreamUrl(e.target.value)}
              placeholder="Örn: https://gpu-sunucunuz.ornek.com:3900"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">
                API Anahtarı (`OMNIVOICE_API_KEY`)
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Yerel bağlantıda gerekmez"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">
                Ağ Paylaşım PIN Kodu (`X-OmniVoice-Pin`)
              </label>
              <input
                type="text"
                maxLength={6}
                value={sharePin}
                onChange={(e) => setSharePin(e.target.value)}
                placeholder="6 haneli PIN (isteğe bağlı)"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Local Quickstart Box */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 text-xs text-zinc-400">
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-zinc-200">
              <Terminal className="h-3.5 w-3.5 text-rose-400" />
              Kendi Bilgisayarınızda Gerçek GPU Klonlama Motorunu Başlatmak İçin:
            </div>
            <pre className="overflow-x-auto rounded-lg bg-zinc-950 p-2.5 font-mono text-[11px] text-zinc-300">
              {`# Seçenek A: VoiceStudio depo kök dizininde Python arka ucunu başlatın
uv run uvicorn backend.main:app --port 3900

# Seçenek B: Docker ile başlatın
docker run -p 3900:3900 ghcr.io/debpalash/voicestudio:stable`}
            </pre>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              Kapat
            </button>
            <button
              type="submit"
              disabled={testing}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white shadow hover:bg-rose-400 disabled:opacity-50"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Kaydet ve Bağlantıyı Test Et
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
