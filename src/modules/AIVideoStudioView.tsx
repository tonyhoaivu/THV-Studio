import { useState } from 'react';
import { AlertTriangle, Check, Film, Image as ImageIcon, Play, Sparkles, Video } from 'lucide-react';
import type { AspectRatio, MediaItem, StudioLanguage, SystemDiagnostics } from '../types/studio';
import { api } from '../api/client';

interface AIVideoStudioViewProps {
  lang: StudioLanguage;
  diagnostics: SystemDiagnostics | null;
  mediaItems: MediaItem[];
  onRefreshMedia: () => Promise<void>;
  onAddToTimeline: (item: MediaItem) => void;
  onNotify: (msg: string) => void;
}

export function AIVideoStudioView({
  lang,
  diagnostics,
  mediaItems,
  onRefreshMedia,
  onAddToTimeline,
  onNotify,
}: AIVideoStudioViewProps) {
  const [mode, setMode] = useState<'photo_to_video' | 'text_to_video' | 'image_to_video'>('photo_to_video');

  // Photo to Video state
  const images = mediaItems.filter((m) => m.type === 'image');
  const audios = mediaItems.filter((m) => m.type === 'audio');
  const [selectedImageIds, setSelectedImageIds] = useState<string[]>(images.slice(0, 2).map((i) => i.id));
  const [effect, setEffect] = useState<
    'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'ken_burns' | 'fade' | 'crossfade' | 'light_motion'
  >('ken_burns');
  const [durPerImg, setDurPerImg] = useState(4);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [fps, setFps] = useState(30);
  const [bgAudioId, setBgAudioId] = useState<string>(audios[0]?.id || '');
  const [voiceId, setVoiceId] = useState<string>('');
  const [logoId, setLogoId] = useState<string>('');
  const [outputName, setOutputName] = useState('photo_to_video_studio');
  const [rendering, setRendering] = useState(false);
  const [resultMedia, setResultMedia] = useState<MediaItem | null>(null);

  // T2V / I2V state
  const [t2vPrompt, setT2vPrompt] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);

  const toggleImage = (id: string) => {
    setSelectedImageIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleRenderPhotoToVideo = async () => {
    if (selectedImageIds.length === 0) {
      onNotify(lang === 'vi' ? 'Vui lòng chọn ít nhất 1 hình ảnh' : 'Select at least 1 image');
      return;
    }
    setRendering(true);
    try {
      const res = await api.photoToVideo({
        imageMediaIds: selectedImageIds,
        effect,
        durationPerImage: durPerImg,
        aspectRatio,
        fps,
        audioMediaId: bgAudioId || null,
        voiceMediaId: voiceId || null,
        logoMediaId: logoId || null,
        outputName,
      });
      setResultMedia(res.mediaItem);
      await onRefreshMedia();
      onNotify(lang === 'vi' ? 'Tạo Video từ ảnh bằng FFmpeg thành công!' : 'Photo-to-Video MP4 created!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Photo-to-Video error');
    } finally {
      setRendering(false);
    }
  };

  const handleCheckLocalAIVideo = async (target: 'text_to_video' | 'image_to_video') => {
    setAiError(null);
    try {
      const res = await api.checkLocalAIVideo(target);
      onNotify(res.message);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Hardware check failed');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0D111B] p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#28364B]">
        <div>
          <h1 className="text-xl font-bold text-white">TONYHOAIVU AI VIDEO — 3 Modes</h1>
          <p className="text-xs text-[#A4B1C4] mt-1">
            {lang === 'vi'
              ? 'Chế độ Photo-to-Video chạy 100% Offline bằng FFmpeg không cần Internet hay model AI nặng.'
              : 'Photo-to-Video runs 100% offline via FFmpeg; Text/Image-to-Video checks local GPU VRAM & ComfyUI.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#141B29] border border-[#28364B] rounded-lg">
          {(
            [
              ['photo_to_video', '3. Photo to Video (FFmpeg)'],
              ['text_to_video', '1. Text to Video (AI)'],
              ['image_to_video', '2. Image to Video (AI)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setMode(id);
                setAiError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === id ? 'bg-[#168BFF] text-white' : 'text-[#A4B1C4] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'photo_to_video' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Select Images */}
          <div className="lg:col-span-2 bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">
                {lang === 'vi'
                  ? `Chọn nhiều hình ảnh (${selectedImageIds.length} đã chọn)`
                  : `Select Images (${selectedImageIds.length} selected)`}
              </span>
              <span className="text-xs text-[#00D4FF] font-mono-tabular">FFmpeg Offline Ready</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
              {images.map((img) => {
                const active = selectedImageIds.includes(img.id);
                return (
                  <button
                    key={img.id}
                    onClick={() => toggleImage(img.id)}
                    className={`relative rounded-lg overflow-hidden border text-left transition-all ${
                      active ? 'border-[#00D4FF] ring-2 ring-[#00D4FF]/40' : 'border-[#28364B] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={img.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover"
                    />
                    <div className="p-1.5 bg-[#0D111B] text-[11px] text-white truncate">{img.name}</div>
                    {active && (
                      <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#168BFF] flex items-center justify-center">
                        <Check className="w-3 h-3 text-white" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {resultMedia && (
              <div className="p-4 rounded-xl bg-[#0D111B] border border-[#168BFF]/60 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">{resultMedia.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-[#00D4FF]">
                      {resultMedia.duration}s · {(resultMedia.size_bytes / 1024).toFixed(1)} KB
                    </span>
                    <button
                      onClick={() => onAddToTimeline(resultMedia)}
                      className="px-3 py-1 bg-[#168BFF] text-white font-semibold rounded-lg"
                    >
                      + Timeline
                    </button>
                  </div>
                </div>
                <video src={resultMedia.url} controls className="w-full max-h-72 rounded-lg bg-black" />
              </div>
            )}
          </div>

          {/* Photo-to-Video Config */}
          <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-3.5 text-xs">
            <div className="flex items-center gap-2 text-sm font-semibold text-white pb-2 border-b border-[#28364B]">
              <Film className="w-4 h-4 text-[#00D4FF]" />
              <span>{lang === 'vi' ? 'Hiệu ứng & Âm thanh' : 'Effects & Audio'}</span>
            </div>

            <div>
              <label className="block text-[#A4B1C4] mb-1">Hiệu ứng chuyển động</label>
              <select
                value={effect}
                onChange={(e) => setEffect(e.target.value as typeof effect)}
                className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                <option value="ken_burns">Ken Burns (Zoom + Pan)</option>
                <option value="zoom_in">Zoom In</option>
                <option value="zoom_out">Zoom Out</option>
                <option value="pan_left">Pan Left</option>
                <option value="pan_right">Pan Right</option>
                <option value="fade">Fade</option>
                <option value="crossfade">Crossfade</option>
                <option value="light_motion">Motion nhẹ</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[#A4B1C4] mb-1">Thời lượng / ảnh (s)</label>
                <input
                  type="number"
                  min={2}
                  max={15}
                  value={durPerImg}
                  onChange={(e) => setDurPerImg(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[#A4B1C4] mb-1">Tỷ lệ</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                  className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
                >
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                  <option value="1:1">1:1</option>
                  <option value="4:5">4:5</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[#A4B1C4] mb-1">Nhạc nền (Tùy chọn)</label>
              <select
                value={bgAudioId}
                onChange={(e) => setBgAudioId(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
              >
                <option value="">-- Không nhạc nền --</option>
                {audios.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[#A4B1C4] mb-1">Giọng đọc (Tùy chọn)</label>
              <select
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
              >
                <option value="">-- Không giọng đọc --</option>
                {audios.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[#A4B1C4] mb-1">Logo chèn góc (Tùy chọn)</label>
              <select
                value={logoId}
                onChange={(e) => setLogoId(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
              >
                <option value="">-- Không Logo --</option>
                {images.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[#A4B1C4] mb-1">Tên Video xuất ra</label>
              <input
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
              />
            </div>

            <button
              onClick={handleRenderPhotoToVideo}
              disabled={rendering || selectedImageIds.length === 0}
              className="w-full py-2.5 bg-[#168BFF] hover:bg-[#168BFF]/90 text-white font-semibold rounded-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              <span>{rendering ? 'Rendering FFmpeg...' : lang === 'vi' ? 'Tạo Video MP4 ngay' : 'Render MP4 Now'}</span>
            </button>
          </div>
        </div>
      ) : (
        /* Modes 1 & 2: Honest Hardware & Local Model Guard */
        <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-6 space-y-5 max-w-3xl">
          <div className="flex items-start gap-3 p-4 rounded-lg bg-[#0D111B] border border-[#28364B]">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <div className="text-white font-semibold">
                {mode === 'text_to_video'
                  ? 'Chế độ 1: Text-to-Video (Wan 2.1 / CogVideoX / ComfyUI Video)'
                  : 'Chế độ 2: Image-to-Video (Stable Video Diffusion XT / Wan I2V)'}
              </div>
              <div className="text-[#A4B1C4]">
                GPU hiện tại: {diagnostics?.gpuDetected ? `${diagnostics.gpuName} (${diagnostics.gpuVramGb} GB VRAM)` : 'Không có GPU CUDA'} · ComfyUI Local:{' '}
                {diagnostics?.comfyUiRunning ? 'Đang chạy' : 'Chưa kết nối'}
              </div>
            </div>
          </div>

          {mode === 'image_to_video' && (
            <div>
              <label className="block text-xs text-[#A4B1C4] mb-1.5">Chọn ảnh gốc</label>
              <select className="w-full px-3 py-2 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white">
                {images.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs text-[#A4B1C4] mb-1.5">
              {mode === 'text_to_video' ? 'Mô tả video (Prompt)' : 'Mô tả chuyển động (Motion Prompt)'}
            </label>
            <textarea
              rows={3}
              value={t2vPrompt}
              onChange={(e) => setT2vPrompt(e.target.value)}
              placeholder="Cinematic slow aerial pan over misty lotus pagoda..."
              className="w-full p-3 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            />
          </div>

          {aiError && (
            <div className="p-3.5 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 leading-relaxed">
              {aiError}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => handleCheckLocalAIVideo(mode)}
              className="px-4 py-2 text-xs font-semibold bg-[#168BFF] text-white rounded-lg flex items-center gap-2"
            >
              {mode === 'text_to_video' ? <Sparkles className="w-4 h-4" /> : <Video className="w-4 h-4" />}
              <span>
                {lang === 'vi' ? 'Kiểm tra phần cứng & Chạy AI Video Local' : 'Verify Hardware & Run Local AI'}
              </span>
            </button>
            <button
              onClick={() => setMode('photo_to_video')}
              className="px-4 py-2 text-xs font-medium bg-[#192337] border border-[#28364B] text-[#00D4FF] rounded-lg flex items-center gap-2"
            >
              <ImageIcon className="w-4 h-4" />
              <span>{lang === 'vi' ? 'Chuyển sang Photo-to-Video (FFmpeg)' : 'Switch to Photo-to-Video'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
