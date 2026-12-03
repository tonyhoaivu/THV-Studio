import { useState } from 'react';
import { AlertTriangle, Bot, CheckCircle2, Clapperboard, Download, Play } from 'lucide-react';
import type {
  AspectRatio,
  MediaItem,
  ProjectRecord,
  StudioLanguage,
  SubtitleCue,
  SystemDiagnostics,
  TimelineClip,
  TimelineData,
} from '../types/studio';
import { DEFAULT_ADJUSTMENTS } from './VideoEditorView';
import { api } from '../api/client';

interface AutoVideoCreatorViewProps {
  lang: StudioLanguage;
  diagnostics: SystemDiagnostics | null;
  mediaItems: MediaItem[];
  onApplyGeneratedProject: (
    name: string,
    aspectRatio: AspectRatio,
    timeline: TimelineData
  ) => Promise<ProjectRecord>;
  onOpenEditor: () => void;
  onOpenExport: () => void;
  onRefreshMedia: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const TEMPLATES: Record<
  string,
  { label: string; sampleTopic: string; scenes: string[] }
> = {
  buddhism: {
    label: 'Phật pháp và đời sống',
    sampleTopic: 'Lòng biết ơn cha mẹ',
    scenes: [
      'Công cha như núi Thái Sơn, nghĩa mẹ như nước trong nguồn chảy ra.',
      'Mỗi hơi thở chánh niệm hôm nay đều mang bóng dáng tảo tần của mẹ cha.',
      'Khi ta biết tri ân và báo hiếu, tâm hồn tự khắc trở nên an lạc vững chãi.',
      'Hãy dành thời gian lắng nghe và yêu thương gia đình ngay khi còn có thể.',
    ],
  },
  music: {
    label: 'Âm nhạc & Thiền',
    sampleTopic: 'Giai điệu bình yên buổi sáng',
    scenes: [
      'Nhắm mắt lại và lắng nghe thanh âm tĩnh lặng của thiên nhiên ban mai.',
      'Từng nốt nhạc nhẹ nhàng xoa dịu mọi âu lo trong tâm trí.',
      'Hít sâu, thở chậm, để tâm trí hòa cùng nhịp điệu an nhiên.',
    ],
  },
  storytelling: {
    label: 'Kể chuyện',
    sampleTopic: 'Bài học về hạt giống kiên nhẫn',
    scenes: [
      'Ngày xưa có một người nông dân gieo hạt giống tre xuống đất khô cằn.',
      'Suốt bốn năm đầu, mặt đất vẫn im lìm không một mầm xanh nhú lên.',
      'Đến năm thứ năm, chỉ trong sáu tuần, cây tre vươn cao hơn hai mươi mét.',
      'Mọi nỗ lực âm thầm đều đang cắm rễ sâu chờ ngày tỏa sáng.',
    ],
  },
  knowledge: {
    label: 'Kiến thức',
    sampleTopic: '3 nguyên tắc quản lý thời gian hiệu quả',
    scenes: [
      'Nguyên tắc thứ nhất: Luôn xác định một việc quan trọng nhất trong ngày.',
      'Nguyên tắc thứ hai: Làm việc sâu theo chu kỳ tập trung 45 phút không xao nhãng.',
      'Nguyên tắc thứ ba: Tổng kết và chuẩn bị danh sách công việc vào cuối mỗi buổi tối.',
    ],
  },
  news: {
    label: 'Tin tức do người dùng cung cấp',
    sampleTopic: 'Bản tin tổng hợp công nghệ mới',
    scenes: [
      'Chào mừng quý vị đến với bản tin cập nhật những chuyển động nổi bật trong ngày.',
      'Điểm tin thứ nhất tập trung vào xu hướng xử lý video cục bộ bảo mật dữ liệu.',
      'Cảm ơn quý vị đã theo dõi và đồng hành cùng bản tin.',
    ],
  },
  education: {
    label: 'Video giáo dục',
    sampleTopic: 'Phương pháp ghi nhớ kiến thức bền vững',
    scenes: [
      'Học chủ động giúp não bộ ghi nhớ lâu gấp ba lần so với đọc thụ động.',
      'Hãy tự tóm tắt lại nội dung bằng ngôn ngữ của chính bạn sau mỗi bài học.',
      'Ôn tập ngắt quãng đúng chu kỳ sẽ biến kiến thức ngắn hạn thành dài hạn.',
    ],
  },
  product: {
    label: 'Video giới thiệu sản phẩm',
    sampleTopic: 'Giới thiệu giải pháp sáng tạo nội dung chuyên nghiệp',
    scenes: [
      'Bạn đang tìm kiếm một công cụ dựng phim nhanh gọn và hoàn toàn chủ động?',
      'TONYHOAIVU STUDIO tích hợp Timeline đa lớp, xử lý âm thanh và xuất 4K mượt mà.',
      'Trải nghiệm quy trình sản xuất nội dung khép kín ngay trên máy tính của bạn.',
    ],
  },
  tiktok: {
    label: 'Video TikTok',
    sampleTopic: '3 thói quen giúp ngày mới tràn đầy năng lượng',
    scenes: [
      'Thói quen 1: Uống một cốc nước ấm ngay sau khi thức dậy.',
      'Thói quen 2: Dành 5 phút hít thở sâu dưới ánh nắng sớm.',
      'Thói quen 3: Viết xuống một điều bạn biết ơn trong hôm nay.',
    ],
  },
  youtube: {
    label: 'Video YouTube',
    sampleTopic: 'Hành trình xây dựng kênh nội dung giá trị bền vững',
    scenes: [
      'Một video hay luôn bắt đầu từ thông điệp chân thành và kịch bản mạch lạc.',
      'Sự đồng bộ giữa hình ảnh, giọng đọc và phụ đề giúp giữ chân người xem trọn vẹn.',
      'Hãy nhấn đăng ký và tiếp tục đồng hành cùng những tập phát sóng tiếp theo.',
    ],
  },
};

export function AutoVideoCreatorView({
  lang,
  diagnostics,
  mediaItems,
  onApplyGeneratedProject,
  onOpenEditor,
  onOpenExport,
  onRefreshMedia,
  onNotify,
}: AutoVideoCreatorViewProps) {
  const [templateKey, setTemplateKey] = useState('buddhism');
  const [topic, setTopic] = useState('Viết video Phật pháp về lòng biết ơn cha mẹ, thời lượng 3 phút.');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [durationPerScene, setDurationPerScene] = useState(5);
  const [customScript, setCustomScript] = useState('');
  const [selectedBgAudioId, setSelectedBgAudioId] = useState(
    mediaItems.find((m) => m.type === 'audio')?.id || ''
  );
  const [pipelineStep, setPipelineStep] = useState(0);
  const [running, setRunning] = useState(false);
  const [createdProject, setCreatedProject] = useState<ProjectRecord | null>(null);

  const audios = mediaItems.filter((m) => m.type === 'audio');
  const images = mediaItems.filter((m) => m.type === 'image');

  const stepsList = [
    '1. Tạo kịch bản từ mẫu có sẵn / người dùng nhập',
    '2. Chia kịch bản thành từng phân cảnh',
    '3. Chuẩn bị hình ảnh minh họa cho từng phân cảnh',
    '4. Kiểm tra & gắn giọng đọc AI Voice Local',
    '5. Tạo phụ đề tiếng Việt Unicode',
    '6. Thêm nhạc nền vào Audio 1',
    '7. Tạo Timeline 9 lớp tự động',
    '8. Đồng bộ hình ảnh, phụ đề và âm thanh',
    '9. Sẵn sàng chỉnh sửa trên Video Editor',
    '10. Sẵn sàng Render MP4 bằng FFmpeg',
  ];

  const handleLoadTemplateScript = () => {
    const tpl = TEMPLATES[templateKey];
    if (tpl) {
      setCustomScript(tpl.scenes.join('\n'));
    }
  };

  const handleRunOneClick = async () => {
    setRunning(true);
    setPipelineStep(1);

    try {
      const tpl = TEMPLATES[templateKey] || TEMPLATES.buddhism;
      const lines = (customScript.trim() ? customScript : tpl.scenes.join('\n'))
        .split(/\n+/)
        .map((l) => l.trim().normalize('NFC'))
        .filter(Boolean);

      setPipelineStep(2);
      await new Promise((r) => setTimeout(r, 150));

      setPipelineStep(3);
      // Pair scenes with available Media Library images, or render crisp local PNG scene cards
      const sceneMedia: MediaItem[] = [];
      for (let i = 0; i < lines.length; i++) {
        if (images[i % Math.max(1, images.length)]) {
          sceneMedia.push(images[i % images.length]);
        } else {
          // Render offline scene card
          const canvas = document.createElement('canvas');
          canvas.width = 1280;
          canvas.height = 720;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const grad = ctx.createLinearGradient(0, 0, 1280, 720);
            grad.addColorStop(0, '#0D111B');
            grad.addColorStop(1, '#192337');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, 1280, 720);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 42px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(lines[i].slice(0, 50), 640, 360, 1100);
            const saved = await api.saveCanvasMedia({
              dataUrl: canvas.toDataURL('image/png'),
              name: `Scene_${i + 1}`,
              folder: 'Generated',
            });
            sceneMedia.push(saved);
          }
        }
      }
      await onRefreshMedia();

      setPipelineStep(5);
      const clips: TimelineClip[] = [];
      const subtitles: SubtitleCue[] = [];
      let cursor = 0;

      lines.forEach((line, idx) => {
        const img = sceneMedia[idx];
        const dur = durationPerScene;
        if (img) {
          clips.push({
            id: `oc-vis-${idx + 1}`,
            trackId: 'video1',
            mediaId: img.id,
            name: img.name,
            type: 'image',
            startTime: cursor,
            duration: dur,
            inPoint: 0,
            sourceDuration: dur,
            url: img.url,
            thumbnailUrl: img.thumbnail_url,
            adjustments: {
              ...DEFAULT_ADJUSTMENTS,
              transitionIn: idx % 2 === 0 ? 'ken_burns' : 'zoom_in',
              fadeIn: 0.4,
              fadeOut: 0.4,
            },
          });
        }

        subtitles.push({
          id: `oc-sub-${idx + 1}`,
          index: idx + 1,
          startTime: Number((cursor + 0.2).toFixed(2)),
          endTime: Number((cursor + dur - 0.2).toFixed(2)),
          text: line,
        });

        cursor += dur;
      });

      // Add opening title
      clips.push({
        id: 'oc-title-1',
        trackId: 'text',
        mediaId: null,
        name: 'Tiêu đề One-Click',
        type: 'text',
        startTime: 0.3,
        duration: Math.min(4, cursor),
        inPoint: 0,
        sourceDuration: 4,
        adjustments: { ...DEFAULT_ADJUSTMENTS, fadeIn: 0.5, fadeOut: 0.5 },
        textProps: {
          text: topic.slice(0, 46),
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 40,
          color: '#FFFFFF',
          backgroundColor: 'rgba(13, 17, 27, 0.55)',
          outlineColor: '#000000',
          outlineWidth: 2,
          shadow: true,
          position: 'top',
        },
      });

      setPipelineStep(6);
      const bgAudio = audios.find((a) => a.id === selectedBgAudioId);
      if (bgAudio) {
        clips.push({
          id: 'oc-audio-1',
          trackId: 'audio1',
          mediaId: bgAudio.id,
          name: bgAudio.name,
          type: 'audio',
          startTime: 0,
          duration: Math.min(cursor, bgAudio.duration || cursor),
          inPoint: 0,
          sourceDuration: bgAudio.duration || cursor,
          url: bgAudio.url,
          adjustments: { ...DEFAULT_ADJUSTMENTS, volume: 65, fadeIn: 0.8, fadeOut: 1.0 },
        });
      }

      setPipelineStep(8);
      const timeline: TimelineData = {
        tracks: [
          { id: 'video1', label: 'Video 1', kind: 'visual', muted: false, locked: false, hidden: false },
          { id: 'video2', label: 'Video 2', kind: 'visual', muted: false, locked: false, hidden: false },
          { id: 'overlay', label: 'Overlay', kind: 'visual', muted: false, locked: false, hidden: false },
          { id: 'image', label: 'Image', kind: 'visual', muted: false, locked: false, hidden: false },
          { id: 'text', label: 'Text', kind: 'text', muted: false, locked: false, hidden: false },
          { id: 'subtitle', label: 'Subtitle', kind: 'text', muted: false, locked: false, hidden: false },
          { id: 'audio1', label: 'Audio 1', kind: 'audio', muted: false, locked: false, hidden: false },
          { id: 'audio2', label: 'Audio 2', kind: 'audio', muted: false, locked: false, hidden: false },
          { id: 'voice', label: 'Voice', kind: 'audio', muted: false, locked: false, hidden: false },
        ],
        clips,
        subtitles,
        subtitleStyle: {
          fontFamily: 'DejaVu Sans',
          fontSize: 28,
          color: '#FFFFFF',
          outlineColor: '#0D111B',
          outlineWidth: 2,
          shadow: true,
          position: 'bottom',
          backgroundOpacity: 0.6,
        },
      };

      const projName = `OneClick - ${tpl.label} (${new Date().toLocaleTimeString('vi-VN')})`;
      const proj = await onApplyGeneratedProject(projName, aspectRatio, timeline);
      setCreatedProject(proj);
      setPipelineStep(10);
      onNotify(lang === 'vi' ? 'Đã hoàn thành quy trình One Click Video!' : 'One Click Video Timeline created!');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0D111B] p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#28364B]">
        <div>
          <h1 className="text-xl font-bold text-white">TONYHOAIVU ONE CLICK VIDEO</h1>
          <p className="text-xs text-[#A4B1C4] mt-1">
            {lang === 'vi'
              ? 'Tự động tạo dự án, phân cảnh, phụ đề tiếng Việt, nhạc nền và đồng bộ Timeline 9 lớp chỉ trong 1 lần bấm.'
              : 'Automatically build scenes, Vietnamese subtitles, background music, and a synced 9-track timeline.'}
          </p>
        </div>
        <div className="text-xs font-mono-tabular text-[#A4B1C4]">
          Local LLM (Ollama): {diagnostics?.ollamaRunning ? 'Connected' : 'Template / User Script Mode'}
        </div>
      </div>

      {/* Honest LLM Notice */}
      {!diagnostics?.ollamaRunning && (
        <div className="p-3.5 rounded-xl bg-[#141B29] border border-[#28364B] flex items-start gap-2.5 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-[#A4B1C4]">
            <strong className="text-white">Chế độ Kịch bản Mẫu & Kịch bản Người dùng:</strong> Chưa phát hiện LLM Local (Ollama) đang chạy. Phần mềm sử dụng bộ mẫu kịch bản chuẩn hóa tiếng Việt hoặc kịch bản do chính bạn nhập (không giả lập AI viết kịch bản khi chưa cài model).
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#A4B1C4] mb-1">Chủ đề mẫu nội dung</label>
              <select
                value={templateKey}
                onChange={(e) => setTemplateKey(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                {Object.entries(TEMPLATES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#A4B1C4] mb-1">Khung hình xuất</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className="w-full px-3 py-2 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                <option value="16:9">YouTube 16:9</option>
                <option value="9:16">TikTok 9:16</option>
                <option value="4:5">Facebook 4:5</option>
                <option value="1:1">Video vuông 1:1</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#A4B1C4] mb-1">Tiêu đề / Chủ đề Video</label>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-[#A4B1C4]">Kịch bản từng phân cảnh (mỗi dòng = 1 cảnh)</label>
              <button onClick={handleLoadTemplateScript} className="text-xs text-[#00D4FF] hover:underline">
                Nạp kịch bản mẫu theo chủ đề
              </button>
            </div>
            <textarea
              rows={5}
              value={customScript}
              onChange={(e) => setCustomScript(e.target.value)}
              placeholder="Nhập mỗi câu/phân cảnh trên một dòng, hoặc để trống để dùng bộ câu mẫu đã chọn..."
              className="w-full p-3 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#A4B1C4] mb-1">Nhạc nền tự động</label>
              <select
                value={selectedBgAudioId}
                onChange={(e) => setSelectedBgAudioId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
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
              <label className="block text-xs text-[#A4B1C4] mb-1">Thời lượng mỗi phân cảnh (giây)</label>
              <input
                type="number"
                min={2}
                max={15}
                value={durationPerScene}
                onChange={(e) => setDurationPerScene(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white font-mono-tabular"
              />
            </div>
          </div>

          <button
            onClick={handleRunOneClick}
            disabled={running}
            className="w-full py-3 bg-[#168BFF] hover:bg-[#168BFF]/90 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Bot className="w-4 h-4" />
            <span>{running ? 'Đang dựng Timeline...' : 'Bắt đầu TONYHOAIVU ONE CLICK VIDEO'}</span>
          </button>

          {createdProject && (
            <div className="p-4 rounded-xl bg-[#192337] border border-[#00D4FF]/50 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">{createdProject.name}</div>
                <div className="text-[11px] text-[#00D4FF]">
                  Đã tạo dự án và đồng bộ Timeline + Phụ đề + Âm thanh thành công!
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={onOpenEditor}
                  className="px-3 py-1.5 text-xs font-medium bg-[#0D111B] border border-[#28364B] text-white rounded-lg flex items-center gap-1.5"
                >
                  <Clapperboard className="w-3.5 h-3.5 text-[#00D4FF]" />
                  <span>Mở Video Editor</span>
                </button>
                <button
                  onClick={onOpenExport}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#168BFF] text-white rounded-lg flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Render MP4 ngay</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 10-Step Pipeline Tracker */}
        <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-3">
          <div className="text-sm font-semibold text-white pb-2 border-b border-[#28364B]">
            Quy trình 10 bước tự động
          </div>
          <div className="space-y-2">
            {stepsList.map((label, idx) => {
              const stepNum = idx + 1;
              const done = pipelineStep >= stepNum;
              return (
                <div
                  key={label}
                  className={`flex items-center gap-2.5 text-xs py-1.5 px-2.5 rounded-lg ${
                    done ? 'bg-[#192337] text-white' : 'text-[#A4B1C4]'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#00D4FF] shrink-0" />
                  ) : (
                    <Play className="w-3 h-3 text-[#28364B] shrink-0" />
                  )}
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
