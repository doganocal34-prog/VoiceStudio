import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Pause,
  Play,
  Repeat,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import { extractPeaksFromUrl } from '../lib/audioDsp';

interface WaveformPlayerProps {
  audioUrl: string;
  compareAudioUrl?: string | null;
  compareLabel?: string;
  primaryLabel?: string;
  title?: string;
  subtitle?: string;
  downloadFilename?: string;
  watermarked?: boolean;
  compact?: boolean;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const WaveformPlayer: React.FC<WaveformPlayerProps> = ({
  audioUrl,
  compareAudioUrl,
  compareLabel = 'Referans Ses',
  primaryLabel = 'Klonlanan Ses',
  title,
  subtitle,
  downloadFilename = 'voicestudio-klon.wav',
  watermarked = false,
  compact = false,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [activeTrack, setActiveTrack] = useState<'primary' | 'compare'>('primary');
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [peaks, setPeaks] = useState<number[]>(() =>
    Array.from({ length: 72 }, (_, i) => 0.18 + 0.55 * Math.abs(Math.sin(i * 0.29))),
  );

  const effectiveUrl =
    activeTrack === 'compare' && compareAudioUrl ? compareAudioUrl : audioUrl;

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    let cancelled = false;
    const barCount = compact ? 52 : 76;
    extractPeaksFromUrl(effectiveUrl, barCount).then((p) => {
      if (!cancelled) setPeaks(p);
    });
    return () => {
      cancelled = true;
    };
  }, [effectiveUrl, compact]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      try {
        el.playbackRate = playbackRate;
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = audioRef.current;
    if (!el || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  };

  const cycleRate = () => {
    const rates = [0.85, 1, 1.2, 1.5];
    const idx = rates.indexOf(playbackRate);
    setPlaybackRate(rates[(idx + 1) % rates.length]);
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div
      className={`rounded-2xl border border-zinc-800/90 bg-zinc-900/75 backdrop-blur-sm ${
        compact ? 'p-3' : 'p-4'
      }`}
    >
      <audio
        ref={audioRef}
        src={effectiveUrl}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onEnded={() => setPlaying(false)}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
      />

      {(title || compareAudioUrl || watermarked) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            {title && (
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                <Volume2 className="h-4 w-4 shrink-0 text-rose-400" />
                <span className="truncate">{title}</span>
              </div>
            )}
            {subtitle && <p className="mt-0.5 truncate text-xs text-zinc-400">{subtitle}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {watermarked && (
              <span
                title="VoiceStudio AudioSeal görünmez sentetik ses filigranı gömülüdür"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                AudioSeal İmzalı
              </span>
            )}

            {compareAudioUrl && (
              <div className="inline-flex rounded-lg border border-zinc-700/80 bg-zinc-950 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTrack('primary')}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                    activeTrack === 'primary'
                      ? 'bg-rose-500 text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {primaryLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTrack('compare')}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                    activeTrack === 'compare'
                      ? 'bg-amber-500 text-zinc-950 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Repeat className="h-3 w-3" />
                  {compareLabel}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? 'Duraklat' : 'Oynat'}
          className={`flex shrink-0 items-center justify-center rounded-full font-medium text-white shadow-lg transition active:scale-95 ${
            activeTrack === 'compare'
              ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400 shadow-amber-500/20'
              : 'bg-gradient-to-br from-rose-500 to-pink-600 hover:from-rose-400 hover:to-pink-500 shadow-rose-500/25'
          } ${compact ? 'h-9 w-9' : 'h-11 w-11'}`}
        >
          {playing ? (
            <Pause className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
          ) : (
            <Play className={`${compact ? 'h-4 w-4' : 'h-5 w-5'} translate-x-0.5`} />
          )}
        </button>

        <div
          onClick={handleScrub}
          role="slider"
          aria-label="Ses ilerleme çubuğu"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          className={`group relative flex flex-1 cursor-pointer items-center gap-[2px] overflow-hidden rounded-xl bg-zinc-950/80 px-2.5 ${
            compact ? 'h-10' : 'h-14'
          }`}
        >
          {peaks.map((val, idx) => {
            const barRatio = idx / peaks.length;
            const passed = barRatio <= progress;
            return (
              <div
                key={idx}
                className={`flex-1 rounded-full transition-colors duration-100 ${
                  passed
                    ? activeTrack === 'compare'
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                    : 'bg-zinc-700/75 group-hover:bg-zinc-600'
                }`}
                style={{
                  height: `${Math.max(14, Math.round(val * 88))}%`,
                }}
              />
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-zinc-400">
          <span>
            {formatSec(currentTime)} / {formatSec(duration)}
          </span>
          <button
            type="button"
            onClick={cycleRate}
            title="Oynatma hızı"
            className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-semibold text-zinc-300 hover:border-zinc-700 hover:text-white"
          >
            {playbackRate}x
          </button>
          {activeTrack === 'primary' && (
            <a
              href={audioUrl}
              download={downloadFilename}
              title="WAV olarak indir"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700/80 bg-zinc-800/80 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-rose-500/50 hover:bg-zinc-800 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              {!compact && <span>WAV</span>}
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
