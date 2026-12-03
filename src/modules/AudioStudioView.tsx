import { useEffect, useRef, useState } from 'react';
import { Download, Music, Pause, Play, Scissors, Sliders, Volume2 } from 'lucide-react';
import type { MediaItem, StudioLanguage } from '../types/studio';
import { api } from '../api/client';

interface AudioStudioViewProps {
  lang: StudioLanguage;
  mediaItems: MediaItem[];
  onRefreshMedia: () => Promise<void>;
  onAddToTimeline: (item: MediaItem, trackId?: 'audio1' | 'audio2' | 'voice') => void;
  onNotify: (msg: string) => void;
}

export function AudioStudioView({
  lang,
  mediaItems,
  onRefreshMedia,
  onAddToTimeline,
  onNotify,
}: AudioStudioViewProps) {
  const audioAndVideo = mediaItems.filter((m) => m.type === 'audio' || m.type === 'video');
  const [selectedId, setSelectedId] = useState<string>(audioAndVideo[0]?.id || '');
  const [secondId, setSecondId] = useState<string>('');
  const [operation, setOperation] = useState<'trim' | 'merge' | 'normalize' | 'extract' | 'mix' | 'effect'>('normalize');
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(10);
  const [volume, setVolume] = useState(100);
  const [speed, setSpeed] = useState(1);
  const [fadeIn, setFadeIn] = useState(0.5);
  const [fadeOut, setFadeOut] = useState(0.5);
  const [outputFormat, setOutputFormat] = useState<'mp3' | 'wav'>('mp3');
  const [outputName, setOutputName] = useState('tonyhoaivu_audio_mix');
  const [processing, setProcessing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const selectedItem = audioAndVideo.find((m) => m.id === selectedId) || null;

  // Draw real Web Audio API waveform from decoded audio buffer
  useEffect(() => {
    if (!selectedItem?.url || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setEndTime(Math.max(1, Math.round(selectedItem.duration || 10)));

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(selectedItem.url);
        const buf = await res.arrayBuffer();
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ac = new AudioCtx();
        const decoded = await ac.decodeAudioData(buf);
        if (cancelled) return;

        const data = decoded.getChannelData(0);
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#0D111B';
        ctx.fillRect(0, 0, w, h);

        const step = Math.ceil(data.length / w);
        const mid = h / 2;
        ctx.fillStyle = '#00D4FF';
        for (let i = 0; i < w; i++) {
          let min = 1;
          let max = -1;
          for (let j = 0; j < step; j++) {
            const val = data[i * step + j] || 0;
            if (val < min) min = val;
            if (val > max) max = val;
          }
          const barH = Math.max(2, (max - min) * mid);
          ctx.fillRect(i, mid - barH / 2, 1, barH);
        }
        await ac.close();
      } catch {
        ctx.fillStyle = '#0D111B';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#28364B';
        ctx.fillRect(0, canvas.height / 2 - 1, canvas.width, 2);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedItem?.id, selectedItem?.url, selectedItem?.duration]);

  const handleTogglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  const handleProcess = async () => {
    if (!selectedId) return;
    setProcessing(true);
    try {
      const res = await api.processAudio({
        mediaId: selectedId,
        secondMediaId: secondId || null,
        operation,
        startTime,
        endTime,
        volume,
        speed,
        fadeIn,
        fadeOut,
        outputFormat,
        outputName,
      });
      await onRefreshMedia();
      setSelectedId(res.mediaItem.id);
      onNotify(
        lang === 'vi'
          ? `Đã xử lý âm thanh (${res.mediaItem.name}) và lưu vào Media Library`
          : `Processed audio (${res.mediaItem.name}) saved to Media Library`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Audio process error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0D111B] p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#28364B]">
        <div>
          <h1 className="text-xl font-bold text-white">Audio Studio (FFmpeg + Web Audio API)</h1>
          <p className="text-xs text-[#A4B1C4] mt-1">
            {lang === 'vi'
              ? 'Cắt ghép, chuẩn hóa âm lượng, tách âm thanh từ video, trộn nhạc nền và xuất MP3/WAV Offline.'
              : 'Trim, merge, normalize, extract audio from video, mix background music, and export MP3/WAV offline.'}
          </p>
        </div>
        {selectedItem && (
          <button
            onClick={() => onAddToTimeline(selectedItem, 'audio1')}
            className="px-4 py-2 text-xs font-semibold bg-[#168BFF] text-white rounded-lg whitespace-nowrap"
          >
            {lang === 'vi' ? 'Đưa vào Timeline (Audio 1)' : 'Add to Timeline (Audio 1)'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Source Selection & Waveform */}
        <div className="lg:col-span-2 bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label className="block text-xs text-[#A4B1C4] mb-1">
                {lang === 'vi' ? 'Chọn file Âm thanh hoặc Video nguồn' : 'Source Audio / Video'}
              </label>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                {audioAndVideo.map((m) => (
                  <option key={m.id} value={m.id}>
                    [{m.type.toUpperCase()}] {m.name} ({m.duration}s)
                  </option>
                ))}
              </select>
            </div>
            {(operation === 'merge' || operation === 'mix') && (
              <div className="flex-1">
                <label className="block text-xs text-[#A4B1C4] mb-1">
                  {operation === 'merge'
                    ? lang === 'vi'
                      ? 'File ghép nối tiếp'
                      : 'Second file to merge'
                    : lang === 'vi'
                    ? 'Nhạc nền trộn thêm'
                    : 'Background music to mix'}
                </label>
                <select
                  value={secondId}
                  onChange={(e) => setSecondId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
                >
                  <option value="">-- Chọn file --</option>
                  {audioAndVideo.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.duration}s)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Waveform Canvas */}
          <div className="rounded-lg border border-[#28364B] bg-[#0D111B] p-3">
            <canvas ref={canvasRef} width={760} height={150} className="w-full h-36 rounded" />
            {selectedItem && (
              <div className="mt-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleTogglePlay}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-[#168BFF] text-white rounded-lg flex items-center gap-1.5"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <audio
                    ref={audioRef}
                    src={selectedItem.url}
                    onEnded={() => setIsPlaying(false)}
                    controls
                    className="h-8 max-w-xs"
                  />
                </div>
                <span className="text-xs font-mono-tabular text-[#A4B1C4]">
                  {selectedItem.duration}s · {selectedItem.codec}
                </span>
              </div>
            )}
          </div>

          {/* Operation Selector */}
          <div>
            <label className="block text-xs text-[#A4B1C4] mb-2">
              {lang === 'vi' ? 'Chế độ xử lý FFmpeg' : 'FFmpeg Operation'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  ['normalize', lang === 'vi' ? 'Chuẩn hóa Loudnorm' : 'Normalize'],
                  ['trim', lang === 'vi' ? 'Cắt đoạn Trim' : 'Trim Audio'],
                  ['effect', lang === 'vi' ? 'Âm lượng / Tốc độ / Fade' : 'Gain / Speed / Fade'],
                  ['extract', lang === 'vi' ? 'Tách Audio từ Video' : 'Extract from Video'],
                  ['merge', lang === 'vi' ? 'Ghép nối tiếp 2 Audio' : 'Merge 2 Audios'],
                  ['mix', lang === 'vi' ? 'Chèn & Trộn nhạc nền' : 'Mix Background Music'],
                ] as const
              ).map(([op, label]) => (
                <button
                  key={op}
                  onClick={() => setOperation(op)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                    operation === op
                      ? 'bg-[#168BFF]/20 border-[#168BFF] text-white'
                      : 'bg-[#0D111B] border-[#28364B] text-[#A4B1C4] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Parameters & Export */}
        <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-white pb-2 border-b border-[#28364B]">
            <Sliders className="w-4 h-4 text-[#00D4FF]" />
            <span>{lang === 'vi' ? 'Thông số xử lý' : 'Parameters'}</span>
          </div>

          {operation === 'trim' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[#A4B1C4] mb-1">Start (s)</label>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={startTime}
                  onChange={(e) => setStartTime(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[#A4B1C4] mb-1">End (s)</label>
                <input
                  type="number"
                  min={0.5}
                  step={0.1}
                  value={endTime}
                  onChange={(e) => setEndTime(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white font-mono-tabular"
                />
              </div>
            </div>
          )}

          <div>
            <div className="flex justify-between text-[#A4B1C4] mb-1">
              <span className="flex items-center gap-1">
                <Volume2 className="w-3.5 h-3.5" /> Volume
              </span>
              <span className="font-mono-tabular text-white">{volume}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={200}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-full studio-range"
            />
          </div>

          <div>
            <div className="flex justify-between text-[#A4B1C4] mb-1">
              <span>Speed (atempo)</span>
              <span className="font-mono-tabular text-white">{speed}x</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="w-full studio-range"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#A4B1C4] mb-1">Fade In (s)</label>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={fadeIn}
                onChange={(e) => setFadeIn(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-[#A4B1C4] mb-1">Fade Out (s)</label>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={fadeOut}
                onChange={(e) => setFadeOut(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white font-mono-tabular"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#A4B1C4] mb-1">Format</label>
              <select
                value={outputFormat}
                onChange={(e) => setOutputFormat(e.target.value as 'mp3' | 'wav')}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
              >
                <option value="mp3">MP3 (192kbps)</option>
                <option value="wav">WAV (PCM 16-bit)</option>
              </select>
            </div>
            <div>
              <label className="block text-[#A4B1C4] mb-1">Output Name</label>
              <input
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
              />
            </div>
          </div>

          <button
            onClick={handleProcess}
            disabled={processing || !selectedId}
            className="w-full py-2.5 bg-[#168BFF] hover:bg-[#168BFF]/90 text-white font-semibold rounded-lg flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Scissors className="w-4 h-4" />
            <span>{processing ? '...' : lang === 'vi' ? 'Xử lý & Xuất MP3/WAV' : 'Process & Export'}</span>
          </button>

          {selectedItem && (
            <a
              href={selectedItem.url}
              download={selectedItem.name}
              className="w-full py-2 bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-[#00D4FF] rounded-lg flex items-center justify-center gap-2 font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Tải file hiện tại' : 'Download Current File'}</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
