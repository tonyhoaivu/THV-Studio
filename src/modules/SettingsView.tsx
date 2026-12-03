import { useState } from 'react';
import { RotateCcw, Save, Settings as SettingsIcon } from 'lucide-react';
import type { StudioLanguage, StudioSettings } from '../types/studio';
import { api } from '../api/client';

interface SettingsViewProps {
  lang: StudioLanguage;
  settings: StudioSettings;
  onUpdateSettings: (next: StudioSettings) => void;
  onNotify: (msg: string) => void;
}

export function SettingsView({ lang, settings, onUpdateSettings, onNotify }: SettingsViewProps) {
  const [form, setForm] = useState<StudioSettings>(settings);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateSettings(form);
      onUpdateSettings(updated);
      onNotify(lang === 'vi' ? 'Đã lưu cấu hình vào SQLite' : 'Settings saved to SQLite');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const reset = await api.resetSettings();
    setForm(reset);
    onUpdateSettings(reset);
    onNotify(lang === 'vi' ? 'Đã khôi phục cài đặt mặc định' : 'Restored default settings');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0D111B] p-6 space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-[#28364B]">
        <div>
          <h1 className="text-xl font-bold text-white">Settings — Cấu hình & Bảo mật Offline</h1>
          <p className="text-xs text-[#A4B1C4] mt-1">
            {lang === 'vi'
              ? 'Cấu hình thư mục lưu trữ, phần cứng GPU/RAM, FFmpeg và kết nối AI Local (không gửi dữ liệu ra ngoài).'
              : 'Configure storage directories, GPU/RAM allocation, FFmpeg, and local-only AI endpoints.'}
          </p>
        </div>
        <button
          onClick={handleReset}
          className="px-3.5 py-2 text-xs font-medium bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-[#A4B1C4] hover:text-white rounded-lg flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{lang === 'vi' ? 'Khôi phục mặc định' : 'Reset Defaults'}</span>
        </button>
      </div>

      <form onSubmit={handleSave} className="max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
        <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white pb-2 border-b border-[#28364B]">
            <SettingsIcon className="w-4 h-4 text-[#00D4FF]" />
            <span>Giao diện & Thư mục</span>
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Ngôn ngữ</label>
            <select
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value as StudioLanguage })}
              className="w-full px-3 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Thư mục lưu Dự án</label>
            <input
              value={form.projectsDir}
              onChange={(e) => setForm({ ...form, projectsDir: e.target.value })}
              className="w-full px-3 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Thư mục lưu Media</label>
            <input
              value={form.mediaDir}
              onChange={(e) => setForm({ ...form, mediaDir: e.target.value })}
              className="w-full px-3 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Thư mục lưu Model AI</label>
            <input
              value={form.modelsDir}
              onChange={(e) => setForm({ ...form, modelsDir: e.target.value })}
              className="w-full px-3 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white font-mono-tabular"
            />
          </div>
        </div>

        <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4">
          <div className="text-sm font-semibold text-white pb-2 border-b border-[#28364B]">
            Phần cứng, FFmpeg & AI Local
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#A4B1C4] mb-1">Ưu tiên GPU</label>
              <select
                value={form.gpuPreference}
                onChange={(e) => setForm({ ...form, gpuPreference: e.target.value as StudioSettings['gpuPreference'] })}
                className="w-full px-3 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                <option value="auto">Tự động (Auto)</option>
                <option value="cuda">NVIDIA CUDA</option>
                <option value="cpu">CPU Only</option>
              </select>
            </div>
            <div>
              <label className="block text-[#A4B1C4] mb-1">Giới hạn RAM (GB)</label>
              <input
                type="number"
                min={2}
                max={128}
                value={form.maxRamGb}
                onChange={(e) => setForm({ ...form, maxRamGb: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white font-mono-tabular"
              />
            </div>
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Đường dẫn FFmpeg</label>
            <input
              value={form.ffmpegPath}
              onChange={(e) => setForm({ ...form, ffmpegPath: e.target.value })}
              className="w-full px-3 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">ComfyUI Local URL (chỉ Localhost)</label>
            <input
              value={form.comfyUiUrl}
              onChange={(e) => setForm({ ...form, comfyUiUrl: e.target.value })}
              className="w-full px-3 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Ollama Local URL (chỉ Localhost)</label>
            <input
              value={form.ollamaUrl}
              onChange={(e) => setForm({ ...form, ollamaUrl: e.target.value })}
              className="w-full px-3 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white font-mono-tabular"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 bg-[#168BFF] hover:bg-[#168BFF]/90 text-white font-semibold rounded-lg flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? '...' : lang === 'vi' ? 'Lưu cài đặt' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
