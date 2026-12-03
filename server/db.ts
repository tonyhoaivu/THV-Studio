import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');
export const THUMBS_DIR = path.join(DATA_DIR, 'thumbnails');
export const EXPORTS_DIR = path.join(DATA_DIR, 'exports');
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
export const MODELS_DIR = path.join(DATA_DIR, 'models');
export const DB_PATH = path.join(DATA_DIR, 'tonyhoaivu_studio.db');

for (const dir of [DATA_DIR, MEDIA_DIR, THUMBS_DIR, EXPORTS_DIR, PROJECTS_DIR, MODELS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      aspect_ratio TEXT NOT NULL DEFAULT '16:9',
      fps INTEGER NOT NULL DEFAULT 30,
      width INTEGER NOT NULL DEFAULT 1920,
      height INTEGER NOT NULL DEFAULT 1080,
      thumbnail_url TEXT,
      timeline_json TEXT NOT NULL,
      subtitles_json TEXT NOT NULL DEFAULT '[]',
      folder_path TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS media_items (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      folder TEXT NOT NULL DEFAULT 'General',
      name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      type TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_path TEXT NOT NULL,
      url TEXT NOT NULL,
      thumbnail_url TEXT,
      duration REAL NOT NULL DEFAULT 0,
      width INTEGER NOT NULL DEFAULT 0,
      height INTEGER NOT NULL DEFAULT 0,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      codec TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_models (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      engine TEXT NOT NULL,
      size_label TEXT NOT NULL,
      min_ram_gb REAL NOT NULL DEFAULT 4,
      min_vram_gb REAL NOT NULL DEFAULT 0,
      disk_path TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'not_installed',
      compatibility TEXT NOT NULL DEFAULT 'compatible',
      license TEXT NOT NULL,
      supports_vietnamese INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      installed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS export_jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      output_name TEXT NOT NULL,
      format TEXT NOT NULL,
      resolution TEXT NOT NULL,
      fps INTEGER NOT NULL,
      bitrate TEXT NOT NULL,
      status TEXT NOT NULL,
      progress REAL NOT NULL DEFAULT 0,
      output_url TEXT,
      output_path TEXT,
      file_size INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS qa_reports (
      id TEXT PRIMARY KEY,
      run_at TEXT NOT NULL,
      overall_status TEXT NOT NULL,
      summary_json TEXT NOT NULL
    );
  `);

  seedDefaultSettings();
  seedDefaultAIModels();
  seedStarterProjectAndMedia();
}

function seedDefaultSettings(): void {
  const defaults = {
    language: 'vi',
    theme: 'dark',
    projectsDir: PROJECTS_DIR,
    mediaDir: MEDIA_DIR,
    modelsDir: MODELS_DIR,
    exportsDir: EXPORTS_DIR,
    gpuPreference: 'auto',
    maxRamGb: 8,
    previewQuality: 'high',
    defaultFormat: 'mp4_h264',
    defaultResolution: '1080p',
    defaultFps: 30,
    ffmpegPath: '/usr/bin/ffmpeg',
    comfyUiUrl: 'http://127.0.0.1:8188',
    ollamaUrl: 'http://127.0.0.1:11434',
    piperPath: 'piper',
    whisperPath: 'whisper',
    autoSaveIntervalSec: 30,
  };

  const stmt = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaults)) {
    stmt.run(k, JSON.stringify(v));
  }
}

function seedDefaultAIModels(): void {
  const countRow = db.prepare('SELECT COUNT(*) as c FROM ai_models').get() as { c: number };
  if (countRow.c > 0) return;

  const models = [
    {
      id: 'piper-vi-vais1000',
      name: 'Piper TTS Vietnamese (vi_VN-vais1000-medium)',
      category: 'text_to_speech',
      engine: 'Piper TTS ONNX',
      size_label: '63 MB',
      min_ram_gb: 1,
      min_vram_gb: 0,
      disk_path: path.join(MODELS_DIR, 'tts', 'vi_VN-vais1000-medium.onnx'),
      status: 'not_installed',
      compatibility: 'cpu_ok',
      license: 'MIT',
      supports_vietnamese: 1,
      notes: 'Giọng nữ tiếng Việt tự nhiên chạy CPU offline hoàn toàn qua Piper TTS.',
      is_default: 1,
    },
    {
      id: 'piper-vi-25hours',
      name: 'Piper TTS Vietnamese (vi_VN-25hours_single-low)',
      category: 'text_to_speech',
      engine: 'Piper TTS ONNX',
      size_label: '38 MB',
      min_ram_gb: 1,
      min_vram_gb: 0,
      disk_path: path.join(MODELS_DIR, 'tts', 'vi_VN-25hours_single-low.onnx'),
      status: 'not_installed',
      compatibility: 'cpu_ok',
      license: 'MIT',
      supports_vietnamese: 1,
      notes: 'Model nhẹ đọc nhanh tiếng Việt Unicode trên máy cấu hình trung bình.',
      is_default: 0,
    },
    {
      id: 'espeak-ng-vi',
      name: 'eSpeak NG Vietnamese Synthesizer',
      category: 'text_to_speech',
      engine: 'eSpeak NG',
      size_label: '12 MB',
      min_ram_gb: 0.5,
      min_vram_gb: 0,
      disk_path: '/usr/bin/espeak-ng',
      status: 'not_installed',
      compatibility: 'cpu_ok',
      license: 'GPL-3.0',
      supports_vietnamese: 1,
      notes: 'Bộ tổng hợp phát âm tiếng Việt nhẹ, phát âm rõ dấu thanh nhưng giọng robot.',
      is_default: 0,
    },
    {
      id: 'kokoro-82m',
      name: 'Kokoro 82M (English / Multi)',
      category: 'text_to_speech',
      engine: 'Kokoro ONNX',
      size_label: '320 MB',
      min_ram_gb: 2,
      min_vram_gb: 0,
      disk_path: path.join(MODELS_DIR, 'tts', 'kokoro-v1.0.onnx'),
      status: 'not_installed',
      compatibility: 'cpu_ok',
      license: 'Apache-2.0',
      supports_vietnamese: 0,
      notes: 'Giọng đọc tự nhiên tiếng Anh/Nhật/Trung. Chưa hỗ trợ tiếng Việt chuẩn.',
      is_default: 0,
    },
    {
      id: 'sdxl-base-1.0',
      name: 'Stable Diffusion XL Base 1.0 (ComfyUI)',
      category: 'image_generation',
      engine: 'ComfyUI / Diffusers',
      size_label: '6.9 GB',
      min_ram_gb: 16,
      min_vram_gb: 8,
      disk_path: path.join(MODELS_DIR, 'checkpoints', 'sd_xl_base_1.0.safetensors'),
      status: 'not_installed',
      compatibility: 'needs_gpu',
      license: 'CreativeML Open RAIL++-M',
      supports_vietnamese: 0,
      notes: 'Tạo ảnh độ phân giải 1024x1024 chất lượng cao qua ComfyUI Local.',
      is_default: 1,
    },
    {
      id: 'sd15-realistic',
      name: 'Stable Diffusion 1.5 Realistic Vision',
      category: 'image_generation',
      engine: 'ComfyUI / SD1.5',
      size_label: '2.1 GB',
      min_ram_gb: 8,
      min_vram_gb: 4,
      disk_path: path.join(MODELS_DIR, 'checkpoints', 'realisticVisionV60B1.safetensors'),
      status: 'not_installed',
      compatibility: 'needs_gpu',
      license: 'CreativeML Open RAIL-M',
      supports_vietnamese: 0,
      notes: 'Phù hợp GPU 4GB-6GB VRAM để tạo ảnh minh họa và thumbnail.',
      is_default: 0,
    },
    {
      id: 'wan-2.1-t2v-1.3b',
      name: 'Wan 2.1 Text-to-Video 1.3B',
      category: 'text_to_video',
      engine: 'ComfyUI WanVideo',
      size_label: '5.4 GB',
      min_ram_gb: 16,
      min_vram_gb: 8,
      disk_path: path.join(MODELS_DIR, 'video', 'wan2.1_t2v_1.3B_fp16.safetensors'),
      status: 'not_installed',
      compatibility: 'needs_gpu',
      license: 'Apache-2.0',
      supports_vietnamese: 0,
      notes: 'Tạo video từ văn bản cục bộ. Yêu cầu GPU NVIDIA >= 8GB VRAM.',
      is_default: 1,
    },
    {
      id: 'cogvideox-2b',
      name: 'CogVideoX-2B Local',
      category: 'text_to_video',
      engine: 'Diffusers / ComfyUI',
      size_label: '9.8 GB',
      min_ram_gb: 16,
      min_vram_gb: 12,
      disk_path: path.join(MODELS_DIR, 'video', 'cogvideox-2b'),
      status: 'not_installed',
      compatibility: 'needs_gpu',
      license: 'Apache-2.0',
      supports_vietnamese: 0,
      notes: 'Yêu cầu GPU >= 12GB VRAM.',
      is_default: 0,
    },
    {
      id: 'svd-xt-1.1',
      name: 'Stable Video Diffusion XT 1.1',
      category: 'image_to_video',
      engine: 'ComfyUI SVD',
      size_label: '9.5 GB',
      min_ram_gb: 16,
      min_vram_gb: 12,
      disk_path: path.join(MODELS_DIR, 'video', 'svd_xt_1_1.safetensors'),
      status: 'not_installed',
      compatibility: 'needs_gpu',
      license: 'Stability AI Community',
      supports_vietnamese: 0,
      notes: 'Biến ảnh tĩnh thành chuyển động video AI. Yêu cầu GPU >= 12GB VRAM.',
      is_default: 1,
    },
    {
      id: 'whisper-medium-vi',
      name: 'Faster-Whisper Medium (Vietnamese ASR)',
      category: 'speech_recognition',
      engine: 'Faster-Whisper / CTranslate2',
      size_label: '1.5 GB',
      min_ram_gb: 4,
      min_vram_gb: 2,
      disk_path: path.join(MODELS_DIR, 'whisper', 'faster-whisper-medium'),
      status: 'not_installed',
      compatibility: 'cpu_ok',
      license: 'MIT',
      supports_vietnamese: 1,
      notes: 'Nhận diện giọng nói tiếng Việt sang phụ đề SRT chính xác offline.',
      is_default: 1,
    },
    {
      id: 'qwen2.5-3b-instruct-gguf',
      name: 'Qwen 2.5 3B Instruct (GGUF Vietnamese)',
      category: 'text_generation',
      engine: 'Ollama / llama.cpp',
      size_label: '2.1 GB',
      min_ram_gb: 6,
      min_vram_gb: 0,
      disk_path: path.join(MODELS_DIR, 'llm', 'qwen2.5-3b-instruct-q4_k_m.gguf'),
      status: 'not_installed',
      compatibility: 'cpu_ok',
      license: 'Apache-2.0',
      supports_vietnamese: 1,
      notes: 'Hỗ trợ viết kịch bản tiếng Việt offline qua Ollama/llama.cpp.',
      is_default: 1,
    },
  ];

  const stmt = db.prepare(`
    INSERT INTO ai_models (id, name, category, engine, size_label, min_ram_gb, min_vram_gb, disk_path, status, compatibility, license, supports_vietnamese, notes, is_default)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const m of models) {
    stmt.run(
      m.id,
      m.name,
      m.category,
      m.engine,
      m.size_label,
      m.min_ram_gb,
      m.min_vram_gb,
      m.disk_path,
      m.status,
      m.compatibility,
      m.license,
      m.supports_vietnamese,
      m.notes,
      m.is_default
    );
  }
}

function seedStarterProjectAndMedia(): void {
  const existingProjects = db.prepare('SELECT COUNT(*) as c FROM projects').get() as { c: number };
  if (existingProjects.c > 0) return;

  const projectId = 'proj-starter-buddhist-gratitude';
  const projFolder = path.join(PROJECTS_DIR, projectId);
  fs.mkdirSync(projFolder, { recursive: true });

  const now = new Date().toISOString();

  // Copy generated image assets into /data/media so they are real managed media files
  const generatedSrcDir = path.join(ROOT_DIR, 'src', 'assets', 'images');
  const starterImages: Array<{ srcName: string; displayName: string; folder: string }> = [
    { srcName: 'lotus_temple_sunrise_1796300563012.jpg', displayName: 'Chùa Sen Bình Minh.jpg', folder: 'Phật Pháp' },
    { srcName: 'misty_mountain_valley_1796300562860.jpg', displayName: 'Núi Rừng Sương Sớm.jpg', folder: 'Thiên Nhiên' },
    { srcName: 'ambient_soundstage_backdrop_1796300564549.jpg', displayName: 'Phòng Thu Âm Thanh.jpg', folder: 'Studio' },
    { srcName: 'minimal_tech_showcase_1796300564830.jpg', displayName: 'Nền Giới Thiệu Công Nghệ.jpg', folder: 'Studio' },
  ];

  const mediaStmt = db.prepare(`
    INSERT INTO media_items (id, project_id, folder, name, original_name, type, mime_type, file_path, url, thumbnail_url, duration, width, height, size_bytes, codec, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertedImageIds: Array<{ id: string; name: string; url: string }> = [];

  starterImages.forEach((img, idx) => {
    const srcPath = path.join(generatedSrcDir, img.srcName);
    if (fs.existsSync(srcPath)) {
      const destName = `starter_${idx + 1}_${img.srcName}`;
      const destPath = path.join(MEDIA_DIR, destName);
      if (!fs.existsSync(destPath)) {
        fs.copyFileSync(srcPath, destPath);
      }
      const stat = fs.statSync(destPath);
      const id = `media-starter-img-${idx + 1}`;
      const url = `/data/media/${destName}`;
      mediaStmt.run(
        id,
        projectId,
        img.folder,
        img.displayName,
        img.srcName,
        'image',
        'image/jpeg',
        destPath,
        url,
        url,
        5,
        1280,
        720,
        stat.size,
        'mjpeg',
        now
      );
      insertedImageIds.push({ id, name: img.displayName, url });
    }
  });

  // Create a real calm ambient chime WAV + short starter MP4 using FFmpeg so Video & Audio timelines work immediately
  const ambientWavName = 'starter_zen_ambient.wav';
  const ambientWavPath = path.join(MEDIA_DIR, ambientWavName);
  let hasAmbientWav = fs.existsSync(ambientWavPath);
  if (!hasAmbientWav) {
    try {
      execFileSync('/usr/bin/ffmpeg', [
        '-y',
        '-f', 'lavfi',
        '-i', 'sine=frequency=432:duration=10',
        '-f', 'lavfi',
        '-i', 'sine=frequency=528:duration=10',
        '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=longest,volume=0.18,afade=t=in:st=0:d=1.5,afade=t=out:st=8:d=2[a]',
        '-map', '[a]',
        '-ar', '44100',
        '-ac', '2',
        ambientWavPath,
      ], { stdio: 'ignore', timeout: 10000 });
      hasAmbientWav = fs.existsSync(ambientWavPath);
    } catch {
      hasAmbientWav = false;
    }
  }

  if (hasAmbientWav) {
    const stat = fs.statSync(ambientWavPath);
    mediaStmt.run(
      'media-starter-audio-1',
      projectId,
      'Âm Thanh',
      'Nhạc Thiền Tần Số 432Hz.wav',
      ambientWavName,
      'audio',
      'audio/wav',
      ambientWavPath,
      `/data/media/${ambientWavName}`,
      null,
      10,
      0,
      0,
      stat.size,
      'pcm_s16le',
      now
    );
  }

  // Also synthesize a real 5s sample MP4 clip from starter image 1 if FFmpeg works
  const firstImgPath = insertedImageIds[0]
    ? path.join(MEDIA_DIR, path.basename(insertedImageIds[0].url))
    : null;
  const sampleMp4Name = 'starter_lotus_motion.mp4';
  const sampleMp4Path = path.join(MEDIA_DIR, sampleMp4Name);
  const sampleThumbName = 'starter_lotus_motion_thumb.jpg';
  const sampleThumbPath = path.join(THUMBS_DIR, sampleThumbName);

  if (firstImgPath && fs.existsSync(firstImgPath) && !fs.existsSync(sampleMp4Path)) {
    try {
      execFileSync('/usr/bin/ffmpeg', [
        '-y',
        '-loop', '1',
        '-i', firstImgPath,
        '-vf', 'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,zoompan=z=\'min(zoom+0.0012,1.15)\':d=150:s=1280x720:fps=30,format=yuv420p',
        '-t', '5',
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        sampleMp4Path,
      ], { stdio: 'ignore', timeout: 15000 });
      fs.copyFileSync(firstImgPath, sampleThumbPath);
    } catch {
      // Ignore if environment lacks libx264
    }
  }

  if (fs.existsSync(sampleMp4Path)) {
    const stat = fs.statSync(sampleMp4Path);
    mediaStmt.run(
      'media-starter-video-1',
      projectId,
      'Phật Pháp',
      'Cảnh Chùa Sen Chuyển Động.mp4',
      sampleMp4Name,
      'video',
      'video/mp4',
      sampleMp4Path,
      `/data/media/${sampleMp4Name}`,
      `/data/thumbnails/${sampleThumbName}`,
      5,
      1280,
      720,
      stat.size,
      'h264',
      now
    );
  }

  const defaultAdjustments = {
    brightness: 0,
    contrast: 5,
    saturation: 5,
    exposure: 0,
    blur: 0,
    sharpen: 0,
    rotate: 0,
    opacity: 100,
    scale: 100,
    posX: 0,
    posY: 0,
    cropTop: 0,
    cropBottom: 0,
    cropLeft: 0,
    cropRight: 0,
    speed: 1,
    volume: 100,
    fadeIn: 0.5,
    fadeOut: 0.5,
    colorPreset: 'none',
    transitionIn: 'ken_burns',
  };

  const timeline = {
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
    clips: [
      ...(fs.existsSync(sampleMp4Path)
        ? [
            {
              id: 'clip-1',
              trackId: 'video1',
              mediaId: 'media-starter-video-1',
              name: 'Cảnh Chùa Sen Chuyển Động.mp4',
              type: 'video',
              startTime: 0,
              duration: 5,
              inPoint: 0,
              sourceDuration: 5,
              url: `/data/media/${sampleMp4Name}`,
              thumbnailUrl: `/data/thumbnails/${sampleThumbName}`,
              adjustments: { ...defaultAdjustments, transitionIn: 'fade' },
            },
          ]
        : []),
      ...(insertedImageIds[1]
        ? [
            {
              id: 'clip-2',
              trackId: 'video1',
              mediaId: insertedImageIds[1].id,
              name: insertedImageIds[1].name,
              type: 'image',
              startTime: fs.existsSync(sampleMp4Path) ? 5 : 0,
              duration: 5,
              inPoint: 0,
              sourceDuration: 5,
              url: insertedImageIds[1].url,
              thumbnailUrl: insertedImageIds[1].url,
              adjustments: { ...defaultAdjustments },
            },
          ]
        : []),
      {
        id: 'clip-text-1',
        trackId: 'text',
        mediaId: null,
        name: 'Tiêu đề mở đầu',
        type: 'text',
        startTime: 0.5,
        duration: 4,
        inPoint: 0,
        sourceDuration: 4,
        adjustments: { ...defaultAdjustments, transitionIn: 'fade' },
        textProps: {
          text: 'Lòng Biết Ơn Cha Mẹ',
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 48,
          color: '#FFFFFF',
          backgroundColor: 'rgba(13, 17, 27, 0.45)',
          outlineColor: '#000000',
          outlineWidth: 2,
          shadow: true,
          position: 'center',
          isWatermark: false,
        },
      },
      ...(hasAmbientWav
        ? [
            {
              id: 'clip-audio-1',
              trackId: 'audio1',
              mediaId: 'media-starter-audio-1',
              name: 'Nhạc Thiền Tần Số 432Hz.wav',
              type: 'audio',
              startTime: 0,
              duration: 10,
              inPoint: 0,
              sourceDuration: 10,
              url: `/data/media/${ambientWavName}`,
              thumbnailUrl: null,
              adjustments: { ...defaultAdjustments, volume: 75 },
            },
          ]
        : []),
    ],
    subtitles: [
      {
        id: 'sub-1',
        index: 1,
        startTime: 0.4,
        endTime: 4.8,
        text: 'Công cha như núi Thái Sơn, nghĩa mẹ như nước trong nguồn chảy ra.',
      },
      {
        id: 'sub-2',
        index: 2,
        startTime: 5.2,
        endTime: 9.6,
        text: 'Mỗi ngày giữ tâm hiếu hạnh là một ngày sống trọn vẹn bình an.',
      },
    ],
    subtitleStyle: {
      fontFamily: 'DejaVu Sans',
      fontSize: 28,
      color: '#FFFFFF',
      outlineColor: '#0D111B',
      outlineWidth: 2,
      shadow: true,
      position: 'bottom',
      backgroundOpacity: 0.55,
    },
  };

  db.prepare(`
    INSERT INTO projects (id, name, description, aspect_ratio, fps, width, height, thumbnail_url, timeline_json, subtitles_json, folder_path, size_bytes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    projectId,
    'Phật Pháp & Đời Sống - Lòng Biết Ơn',
    'Dự án mẫu chuẩn 16:9 với hình ảnh, âm thanh 432Hz và phụ đề tiếng Việt Unicode.',
    '16:9',
    30,
    1920,
    1080,
    insertedImageIds[0]?.url || null,
    JSON.stringify(timeline),
    JSON.stringify(timeline.subtitles),
    projFolder,
    2450000,
    now,
    now
  );
}
