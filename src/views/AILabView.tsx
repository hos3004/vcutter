import { useMemo, useState } from "react";
import FilePicker from "../components/FilePicker";
import {
  fetchSpeechmaticsTranscript,
  getSpeechmaticsJobStatus,
  getSpeechmaticsUsage,
  startSpeechmaticsBatchTranscription,
  testSpeechmaticsConnection,
  transcribeWithOpenAI,
  type OpenAITranscriptionResult,
  type SpeechmaticsDiarization,
  type SpeechmaticsJobStatus,
  type SpeechmaticsOperatingPoint,
  type SpeechmaticsRegion,
  type SpeechmaticsTranscriptResult,
  type SpeechmaticsUsageResult,
} from "../commands/aiLab";
import {
  getAutomationSchemaPreview,
  type AutomationDatabaseStatus,
} from "../commands/automationDb";

const OPENAI_EXTENSIONS = ["mp3", "mp4", "mpeg", "mpga", "m4a", "wav", "webm"];
const SPEECHMATICS_EXTENSIONS = ["wav", "mp3", "aac", "ogg", "mpeg", "amr", "m4a", "mp4", "flac"];

type AiProvider = "speechmatics" | "openai";

export default function AILabView() {
  const [provider, setProvider] = useState<AiProvider>("speechmatics");

  return (
    <div className="view-container ai-lab-view">
      <section className="ai-lab-header">
        <div>
          <h1>AI Lab</h1>
          <p>Benchmark Arabic transcription providers without changing production clipping or export.</p>
        </div>
        <span className="ai-lab-badge">Separate test build</span>
      </section>

      <section className="ai-lab-provider-tabs">
        <button
          className={`btn ${provider === "speechmatics" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setProvider("speechmatics")}
        >
          Speechmatics Batch
        </button>
        <button
          className={`btn ${provider === "openai" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setProvider("openai")}
        >
          OpenAI Smoke Test
        </button>
      </section>

      {provider === "speechmatics" ? <SpeechmaticsPanel /> : <OpenAIPanel />}
      <AutomationDatabasePanel />
    </div>
  );
}

function AutomationDatabasePanel() {
  const [status, setStatus] = useState<AutomationDatabaseStatus | null>(getAutomationSchemaPreview());

  return (
    <section className="card ai-lab-result">
      <div className="ai-lab-result-header">
        <div>
          <h2 className="card-title">Automation SQLite Schema</h2>
          <p className="card-description">
            Schema foundation for program profiles, training examples, transcripts, clip candidates, and backup-channel scheduling.
          </p>
        </div>
        {status && <span className="ai-lab-badge">schema v{status.schemaVersion}</span>}
      </div>

      <div className="ai-lab-button-row">
        <button className="btn btn-primary" onClick={() => setStatus(getAutomationSchemaPreview())}>
          Show schema
        </button>
        <button className="btn btn-secondary" onClick={() => setStatus(null)}>
          Hide schema
        </button>
      </div>

      <div className="ai-lab-error">
        Runtime SQLite initialization is deferred to avoid antivirus false positives from native SQLite build scripts.
      </div>

      {status && (
        <div className="ai-db-status">
          <div>
            <strong>{status.initialized ? "Initialized" : "Schema preview only"}</strong>
            <span>{status.databasePath}</span>
          </div>
          <div className="ai-db-table-grid">
            {status.tables.map((table) => (
              <div className="ai-db-table" key={table.name}>
                <span>{table.name}</span>
                <strong>{table.purpose}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function SpeechmaticsPanel() {
  const [apiKey, setApiKey] = useState("");
  const [region, setRegion] = useState<SpeechmaticsRegion>("eu1");
  const [language, setLanguage] = useState("ar");
  const [operatingPoint, setOperatingPoint] = useState<SpeechmaticsOperatingPoint>("enhanced");
  const [diarization, setDiarization] = useState<SpeechmaticsDiarization>("speaker");
  const [enablePunctuation, setEnablePunctuation] = useState(true);
  const [filePath, setFilePath] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState("");
  const [jobStatus, setJobStatus] = useState<SpeechmaticsJobStatus | null>(null);
  const [result, setResult] = useState<SpeechmaticsTranscriptResult | null>(null);
  const [usage, setUsage] = useState<SpeechmaticsUsageResult | null>(null);

  const canRun = useMemo(() => apiKey.trim().length > 0 && filePath.trim().length > 0 && !isRunning, [
    apiKey,
    filePath,
    isRunning,
  ]);

  const providerConfig = {
    apiKey: apiKey.trim(),
    region,
  };

  const handleConnectionTest = async () => {
    setError("");
    setUsage(null);
    try {
      const status = await testSpeechmaticsConnection(providerConfig);
      setJobStatus(status);
    } catch (err) {
      setError(toErrorMessage(err));
    }
  };

  const handleUsageCheck = async () => {
    setError("");
    try {
      const nextUsage = await getSpeechmaticsUsage(providerConfig);
      setUsage(nextUsage);
    } catch (err) {
      setError(`Usage check failed but transcription testing can continue. ${toErrorMessage(err)}`);
    }
  };

  const handleRun = async () => {
    if (!canRun) {
      return;
    }

    setIsRunning(true);
    setError("");
    setResult(null);
    setUsage(null);

    try {
      const started = await startSpeechmaticsBatchTranscription({
        apiKey: apiKey.trim(),
        region,
        filePath,
        language: language.trim(),
        operatingPoint,
        diarization,
        enablePunctuation,
      });
      setJobStatus({
        jobId: started.jobId,
        region: started.region,
        status: started.status,
        errors: [],
        rawJson: started.rawJson,
      });

      let currentStatus = started.status;
      for (let attempt = 0; attempt < 120; attempt += 1) {
        if (["done", "rejected", "failed"].includes(currentStatus)) {
          break;
        }

        await delay(5000);
        const nextStatus = await getSpeechmaticsJobStatus({
          apiKey: apiKey.trim(),
          region,
          jobId: started.jobId,
        });
        currentStatus = nextStatus.status;
        setJobStatus(nextStatus);
      }

      if (currentStatus !== "done") {
        throw new Error(`Speechmatics job did not complete successfully. Final status: ${currentStatus}`);
      }

      const transcript = await fetchSpeechmaticsTranscript({
        apiKey: apiKey.trim(),
        region,
        jobId: started.jobId,
      });
      setResult(transcript);
    } catch (err) {
      setError(toErrorMessage(err));
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <>
      <section className="ai-lab-grid">
        <div className="card ai-lab-config">
          <h2 className="card-title">Speechmatics Batch Speech-to-Text</h2>
          <p className="card-description">
            Speechmatics is being tested as the primary Arabic transcription provider. This does not yet affect
            production clipping/export.
          </p>

          <div className="ai-lab-stack">
            <div className="field-group">
              <label className="field-label" htmlFor="speechmatics-key">Speechmatics API key</label>
              <input
                id="speechmatics-key"
                type="password"
                className="text-input"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="Paste key for this test run"
                spellCheck={false}
              />
            </div>

            <div className="ai-lab-row">
              <div className="field-group">
                <label className="field-label" htmlFor="speechmatics-region">Region</label>
                <select
                  id="speechmatics-region"
                  className="text-input"
                  value={region}
                  onChange={(event) => setRegion(event.target.value as SpeechmaticsRegion)}
                >
                  <option value="eu1">EU1</option>
                  <option value="us1">US1</option>
                  <option value="au1">AU1</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="speechmatics-language">Language</label>
                <input
                  id="speechmatics-language"
                  type="text"
                  className="text-input"
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                  spellCheck={false}
                />
              </div>
            </div>

            <div className="ai-lab-row">
              <div className="field-group">
                <label className="field-label" htmlFor="speechmatics-operating-point">Operating point</label>
                <select
                  id="speechmatics-operating-point"
                  className="text-input"
                  value={operatingPoint}
                  onChange={(event) => setOperatingPoint(event.target.value as SpeechmaticsOperatingPoint)}
                >
                  <option value="enhanced">enhanced</option>
                  <option value="standard">standard</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="speechmatics-diarization">Diarization</label>
                <select
                  id="speechmatics-diarization"
                  className="text-input"
                  value={diarization}
                  onChange={(event) => setDiarization(event.target.value as SpeechmaticsDiarization)}
                >
                  <option value="speaker">speaker</option>
                  <option value="none">none</option>
                </select>
              </div>
            </div>

            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={enablePunctuation}
                onChange={(event) => setEnablePunctuation(event.target.checked)}
              />
              Enable punctuation and formatting
            </label>

            <FilePicker
              label="Audio/video file"
              value={filePath}
              onChange={setFilePath}
              filters={[{ name: "Speechmatics media", extensions: SPEECHMATICS_EXTENSIONS }]}
            />

            <div className="ai-lab-button-row">
              <button className="btn btn-secondary" onClick={handleConnectionTest} disabled={!apiKey.trim() || isRunning}>
                Test connection
              </button>
              <button className="btn btn-secondary" onClick={handleUsageCheck} disabled={!apiKey.trim() || isRunning}>
                Check usage
              </button>
              <button className="btn btn-primary" onClick={handleRun} disabled={!canRun}>
                {isRunning ? "Running..." : "Run transcription"}
              </button>
            </div>
          </div>
        </div>

        <div className="card ai-lab-status">
          <h2 className="card-title">Status</h2>
          <ul className="ai-lab-list">
            <li>Auth uses `Authorization: Bearer` in the Rust backend.</li>
            <li>Jobs are polled and fetched from the same selected region.</li>
            <li>Output is fetched as `json-v2` and normalized into transcript segments.</li>
            <li>API key is not persisted and is never displayed in logs.</li>
            <li>Manual clipping, export, Telegram, and Process All remain untouched.</li>
          </ul>

          {jobStatus && (
            <div className="ai-lab-status-box">
              <strong>{jobStatus.status}</strong>
              <span>{jobStatus.jobId}</span>
              {typeof jobStatus.duration === "number" && <span>{jobStatus.duration.toFixed(2)} seconds reported</span>}
              {(Array.isArray(jobStatus.errors) ? jobStatus.errors : []).map((item) => (
                <span key={item} className="ai-lab-error-line">{item}</span>
              ))}
            </div>
          )}

          {usage && (
            <details className="ai-lab-raw" open>
              <summary>{usage.summary}</summary>
              <pre>{usage.rawJson}</pre>
            </details>
          )}

          {error && <div className="ai-lab-error">{error}</div>}
        </div>
      </section>

      {result && <SpeechmaticsResult result={result} />}
    </>
  );
}

function SpeechmaticsResult({ result }: { result: SpeechmaticsTranscriptResult }) {
  return (
    <section className="card ai-lab-result">
      <div className="ai-lab-result-header">
        <div>
          <h2 className="card-title">Speechmatics Transcript</h2>
          <p className="card-description">
            {result.region.toUpperCase()} / {result.language} / {result.transcript.length} segments
          </p>
        </div>
        <span className="ai-lab-badge">{result.jobId}</span>
      </div>

      <textarea className="text-input ai-lab-output" value={result.text} readOnly spellCheck={false} />

      <div className="ai-lab-segments">
        {result.transcript.slice(0, 80).map((segment) => (
          <div className="ai-lab-segment" key={segment.id}>
            <span>{formatMs(segment.startMs)} - {formatMs(segment.endMs)}</span>
            <strong>{segment.speakerId || "speaker"}</strong>
            <p>{segment.text}</p>
          </div>
        ))}
      </div>

      <details className="ai-lab-raw">
        <summary>Raw normalized JSON preview</summary>
        <pre>{JSON.stringify({ transcript: result.transcript, promptContent: result.promptContent }, null, 2)}</pre>
      </details>

      <details className="ai-lab-raw">
        <summary>Raw Speechmatics json-v2 response</summary>
        <pre>{result.rawJson}</pre>
      </details>
    </section>
  );
}

function OpenAIPanel() {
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
      setError(toErrorMessage(err));
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <>
      <section className="ai-lab-grid">
        <div className="card ai-lab-config">
          <h2 className="card-title">OpenAI Speech-to-Text Smoke Test</h2>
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
                spellCheck={false}
              />
            </div>

            <FilePicker
              label="Media file"
              value={filePath}
              onChange={setFilePath}
              filters={[{ name: "Audio or video", extensions: OPENAI_EXTENSIONS }]}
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
            <li>Maximum upload size is 25 MB for this OpenAI test path.</li>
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
    </>
  );
}

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function formatMs(value: number): string {
  const seconds = value / 1000;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(2).padStart(5, "0")}`;
}
