import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Cpu, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import type { AIModelCategory, AIModelRecord, StudioLanguage, SystemDiagnostics } from '../types/studio';
import { api } from '../api/client';

interface AIModelManagerViewProps {
  lang: StudioLanguage;
  models: AIModelRecord[];
  diagnostics: SystemDiagnostics | null;
  onRefreshModels: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const CATEGORY_LABELS: Record<AIModelCategory, string> = {
  text_generation: 'Text Generation (LLM Local)',
  text_to_speech: 'Text To Speech (AI Voice)',
  image_generation: 'Image Generation (SD / ComfyUI)',
  image_to_video: 'Image To Video (SVD / Wan)',
  text_to_video: 'Text To Video (Wan / CogVideoX)',
  speech_recognition: 'Speech Recognition (Whisper ASR)',
};

export function AIModelManagerView({
  lang,
  models,
  diagnostics,
  onRefreshModels,
  onNotify,
}: AIModelManagerViewProps) {
  const [selectedCat, setSelectedCat] = useState<'ALL' | AIModelCategory>('ALL');
  const [confirmInstallModel, setConfirmInstallModel] = useState<AIModelRecord | null>(null);
  const [checking, setChecking] = useState(false);

  const filtered = selectedCat === 'ALL' ? models : models.filter((m) => m.category === selectedCat);

  const handleRecheck = async () => {
    setChecking(true);
    try {
      await onRefreshModels();
      onNotify(lang === 'vi' ? 'Đã kiểm tra lại toàn bộ Model & Phần cứng' : 'Re-checked local models & hardware');
    } finally {
      setChecking(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    await api.setDefaultModel(id);
    await onRefreshModels();
    onNotify(lang === 'vi' ? 'Đã đặt làm model mặc định' : 'Default model updated');
  };

  const handleUninstall = async (id: string) => {
    await api.uninstallModel(id);
    await onRefreshModels();
    onNotify(lang === 'vi' ? 'Đã gỡ bỏ file model khỏi ổ đĩa' : 'Model removed from disk');
  };

  const statusText = (s: AIModelRecord['status']) => {
    const map: Record<AIModelRecord['status'], string> = {
      not_installed: lang === 'vi' ? 'Chưa cài đặt' : 'Not Installed',
      downloading: lang === 'vi' ? 'Đang tải' : 'Downloading',
      installing: lang === 'vi' ? 'Đang cài' : 'Installing',
      ready: lang === 'vi' ? 'Sẵn sàng' : 'Ready',
      running: lang === 'vi' ? 'Đang chạy' : 'Running',
      error: lang === 'vi' ? 'Lỗi' : 'Error',
      incompatible: lang === 'vi' ? 'Không tương thích' : 'Incompatible',
    };
    return map[s] || s;
  };

  const getInstallInstructions = (m: AIModelRecord) => {
    if (m.category === 'text_to_speech' && m.engine.includes('Piper')) {
      return `pip install piper-tts\nmkdir -p "${m.disk_path.split('/').slice(0, -1).join('/')}"\n# Tải file ONNX chính thức từ HuggingFace rhasspy/piper-voices về đường dẫn:\n# ${m.disk_path}`;
    }
    if (m.category === 'speech_recognition') {
      return `pip install faster-whisper\n# Model tự tải về thư mục ${m.disk_path} khi chạy lần đầu có sự đồng ý của bạn.`;
    }
    if (m.category === 'text_generation') {
      return `# Cài Ollama tại https://ollama.com rồi chạy:\nollama pull qwen2.5:3b`;
    }
    return `# Cài ComfyUI Local tại cổng 8188 và đặt checkpoint vào:\n# ${m.disk_path}`;
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0D111B] p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#28364B]">
        <div>
          <h1 className="text-xl font-bold text-white">AI Model Manager — Quản lý Model Offline</h1>
          <p className="text-xs text-[#A4B1C4] mt-1">
            {lang === 'vi'
              ? 'Kiểm tra thực tế các file model trên ổ đĩa, giấy phép mã nguồn mở và độ tương thích phần cứng. Không tự động tải model nặng khi chưa được đồng ý.'
              : 'Inspects real weights on disk, open-source licenses, and GPU/RAM compatibility. Never auto-downloads large weights without consent.'}
          </p>
        </div>

        <button
          onClick={handleRecheck}
          disabled={checking}
          className="px-4 py-2 text-xs font-semibold bg-[#168BFF] text-white rounded-lg flex items-center gap-2 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          <span>{lang === 'vi' ? 'Quét lại Model & Phần cứng' : 'Rescan Models & Hardware'}</span>
        </button>
      </div>

      {/* Hardware Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-[#141B29] border border-[#28364B]">
          <div className="text-[#A4B1C4]">CPU</div>
          <div className="text-white font-semibold mt-1 truncate">{diagnostics?.cpuCores || 0} Cores</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#141B29] border border-[#28364B]">
          <div className="text-[#A4B1C4]">RAM</div>
          <div className="text-white font-semibold mt-1 font-mono-tabular">
            {diagnostics?.freeRamGb || 0} / {diagnostics?.totalRamGb || 0} GB
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#141B29] border border-[#28364B]">
          <div className="text-[#A4B1C4]">GPU VRAM</div>
          <div className="text-white font-semibold mt-1 font-mono-tabular">
            {diagnostics?.gpuDetected ? `${diagnostics.gpuName} (${diagnostics.gpuVramGb}GB)` : 'No CUDA GPU'}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#141B29] border border-[#28364B]">
          <div className="text-[#A4B1C4]">Local Services</div>
          <div className="text-white font-semibold mt-1 font-mono-tabular">
            ComfyUI: {diagnostics?.comfyUiRunning ? 'ON' : 'OFF'} · Ollama: {diagnostics?.ollamaRunning ? 'ON' : 'OFF'}
          </div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-1.5">
        <button
          onClick={() => setSelectedCat('ALL')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
            selectedCat === 'ALL'
              ? 'bg-[#168BFF] border-[#168BFF] text-white'
              : 'bg-[#141B29] border-[#28364B] text-[#A4B1C4] hover:text-white'
          }`}
        >
          Tất cả ({models.length})
        </button>
        {(Object.keys(CATEGORY_LABELS) as AIModelCategory[]).map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCat(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
              selectedCat === cat
                ? 'bg-[#168BFF] border-[#168BFF] text-white'
                : 'bg-[#141B29] border-[#28364B] text-[#A4B1C4] hover:text-white'
            }`}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Model List */}
      <div className="space-y-3">
        {filtered.map((m) => (
          <div
            key={m.id}
            className="p-4 rounded-xl bg-[#141B29] border border-[#28364B] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                <Cpu className="w-4 h-4 text-[#00D4FF] shrink-0" />
                <span>{m.name}</span>
                {m.is_default === 1 && <span className="text-xs text-[#00D4FF] font-medium">· Default</span>}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#A4B1C4] font-mono-tabular">
                <span>{m.engine}</span>
                <span aria-hidden="true">·</span>
                <span>{m.size_label}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Min {m.min_ram_gb}GB RAM / {m.min_vram_gb}GB VRAM
                </span>
                <span aria-hidden="true">·</span>
                <span>License: {m.license}</span>
                {Boolean(m.supports_vietnamese) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400">Hỗ trợ Tiếng Việt</span>
                  </>
                )}
              </div>

              <p className="text-xs text-[#A4B1C4]">{m.notes}</p>
              <div className="text-[11px] font-mono-tabular text-[#A4B1C4]/80 truncate" title={m.disk_path}>
                Path: {m.disk_path}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="flex items-center gap-1.5 text-xs font-medium mr-2">
                {m.status === 'ready' || m.status === 'running' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                )}
                <span className={m.status === 'ready' || m.status === 'running' ? 'text-emerald-400' : 'text-amber-300'}>
                  {statusText(m.status)}
                </span>
              </div>

              <button
                onClick={() => setConfirmInstallModel(m)}
                className="px-3 py-1.5 text-xs font-medium bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-white rounded-lg"
              >
                {lang === 'vi' ? 'Hướng dẫn cài đặt' : 'Install Guide'}
              </button>

              <button
                onClick={() => handleSetDefault(m.id)}
                className="px-3 py-1.5 text-xs font-medium bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-[#00D4FF] rounded-lg"
              >
                {lang === 'vi' ? 'Đặt mặc định' : 'Set Default'}
              </button>

              {m.status === 'ready' && (
                <button
                  onClick={() => handleUninstall(m.id)}
                  className="p-1.5 text-[#A4B1C4] hover:text-rose-400 rounded-lg border border-[#28364B]"
                  title="Uninstall"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Explicit User Consent & Offline Installation Modal */}
      {confirmInstallModel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg bg-[#141B29] border border-[#28364B] rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck className="w-4 h-4 text-[#00D4FF]" />
              <span>Xác nhận & Hướng dẫn cài Model Offline</span>
            </div>
            <div className="text-xs text-[#A4B1C4] space-y-2">
              <p>
                Model: <strong className="text-white">{confirmInstallModel.name}</strong> ({confirmInstallModel.size_label})
              </p>
              <p>
                Giấy phép: <strong className="text-white">{confirmInstallModel.license}</strong> · Đường dẫn lưu trữ:{' '}
                <code className="text-[#00D4FF]">{confirmInstallModel.disk_path}</code>
              </p>
              <p>
                Phần mềm tuyệt đối không tự động tải model nặng khi chưa có sự đồng ý. Bạn có thể chạy lệnh sau trên Windows/Linux để cài đặt cục bộ:
              </p>
            </div>
            <pre className="p-3 rounded-lg bg-[#0D111B] border border-[#28364B] text-[11px] font-mono-tabular text-[#00D4FF] overflow-x-auto whitespace-pre-wrap">
              {getInstallInstructions(confirmInstallModel)}
            </pre>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmInstallModel(null)}
                className="px-4 py-2 text-xs font-semibold bg-[#168BFF] text-white rounded-lg"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
