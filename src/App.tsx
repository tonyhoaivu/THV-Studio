import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SplashScreen } from './components/SplashScreen';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './modules/DashboardView';
import { MediaLibraryPanel } from './modules/MediaLibraryPanel';
import { DEFAULT_ADJUSTMENTS, VideoEditorView } from './modules/VideoEditorView';
import { AudioStudioView } from './modules/AudioStudioView';
import { AIVoiceStudioView } from './modules/AIVoiceStudioView';
import { AIImageStudioView } from './modules/AIImageStudioView';
import { AIVideoStudioView } from './modules/AIVideoStudioView';
import { SubtitleStudioView } from './modules/SubtitleStudioView';
import { AutoVideoCreatorView } from './modules/AutoVideoCreatorView';
import { ExportEngineView } from './modules/ExportEngineView';
import { AIModelManagerView } from './modules/AIModelManagerView';
import { SettingsView } from './modules/SettingsView';
import { QADiagnosticsView } from './modules/QADiagnosticsView';
import { api } from './api/client';
import type {
  AIModelRecord,
  AspectRatio,
  MediaItem,
  ProjectRecord,
  StudioLanguage,
  StudioModuleId,
  StudioSettings,
  SystemDiagnostics,
  TimelineClip,
  TimelineData,
  TrackType,
} from './types/studio';

const EMPTY_TIMELINE: TimelineData = {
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
  clips: [],
  subtitles: [],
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

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [lang, setLang] = useState<StudioLanguage>('vi');
  const [activeModule, setActiveModule] = useState<StudioModuleId>('dashboard');

  const [diagnostics, setDiagnostics] = useState<SystemDiagnostics | null>(null);
  const [settings, setSettings] = useState<StudioSettings | null>(null);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [models, setModels] = useState<AIModelRecord[]>([]);

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<TimelineData>(EMPTY_TIMELINE);
  const [history, setHistory] = useState<TimelineData[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  const loadInitialData = useCallback(async () => {
    const [diag, cfg, projs, meds, mods] = await Promise.all([
      api.getDiagnostics(),
      api.getSettings(),
      api.getProjects(),
      api.getMedia(),
      api.getModels(),
    ]);
    setDiagnostics(diag);
    setSettings(cfg);
    setLang(cfg.language === 'en' ? 'en' : 'vi');
    setProjects(projs);
    setMediaItems(meds);
    setModels(mods);

    if (projs[0]) {
      setActiveProjectId(projs[0].id);
      const parsed = JSON.parse(projs[0].timeline_json || '{}') as TimelineData;
      const validTl = parsed.tracks?.length ? parsed : EMPTY_TIMELINE;
      setTimeline(validTl);
      setHistory([validTl]);
      setHistoryIdx(0);
    }
  }, []);

  useEffect(() => {
    loadInitialData().catch((err) => {
      notify(err instanceof Error ? err.message : 'Initialization error');
    });
  }, [loadInitialData, notify]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  const persistTimeline = useCallback(
    async (projId: string, tl: TimelineData) => {
      setSaveStatus('saving');
      try {
        const updated = await api.updateProject(projId, {
          timeline_json: JSON.stringify(tl),
        });
        setProjects((prev) => prev.map((p) => (p.id === projId ? updated : p)));
        setSaveStatus('saved');
        window.setTimeout(() => setSaveStatus('idle'), 1800);
      } catch {
        setSaveStatus('idle');
      }
    },
    []
  );

  const handleChangeTimeline = useCallback(
    (next: TimelineData, recordHistory = false) => {
      setTimeline(next);
      if (recordHistory) {
        setHistory((prev) => {
          const sliced = prev.slice(0, historyIdx + 1);
          return [...sliced, JSON.parse(JSON.stringify(next))].slice(-40);
        });
        setHistoryIdx((idx) => Math.min(39, idx + 1));
      }
      if (activeProjectId) {
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => {
          persistTimeline(activeProjectId, next);
        }, 700);
      }
    },
    [activeProjectId, historyIdx, persistTimeline]
  );

  const handleUndo = useCallback(() => {
    if (historyIdx <= 0) return;
    const prevIdx = historyIdx - 1;
    const prevState = history[prevIdx];
    if (prevState) {
      setHistoryIdx(prevIdx);
      setTimeline(prevState);
      if (activeProjectId) persistTimeline(activeProjectId, prevState);
    }
  }, [history, historyIdx, activeProjectId, persistTimeline]);

  const handleRedo = useCallback(() => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    const nextState = history[nextIdx];
    if (nextState) {
      setHistoryIdx(nextIdx);
      setTimeline(nextState);
      if (activeProjectId) persistTimeline(activeProjectId, nextState);
    }
  }, [history, historyIdx, activeProjectId, persistTimeline]);

  const handleOpenProject = (proj: ProjectRecord) => {
    setActiveProjectId(proj.id);
    const parsed = JSON.parse(proj.timeline_json || '{}') as TimelineData;
    const validTl = parsed.tracks?.length ? parsed : EMPTY_TIMELINE;
    setTimeline(validTl);
    setHistory([validTl]);
    setHistoryIdx(0);
    setActiveModule('editor');
  };

  const handleCreateProject = async (payload: {
    name: string;
    description: string;
    aspect_ratio: AspectRatio;
    fps: number;
  }) => {
    const created = await api.createProject(payload);
    setProjects((prev) => [created, ...prev]);
    handleOpenProject(created);
    notify(lang === 'vi' ? `Đã tạo dự án "${created.name}"` : `Created "${created.name}"`);
  };

  const handleDeleteProject = async (id: string) => {
    await api.deleteProject(id);
    setProjects((prev) => {
      const rem = prev.filter((p) => p.id !== id);
      if (activeProjectId === id) {
        setActiveProjectId(rem[0]?.id || null);
      }
      return rem;
    });
    notify(lang === 'vi' ? 'Đã xóa dự án' : 'Project deleted');
  };

  const handleRenameProject = async (id: string, name: string) => {
    const updated = await api.updateProject(id, { name });
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
  };

  const handleRestoreProject = async (jsonObj: Record<string, unknown>) => {
    const restored = await api.restoreProject(jsonObj);
    setProjects((prev) => [restored, ...prev]);
    handleOpenProject(restored);
    notify(lang === 'vi' ? 'Đã khôi phục dự án thành công' : 'Project restored');
  };

  const handleChangeAspectRatio = async (ar: AspectRatio) => {
    if (!activeProjectId) return;
    const updated = await api.updateProject(activeProjectId, { aspect_ratio: ar });
    setProjects((prev) => prev.map((p) => (p.id === activeProjectId ? updated : p)));
  };

  const handleAddMediaToActiveTimeline = useCallback(
    (item: MediaItem, preferredTrack?: TrackType) => {
      const trackId: TrackType =
        preferredTrack || (item.type === 'audio' ? 'audio1' : item.type === 'image' ? 'video1' : 'video1');
      const endOfTrack = timeline.clips
        .filter((c) => c.trackId === trackId)
        .reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);

      const newClip: TimelineClip = {
        id: `clip-${crypto.randomUUID().slice(0, 8)}`,
        trackId,
        mediaId: item.id,
        name: item.name,
        type: item.type,
        startTime: Number(endOfTrack.toFixed(2)),
        duration: item.duration || 5,
        inPoint: 0,
        sourceDuration: item.duration || 10,
        url: item.url,
        thumbnailUrl: item.thumbnail_url,
        adjustments: { ...DEFAULT_ADJUSTMENTS },
      };

      const next = { ...timeline, clips: [...timeline.clips, newClip] };
      handleChangeTimeline(next, true);
      notify(lang === 'vi' ? `Đã đưa "${item.name}" vào ${trackId}` : `Added "${item.name}" to ${trackId}`);
    },
    [timeline, handleChangeTimeline, lang, notify]
  );

  const handleApplyOneClickProject = async (name: string, ar: AspectRatio, tl: TimelineData) => {
    const created = await api.createProject({
      name,
      description: 'Generated by TONYHOAIVU ONE CLICK VIDEO',
      aspect_ratio: ar,
      fps: 30,
    });
    const firstVisual = tl.clips.find((c) => c.thumbnailUrl || (c.type === 'image' && c.url));
    const updated = await api.updateProject(created.id, {
      timeline_json: JSON.stringify(tl),
      thumbnail_url: firstVisual?.thumbnailUrl || firstVisual?.url || null,
    });
    setProjects((prev) => [updated, ...prev]);
    setActiveProjectId(updated.id);
    setTimeline(tl);
    setHistory([tl]);
    setHistoryIdx(0);
    return updated;
  };

  const refreshMedia = useCallback(async () => {
    const meds = await api.getMedia();
    setMediaItems(meds);
  }, []);

  const refreshModels = useCallback(async () => {
    const [diag, mods] = await Promise.all([api.getDiagnostics(), api.getModels()]);
    setDiagnostics(diag);
    setModels(mods);
  }, []);

  const handleToggleLang = async () => {
    const nextLang: StudioLanguage = lang === 'vi' ? 'en' : 'vi';
    setLang(nextLang);
    if (settings) {
      const updated = await api.updateSettings({ language: nextLang });
      setSettings(updated);
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0D111B] text-white">
      {showSplash && (
        <SplashScreen
          lang={lang}
          diagnostics={diagnostics}
          onComplete={() => setShowSplash(false)}
        />
      )}

      <TopBar
        lang={lang}
        onToggleLang={handleToggleLang}
        activeModule={activeModule}
        activeProject={activeProject}
        saveStatus={saveStatus}
        statusMessage={statusMessage}
        onSaveProject={() => activeProjectId && persistTimeline(activeProjectId, timeline)}
        onOpenExport={() => setActiveModule('export')}
        onNavigateDashboard={() => setActiveModule('dashboard')}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar
          activeModule={activeModule}
          onSelectModule={setActiveModule}
          lang={lang}
        />

        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {activeModule === 'dashboard' && (
            <DashboardView
              lang={lang}
              projects={projects}
              activeProjectId={activeProjectId}
              onOpenProject={handleOpenProject}
              onCreateProject={handleCreateProject}
              onDeleteProject={handleDeleteProject}
              onRenameProject={handleRenameProject}
              onRestoreProject={handleRestoreProject}
              onNavigateModule={setActiveModule}
              onNotify={notify}
            />
          )}

          {activeModule === 'editor' && activeProject && (
            <VideoEditorView
              lang={lang}
              project={activeProject}
              timeline={timeline}
              mediaItems={mediaItems}
              onChangeTimeline={handleChangeTimeline}
              onChangeAspectRatio={handleChangeAspectRatio}
              onUndo={handleUndo}
              onRedo={handleRedo}
              canUndo={historyIdx > 0}
              canRedo={historyIdx < history.length - 1}
              onSave={() => persistTimeline(activeProject.id, timeline)}
              onRefreshMedia={refreshMedia}
              onNotify={notify}
            />
          )}

          {activeModule === 'editor' && !activeProject && (
            <div className="flex-1 flex items-center justify-center p-6 text-sm text-[#A4B1C4]">
              <button
                onClick={() => setActiveModule('dashboard')}
                className="px-4 py-2 bg-[#168BFF] text-white rounded-lg"
              >
                {lang === 'vi' ? 'Chọn hoặc tạo dự án trên Trang chủ' : 'Select or Create Project'}
              </button>
            </div>
          )}

          {activeModule === 'media' && (
            <MediaLibraryPanel
              lang={lang}
              mediaItems={mediaItems}
              onRefreshMedia={refreshMedia}
              onAddToTimeline={(item) => handleAddMediaToActiveTimeline(item)}
              onNotify={notify}
            />
          )}

          {activeModule === 'audio' && (
            <AudioStudioView
              lang={lang}
              mediaItems={mediaItems}
              onRefreshMedia={refreshMedia}
              onAddToTimeline={(item, tr) => handleAddMediaToActiveTimeline(item, tr)}
              onNotify={notify}
            />
          )}

          {activeModule === 'ai-voice' && (
            <AIVoiceStudioView
              lang={lang}
              diagnostics={diagnostics}
              models={models}
              onRefreshMedia={refreshMedia}
              onAddToTimeline={(item, tr) => handleAddMediaToActiveTimeline(item, tr)}
              onNavigateModels={() => setActiveModule('models')}
              onNotify={notify}
            />
          )}

          {activeModule === 'ai-image' && (
            <AIImageStudioView
              lang={lang}
              diagnostics={diagnostics}
              models={models}
              onRefreshMedia={refreshMedia}
              onAddToTimeline={(item) => handleAddMediaToActiveTimeline(item)}
              onNotify={notify}
            />
          )}

          {activeModule === 'ai-video' && (
            <AIVideoStudioView
              lang={lang}
              diagnostics={diagnostics}
              mediaItems={mediaItems}
              onRefreshMedia={refreshMedia}
              onAddToTimeline={(item) => handleAddMediaToActiveTimeline(item)}
              onNotify={notify}
            />
          )}

          {activeModule === 'subtitle' && (
            <SubtitleStudioView
              lang={lang}
              diagnostics={diagnostics}
              timeline={timeline}
              onChangeTimeline={handleChangeTimeline}
              onNotify={notify}
            />
          )}

          {activeModule === 'auto-video' && (
            <AutoVideoCreatorView
              lang={lang}
              diagnostics={diagnostics}
              mediaItems={mediaItems}
              onApplyGeneratedProject={handleApplyOneClickProject}
              onOpenEditor={() => setActiveModule('editor')}
              onOpenExport={() => setActiveModule('export')}
              onRefreshMedia={refreshMedia}
              onNotify={notify}
            />
          )}

          {activeModule === 'export' && (
            <ExportEngineView
              lang={lang}
              project={activeProject}
              onNotify={notify}
            />
          )}

          {activeModule === 'models' && (
            <AIModelManagerView
              lang={lang}
              models={models}
              diagnostics={diagnostics}
              onRefreshModels={refreshModels}
              onNotify={notify}
            />
          )}

          {activeModule === 'settings' && settings && (
            <SettingsView
              lang={lang}
              settings={settings}
              onUpdateSettings={(next) => {
                setSettings(next);
                setLang(next.language);
              }}
              onNotify={notify}
            />
          )}

          {activeModule === 'qa' && (
            <QADiagnosticsView
              lang={lang}
              diagnostics={diagnostics}
              onNotify={notify}
            />
          )}
        </main>
      </div>
    </div>
  );
}
