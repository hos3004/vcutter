import { useState } from "react";
import type { View } from "./types";
import { ProjectProvider, useProject } from "./store/projectStore";
import WelcomeView from "./views/WelcomeView";
import ClipEditorView from "./views/ClipEditorView";
import ExportView from "./views/ExportView";

function AppContent() {
  const [currentView, setCurrentView] = useState<View>("welcome");
  const { sourceVideo } = useProject();

  const hasVideo = sourceVideo !== null;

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
          <span className="app-title">VCutter</span>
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
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ProjectProvider>
      <AppContent />
    </ProjectProvider>
  );
}
