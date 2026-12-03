import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Mic, Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import type { AIModelRecord, MediaItem, StudioLanguage, SystemDiagnostics } from '../types/studio';
import { api } from '../api/client';

interface AIVoiceStudioViewProps {
  lang: StudioLanguage;
  diagnostics: SystemDiagnostics | null;
  models: AIModelRecord[];
  onRefreshMedia: () => Promise<void>;
  onAddToTimeline: (item: MediaItem, trackId?: 'voice') => void;
  onNavigateModels: () => void;
  onNotify: (msg: string) => void;
}

export function AIVoiceStudioView({
  lang,
  diagnostics,
  models,
  onRefreshMedia,
  onAddToTimeline,
  onNavigateModels,
  onNotify,
}: AIVoiceStudioViewProps) {
  const [text, setText] = useState(
    'Kính chào quý vị đến với TONYHOAIVU STUDIO. Hôm nay chúng ta cùng thực hành lòng biết ơn cha mẹ và giữ tâm bình an mỗi ngày.'
  );
  const [language, setLanguage] = useState<'vi-VN' | 'en-US'>('vi-VN');
  const [gender, setGender] = useState<'female' | 'male'>('female');
  const [region, setRegion] = useState<'north' | 'south'>('south');
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState(1.0);
  const [volume, setVolume] = useState(1.0);
  const [engine, setEngine] = useState<'piper' | 'espeak-ng'>('piper');
  const [outputFormat, setOutputFormat] = useState<'mp3' | 'wav'>('mp3');
  const [outputName, setOutputName] = useState('giong_doc_tieng_viet');
  const [systemVoices, setSystemVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedSysVoice, setSelectedSysVoice] = useState<string>('');
  const [speakingState, setSpeakingState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [generatedItem, setGeneratedItem] = useState<MediaItem | null>(null);
  const [unicodeInfo, setUnicodeInfo] = useState<string | null>(null);

  const ttsModels = models.filter((m) => m.category === 'text_to_speech');

  useEffect(() => {
    const loadVoices = () => {
      if (!('speechSynthesis' in window)) return;
      const vs = window.speechSynthesis.getVoices();
      setSystemVoices(vs);
      const vi = vs.find((v) => v.lang.toLowerCase().startsWith('vi'));
      if (vi) setSelectedSysVoice(vi.name);
      else if (vs[0]) setSelectedSysVoice(vs[0].name);
    };
    loadVoices();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  const hasViSystemVoice = systemVoices.some((v) => v.lang.toLowerCase().startsWith('vi'));
  const piperModelReady = ttsModels.some((m) => m.engine.includes('Piper') && m.status === 'ready');

  const handleCheckUnicode = () => {
    const normalized = text.normalize('NFC');
    const isNFC = text === normalized;
    const viChars = (text.match(/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/gi) || []).length;
    setUnicodeInfo(
      `Unicode NFC: ${isNFC ? 'Chuẩn UTF-8 NFC' : 'Đã tự động chuẩn hóa NFC'} · Ký tự dấu tiếng Việt: ${viChars} · Độ dài: ${text.length} ký tự`
    );
    if (!isNFC) setText(normalized);
  };

  const handlePreviewSpeech = () => {
    if (!('speechSynthesis' in window)) {
      setErrorMsg('Web Speech API không khả dụng trên trình duyệt này.');
      return;
    }
    if (speakingState === 'paused') {
      window.speechSynthesis.resume();
      setSpeakingState('playing');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.normalize('NFC'));
    utter.lang = language;
    utter.rate = speed;
    utter.pitch = pitch;
    utter.volume = volume;
    const found = systemVoices.find((v) => v.name === selectedSysVoice);
    if (found) utter.voice = found;
    utter.onend = () => setSpeakingState('idle');
    utter.onerror = () => setSpeakingState('idle');
    window.speechSynthesis.speak(utter);
    setSpeakingState('playing');
  };

  const handlePauseSpeech = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.pause();
      setSpeakingState('paused');
    }
  };

  const handleStopSpeech = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingState('idle');
    }
  };

  const handleGenerateOfflineFile = async () => {
    setErrorMsg(null);
    setGenerating(true);
    try {
      const model = ttsModels.find((m) => (engine === 'piper' ? m.engine.includes('Piper') : m.engine.includes('eSpeak')));
      const res = await api.generateVoice({
        text: text.normalize('NFC'),
        engine,
        modelId: model?.id,
        speed,
        outputFormat,
        outputName,
      });
      setGeneratedItem(res.mediaItem);
      await onRefreshMedia();
      onNotify(lang === 'vi' ? 'Đã tạo file giọng đọc Offline và lưu vào Media Library' : 'Offline voice file saved');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'TTS generation error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0D111B] p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#28364B]">
        <div>
          <h1 className="text-xl font-bold text-white">TONYHOAIVU AI VOICE — Offline TTS</h1>
          <p className="text-xs text-[#A4B1C4] mt-1">
            {lang === 'vi'
              ? 'Chuyển văn bản thành giọng đọc không cần API Key. Hỗ trợ kiểm tra model Piper TTS / eSpeak NG và Unicode tiếng Việt.'
              : 'Offline Text-to-Speech without API keys. Supports Piper TTS / eSpeak NG checks and Vietnamese Unicode.'}
          </p>
        </div>
        <button
          onClick={onNavigateModels}
          className="px-4 py-2 text-xs font-medium bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-[#00D4FF] rounded-lg whitespace-nowrap"
        >
          {lang === 'vi' ? 'Quản lý Model TTS' : 'Manage TTS Models'}
        </button>
      </div>

      {/* Honest Model & OS Voice Status Banner */}
      <div className="p-4 rounded-xl bg-[#141B29] border border-[#28364B] flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          {piperModelReady ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <div className="text-white font-medium">
              {piperModelReady
                ? 'Piper TTS Vietnamese (.onnx) đã sẵn sàng Offline'
                : lang === 'vi'
                ? 'Chưa cài đặt Model Piper TTS tiếng Việt (.onnx) trên ổ đĩa'
                : 'Vietnamese Piper TTS (.onnx) model not installed on disk yet'}
            </div>
            <div className="text-[#A4B1C4] font-mono-tabular">
              Piper CLI: {diagnostics?.piperAvailable ? 'Ready' : 'Not Installed'} · eSpeak NG:{' '}
              {diagnostics?.espeakAvailable ? 'Ready' : 'Not Installed'} · OS Vietnamese Voices:{' '}
              {hasViSystemVoice ? 'Available' : 'Not detected in browser/OS'}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Text Input & Verification */}
        <div className="lg:col-span-2 bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-white">
              {lang === 'vi' ? 'Văn bản cần đọc (UTF-8 Tiếng Việt)' : 'Input Script'}
            </label>
            <button
              onClick={handleCheckUnicode}
              className="text-xs text-[#00D4FF] hover:underline"
            >
              {lang === 'vi' ? 'Kiểm tra Unicode & Phát âm' : 'Verify Unicode'}
            </button>
          </div>

          <textarea
            rows={7}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full p-3.5 text-sm bg-[#0D111B] border border-[#28364B] rounded-lg text-white leading-relaxed focus:outline-none focus:border-[#168BFF]"
          />

          {unicodeInfo && (
            <div className="p-2.5 rounded-lg bg-[#192337] border border-[#28364B] text-xs font-mono-tabular text-[#00D4FF]">
              {unicodeInfo}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handlePreviewSpeech}
              className="px-4 py-2 text-xs font-semibold bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-white rounded-lg flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 text-[#00D4FF]" />
              <span>{speakingState === 'paused' ? (lang === 'vi' ? 'Tiếp tục' : 'Resume') : lang === 'vi' ? 'Nghe thử (OS Voice)' : 'Preview'}</span>
            </button>
            <button
              onClick={handlePauseSpeech}
              disabled={speakingState !== 'playing'}
              className="px-3 py-2 text-xs bg-[#192337] border border-[#28364B] text-[#A4B1C4] hover:text-white rounded-lg disabled:opacity-40 flex items-center gap-1"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Tạm dừng' : 'Pause'}</span>
            </button>
            <button
              onClick={handleStopSpeech}
              className="px-3 py-2 text-xs bg-[#192337] border border-[#28364B] text-[#A4B1C4] hover:text-white rounded-lg flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Stop</span>
            </button>

            <button
              onClick={handleGenerateOfflineFile}
              disabled={generating}
              className="ml-auto px-5 py-2 text-xs font-semibold bg-[#168BFF] hover:bg-[#168BFF]/90 text-white rounded-lg flex items-center gap-2 disabled:opacity-50"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{generating ? '...' : lang === 'vi' ? 'Tạo file giọng đọc Offline' : 'Generate Audio File'}</span>
            </button>
          </div>

          {generatedItem && (
            <div className="p-4 rounded-xl bg-[#192337] border border-[#168BFF]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">{generatedItem.name}</div>
                <div className="text-[11px] text-[#A4B1C4] font-mono-tabular">
                  {generatedItem.duration}s · {(generatedItem.size_bytes / 1024).toFixed(1)} KB
                </div>
              </div>
              <div className="flex items-center gap-2">
                <audio src={generatedItem.url} controls className="h-8" />
                <button
                  onClick={() => onAddToTimeline(generatedItem, 'voice')}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#168BFF] text-white rounded-lg whitespace-nowrap"
                >
                  + Track Voice
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Voice Parameters */}
        <div className="bg-[#141B29] border border-[#28364B] rounded-xl p-5 space-y-4 text-xs">
          <div className="text-sm font-semibold text-white pb-2 border-b border-[#28364B]">
            {lang === 'vi' ? 'Cấu hình giọng đọc' : 'Voice Configuration'}
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Engine Offline</label>
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value as 'piper' | 'espeak-ng')}
              className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            >
              <option value="piper">Piper TTS ONNX (Neural Vietnamese)</option>
              <option value="espeak-ng">eSpeak NG (Lightweight Synth)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[#A4B1C4] mb-1">Ngôn ngữ</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'vi-VN' | 'en-US')}
                className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                <option value="vi-VN">Tiếng Việt (vi-VN)</option>
                <option value="en-US">English (en-US)</option>
              </select>
            </div>
            <div>
              <label className="block text-[#A4B1C4] mb-1">Giọng</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'female' | 'male')}
                className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                <option value="female">Giọng Nữ</option>
                <option value="male">Giọng Nam</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[#A4B1C4] mb-1">Vùng giọng (nếu model hỗ trợ)</label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value as 'north' | 'south')}
              className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
            >
              <option value="south">Miền Nam (Sài Gòn)</option>
              <option value="north">Miền Bắc (Hà Nội)</option>
            </select>
          </div>

          {systemVoices.length > 0 && (
            <div>
              <label className="block text-[#A4B1C4] mb-1">OS Preview Voice (Browser)</label>
              <select
                value={selectedSysVoice}
                onChange={(e) => setSelectedSysVoice(e.target.value)}
                className="w-full px-2.5 py-2 bg-[#0D111B] border border-[#28364B] rounded-lg text-white"
              >
                {systemVoices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <div className="flex justify-between text-[#A4B1C4] mb-1">
              <span>Tốc độ đọc</span>
              <span className="font-mono-tabular text-white">{speed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.05}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="w-full studio-range"
            />
          </div>

          <div>
            <div className="flex justify-between text-[#A4B1C4] mb-1">
              <span>Cao độ (Pitch)</span>
              <span className="font-mono-tabular text-white">{pitch.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.5}
              step={0.05}
              value={pitch}
              onChange={(e) => setPitch(Number(e.target.value))}
              className="w-full studio-range"
            />
          </div>

          <div>
            <div className="flex justify-between text-[#A4B1C4] mb-1">
              <span className="flex items-center gap-1">
                <Volume2 className="w-3.5 h-3.5" /> Âm lượng
              </span>
              <span className="font-mono-tabular text-white">{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1.0}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-full studio-range"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#28364B]">
            <div>
              <label className="block text-[#A4B1C4] mb-1">Định dạng xuất</label>
              <select
                value={outputFormat}
                onChange={(e) => setOutputFormat(e.target.value as 'mp3' | 'wav')}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
              >
                <option value="mp3">MP3</option>
                <option value="wav">WAV</option>
              </select>
            </div>
            <div>
              <label className="block text-[#A4B1C4] mb-1">Tên file</label>
              <input
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
