import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Film, XCircle } from 'lucide-react';
import type { ExportJob, ProjectRecord, StudioLanguage } from '../types/studio';
import { translations } from '../i18n/translations';
import { api } from '../api/client';

interface ExportEngineViewProps {
  lang: StudioLanguage;
  project: ProjectRecord | null;
  onNotify: (msg: string) => void;
}

export function ExportEngineView({ lang, project, onNotify }: ExportEngineViewProps) {
  const t = translations[lang];
  const [format, setFormat] = useState<'mp4_h264' | 'mp4_h265' | 'mov'>('mp4_h264');
  const [resolution, setResolution] = useState<'480p' | '720p' | '1080p' | '2k' | '4k'>('720p');
  const [fps, setFps] = useState(project?.fps || 30);
  const [quality, setQuality] = useState<'high' | 'balanced' | 'compact'>('high');
  const [bitrate, setBitrate] = useState('4500k');
  const [outputName, setOutputName] = useState(
    (project?.name || 'TONYHOAIVU_Video').replace(/[^a-zA-Z0-9_\-\u00C0-\u1EF9]/g, '_')
  );

  const [jobs, setJobs] = useState<ExportJob[]>([]);
  const [activeJob, setActiveJob] = useState<ExportJob | null>(null);

  const refreshJobs = async () => {
    const list = await api.getExports();
    setJobs(list);
    if (activeJob) {
      const updated = list.find((j) => j.id === activeJob.id);
      if (updated) setActiveJob(updated);
    }
  };

  useEffect(() => {
    refreshJobs();
  }, []);

  useEffect(() => {
    if (!activeJob || !['queued', 'rendering'].includes(activeJob.status)) return;
    const timer = setInterval(async () => {
      try {
        const updated = await api.getExportJob(activeJob.id);
        setActiveJob(updated);
        if (updated.status === 'completed') {
          onNotify(t.renderComplete);
          refreshJobs();
        } else if (updated.status === 'failed' || updated.status === 'cancelled') {
          refreshJobs();
        }
      } catch {
        // ignore transient poll error
      }
    }, 650);
    return () => clearInterval(timer);
  }, [activeJob?.id, activeJob?.status]);

  const handleQualityPreset = (q: 'high' | 'balanced' | 'compact') => {
    setQuality(q);
    if (q === 'high') setBitrate('6500k');
    else if (q === 'balanced') setBitrate('3500k');
    else setBitrate('1800k');
  };

  const handleStartRender = async () => {
    if (!project) {
      onNotify(lang === 'vi' ? 'Vui lòng mở một dự án trước khi xuất video' : 'Open a project first');
      return;
    }
    try {
      const job = await api.startExport({
        projectId: project.id,
        format,
        resolution,
        fps,
        bitrate,
        outputName,
      });
      setActiveJob(job);
      refreshJobs();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to start render');
    }
  };

  const handleCancel = async (id: string) => {
    await api.cancelExport(id);
    refreshJobs();
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0D111B] p-6 space-y-6">
      <div className="pb-4 border-b border-[#28364B] flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Export Engine — FFmpeg Real Renderer</h1>
          <p className="text-xs text-[#A4B1C4] mt-1">
            {lang === 'vi'
              ? 'Kết xuất thực tế toàn bộ hình ảnh, âm thanh, phụ đề, màu sắc và hiệu ứng từ Timeline ra file MP4/MOV.'
              : 'Renders full visual layers, color grading, audio mixes, and burned-in subtitles via local FFmpeg.'}
          </p>
        </div>
        {project && (
          <div className="text-xs font-mono-tabular text-[#00D4FF]">
            {project.name} · {project.aspect_ratio}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Render Settings */}
        <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-white pb-2 border-b border-[#28364B]">
            <Film className="w-4 h-4 text-[#00D4FF]" />
            <span>{lang === 'vi' ? 'Thông số xuất Video' : 'Render Configuration'}</span>
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Tên file đầu ra</label>
            <input
              value={outputName}
              onChange={(e) => setOutputName(e.target.value)}
              className="w-full px-3 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#A4B1C4] mb-1">Định dạng</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as typeof format)}
                className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                <option value="mp4_h264">MP4 (H.264)</option>
                <option value="mp4_h265">MP4 (H.265 / HEVC)</option>
                <option value="mov">MOV (QuickTime)</option>
              </select>
            </div>
            <div>
              <label className="block text-[#A4B1C4] mb-1">Độ phân giải</label>
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value as typeof resolution)}
                className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                <option value="480p">480p (SD)</option>
                <option value="720p">720p (HD)</option>
                <option value="1080p">1080p (Full HD)</option>
                <option value="2k">2K (1440p)</option>
                <option value="4k">4K (2160p)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#A4B1C4] mb-1">FPS</label>
              <select
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
                className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white font-mono-tabular"
              >
                <option value={24}>24 FPS</option>
                <option value={25}>25 FPS</option>
                <option value={30}>30 FPS</option>
                <option value={50}>50 FPS</option>
                <option value={60}>60 FPS</option>
              </select>
            </div>
            <div>
              <label className="block text-[#A4B1C4] mb-1">Chất lượng</label>
              <select
                value={quality}
                onChange={(e) => handleQualityPreset(e.target.value as typeof quality)}
                className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                <option value="high">Cao (High)</option>
                <option value="balanced">Cân bằng</option>
                <option value="compact">Nhẹ (Compact)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Bitrate Video</label>
            <input
              value={bitrate}
              onChange={(e) => setBitrate(e.target.value)}
              className="w-full px-3 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white font-mono-tabular"
            />
          </div>

          <button
            onClick={handleStartRender}
            disabled={!project || (activeJob?.status === 'rendering')}
            className="w-full py-2.5 bg-[#168BFF] hover:bg-[#168BFF]/90 text-white font-semibold rounded-lg flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{t.startRender}</span>
          </button>
        </div>

        {/* Progress & Output Player + History */}
        <div className="lg:col-span-2 space-y-5">
          {activeJob && (
            <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-white">{activeJob.output_name}</div>
                  <div className="text-xs text-[#A4B1C4] font-mono-tabular">
                    {activeJob.format} · {activeJob.resolution} · {activeJob.fps} FPS · {activeJob.bitrate}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono-tabular font-semibold text-[#00D4FF]">
                    {activeJob.progress}%
                  </span>
                  {activeJob.status === 'rendering' && (
                    <button
                      onClick={() => handleCancel(activeJob.id)}
                      className="px-3 py-1.5 text-xs bg-rose-950/60 border border-rose-500/40 text-rose-200 rounded-lg"
                    >
                      {t.cancelRender}
                    </button>
                  )}
                </div>
              </div>

              <div className="w-full h-2 bg-[#0D111B] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    activeJob.status === 'failed'
                      ? 'bg-rose-500'
                      : activeJob.status === 'completed'
                      ? 'bg-emerald-400'
                      : 'bg-gradient-to-r from-[#168BFF] to-[#00D4FF]'
                  }`}
                  style={{ width: `${activeJob.progress}%` }}
                />
              </div>

              {activeJob.error_message && (
                <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>{activeJob.error_message}</span>
                </div>
              )}

              {activeJob.status === 'completed' && activeJob.output_url && (
                <div className="space-y-3 pt-2">
                  <video src={activeJob.output_url} controls className="w-full max-h-72 rounded-lg bg-black" />
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      {t.renderComplete} ({(activeJob.file_size / 1024).toFixed(1)} KB)
                    </span>
                    <a
                      href={activeJob.output_url}
                      download={`${activeJob.output_name}.mp4`}
                      className="px-4 py-2 bg-[#168BFF] text-white font-semibold rounded-lg flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.downloadVideo}</span>
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Export History Table */}
          <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-3">
              {lang === 'vi' ? 'Lịch sử xuất Video' : 'Export History'}
            </h2>
            {jobs.length === 0 ? (
              <p className="text-xs text-[#A4B1C4]">Chưa có file xuất nào.</p>
            ) : (
              <div className="divide-y divide-[#28364B] text-xs">
                {jobs.map((j) => (
                  <div key={j.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-white font-medium truncate">{j.output_name}</div>
                      <div className="text-[11px] text-[#A4B1C4] font-mono-tabular">
                        {j.resolution} · {j.fps}fps · {j.status} ({j.progress}%)
                        {j.file_size > 0 ? ` · ${(j.file_size / 1024).toFixed(1)} KB` : ''}
                      </div>
                    </div>
                    {j.output_url && j.status === 'completed' && (
                      <a
                        href={j.output_url}
                        download
                        className="px-3 py-1 bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-[#00D4FF] rounded-lg shrink-0"
                      >
                        Download
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
