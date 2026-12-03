import { useState } from 'react';
import { AlertTriangle, Image as ImageIcon, Layers, Sparkles, Square } from 'lucide-react';
import type { AIModelRecord, MediaItem, StudioLanguage, SystemDiagnostics } from '../types/studio';
import { api } from '../api/client';

interface AIImageStudioViewProps {
  lang: StudioLanguage;
  diagnostics: SystemDiagnostics | null;
  models: AIModelRecord[];
  onRefreshMedia: () => Promise<void>;
  onAddToTimeline: (item: MediaItem) => void;
  onNotify: (msg: string) => void;
}

const IMAGE_STYLES = [
  'Realistic',
  'Cinematic',
  'Landscape',
  'Portrait',
  'Anime',
  '3D',
  'Buddhist',
  'Nature',
  'Music Background',
  'YouTube Thumbnail',
  'TikTok Background',
] as const;

export function AIImageStudioView({
  lang,
  diagnostics,
  models,
  onRefreshMedia,
  onAddToTimeline,
  onNotify,
}: AIImageStudioViewProps) {
  const [prompt, setPrompt] = useState('Peaceful golden lotus pagoda at sunrise, cinematic lighting, 8k');
  const [negativePrompt, setNegativePrompt] = useState('blurry, distorted, low resolution, watermark');
  const [style, setStyle] = useState<(typeof IMAGE_STYLES)[number]>('Buddhist');
  const [sizePreset, setSizePreset] = useState<'512x512' | '768x768' | '1024x1024' | '16:9' | '9:16' | '1:1'>('16:9');
  const [count, setCount] = useState(1);
  const [selectedModel, setSelectedModel] = useState(
    models.find((m) => m.category === 'image_generation')?.id || 'sdxl-base-1.0'
  );
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdMedia, setCreatedMedia] = useState<MediaItem | null>(null);

  const imageModels = models.filter((m) => m.category === 'image_generation');

  const getDims = () => {
    switch (sizePreset) {
      case '512x512':
        return { w: 512, h: 512 };
      case '768x768':
        return { w: 768, h: 768 };
      case '1024x1024':
      case '1:1':
        return { w: 1024, h: 1024 };
      case '9:16':
        return { w: 720, h: 1280 };
      default:
        return { w: 1280, h: 720 };
    }
  };

  const handleGenerateLocalAI = async () => {
    setErrorMsg(null);
    setGenerating(true);
    try {
      const { w, h } = getDims();
      const res = await api.generateAIImage({
        prompt: `${prompt}, style: ${style}`,
        negativePrompt,
        modelId: selectedModel,
        width: w,
        height: h,
        count,
      });
      onNotify(`ComfyUI queued workflow ID: ${res.promptId}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Local AI Image error');
    } finally {
      setGenerating(false);
    }
  };

  // Offline Studio Procedural Card / Thumbnail Generator (works 100% without GPU)
  const handleCreateStudioCard = async () => {
    const { w, h } = getDims();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, w, h);
    if (style === 'Buddhist') {
      grad.addColorStop(0, '#1B1120');
      grad.addColorStop(0.55, '#4A233A');
      grad.addColorStop(1, '#D49A45');
    } else if (style === 'Nature' || style === 'Landscape') {
      grad.addColorStop(0, '#0B1D26');
      grad.addColorStop(0.6, '#15434E');
      grad.addColorStop(1, '#2D7A6E');
    } else {
      grad.addColorStop(0, '#0D111B');
      grad.addColorStop(0.55, '#142B4D');
      grad.addColorStop(1, '#168BFF');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle geometric studio framing
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, w - 64, h - 64);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(w * 0.042)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const headline = prompt.trim().slice(0, 48) || 'TONYHOAIVU STUDIO';
    ctx.fillText(headline, w / 2, h / 2 - 14, w * 0.84);

    ctx.fillStyle = '#00D4FF';
    ctx.font = `500 ${Math.round(w * 0.022)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(`${style} · TONYHOAIVU STUDIO`, w / 2, h / 2 + w * 0.045, w * 0.8);

    const dataUrl = canvas.toDataURL('image/png');
    const saved = await api.saveCanvasMedia({
      dataUrl,
      name: `${style.replace(/\s+/g, '_')}_Card`,
      folder: 'Generated',
    });
    setCreatedMedia(saved);
    await onRefreshMedia();
    onNotify(lang === 'vi' ? 'Đã tạo ảnh nền Studio & lưu vào Media Library' : 'Studio card saved to Media Library');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0D111B] p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#28364B]">
        <div>
          <h1 className="text-xl font-bold text-white">TONYHOAIVU AI IMAGE — Local ComfyUI & SDXL</h1>
          <p className="text-xs text-[#A4B1C4] mt-1">
            {lang === 'vi'
              ? 'Kết nối Stable Diffusion / SDXL qua ComfyUI Local (không dùng Cloud API) và trình tạo ảnh nền Studio Offline.'
              : 'Local Stable Diffusion / SDXL via ComfyUI (zero Cloud API) plus offline Studio Backdrop renderer.'}
          </p>
        </div>
        <div className="text-xs font-mono-tabular text-[#A4B1C4]">
          GPU: {diagnostics?.gpuDetected ? `${diagnostics.gpuName} (${diagnostics.gpuVramGb}GB)` : 'No CUDA GPU'} ·
          ComfyUI: {diagnostics?.comfyUiRunning ? 'Running (8188)' : 'Offline'}
        </div>
      </div>

      {(!diagnostics?.gpuDetected || !diagnostics?.comfyUiRunning) && (
        <div className="p-4 rounded-xl bg-[#141B29] border border-[#28364B] flex items-start gap-3 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="text-white font-medium">
              {lang === 'vi'
                ? 'Kiểm tra phần cứng AI Image Local: Chưa sẵn sàng cho Stable Diffusion / SDXL'
                : 'Local AI Image Hardware Check: Not ready for Stable Diffusion / SDXL'}
            </div>
            <p className="text-[#A4B1C4]">
              {lang === 'vi'
                ? 'Chức năng Generate AI yêu cầu GPU NVIDIA (tối thiểu 4-8GB VRAM) và ComfyUI Local đang chạy tại http://127.0.0.1:8188. Phần mềm sẽ báo lỗi rõ ràng khi thiếu VRAM hoặc chưa cài model.'
                : 'Local AI generation requires an NVIDIA GPU (4-8GB+ VRAM) and ComfyUI running at http://127.0.0.1:8188.'}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-white mb-1.5">Prompt</label>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full p-3 text-sm bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#A4B1C4] mb-1.5">Negative Prompt</label>
            <input
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleGenerateLocalAI}
              disabled={generating}
              className="px-4 py-2 text-xs font-semibold bg-[#168BFF] hover:bg-[#168BFF]/90 text-white rounded-lg flex items-center gap-1.5 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{generating ? 'Running...' : 'Generate (ComfyUI Local)'}</span>
            </button>
            <button
              onClick={() => setGenerating(false)}
              disabled={!generating}
              className="px-3 py-2 text-xs bg-[#192337] border border-[#28364B] text-[#A4B1C4] rounded-lg disabled:opacity-40 flex items-center gap-1"
            >
              <Square className="w-3 h-3" />
              <span>Stop</span>
            </button>
            <button
              onClick={handleCreateStudioCard}
              className="ml-auto px-4 py-2 text-xs font-semibold bg-[#192337] hover:bg-[#22304A] border border-[#00D4FF]/50 text-[#00D4FF] rounded-lg flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {lang === 'vi' ? 'Tạo Studio Card / Thumbnail Offline (Không cần GPU)' : 'Render Offline Studio Card'}
              </span>
            </button>
          </div>

          {createdMedia && (
            <div className="p-4 rounded-xl bg-[#0D111B] border border-[#28364B] space-y-3">
              <img
                src={createdMedia.url}
                alt={createdMedia.name}
                referrerPolicy="no-referrer"
                className="w-full max-h-72 object-contain rounded-lg"
              />
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">{createdMedia.name}</span>
                <button
                  onClick={() => onAddToTimeline(createdMedia)}
                  className="px-3 py-1.5 bg-[#168BFF] text-white font-semibold rounded-lg"
                >
                  + Timeline
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Settings Column */}
        <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-white pb-2 border-b border-[#28364B]">
            <ImageIcon className="w-4 h-4 text-[#00D4FF]" />
            <span>{lang === 'vi' ? 'Cấu hình tạo ảnh' : 'Image Parameters'}</span>
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Model Local</label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            >
              {imageModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.min_vram_gb}GB VRAM)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Phong cách (Style)</label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value as (typeof IMAGE_STYLES)[number])}
              className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            >
              {IMAGE_STYLES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[#A4B1C4] mb-1">Kích thước / Tỷ lệ</label>
              <select
                value={sizePreset}
                onChange={(e) => setSizePreset(e.target.value as typeof sizePreset)}
                className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                <option value="16:9">16:9 (1280x720)</option>
                <option value="9:16">9:16 (720x1280)</option>
                <option value="1:1">1:1 (1024x1024)</option>
                <option value="1024x1024">1024x1024</option>
                <option value="768x768">768x768</option>
                <option value="512x512">512x512</option>
              </select>
            </div>
            <div>
              <label className="block text-[#A4B1C4] mb-1">Số lượng ảnh</label>
              <input
                type="number"
                min={1}
                max={4}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white font-mono-tabular"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
