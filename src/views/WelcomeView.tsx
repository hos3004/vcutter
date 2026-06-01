interface WelcomeViewProps {
  onVideoImported: () => void;
}

export default function WelcomeView({ onVideoImported }: WelcomeViewProps) {
  return (
    <div className="view-container">
      <div className="empty-state">
        <div className="empty-state-icon">&#127916;</div>
        <div className="empty-state-text">Import a source video</div>
        <div className="empty-state-sub">
          Select a video file to start creating clips
        </div>
        <button className="btn btn-primary" onClick={onVideoImported}>
          Import Video
        </button>
      </div>
    </div>
  );
}
