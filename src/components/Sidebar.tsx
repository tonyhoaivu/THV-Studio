import {
  Activity,
  Bot,
  Clapperboard,
  Cpu,
  Download,
  FolderOpen,
  Home,
  Image as ImageIcon,
  Mic,
  Music,
  Settings,
  Subtitles,
  Video,
} from 'lucide-react';
import type { StudioLanguage, StudioModuleId } from '../types/studio';
import { translations } from '../i18n/translations';

interface SidebarProps {
  activeModule: StudioModuleId;
  onSelectModule: (id: StudioModuleId) => void;
  lang: StudioLanguage;
}

export function Sidebar({ activeModule, onSelectModule, lang }: SidebarProps) {
  const t = translations[lang];

  const primaryItems: Array<{ id: StudioModuleId; label: string; icon: typeof Home }> = [
    { id: 'dashboard', label: t.dashboard, icon: Home },
    { id: 'editor', label: t.editor, icon: Clapperboard },
    { id: 'media', label: t.media, icon: FolderOpen },
    { id: 'auto-video', label: t.autoVideo, icon: Bot },
  ];

  const studioItems: Array<{ id: StudioModuleId; label: string; icon: typeof Mic }> = [
    { id: 'ai-voice', label: t.aiVoice, icon: Mic },
    { id: 'ai-image', label: t.aiImage, icon: ImageIcon },
    { id: 'ai-video', label: t.aiVideo, icon: Video },
    { id: 'audio', label: t.audio, icon: Music },
    { id: 'subtitle', label: t.subtitle, icon: Subtitles },
    { id: 'export', label: t.export, icon: Download },
  ];

  const systemItems: Array<{ id: StudioModuleId; label: string; icon: typeof Cpu }> = [
    { id: 'models', label: t.models, icon: Cpu },
    { id: 'settings', label: t.settings, icon: Settings },
    { id: 'qa', label: t.qa, icon: Activity },
  ];

  const renderGroup = (title: string, items: Array<{ id: StudioModuleId; label: string; icon: typeof Home }>) => (
    <div className="mb-5">
      <div className="px-3 mb-1.5 text-[11px] font-medium text-[#A4B1C4] tracking-wide">{title}</div>
      <div className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectModule(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors text-left whitespace-nowrap ${
                active
                  ? 'bg-[#168BFF] text-white'
                  : 'text-[#A4B1C4] hover:text-white hover:bg-[#192337]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#A4B1C4]'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <aside className="w-[228px] shrink-0 bg-[#141B29] border-r border-[#28364B] flex flex-col justify-between py-4 px-3 overflow-y-auto">
      <div>
        {renderGroup(lang === 'vi' ? 'Không gian làm việc' : 'Workspace', primaryItems)}
        {renderGroup(lang === 'vi' ? 'Phòng Studio & AI' : 'Creative Studios', studioItems)}
        {renderGroup(lang === 'vi' ? 'Hệ thống' : 'System', systemItems)}
      </div>

      <div className="pt-3 border-t border-[#28364B] px-2">
        <div className="text-[11px] text-[#A4B1C4] leading-relaxed">
          {lang === 'vi' ? 'Phát triển bởi' : 'Developed by'}{' '}
          <span className="text-white font-medium">{t.developer}</span>
        </div>
        <div className="text-[11px] text-[#A4B1C4]/80 mt-0.5">Offline SQLite · FFmpeg</div>
      </div>
    </aside>
  );
}
