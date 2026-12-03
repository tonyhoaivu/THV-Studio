import { Download, Globe, Save } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { ProjectRecord, StudioLanguage, StudioModuleId } from '../types/studio';
import { translations } from '../i18n/translations';

interface TopBarProps {
  lang: StudioLanguage;
  onToggleLang: () => void;
  activeModule: StudioModuleId;
  activeProject: ProjectRecord | null;
  saveStatus: 'idle' | 'saving' | 'saved';
  statusMessage: string | null;
  onSaveProject: () => void;
  onOpenExport: () => void;
  onNavigateDashboard: () => void;
}

export function TopBar({
  lang,
  onToggleLang,
  activeModule,
  activeProject,
  saveStatus,
  statusMessage,
  onSaveProject,
  onOpenExport,
  onNavigateDashboard,
}: TopBarProps) {
  const t = translations[lang];

  const moduleLabels: Record<StudioModuleId, string> = {
    dashboard: t.dashboard,
    editor: t.editor,
    media: t.media,
    audio: t.audio,
    'ai-voice': t.aiVoice,
    'ai-image': t.aiImage,
    'ai-video': t.aiVideo,
    subtitle: t.subtitle,
    'auto-video': t.autoVideo,
    export: t.export,
    models: t.models,
    settings: t.settings,
    qa: t.qa,
  };

  return (
    <header className="h-14 shrink-0 bg-[#141B29] border-b border-[#28364B] px-4 flex items-center justify-between gap-6">
      <div className="flex items-center gap-4 min-w-0">
        <button
          onClick={onNavigateDashboard}
          className="focus-visible:outline-2 focus-visible:outline-[#00D4FF] rounded-lg"
          title={t.dashboard}
        >
          <BrandLogo />
        </button>

        <div className="hidden md:flex items-center gap-2 text-xs text-[#A4B1C4] min-w-0">
          <span aria-hidden="true">/</span>
          <span className="text-white font-medium whitespace-nowrap">{moduleLabels[activeModule]}</span>
          {activeProject && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[260px] text-[#00D4FF]">{activeProject.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular whitespace-nowrap">
                {activeProject.aspect_ratio} · {activeProject.fps} FPS
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {statusMessage && (
          <span className="hidden xl:inline-block text-xs text-[#00D4FF] truncate max-w-[260px]">
            {statusMessage}
          </span>
        )}

        {activeProject && (
          <button
            onClick={onSaveProject}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="Ctrl+S"
          >
            <Save className="w-3.5 h-3.5 text-[#00D4FF]" />
            <span>
              {saveStatus === 'saving' ? '...' : saveStatus === 'saved' ? t.saved : t.save}
            </span>
          </button>
        )}

        <button
          onClick={onToggleLang}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-[#A4B1C4] hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          title={t.languageLabel}
        >
          <Globe className="w-3.5 h-3.5 text-[#00D4FF]" />
          <span className="font-mono-tabular">{lang === 'vi' ? 'VI' : 'EN'}</span>
        </button>

        <button
          onClick={onOpenExport}
          className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#168BFF] hover:bg-[#168BFF]/90 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t.exportVideoBtn}</span>
        </button>
      </div>
    </header>
  );
}
