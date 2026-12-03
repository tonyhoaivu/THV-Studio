import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Clapperboard,
  Cpu,
  Download,
  Edit3,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Mic,
  Music,
  Plus,
  Search,
  Subtitles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import type { AspectRatio, ProjectRecord, StudioLanguage, StudioModuleId } from '../types/studio';
import { translations } from '../i18n/translations';
import { api } from '../api/client';

interface DashboardViewProps {
  lang: StudioLanguage;
  projects: ProjectRecord[];
  activeProjectId: string | null;
  onOpenProject: (proj: ProjectRecord) => void;
  onCreateProject: (payload: { name: string; description: string; aspect_ratio: AspectRatio; fps: number }) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onRenameProject: (id: string, name: string) => Promise<void>;
  onRestoreProject: (jsonObj: Record<string, unknown>) => Promise<void>;
  onNavigateModule: (mod: StudioModuleId) => void;
  onNotify: (msg: string) => void;
}

export function DashboardView({
  lang,
  projects,
  activeProjectId,
  onOpenProject,
  onCreateProject,
  onDeleteProject,
  onRenameProject,
  onRestoreProject,
  onNavigateModule,
  onNotify,
}: DashboardViewProps) {
  const t = translations[lang];
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newAspect, setNewAspect] = useState<AspectRatio>('16:9');
  const [newFps, setNewFps] = useState(30);
  const [creating, setCreating] = useState(false);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [missingReport, setMissingReport] = useState<{ projectId: string; count: number; names: string[] } | null>(null);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
    );
  }, [projects, searchQuery]);

  const tools: Array<{ id: StudioModuleId; title: string; desc: string; icon: typeof Clapperboard }> = [
    {
      id: 'editor',
      title: 'Video Editor',
      desc: lang === 'vi' ? 'Timeline 9 track, Preview thời gian thực & chỉnh màu' : '9-track Timeline, live Preview & color grading',
      icon: Clapperboard,
    },
    {
      id: 'auto-video',
      title: 'Auto Video Creator',
      desc: lang === 'vi' ? 'TONYHOAIVU One Click Video tự động hóa quy trình' : 'TONYHOAIVU One Click Video pipeline',
      icon: Bot,
    },
    {
      id: 'ai-voice',
      title: 'AI Voice Offline',
      desc: lang === 'vi' ? 'Đọc văn bản tiếng Việt Piper / eSpeak NG' : 'Offline Vietnamese TTS Piper / eSpeak NG',
      icon: Mic,
    },
    {
      id: 'ai-image',
      title: 'AI Image & Thumbnail',
      desc: lang === 'vi' ? 'ComfyUI / SDXL Local & Trình tạo Thumbnail' : 'Local ComfyUI / SDXL & Thumbnail Maker',
      icon: ImageIcon,
    },
    {
      id: 'ai-video',
      title: 'AI Video & Photo-to-Video',
      desc: lang === 'vi' ? 'Chuyển ảnh thành video FFmpeg Ken Burns & AI Local' : 'FFmpeg Photo-to-Video & Local AI Video',
      icon: Video,
    },
    {
      id: 'audio',
      title: 'Audio Studio',
      desc: lang === 'vi' ? 'Cắt ghép, chuẩn hóa âm lượng & xuất MP3/WAV' : 'Trim, merge, normalize & export MP3/WAV',
      icon: Music,
    },
    {
      id: 'subtitle',
      title: 'Subtitle Studio',
      desc: lang === 'vi' ? 'Nhập/xuất SRT tiếng Việt Unicode & Whisper Local' : 'Unicode SRT editor & Local Whisper check',
      icon: Subtitles,
    },
    {
      id: 'media',
      title: 'Media Library',
      desc: lang === 'vi' ? 'Quản lý video, ảnh, âm thanh & kiểm tra file' : 'Manage video, image, audio assets',
      icon: FolderOpen,
    },
    {
      id: 'models',
      title: 'AI Model Manager',
      desc: lang === 'vi' ? 'Kiểm tra phần cứng, model offline & đường dẫn' : 'Hardware check, local weights & paths',
      icon: Cpu,
    },
    {
      id: 'export',
      title: 'Export Engine',
      desc: lang === 'vi' ? 'Xuất MP4 H.264/H.265 & MOV tới 4K 60fps' : 'Render MP4 H.264/H.265 & MOV up to 4K',
      icon: Layers,
    },
  ];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      await onCreateProject({
        name: newName.trim(),
        description: newDesc.trim(),
        aspect_ratio: newAspect,
        fps: newFps,
      });
      setShowNewModal(false);
      setNewName('');
      setNewDesc('');
    } finally {
      setCreating(false);
    }
  };

  const handleBackup = (proj: ProjectRecord) => {
    const blob = new Blob([JSON.stringify(proj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${proj.name.replace(/[^a-zA-Z0-9_\-]/g, '_')}_backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(lang === 'vi' ? `Đã sao lưu dự án "${proj.name}"` : `Backed up "${proj.name}"`);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      await onRestoreProject(json);
    } catch {
      onNotify(lang === 'vi' ? 'File sao lưu JSON không hợp lệ' : 'Invalid JSON backup file');
    }
    e.target.value = '';
  };

  const handleCheckMissing = async (projId: string) => {
    const res = await api.checkMissingMedia(projId);
    setMissingReport({
      projectId: projId,
      count: res.missingCount,
      names: res.missing.map((m) => m.name),
    });
  };

  const formatBytes = (b: number) => {
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0D111B] p-6 space-y-8">
      {/* Hero Action Header */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#28364B]">
        <div>
          <h1 className="text-2xl font-bold text-white text-balance">
            {lang === 'vi' ? 'Không gian sản xuất TONYHOAIVU STUDIO' : 'TONYHOAIVU STUDIO Workspace'}
          </h1>
          <p className="text-sm text-[#A4B1C4] mt-1">{t.offlineBanner}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <label className="flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-white rounded-lg cursor-pointer transition-colors whitespace-nowrap">
            <Upload className="w-3.5 h-3.5 text-[#00D4FF]" />
            <span>{t.restore}</span>
            <input type="file" accept=".json" className="hidden" onChange={handleRestoreFile} />
          </label>
          <button
            onClick={() => onNavigateModule('auto-video')}
            className="flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-[#00D4FF] rounded-lg transition-colors whitespace-nowrap"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>One Click Video</span>
          </button>
          <button
            onClick={() => setShowNewModal(true)}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#168BFF] hover:bg-[#168BFF]/90 text-white rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.newProject}</span>
          </button>
        </div>
      </section>

      {/* Featured Tools Grid */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-white">{t.featuredTools}</h2>
          <span className="text-xs text-[#A4B1C4] font-mono-tabular">10 Modules</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                onClick={() => onNavigateModule(tool.id)}
                className="text-left p-4 rounded-xl bg-[#141B29] hover:bg-[#192337] border border-[#28364B] hover:border-[#168BFF]/60 transition-colors group"
              >
                <div className="w-9 h-9 rounded-lg bg-[#192337] group-hover:bg-[#168BFF]/15 border border-[#28364B] flex items-center justify-center mb-3">
                  <Icon className="w-4 h-4 text-[#00D4FF]" />
                </div>
                <div className="text-sm font-semibold text-white mb-1 truncate">{tool.title}</div>
                <p className="text-xs text-[#A4B1C4] line-clamp-2 leading-relaxed">{tool.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Projects & Project Manager */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-white">{t.recentProjects}</h2>
            <p className="text-xs text-[#A4B1C4]">
              {lang === 'vi'
                ? 'Dự án lưu tự động vào cơ sở dữ liệu SQLite cục bộ'
                : 'Projects persist automatically in local SQLite storage'}
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#A4B1C4] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchProjects}
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#141B29] border border-[#28364B] rounded-lg text-white placeholder-[#A4B1C4] focus:outline-none focus:border-[#168BFF]"
            />
          </div>
        </div>

        {missingReport && (
          <div className="mb-4 p-3 rounded-lg bg-[#192337] border border-[#28364B] flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-white">
              <AlertTriangle className={`w-4 h-4 ${missingReport.count > 0 ? 'text-amber-400' : 'text-emerald-400'}`} />
              <span>
                {missingReport.count === 0
                  ? lang === 'vi'
                    ? 'Tất cả file Media trong dự án đều hợp lệ trên ổ đĩa.'
                    : 'All media files in this project are verified on disk.'
                  : `${missingReport.count} missing files: ${missingReport.names.join(', ')}`}
              </span>
            </div>
            <button onClick={() => setMissingReport(null)} className="text-[#A4B1C4] hover:text-white">
              OK
            </button>
          </div>
        )}

        {filteredProjects.length === 0 ? (
          <div className="p-10 rounded-xl bg-[#141B29] border border-[#28364B] text-center">
            <p className="text-sm text-[#A4B1C4] mb-4">{t.noProjects}</p>
            <button
              onClick={() => setShowNewModal(true)}
              className="px-4 py-2 text-xs font-semibold bg-[#168BFF] text-white rounded-lg"
            >
              {t.newProject}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredProjects.map((proj) => {
              const isCurrent = proj.id === activeProjectId;
              return (
                <div
                  key={proj.id}
                  className={`rounded-xl bg-[#141B29] border transition-colors overflow-hidden flex flex-col ${
                    isCurrent ? 'border-[#168BFF]' : 'border-[#28364B]'
                  }`}
                >
                  <div
                    onClick={() => onOpenProject(proj)}
                    className="relative h-40 bg-[#0D111B] cursor-pointer overflow-hidden group"
                  >
                    {proj.thumbnail_url ? (
                      <img
                        src={proj.thumbnail_url}
                        alt={proj.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#141B29] to-[#192337]">
                        <Clapperboard className="w-10 h-10 text-[#28364B]" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0D111B]/90 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-white">
                      <span className="font-mono-tabular">
                        {proj.aspect_ratio} · {proj.fps} FPS
                      </span>
                      <span className="font-medium text-[#00D4FF]">
                        {isCurrent ? (lang === 'vi' ? 'Đang mở' : 'Active') : t.openProject}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      {renamingId === proj.id ? (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (renameText.trim()) {
                              await onRenameProject(proj.id, renameText.trim());
                            }
                            setRenamingId(null);
                          }}
                          className="flex items-center gap-2 mb-1"
                        >
                          <input
                            autoFocus
                            value={renameText}
                            onChange={(e) => setRenameText(e.target.value)}
                            className="flex-1 px-2 py-1 text-sm bg-[#0D111B] border border-[#168BFF] rounded text-white"
                          />
                          <button type="submit" className="px-2 py-1 text-xs bg-[#168BFF] text-white rounded">
                            OK
                          </button>
                        </form>
                      ) : (
                        <h3 className="text-sm font-semibold text-white truncate">{proj.name}</h3>
                      )}

                      <p className="text-xs text-[#A4B1C4] mt-1 line-clamp-1">
                        {proj.description || (lang === 'vi' ? 'Không có mô tả' : 'No description')}
                      </p>

                      <div className="flex items-center gap-2 text-[11px] text-[#A4B1C4] mt-2 font-mono-tabular">
                        <span>{new Date(proj.updated_at).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatBytes(proj.size_bytes)}</span>
                      </div>
                      <div className="text-[11px] text-[#A4B1C4]/80 truncate mt-1" title={proj.folder_path}>
                        {proj.folder_path}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#28364B] flex items-center justify-between gap-2">
                      <button
                        onClick={() => onOpenProject(proj)}
                        className="px-3 py-1.5 text-xs font-medium bg-[#168BFF] hover:bg-[#168BFF]/90 text-white rounded-lg transition-colors whitespace-nowrap"
                      >
                        {t.openProject}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setRenamingId(proj.id);
                            setRenameText(proj.name);
                          }}
                          className="p-1.5 text-[#A4B1C4] hover:text-white rounded hover:bg-[#192337]"
                          title={t.rename}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleBackup(proj)}
                          className="p-1.5 text-[#A4B1C4] hover:text-white rounded hover:bg-[#192337]"
                          title={t.backup}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleCheckMissing(proj.id)}
                          className="p-1.5 text-[#A4B1C4] hover:text-[#00D4FF] rounded hover:bg-[#192337]"
                          title={t.checkMissing}
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDeleteProject(proj.id)}
                          className="p-1.5 text-[#A4B1C4] hover:text-rose-400 rounded hover:bg-[#192337]"
                          title={t.delete}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* New Project Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-[#141B29] border border-[#28364B] rounded-xl p-6">
            <h3 className="text-base font-semibold text-white mb-4">{t.newProject}</h3>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs text-[#A4B1C4] mb-1.5">{t.projectName}</label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={lang === 'vi' ? 'Ví dụ: Video Phật Pháp 01' : 'e.g. Documentary Intro'}
                  className="w-full px-3 py-2 text-sm bg-[#0D111B] border border-[#28364B] rounded-lg text-white focus:outline-none focus:border-[#168BFF]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#A4B1C4] mb-1.5">{t.description}</label>
                <input
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#0D111B] border border-[#28364B] rounded-lg text-white focus:outline-none focus:border-[#168BFF]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#A4B1C4] mb-1.5">{t.aspectRatio}</label>
                  <select
                    value={newAspect}
                    onChange={(e) => setNewAspect(e.target.value as AspectRatio)}
                    className="w-full px-3 py-2 text-sm bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
                  >
                    <option value="16:9">16:9 (YouTube)</option>
                    <option value="9:16">9:16 (TikTok / Shorts)</option>
                    <option value="1:1">1:1 (Square)</option>
                    <option value="4:5">4:5 (Facebook)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#A4B1C4] mb-1.5">{t.fps}</label>
                  <select
                    value={newFps}
                    onChange={(e) => setNewFps(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
                  >
                    <option value={24}>24 FPS</option>
                    <option value={25}>25 FPS</option>
                    <option value={30}>30 FPS</option>
                    <option value={60}>60 FPS</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 text-xs font-medium bg-[#192337] text-[#A4B1C4] hover:text-white rounded-lg"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-xs font-semibold bg-[#168BFF] text-white rounded-lg disabled:opacity-50"
                >
                  {creating ? '...' : t.create}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
