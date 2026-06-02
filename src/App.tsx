import { useState } from "react";
import type { View } from "./types";
import { ProjectProvider, useProject } from "./store/projectStore";
import { TelegramProvider, useTelegram } from "./store/telegramStore";
import WelcomeView from "./views/WelcomeView";
import ClipEditorView from "./views/ClipEditorView";
import ExportView from "./views/ExportView";
import TelegramView from "./views/TelegramView";
import AILabView from "./views/AILabView";
import AppErrorBoundary from "./components/AppErrorBoundary";

function AppContent() {
  const [currentView, setCurrentView] = useState<View>("welcome");
  const { sourceVideos, batchState } = useProject();
  const { missedItems } = useTelegram();

  const hasVideo = sourceVideos.length > 0;

  const handleVideoImported = () => {
    setCurrentView("editor");
  };

  const handleExportComplete = () => {
    setCurrentView("editor");
  };

  return (
    <div className="app-layout">
      <header className="app-header">
        <div className="app-header-content">
          <span className="app-title">VCutter AI Lab</span>
          {batchState.isRunning && (
            <span className="batch-indicator">Batch: {batchState.completedClips}/{batchState.totalClips}</span>
          )}
        </div>
        <nav className="app-nav">
          <button
            className={currentView === "welcome" ? "active" : ""}
            onClick={() => setCurrentView("welcome")}
          >
            Import
          </button>
          <button
            className={currentView === "editor" ? "active" : ""}
            onClick={() => setCurrentView("editor")}
            disabled={!hasVideo}
          >
            Editor
          </button>
          <button
            className={currentView === "export" ? "active" : ""}
            onClick={() => setCurrentView("export")}
            disabled={!hasVideo}
          >
            Export
          </button>
          <button
            className={`${currentView === "telegram" ? "active" : ""}${missedItems.length > 0 ? " has-missed" : ""}`}
            onClick={() => setCurrentView("telegram")}
          >
            Telegram{missedItems.length > 0 ? ` (${missedItems.length})` : ""}
          </button>
          <button
            className={currentView === "aiLab" ? "active" : ""}
            onClick={() => setCurrentView("aiLab")}
          >
            AI Lab
          </button>
        </nav>
      </header>
      <main className="app-main">
        {currentView === "welcome" && (
          <WelcomeView onVideoImported={handleVideoImported} />
        )}
        {currentView === "editor" && <ClipEditorView />}
        {currentView === "export" && (
          <ExportView onExportComplete={handleExportComplete} />
        )}
        {currentView === "telegram" && <TelegramView />}
        {currentView === "aiLab" && <AILabView />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <ProjectProvider>
        <TelegramProvider>
          <AppContent />
        </TelegramProvider>
      </ProjectProvider>
    </AppErrorBoundary>
  );
}
