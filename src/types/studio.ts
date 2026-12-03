export type StudioLanguage = 'vi' | 'en';

export type StudioModuleId =
  | 'dashboard'
  | 'editor'
  | 'media'
  | 'audio'
  | 'ai-voice'
  | 'ai-image'
  | 'ai-video'
  | 'subtitle'
  | 'auto-video'
  | 'export'
  | 'models'
  | 'settings'
  | 'qa';

export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5';

export type TrackType =
  | 'video1'
  | 'video2'
  | 'overlay'
  | 'image'
  | 'text'
  | 'subtitle'
  | 'audio1'
  | 'audio2'
  | 'voice';

export type MediaType = 'video' | 'image' | 'audio';

export interface MediaItem {
  id: string;
  project_id: string | null;
  folder: string;
  name: string;
  original_name: string;
  type: MediaType;
  mime_type: string;
  file_path: string;
  url: string;
  thumbnail_url: string | null;
  duration: number;
  width: number;
  height: number;
  size_bytes: number;
  codec: string;
  created_at: string;
  missing?: boolean;
}

export interface ClipAdjustments {
  brightness: number; // -100 to 100 (default 0)
  contrast: number;   // -100 to 100 (default 0)
  saturation: number; // -100 to 100 (default 0)
  exposure: number;   // -100 to 100 (default 0)
  blur: number;       // 0 to 20 (default 0)
  sharpen: number;    // 0 to 10 (default 0)
  rotate: number;     // 0 to 360 (default 0)
  opacity: number;    // 0 to 100 (default 100)
  scale: number;      // 10 to 300 (default 100)
  posX: number;       // -100 to 100 (default 0)
  posY: number;       // -100 to 100 (default 0)
  cropTop: number;    // 0 to 45 (%)
  cropBottom: number; // 0 to 45 (%)
  cropLeft: number;   // 0 to 45 (%)
  cropRight: number;  // 0 to 45 (%)
  speed: number;      // 0.25 to 4.0 (default 1)
  volume: number;     // 0 to 200 (default 100)
  fadeIn: number;     // seconds
  fadeOut: number;    // seconds
  colorPreset: 'none' | 'cinematic' | 'warm' | 'cool' | 'bw' | 'buddhist_gold';
  transitionIn: 'none' | 'fade' | 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'ken_burns';
}

export interface TextOverlayProps {
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  backgroundColor: string;
  outlineColor: string;
  outlineWidth: number;
  shadow: boolean;
  position: 'top' | 'center' | 'bottom';
  isWatermark?: boolean;
}

export interface TimelineClip {
  id: string;
  trackId: TrackType;
  mediaId: string | null;
  name: string;
  type: 'video' | 'image' | 'audio' | 'text' | 'subtitle' | 'overlay';
  startTime: number;  // seconds on timeline
  duration: number;   // seconds on timeline
  inPoint: number;    // source media trim start (seconds)
  sourceDuration: number;
  url?: string;
  thumbnailUrl?: string | null;
  adjustments: ClipAdjustments;
  textProps?: TextOverlayProps;
}

export interface TimelineTrack {
  id: TrackType;
  label: string;
  kind: 'visual' | 'text' | 'audio';
  muted: boolean;
  locked: boolean;
  hidden: boolean;
}

export interface SubtitleCue {
  id: string;
  index: number;
  startTime: number;
  endTime: number;
  text: string;
}

export interface SubtitleStyle {
  fontFamily: string;
  fontSize: number;
  color: string;
  outlineColor: string;
  outlineWidth: number;
  shadow: boolean;
  position: 'bottom' | 'center' | 'top';
  backgroundOpacity: number;
}

export interface TimelineData {
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  subtitles: SubtitleCue[];
  subtitleStyle: SubtitleStyle;
}

export interface ProjectRecord {
  id: string;
  name: string;
  description: string;
  aspect_ratio: AspectRatio;
  fps: number;
  width: number;
  height: number;
  thumbnail_url: string | null;
  timeline_json: string;
  subtitles_json: string;
  folder_path: string;
  size_bytes: number;
  created_at: string;
  updated_at: string;
}

export type AIModelCategory =
  | 'text_generation'
  | 'text_to_speech'
  | 'image_generation'
  | 'image_to_video'
  | 'text_to_video'
  | 'speech_recognition';

export type AIModelStatus =
  | 'not_installed'
  | 'downloading'
  | 'installing'
  | 'ready'
  | 'running'
  | 'error'
  | 'incompatible';

export interface AIModelRecord {
  id: string;
  name: string;
  category: AIModelCategory;
  engine: string;
  size_label: string;
  min_ram_gb: number;
  min_vram_gb: number;
  disk_path: string;
  status: AIModelStatus;
  compatibility: 'compatible' | 'low_vram' | 'needs_gpu' | 'cpu_ok';
  license: string;
  supports_vietnamese: boolean;
  notes: string;
  is_default: number;
  installed_at: string | null;
}

export interface ExportJob {
  id: string;
  project_id: string;
  output_name: string;
  format: 'mp4_h264' | 'mp4_h265' | 'mov';
  resolution: '480p' | '720p' | '1080p' | '2k' | '4k';
  fps: number;
  bitrate: string;
  status: 'queued' | 'rendering' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  output_url: string | null;
  output_path: string | null;
  file_size: number;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface StudioSettings {
  language: StudioLanguage;
  theme: 'dark';
  projectsDir: string;
  mediaDir: string;
  modelsDir: string;
  exportsDir: string;
  gpuPreference: 'auto' | 'cuda' | 'cpu';
  maxRamGb: number;
  previewQuality: 'high' | 'medium' | 'draft';
  defaultFormat: 'mp4_h264' | 'mp4_h265' | 'mov';
  defaultResolution: '720p' | '1080p' | '2k' | '4k';
  defaultFps: number;
  ffmpegPath: string;
  comfyUiUrl: string;
  ollamaUrl: string;
  piperPath: string;
  whisperPath: string;
  autoSaveIntervalSec: number;
}

export interface SystemDiagnostics {
  platform: string;
  arch: string;
  cpuModel: string;
  cpuCores: number;
  totalRamGb: number;
  freeRamGb: number;
  gpuDetected: boolean;
  gpuName: string | null;
  gpuVramGb: number;
  ffmpegAvailable: boolean;
  ffmpegVersion: string | null;
  ffprobeAvailable: boolean;
  pythonAvailable: boolean;
  pythonVersion: string | null;
  piperAvailable: boolean;
  espeakAvailable: boolean;
  whisperAvailable: boolean;
  comfyUiRunning: boolean;
  ollamaRunning: boolean;
  sqlitePath: string;
  offlineReady: boolean;
}

export interface QATestResult {
  id: string;
  code: string;
  name: string;
  status: 'PASS' | 'FAIL' | 'WARN';
  errorDetected: string | null;
  rootCause: string | null;
  fixApplied: string | null;
  verificationDetail: string;
  durationMs: number;
}

export interface QAReport {
  id: string;
  run_at: string;
  overall_status: 'PASS' | 'WARN' | 'FAIL';
  results: QATestResult[];
}
