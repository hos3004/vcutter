import { useMemo, useState } from "react";
import FilePicker from "../components/FilePicker";
import { transcribeWithOpenAI, type OpenAITranscriptionResult } from "../commands/aiLab";

const SUPPORTED_EXTENSIONS = ["mp3", "mp4", "mpeg", "mpga", "m4a", "wav", "webm"];

export default function AILabView() {
  const [apiKey, setApiKey] = useState("");
  const [filePath, setFilePath] = useState("");
  const [model, setModel] = useState("gpt-4o-mini-transcribe");
  const [language, setLanguage] = useState("ar");
  const [prompt, setPrompt] = useState("Egyptian Arabic speech. Preserve names and specialized terms when possible.");
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<OpenAITranscriptionResult | null>(null);

  const canRun = useMemo(() => apiKey.trim().length > 0 && filePath.trim().length > 0 && !isRunning, [
    apiKey,
    filePath,
    isRunning,
  ]);

  const handleRun = async () => {
    if (!canRun) {
      return;
    }

    setIsRunning(true);
    setError("");
    setResult(null);

    try {
      const nextResult = await transcribeWithOpenAI({
        apiKey: apiKey.trim(),
        filePath,
        model,
        language: language.trim(),
        prompt: prompt.trim(),
      });
      setResult(nextResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="view-container ai-lab-view">
      <section className="ai-lab-header">
        <div>
          <h1>AI Lab</h1>
          <p>Test OpenAI speech-to-text on a local Arabic/Egyptian media file.</p>
        </div>
        <span className="ai-lab-badge">Separate test build</span>
      </section>

      <section className="ai-lab-grid">
        <div className="card ai-lab-config">
          <h2 className="card-title">Provider</h2>
          <div className="ai-lab-stack">
            <div className="field-group">
              <label className="field-label" htmlFor="ai-api-key">OpenAI API key</label>
              <input
                id="ai-api-key"
                type="password"
                className="text-input"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="Paste key for this test run"
                spellCheck={false}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="ai-model">Model</label>
              <select
                id="ai-model"
                className="text-input"
                value={model}
                onChange={(event) => setModel(event.target.value)}
              >
                <option value="gpt-4o-mini-transcribe">gpt-4o-mini-transcribe</option>
                <option value="gpt-4o-transcribe">gpt-4o-transcribe</option>
                <option value="whisper-1">whisper-1</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="ai-language">Language</label>
              <input
                id="ai-language"
                type="text"
                className="text-input"
                value={language}
                onChange={(event) => setLanguage(event.target.value)}
                placeholder="ar"
                spellCheck={false}
              />
            </div>

            <FilePicker
              label="Media file"
              value={filePath}
              onChange={setFilePath}
              filters={[{ name: "Audio or video", extensions: SUPPORTED_EXTENSIONS }]}
            />

            <div className="field-group">
              <label className="field-label" htmlFor="ai-prompt">Prompt context</label>
              <textarea
                id="ai-prompt"
                className="text-input ai-lab-textarea"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                spellCheck={false}
              />
            </div>

            <button className="btn btn-primary" onClick={handleRun} disabled={!canRun}>
              {isRunning ? "Transcribing..." : "Run transcription"}
            </button>
          </div>
        </div>

        <div className="card ai-lab-status">
          <h2 className="card-title">Test Scope</h2>
          <ul className="ai-lab-list">
            <li>API key is used in memory for this request only.</li>
            <li>No key is saved to project files or app storage.</li>
            <li>Files are uploaded only when you press Run transcription.</li>
            <li>Maximum upload size is 25 MB for this test build.</li>
            <li>Export, Telegram, Process All, and manual clips are unchanged.</li>
          </ul>
          {error && <div className="ai-lab-error">{error}</div>}
        </div>
      </section>

      {result && (
        <section className="card ai-lab-result">
          <div className="ai-lab-result-header">
            <div>
              <h2 className="card-title">Transcript</h2>
              <p className="card-description">
                {result.providerId} / {result.model} / {(result.fileSize / (1024 * 1024)).toFixed(2)} MB
              </p>
            </div>
            <span className="ai-lab-badge">{result.language || "auto"}</span>
          </div>
          <textarea className="text-input ai-lab-output" value={result.text} readOnly spellCheck={false} />
          <details className="ai-lab-raw">
            <summary>Raw JSON response</summary>
            <pre>{result.rawJson}</pre>
          </details>
        </section>
      )}
    </div>
  );
}
