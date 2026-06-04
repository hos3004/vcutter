import { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";
import type { ReactNode } from "react";
import type { Clip, VideoInfo, OverlaySettings, ProjectData, SourceVideo, ExportStatus, BatchState } from "../types";
import { getHwAccel } from "../commands/video";
import { saveProject as saveProjectCmd } from "../commands/project";
import { apiJson, isTauriRuntime } from "../runtime";

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function defaultClip(overrides?: Partial<Clip>): Clip {
  return {
    id: generateId(),
    name: "Clip 1",
    inPoint: 0,
    outPoint: 30,
    publishEnabled: false,
    caption: "",
    scheduledAt: "",
    exportStatus: "none",
    exportedFilePath: "",
    telegramQueueItemId: "",
    ...overrides,
  };
}

function defaultOverlay(): OverlaySettings {
  return {
    logoEnabled: false,
    logoPath: "",
    logoPreset: "",
    logoX: 10,
    logoY: 10,
    textEnabled: false,
    text: "",
    fontSize: 24,
    fontColor: "white",
  };
}

function defaultBatchState(): BatchState {
  return {
    isRunning: false,
    currentSourceIndex: 0,
    currentClipIndex: 0,
    totalClips: 0,
    completedClips: 0,
    statuses: {},
    interrupted: false,
  };
}

interface ProjectContextValue {
  sourceVideos: SourceVideo[];
  currentSourceIndex: number;
  sourceVideo: VideoInfo | null;
  clips: Clip[];
  overlay: OverlaySettings;
  introPath: string;
  outroPath: string;
  outputPath: string;
  hwAccel: string;
  selectedClipId: string | null;
  exportStatuses: Record<string, ExportStatus>;
  batchState: BatchState;
  setSourceVideo: (video: VideoInfo) => void;
  addSourceVideo: (video: VideoInfo) => void;
  removeSourceVideo: (index: number) => void;
  switchSource: (index: number) => void;
  addClip: () => void;
  updateClip: (id: string, updates: Partial<Clip>) => void;
  removeClip: (id: string) => void;
  selectClip: (id: string | null) => void;
  setOverlay: (overlay: OverlaySettings) => void;
  setIntroPath: (path: string) => void;
  setOutroPath: (path: string) => void;
  setOutputPath: (path: string) => void;
  updateExportStatus: (status: ExportStatus) => void;
  loadFromProject: (data: ProjectData) => void;
  toProjectData: () => ProjectData;
  saveProject: () => Promise<void>;
  projectPath: string;
  setProjectPath: (path: string) => void;
  setBatchState: (state: BatchState | ((prev: BatchState) => BatchState)) => void;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [sourceVideos, setSourceVideos] = useState<SourceVideo[]>([]);
  const [currentSourceIndex, setCurrentSourceIndex] = useState(0);
  const [overlay, setOverlay] = useState<OverlaySettings>(defaultOverlay);
  const [introPath, setIntroPath] = useState("");
  const [outroPath, setOutroPath] = useState("");
  const [outputPath, setOutputPath] = useState("");
  const [hwAccel, setHwAccel] = useState("none");
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [exportStatuses, setExportStatuses] = useState<Record<string, ExportStatus>>({});
  const [batchState, setBatchState] = useState<BatchState>(defaultBatchState);
  const [projectPath, setProjectPath] = useState("");

  const hwAccelInit = useRef(false);
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const currentSource = sourceVideos[currentSourceIndex] || null;
  const sourceVideo = currentSource?.video || null;
  const clips = currentSource?.clips || [];

  useEffect(() => {
    if (!hwAccelInit.current) {
      hwAccelInit.current = true;
      getHwAccel().then(setHwAccel).catch(() => setHwAccel("none"));
    }
  }, []);

  useEffect(() => {
    if (isTauriRuntime() || outputPath) return;
    apiJson<{ outputPath: string }>("/api/runtime")
      .then((runtime) => setOutputPath(runtime.outputPath))
      .catch(() => {});
  }, [outputPath]);

  // Auto-save debounced
  useEffect(() => {
    if (!projectPath || sourceVideos.length === 0) return;
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      const data: ProjectData = toProjectData();
      saveProjectCmd(projectPath, data).catch(() => {});
    }, 2000);
    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
  }, [projectPath, sourceVideos, currentSourceIndex, overlay, introPath, outroPath, outputPath]);

  const setSourceVideo = useCallback((video: VideoInfo) => {
    setSourceVideos((prev) => {
      if (prev.length === 0) {
        return [{ video, clips: [] }];
      }
      const updated = [...prev];
      updated[currentSourceIndex] = { ...updated[currentSourceIndex], video };
      return updated;
    });
  }, [currentSourceIndex]);

  const addSourceVideo = useCallback((video: VideoInfo) => {
    setSourceVideos((prev) => [...prev, { video, clips: [] }]);
    setCurrentSourceIndex(sourceVideos.length);
    setSelectedClipId(null);
    setExportStatuses({});
  }, [sourceVideos.length]);

  const removeSourceVideo = useCallback((index: number) => {
    setSourceVideos((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((_, i) => i !== index);
    });
    setCurrentSourceIndex((prev) => {
      if (prev >= index && prev > 0) return prev - 1;
      return prev;
    });
    setSelectedClipId(null);
    setExportStatuses({});
  }, []);

  const switchSource = useCallback((index: number) => {
    setCurrentSourceIndex(index);
    setSelectedClipId(null);
    setExportStatuses({});
  }, []);

  const addClip = useCallback(() => {
    setSourceVideos((prev) => {
      const updated = [...prev];
      const video = updated[currentSourceIndex];
      if (!video) return prev;
      const newClip = defaultClip({
        name: `Clip ${video.clips.length + 1}`,
        inPoint: 0,
        outPoint: Math.min(30, video.video.duration),
      });
      updated[currentSourceIndex] = {
        ...video,
        clips: [...video.clips, newClip],
      };
      setSelectedClipId(newClip.id);
      return updated;
    });
  }, [currentSourceIndex]);

  const updateClip = useCallback((id: string, updates: Partial<Clip>) => {
    setSourceVideos((prev) => {
      const updated = [...prev];
      const video = updated[currentSourceIndex];
      if (!video) return prev;
      updated[currentSourceIndex] = {
        ...video,
        clips: video.clips.map((c) => (c.id === id ? { ...c, ...updates } : c)),
      };
      return updated;
    });
  }, [currentSourceIndex]);

  const removeClip = useCallback((id: string) => {
    setSourceVideos((prev) => {
      const updated = [...prev];
      const video = updated[currentSourceIndex];
      if (!video) return prev;
      updated[currentSourceIndex] = {
        ...video,
        clips: video.clips.filter((c) => c.id !== id),
      };
      return updated;
    });
    setSelectedClipId((prev) => (prev === id ? null : prev));
  }, [currentSourceIndex]);

  const selectClip = useCallback((id: string | null) => {
    setSelectedClipId(id);
  }, []);

  const updateExportStatus = useCallback((status: ExportStatus) => {
    setExportStatuses((prev) => ({ ...prev, [status.clipId]: status }));
  }, []);

  const loadFromProject = useCallback((data: ProjectData) => {
    if (data.sourceVideos && data.sourceVideos.length > 0) {
      setSourceVideos(data.sourceVideos);
      setCurrentSourceIndex(0);
    } else if (data.sourceVideo) {
      // Backward compat: old single-video format
      setSourceVideos([{ video: data.sourceVideo, clips: data.clips || [] }]);
      setCurrentSourceIndex(0);
    } else {
      setSourceVideos([]);
      setCurrentSourceIndex(0);
    }
    setOverlay({ ...defaultOverlay(), ...data.overlay });
    setIntroPath(data.introPath);
    setOutroPath(data.outroPath);
    setOutputPath(data.outputPath);
    setSelectedClipId(null);
    setExportStatuses({});
    setBatchState(defaultBatchState());
  }, []);

  const toProjectData = useCallback((): ProjectData => {
    return {
      sourceVideos,
      overlay,
      introPath,
      outroPath,
      outputPath,
    };
  }, [sourceVideos, overlay, introPath, outroPath, outputPath]);

  const saveProject = useCallback(async () => {
    if (!projectPath) return;
    await saveProjectCmd(projectPath, toProjectData());
  }, [projectPath, toProjectData]);

  return (
    <ProjectContext.Provider
      value={{
        sourceVideos,
        currentSourceIndex,
        sourceVideo,
        clips,
        overlay,
        introPath,
        outroPath,
        outputPath,
        hwAccel,
        selectedClipId,
        exportStatuses,
        batchState,
        setSourceVideo,
        addSourceVideo,
        removeSourceVideo,
        switchSource,
        addClip,
        updateClip,
        removeClip,
        selectClip,
        setOverlay,
        setIntroPath,
        setOutroPath,
        setOutputPath,
        updateExportStatus,
        loadFromProject,
        toProjectData,
        saveProject,
        projectPath,
        setProjectPath,
        setBatchState,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useProject must be used within ProjectProvider");
  return ctx;
}
