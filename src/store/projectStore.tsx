import { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";
import type { ReactNode } from "react";
import type { Clip, VideoInfo, OverlaySettings, ProjectData, ExportStatus } from "../types";
import { getHwAccel } from "../commands/video";
import { saveProject as saveProjectCmd } from "../commands/project";

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function defaultOverlay(): OverlaySettings {
  return {
    logoEnabled: false,
    logoPath: "",
    logoX: 10,
    logoY: 10,
    textEnabled: false,
    text: "",
    fontSize: 24,
    fontColor: "white",
  };
}

interface ProjectContextValue {
  sourceVideo: VideoInfo | null;
  clips: Clip[];
  overlay: OverlaySettings;
  introPath: string;
  outroPath: string;
  outputPath: string;
  hwAccel: string;
  selectedClipId: string | null;
  exportStatuses: Record<string, ExportStatus>;
  setSourceVideo: (video: VideoInfo) => void;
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
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [sourceVideo, setSourceVideo] = useState<VideoInfo | null>(null);
  const [clips, setClips] = useState<Clip[]>([]);
  const [overlay, setOverlay] = useState<OverlaySettings>(defaultOverlay);
  const [introPath, setIntroPath] = useState("");
  const [outroPath, setOutroPath] = useState("");
  const [outputPath, setOutputPath] = useState("");
  const [hwAccel, setHwAccel] = useState("none");
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [exportStatuses, setExportStatuses] = useState<Record<string, ExportStatus>>({});
  const [projectPath, setProjectPath] = useState("");

  const hwAccelInit = useRef(false);
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!hwAccelInit.current) {
      hwAccelInit.current = true;
      getHwAccel().then(setHwAccel).catch(() => setHwAccel("none"));
    }
  }, []);

  // Auto-save debounced
  useEffect(() => {
    if (!projectPath || !sourceVideo) return;
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      const data: ProjectData = {
        sourceVideo,
        clips,
        overlay,
        introPath,
        outroPath,
        outputPath,
      };
      saveProjectCmd(projectPath, data).catch(() => {});
    }, 2000);
    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
  }, [projectPath, sourceVideo, clips, overlay, introPath, outroPath, outputPath]);

  const addClip = useCallback(() => {
    const newClip: Clip = {
      id: generateId(),
      name: `Clip ${clips.length + 1}`,
      inPoint: 0,
      outPoint: sourceVideo ? Math.min(30, sourceVideo.duration) : 30,
    };
    setClips((prev) => [...prev, newClip]);
    setSelectedClipId(newClip.id);
  }, [clips.length, sourceVideo]);

  const updateClip = useCallback((id: string, updates: Partial<Clip>) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
  }, []);

  const removeClip = useCallback((id: string) => {
    setClips((prev) => prev.filter((c) => c.id !== id));
    setSelectedClipId((prev) => (prev === id ? null : prev));
  }, []);

  const selectClip = useCallback((id: string | null) => {
    setSelectedClipId(id);
  }, []);

  const updateExportStatus = useCallback((status: ExportStatus) => {
    setExportStatuses((prev) => ({ ...prev, [status.clipId]: status }));
  }, []);

  const loadFromProject = useCallback((data: ProjectData) => {
    setSourceVideo(data.sourceVideo);
    setClips(data.clips);
    setOverlay(data.overlay);
    setIntroPath(data.introPath);
    setOutroPath(data.outroPath);
    setOutputPath(data.outputPath);
    setSelectedClipId(null);
    setExportStatuses({});
  }, []);

  const toProjectData = useCallback((): ProjectData => {
    return { sourceVideo, clips, overlay, introPath, outroPath, outputPath };
  }, [sourceVideo, clips, overlay, introPath, outroPath, outputPath]);

  const saveProject = useCallback(async () => {
    if (!projectPath) return;
    await saveProjectCmd(projectPath, toProjectData());
  }, [projectPath, toProjectData]);

  return (
    <ProjectContext.Provider
      value={{
        sourceVideo,
        clips,
        overlay,
        introPath,
        outroPath,
        outputPath,
        hwAccel,
        selectedClipId,
        exportStatuses,
        setSourceVideo,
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
