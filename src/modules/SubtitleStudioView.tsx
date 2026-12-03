import { useState } from 'react';
import { AlertCircle, Download, Plus, Subtitles, Trash2, Upload, Wand2 } from 'lucide-react';
import type { StudioLanguage, SubtitleCue, SubtitleStyle, SystemDiagnostics, TimelineData } from '../types/studio';

interface SubtitleStudioViewProps {
  lang: StudioLanguage;
  diagnostics: SystemDiagnostics | null;
  timeline: TimelineData;
  onChangeTimeline: (next: TimelineData, recordHistory?: boolean) => void;
  onNotify: (msg: string) => void;
}

function parseSrtTime(ts: string): number {
  const m = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
}

function fmtSrt(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sc = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  const p = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${p(h)}:${p(m)}:${p(sc)},${p(ms, 3)}`;
}

export function SubtitleStudioView({
  lang,
  diagnostics,
  timeline,
  onChangeTimeline,
  onNotify,
}: SubtitleStudioViewProps) {
  const [bulkText, setBulkText] = useState(
    'Công cha như núi Thái Sơn.\nNghĩa mẹ như nước trong nguồn chảy ra.\nMột lòng thờ mẹ kính cha.\nCho tròn chữ hiếu mới là đạo con.'
  );
  const [secPerLine, setSecPerLine] = useState(3.5);

  const cues = timeline.subtitles || [];
  const style = timeline.subtitleStyle;

  const updateCues = (nextCues: SubtitleCue[]) => {
    onChangeTimeline(
      {
        ...timeline,
        subtitles: nextCues.map((c, idx) => ({ ...c, index: idx + 1 })),
      },
      true
    );
  };

  const updateStyle = (patch: Partial<SubtitleStyle>) => {
    onChangeTimeline(
      {
        ...timeline,
        subtitleStyle: { ...style, ...patch },
      },
      false
    );
  };

  const handleGenerateFromText = () => {
    const lines = bulkText
      .split(/\n+/)
      .map((l) => l.trim().normalize('NFC'))
      .filter(Boolean);
    const next: SubtitleCue[] = lines.map((line, i) => ({
      id: `sub-${crypto.randomUUID().slice(0, 8)}`,
      index: i + 1,
      startTime: Number((i * secPerLine).toFixed(2)),
      endTime: Number(((i + 1) * secPerLine - 0.15).toFixed(2)),
      text: line,
    }));
    updateCues(next);
    onNotify(lang === 'vi' ? `Đã tạo ${next.length} dòng phụ đề tiếng Việt` : `Generated ${next.length} subtitle cues`);
  };

  const handleImportSrt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const content = await file.text();
    const blocks = content.replace(/\r\n/g, '\n').split(/\n\n+/);
    const parsed: SubtitleCue[] = [];
    for (const block of blocks) {
      const lines = block.split('\n').filter(Boolean);
      const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
      if (timeLineIdx === -1) continue;
      const [startStr, endStr] = lines[timeLineIdx].split('-->');
      const text = lines.slice(timeLineIdx + 1).join(' ').normalize('NFC');
      if (text) {
        parsed.push({
          id: `sub-${crypto.randomUUID().slice(0, 8)}`,
          index: parsed.length + 1,
          startTime: parseSrtTime(startStr),
          endTime: parseSrtTime(endStr),
          text,
        });
      }
    }
    updateCues(parsed);
    onNotify(`Imported ${parsed.length} cues from ${file.name}`);
    e.target.value = '';
  };

  const handleExportSrt = () => {
    const srt = cues.map((c, i) => `${i + 1}\n${fmtSrt(c.startTime)} --> ${fmtSrt(c.endTime)}\n${c.text}`).join('\n\n');
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tonyhoaivu_subtitles.srt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0D111B] p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#28364B]">
        <div>
          <h1 className="text-xl font-bold text-white">Subtitle Studio — Tiếng Việt Unicode & SRT</h1>
          <p className="text-xs text-[#A4B1C4] mt-1">
            {lang === 'vi'
              ? 'Soạn phụ đề thủ công, tách tự động từ văn bản, nhập/xuất SRT và đồng bộ trực tiếp vào Video Editor & Export.'
              : 'Manual cues, text-to-subtitles splitter, SRT import/export, and live Timeline/Export sync.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="px-3 py-2 text-xs font-medium bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-white rounded-lg cursor-pointer flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-[#00D4FF]" />
            <span>Import SRT</span>
            <input type="file" accept=".srt" className="hidden" onChange={handleImportSrt} />
          </label>
          <button
            onClick={handleExportSrt}
            className="px-3 py-2 text-xs font-medium bg-[#168BFF] text-white rounded-lg flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export SRT</span>
          </button>
        </div>
      </div>

      {/* Whisper Local Status */}
      <div className="p-3.5 rounded-xl bg-[#141B29] border border-[#28364B] flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-[#A4B1C4]">
          <AlertCircle className={`w-4 h-4 ${diagnostics?.whisperAvailable ? 'text-emerald-400' : 'text-amber-400'}`} />
          <span>
            Whisper Local ASR:{' '}
            <strong className="text-white">
              {diagnostics?.whisperAvailable ? 'Ready' : lang === 'vi' ? 'Chưa cài đặt model Faster-Whisper' : 'Not installed'}
            </strong>
          </span>
        </div>
        <span className="font-mono-tabular text-[#00D4FF]">UTF-8 NFC Vietnamese Supported</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Cue Table & Text Splitter */}
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">
                {lang === 'vi' ? 'Tạo phụ đề nhanh từ văn bản' : 'Auto-Split Text to Subtitles'}
              </span>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#A4B1C4]">Giây / câu:</span>
                <input
                  type="number"
                  min={1}
                  max={15}
                  step={0.5}
                  value={secPerLine}
                  onChange={(e) => setSecPerLine(Number(e.target.value))}
                  className="w-16 px-2 py-1 bg-[#0D111B] border border-[#28364B] rounded text-white font-mono-tabular"
                />
              </div>
            </div>
            <textarea
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              className="w-full p-3 text-xs bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            />
            <button
              onClick={handleGenerateFromText}
              className="px-4 py-2 text-xs font-semibold bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-[#00D4FF] rounded-lg flex items-center gap-1.5"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Tách dòng & Tạo Timeline Phụ đề' : 'Split Lines to Subtitles'}</span>
            </button>
          </div>

          {/* Cues List */}
          <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">
                {lang === 'vi' ? `Danh sách phụ đề (${cues.length})` : `Subtitle Cues (${cues.length})`}
              </span>
              <button
                onClick={() => {
                  const lastEnd = cues[cues.length - 1]?.endTime || 0;
                  updateCues([
                    ...cues,
                    {
                      id: `sub-${crypto.randomUUID().slice(0, 8)}`,
                      index: cues.length + 1,
                      startTime: Number((lastEnd + 0.2).toFixed(2)),
                      endTime: Number((lastEnd + 3.2).toFixed(2)),
                      text: 'Phụ đề mới...',
                    },
                  ]);
                }}
                className="px-3 py-1.5 text-xs bg-[#168BFF] text-white rounded-lg flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Thêm dòng' : 'Add Cue'}</span>
              </button>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {cues.map((cue) => (
                <div key={cue.id} className="p-2.5 rounded-lg bg-[#0D111B] border border-[#28364B] flex items-center gap-2 text-xs">
                  <span className="w-6 text-center font-mono-tabular text-[#A4B1C4]">{cue.index}</span>
                  <input
                    type="number"
                    step={0.1}
                    value={cue.startTime}
                    onChange={(e) =>
                      updateCues(cues.map((x) => (x.id === cue.id ? { ...x, startTime: Number(e.target.value) } : x)))
                    }
                    className="w-16 px-1.5 py-1 bg-[#141B29] border border-[#28364B] rounded text-white font-mono-tabular"
                  />
                  <span className="text-[#A4B1C4]">→</span>
                  <input
                    type="number"
                    step={0.1}
                    value={cue.endTime}
                    onChange={(e) =>
                      updateCues(cues.map((x) => (x.id === cue.id ? { ...x, endTime: Number(e.target.value) } : x)))
                    }
                    className="w-16 px-1.5 py-1 bg-[#141B29] border border-[#28364B] rounded text-white font-mono-tabular"
                  />
                  <input
                    value={cue.text}
                    onChange={(e) =>
                      updateCues(cues.map((x) => (x.id === cue.id ? { ...x, text: e.target.value } : x)))
                    }
                    className="flex-1 px-2.5 py-1 bg-[#141B29] border border-[#28364B] rounded text-white"
                  />
                  <button
                    onClick={() => updateCues(cues.filter((x) => x.id !== cue.id))}
                    className="p-1 text-[#A4B1C4] hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Subtitle Styling */}
        <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4 text-xs h-fit">
          <div className="flex items-center gap-2 text-sm font-semibold text-white pb-2 border-b border-[#28364B]">
            <Subtitles className="w-4 h-4 text-[#00D4FF]" />
            <span>{lang === 'vi' ? 'Kiểu dáng phụ đề' : 'Subtitle Style'}</span>
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Font chữ</label>
            <select
              value={style.fontFamily}
              onChange={(e) => updateStyle({ fontFamily: e.target.value })}
              className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            >
              <option value="DejaVu Sans">DejaVu Sans (Unicode chuẩn)</option>
              <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
              <option value="Liberation Sans">Liberation Sans</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#A4B1C4] mb-1">Kích thước (px)</label>
              <input
                type="number"
                min={14}
                max={72}
                value={style.fontSize}
                onChange={(e) => updateStyle({ fontSize: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-[#A4B1C4] mb-1">Vị trí</label>
              <select
                value={style.position}
                onChange={(e) => updateStyle({ position: e.target.value as SubtitleStyle['position'] })}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
              >
                <option value="bottom">Bottom</option>
                <option value="center">Center</option>
                <option value="top">Top</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#A4B1C4] mb-1">Màu chữ</label>
              <input
                type="color"
                value={style.color}
                onChange={(e) => updateStyle({ color: e.target.value })}
                className="w-full h-8 bg-[#0D111B] border border-[#28364B] rounded"
              />
            </div>
            <div>
              <label className="block text-[#A4B1C4] mb-1">Màu viền</label>
              <input
                type="color"
                value={style.outlineColor}
                onChange={(e) => updateStyle({ outlineColor: e.target.value })}
                className="w-full h-8 bg-[#0D111B] border border-[#28364B] rounded"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[#A4B1C4] mb-1">
              <span>Viền chữ (Outline)</span>
              <span className="font-mono-tabular text-white">{style.outlineWidth}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={6}
              value={style.outlineWidth}
              onChange={(e) => updateStyle({ outlineWidth: Number(e.target.value) })}
              className="w-full studio-range"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
