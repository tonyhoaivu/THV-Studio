import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Film,
  Image as ImageIcon,
  Music,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { MediaItem, StudioLanguage } from '../types/studio';
import { translations } from '../i18n/translations';
import { api } from '../api/client';

interface MediaLibraryPanelProps {
  lang: StudioLanguage;
  mediaItems: MediaItem[];
  compact?: boolean;
  onRefreshMedia: () => Promise<void>;
  onAddToTimeline?: (item: MediaItem) => void;
  onNotify: (msg: string) => void;
}

export function MediaLibraryPanel({
  lang,
  mediaItems,
  compact = false,
  onRefreshMedia,
  onAddToTimeline,
  onNotify,
}: MediaLibraryPanelProps) {
  const t = translations[lang];
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<'all' | 'video' | 'image' | 'audio'>('all');
  const [sortBy, setSortBy] = useState<'date' | 'name' | 'size'>('date');
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showThumbMaker, setShowThumbMaker] = useState(false);
  const [thumbTitle, setThumbTitle] = useState('TONYHOAIVU STUDIO');
  const [thumbSub, setThumbSub] = useState('Video Chuyên Nghiệp 4K');
  const [thumbBg, setThumbBg] = useState<'blue' | 'lotus' | 'dark'>('blue');

  const folders = useMemo(() => {
    const set = new Set<string>(['ALL']);
    mediaItems.forEach((m) => set.add(m.folder || 'General'));
    return Array.from(set);
  }, [mediaItems]);

  const filtered = useMemo(() => {
    let list = mediaItems.slice();
    if (folderFilter !== 'ALL') {
      list = list.filter((m) => (m.folder || 'General') === folderFilter);
    }
    if (typeFilter !== 'all') {
      list = list.filter((m) => m.type === typeFilter);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((m) => m.name.toLowerCase().includes(q));
    }
    if (sortBy === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'size') {
      list.sort((a, b) => b.size_bytes - a.size_bytes);
    } else {
      list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    return list;
  }, [mediaItems, folderFilter, typeFilter, search, sortBy]);

  const handleUpload = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      await api.uploadMedia(files, folderFilter === 'ALL' ? 'General' : folderFilter);
      await onRefreshMedia();
      onNotify(lang === 'vi' ? `Đã nhập ${files.length} file vào thư viện` : `Imported ${files.length} file(s)`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async (item: MediaItem) => {
    await api.deleteMedia(item.id);
    await onRefreshMedia();
    onNotify(`${t.removeFromLibrary}: ${item.name}`);
  };

  const handleCreateThumbnail = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1280, 720);
    if (thumbBg === 'blue') {
      grad.addColorStop(0, '#0D111B');
      grad.addColorStop(0.55, '#142B4D');
      grad.addColorStop(1, '#168BFF');
    } else if (thumbBg === 'lotus') {
      grad.addColorStop(0, '#1B1424');
      grad.addColorStop(0.6, '#3D1E3B');
      grad.addColorStop(1, '#C27D38');
    } else {
      grad.addColorStop(0, '#0D111B');
      grad.addColorStop(1, '#192337');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1280, 720);

    ctx.strokeStyle = '#00D4FF';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, 1208, 648);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 68px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(thumbTitle, 640, 340, 1100);

    ctx.fillStyle = '#00D4FF';
    ctx.font = '600 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(thumbSub, 640, 420, 1080);

    const dataUrl = canvas.toDataURL('image/png');
    await api.saveCanvasMedia({ dataUrl, name: `Thumbnail_${thumbTitle}`, folder: 'Thumbnails' });
    await onRefreshMedia();
    setShowThumbMaker(false);
    onNotify(lang === 'vi' ? 'Đã lưu Thumbnail vào Media Library' : 'Saved Thumbnail to Media Library');
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className={`flex flex-col h-full bg-[#141B29] ${compact ? '' : 'flex-1 p-6 bg-[#0D111B] overflow-y-auto'}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) {
          handleUpload(e.dataTransfer.files);
        }
      }}
    >
      <div className={`${compact ? 'p-3 border-b border-[#28364B]' : 'pb-4 mb-4 border-b border-[#28364B]'} space-y-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className={`${compact ? 'text-xs' : 'text-lg'} font-semibold text-white`}>{t.media}</h2>
            {!compact && <p className="text-xs text-[#A4B1C4] mt-0.5">{t.removeLibraryNote}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowThumbMaker(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-[#00D4FF] rounded-lg whitespace-nowrap"
              title="Thumbnail Maker"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {!compact && <span>Thumbnail Maker</span>}
            </button>
            <label className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#168BFF] hover:bg-[#168BFF]/90 text-white rounded-lg cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? '...' : t.importMedia}</span>
              <input
                type="file"
                multiple
                accept=".mp4,.mov,.mkv,.webm,.jpg,.jpeg,.png,.webp,.mp3,.wav,.aac"
                className="hidden"
                onChange={(e) => e.target.files && handleUpload(e.target.files)}
              />
            </label>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[140px]">
            <Search className="w-3.5 h-3.5 text-[#A4B1C4] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchMedia}
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white placeholder-[#A4B1C4]"
            />
          </div>

          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="px-2 py-1.5 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
          >
            {folders.map((f) => (
              <option key={f} value={f}>
                {f === 'ALL' ? t.allFolders : f}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date' | 'name' | 'size')}
            className="px-2 py-1.5 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
          >
            <option value="date">{t.sortByDate}</option>
            <option value="name">{t.sortByName}</option>
            <option value="size">{t.sortBySize}</option>
          </select>
        </div>

        {/* Type Filter Tabs */}
        <div className="flex items-center gap-1 p-0.5 bg-[#0D111B] rounded-lg border border-[#28364B]">
          {(['all', 'video', 'image', 'audio'] as const).map((tp) => (
            <button
              key={tp}
              onClick={() => setTypeFilter(tp)}
              className={`flex-1 py-1 text-[11px] font-medium rounded-md transition-colors capitalize ${
                typeFilter === tp ? 'bg-[#192337] text-white' : 'text-[#A4B1C4] hover:text-white'
              }`}
            >
              {tp === 'all' ? (lang === 'vi' ? 'Tất cả' : 'All') : tp}
            </button>
          ))}
        </div>
      </div>

      {/* Drop Zone Hint when dragging */}
      {dragOver && (
        <div className="m-3 p-4 border-2 border-dashed border-[#00D4FF] rounded-xl bg-[#168BFF]/10 text-center text-xs text-[#00D4FF]">
          {t.dropMediaHint}
        </div>
      )}

      {/* Media Grid */}
      <div
        className={`flex-1 overflow-y-auto ${
          compact ? 'p-3 grid grid-cols-2 gap-2.5 content-start' : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 content-start'
        }`}
      >
        {filtered.map((item) => (
          <div
            key={item.id}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('application/x-tony-media', JSON.stringify(item));
            }}
            className="group rounded-lg bg-[#192337] border border-[#28364B] hover:border-[#168BFF] overflow-hidden flex flex-col transition-colors"
          >
            <div className="relative h-24 bg-[#0D111B] flex items-center justify-center overflow-hidden">
              {item.thumbnail_url ? (
                <img
                  src={item.thumbnail_url}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : item.type === 'audio' ? (
                <Music className="w-7 h-7 text-[#00D4FF]" />
              ) : item.type === 'video' ? (
                <Film className="w-7 h-7 text-[#168BFF]" />
              ) : (
                <ImageIcon className="w-7 h-7 text-[#A4B1C4]" />
              )}

              {item.missing && (
                <div className="absolute top-1.5 left-1.5 flex items-center gap-1 px-1.5 py-0.5 bg-rose-950/90 text-rose-300 text-[10px] rounded">
                  <AlertCircle className="w-3 h-3" /> Missing
                </div>
              )}

              <div className="absolute bottom-1 right-1.5 px-1.5 py-0.5 bg-[#0D111B]/85 text-[10px] font-mono-tabular text-white rounded">
                {formatDuration(item.duration)}
              </div>

              {onAddToTimeline && (
                <button
                  onClick={() => onAddToTimeline(item)}
                  className="absolute inset-0 bg-[#0D111B]/60 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1 text-xs font-semibold text-white transition-opacity"
                >
                  <Plus className="w-4 h-4 text-[#00D4FF]" />
                  <span>Timeline</span>
                </button>
              )}
            </div>

            <div className="p-2 flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-white truncate" title={item.name}>
                  {item.name}
                </div>
                <div className="text-[10px] text-[#A4B1C4] font-mono-tabular truncate">
                  {item.type.toUpperCase()} {item.width > 0 ? `· ${item.width}x${item.height}` : ''}
                </div>
              </div>
              <button
                onClick={() => handleRemove(item)}
                className="p-1 text-[#A4B1C4] hover:text-rose-400 shrink-0"
                title={t.removeFromLibrary}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Thumbnail Maker Modal */}
      {showThumbMaker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">TONYHOAIVU Thumbnail Maker (1280x720 PNG)</h3>
            <div>
              <label className="block text-xs text-[#A4B1C4] mb-1">Tiêu đề chính</label>
              <input
                value={thumbTitle}
                onChange={(e) => setThumbTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A4B1C4] mb-1">Phụ đề</label>
              <input
                value={thumbSub}
                onChange={(e) => setThumbSub(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A4B1C4] mb-1">Phong cách nền</label>
              <select
                value={thumbBg}
                onChange={(e) => setThumbBg(e.target.value as 'blue' | 'lotus' | 'dark')}
                className="w-full px-3 py-2 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                <option value="blue">Tech Blue & Cyan</option>
                <option value="lotus">Buddhist Gold & Lotus</option>
                <option value="dark">Studio Dark Slate</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowThumbMaker(false)}
                className="px-3 py-1.5 text-xs bg-[#192337] text-[#A4B1C4] rounded-lg"
              >
                {t.cancel}
              </button>
              <button
                onClick={handleCreateThumbnail}
                className="px-4 py-1.5 text-xs font-semibold bg-[#168BFF] text-white rounded-lg"
              >
                {lang === 'vi' ? 'Tạo & Lưu vào Media' : 'Create & Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
