import type {
  AIModelRecord,
  ExportJob,
  MediaItem,
  ProjectRecord,
  QAReport,
  StudioSettings,
  SystemDiagnostics,
} from '../types/studio';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getDiagnostics: () => request<SystemDiagnostics>('/api/system/diagnostics'),
  getSettings: () => request<StudioSettings>('/api/settings'),
  updateSettings: (patch: Partial<StudioSettings>) =>
    request<StudioSettings>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),
  resetSettings: () => request<StudioSettings>('/api/settings/reset', { method: 'POST' }),

  getProjects: () => request<ProjectRecord[]>('/api/projects'),
  createProject: (payload: { name: string; description: string; aspect_ratio: string; fps: number }) =>
    request<ProjectRecord>('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateProject: (
    id: string,
    payload: Partial<Pick<ProjectRecord, 'name' | 'description' | 'aspect_ratio' | 'fps' | 'timeline_json' | 'thumbnail_url'>>
  ) =>
    request<ProjectRecord>(`/api/projects/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteProject: (id: string) => request<{ ok: boolean }>(`/api/projects/${id}`, { method: 'DELETE' }),
  restoreProject: (payload: Record<string, unknown>) =>
    request<ProjectRecord>('/api/projects/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  checkMissingMedia: (id: string) =>
    request<{ missingCount: number; missing: Array<{ clipId: string; mediaId: string | null; name: string }> }>(
      `/api/projects/${id}/check-missing`
    ),

  getMedia: () => request<MediaItem[]>('/api/media'),
  uploadMedia: async (files: FileList | File[], folder = 'General', projectId?: string) => {
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append('files', f));
    fd.append('folder', folder);
    if (projectId) fd.append('projectId', projectId);
    return request<MediaItem[]>('/api/media/upload', { method: 'POST', body: fd });
  },
  saveCanvasMedia: (payload: { dataUrl: string; name: string; folder?: string }) =>
    request<MediaItem>('/api/media/save-canvas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteMedia: (id: string) => request<{ ok: boolean }>(`/api/media/${id}`, { method: 'DELETE' }),

  processAudio: (payload: Record<string, unknown>) =>
    request<{ mediaItem: MediaItem; url: string; duration: number }>('/api/audio/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  generateVoice: (payload: Record<string, unknown>) =>
    request<{ mediaItem: MediaItem }>('/api/ai/voice/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  generateAIImage: (payload: Record<string, unknown>) =>
    request<{ queued: boolean; promptId: string; comfyUrl: string }>('/api/ai/image/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  photoToVideo: (payload: Record<string, unknown>) =>
    request<{ mediaItem: MediaItem; url: string; duration: number; sizeBytes: number }>('/api/ai/video/photo-to-video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  checkLocalAIVideo: (mode: 'text_to_video' | 'image_to_video') =>
    request<{ ok: boolean; message: string }>('/api/ai/video/local-ai-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    }),

  getModels: () => request<AIModelRecord[]>('/api/models'),
  setDefaultModel: (id: string) => request<{ ok: boolean }>(`/api/models/${id}/set-default`, { method: 'POST' }),
  uninstallModel: (id: string) => request<{ ok: boolean }>(`/api/models/${id}/uninstall`, { method: 'DELETE' }),

  getExports: () => request<ExportJob[]>('/api/exports'),
  getExportJob: (id: string) => request<ExportJob>(`/api/exports/${id}`),
  startExport: (payload: {
    projectId: string;
    format: 'mp4_h264' | 'mp4_h265' | 'mov';
    resolution: '480p' | '720p' | '1080p' | '2k' | '4k';
    fps: number;
    bitrate: string;
    outputName: string;
  }) =>
    request<ExportJob>('/api/exports/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  cancelExport: (id: string) => request<{ ok: boolean }>(`/api/exports/${id}/cancel`, { method: 'POST' }),

  getQAReports: () => request<QAReport[]>('/api/qa/reports'),
  runQASuite: () => request<QAReport>('/api/qa/run', { method: 'POST' }),
};
