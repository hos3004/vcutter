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
          <h1>معمل الذكاء</h1>
          <p>اختبار مزودي التفريغ العربي بدون التأثير على القص أو التصدير الفعلي.</p>
        </div>
        <span className="ai-lab-badge">مسار اختبار منفصل</span>
      </section>

      <section className="ai-lab-provider-tabs">
        <button
          className={`btn ${provider === "speechmatics" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setProvider("speechmatics")}
        >
          Speechmatics دفعة
        </button>
        <button
          className={`btn ${provider === "openai" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setProvider("openai")}
        >
          اختبار OpenAI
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
          <h2 className="card-title">مخطط قاعدة الأتمتة SQLite</h2>
          <p className="card-description">
            أساس قاعدة البيانات للبروفايلات، أمثلة التدريب، التفريغات، ترشيحات المقاطع، وجدولة قناة النسخ الاحتياطي.
          </p>
        </div>
        {status && <span className="ai-lab-badge">المخطط v{status.schemaVersion}</span>}
      </div>

      <div className="ai-lab-button-row">
        <button className="btn btn-primary" onClick={() => setStatus(getAutomationSchemaPreview())}>
          عرض المخطط
        </button>
        <button className="btn btn-secondary" onClick={() => setStatus(null)}>
          إخفاء المخطط
        </button>
      </div>

      <div className="ai-lab-error">
        تهيئة SQLite مؤجلة لتجنب إنذارات برامج الحماية الخاطئة من سكربتات بناء SQLite الأصلية.
      </div>

      {status && (
        <div className="ai-db-status">
          <div>
            <strong>{status.initialized ? "تمت التهيئة" : "معاينة المخطط فقط"}</strong>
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
          <h2 className="card-title">تفريغ Speechmatics الجماعي</h2>
          <p className="card-description">
            يتم اختبار Speechmatics كمزود أساسي للتفريغ العربي. هذا لا يؤثر حاليا على القص أو التصدير الفعلي.
          </p>

          <div className="ai-lab-stack">
            <div className="field-group">
              <label className="field-label" htmlFor="speechmatics-key">مفتاح Speechmatics API</label>
              <input
                id="speechmatics-key"
                type="password"
                className="text-input"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="الصق المفتاح لهذا الاختبار"
                spellCheck={false}
              />
            </div>

            <div className="ai-lab-row">
              <div className="field-group">
                <label className="field-label" htmlFor="speechmatics-region">المنطقة</label>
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
                <label className="field-label" htmlFor="speechmatics-language">اللغة</label>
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
                <label className="field-label" htmlFor="speechmatics-operating-point">مستوى التشغيل</label>
                <select
                  id="speechmatics-operating-point"
                  className="text-input"
                  value={operatingPoint}
                  onChange={(event) => setOperatingPoint(event.target.value as SpeechmaticsOperatingPoint)}
                >
                  <option value="enhanced">محسن</option>
                  <option value="standard">قياسي</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="speechmatics-diarization">تمييز المتحدثين</label>
                <select
                  id="speechmatics-diarization"
                  className="text-input"
                  value={diarization}
                  onChange={(event) => setDiarization(event.target.value as SpeechmaticsDiarization)}
                >
                  <option value="speaker">متحدث</option>
                  <option value="none">بدون</option>
                </select>
              </div>
            </div>

            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={enablePunctuation}
                onChange={(event) => setEnablePunctuation(event.target.checked)}
              />
              تفعيل علامات الترقيم والتنسيق
            </label>

            <FilePicker
              label="ملف صوت/فيديو"
              value={filePath}
              onChange={setFilePath}
              filters={[{ name: "وسائط Speechmatics", extensions: SPEECHMATICS_EXTENSIONS }]}
            />

            <div className="ai-lab-button-row">
              <button className="btn btn-secondary" onClick={handleConnectionTest} disabled={!apiKey.trim() || isRunning}>
                اختبار الاتصال
              </button>
              <button className="btn btn-secondary" onClick={handleUsageCheck} disabled={!apiKey.trim() || isRunning}>
                فحص الاستخدام
              </button>
              <button className="btn btn-primary" onClick={handleRun} disabled={!canRun}>
                {isRunning ? "جاري التشغيل..." : "تشغيل التفريغ"}
              </button>
            </div>
          </div>
        </div>

        <div className="card ai-lab-status">
          <h2 className="card-title">الحالة</h2>
          <ul className="ai-lab-list">
            <li>المصادقة تستخدم `Authorization: Bearer` في خلفية Rust.</li>
            <li>يتم متابعة المهام وجلبها من نفس المنطقة المختارة.</li>
            <li>يتم جلب الناتج كـ `json-v2` وتحويله إلى مقاطع تفريغ منظمة.</li>
            <li>لا يتم حفظ مفتاح API ولا يظهر في السجلات.</li>
            <li>القص اليدوي والتصدير وتيليجرام ومعالجة الكل لا تتغير.</li>
          </ul>

          {jobStatus && (
            <div className="ai-lab-status-box">
              <strong>{jobStatus.status}</strong>
              <span>{jobStatus.jobId}</span>
              {typeof jobStatus.duration === "number" && <span>{jobStatus.duration.toFixed(2)} ثانية مسجلة</span>}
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
          <h2 className="card-title">تفريغ Speechmatics</h2>
          <p className="card-description">
            {result.region.toUpperCase()} / {result.language} / {result.transcript.length} مقطع
          </p>
        </div>
        <span className="ai-lab-badge">{result.jobId}</span>
      </div>

      <textarea className="text-input ai-lab-output" value={result.text} readOnly spellCheck={false} />

      <div className="ai-lab-segments">
        {result.transcript.slice(0, 80).map((segment) => (
          <div className="ai-lab-segment" key={segment.id}>
            <span>{formatMs(segment.startMs)} - {formatMs(segment.endMs)}</span>
            <strong>{segment.speakerId || "متحدث"}</strong>
            <p>{segment.text}</p>
          </div>
        ))}
      </div>

      <details className="ai-lab-raw">
        <summary>معاينة JSON المنظمة</summary>
        <pre>{JSON.stringify({ transcript: result.transcript, promptContent: result.promptContent }, null, 2)}</pre>
      </details>

      <details className="ai-lab-raw">
        <summary>استجابة Speechmatics json-v2 الخام</summary>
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
          <h2 className="card-title">اختبار تفريغ OpenAI</h2>
          <div className="ai-lab-stack">
            <div className="field-group">
              <label className="field-label" htmlFor="ai-api-key">مفتاح OpenAI API</label>
              <input
                id="ai-api-key"
                type="password"
                className="text-input"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="الصق المفتاح لهذا الاختبار"
                spellCheck={false}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="ai-model">الموديل</label>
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
              <label className="field-label" htmlFor="ai-language">اللغة</label>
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
              label="ملف الوسائط"
              value={filePath}
              onChange={setFilePath}
              filters={[{ name: "صوت أو فيديو", extensions: OPENAI_EXTENSIONS }]}
            />

            <div className="field-group">
              <label className="field-label" htmlFor="ai-prompt">سياق البرومبت</label>
              <textarea
                id="ai-prompt"
                className="text-input ai-lab-textarea"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                spellCheck={false}
              />
            </div>

            <button className="btn btn-primary" onClick={handleRun} disabled={!canRun}>
              {isRunning ? "جاري التفريغ..." : "تشغيل التفريغ"}
            </button>
          </div>
        </div>

        <div className="card ai-lab-status">
          <h2 className="card-title">نطاق الاختبار</h2>
          <ul className="ai-lab-list">
            <li>يستخدم مفتاح API في الذاكرة لهذا الطلب فقط.</li>
            <li>لا يتم حفظ أي مفتاح في ملفات المشروع أو تخزين التطبيق.</li>
            <li>لا يتم رفع الملفات إلا عند الضغط على تشغيل التفريغ.</li>
            <li>الحد الأقصى للرفع هو 25 ميجابايت في مسار اختبار OpenAI.</li>
            <li>التصدير وتيليجرام ومعالجة الكل والقص اليدوي لا تتغير.</li>
          </ul>
          {error && <div className="ai-lab-error">{error}</div>}
        </div>
      </section>

      {result && (
        <section className="card ai-lab-result">
          <div className="ai-lab-result-header">
            <div>
              <h2 className="card-title">التفريغ</h2>
              <p className="card-description">
                {result.providerId} / {result.model} / {(result.fileSize / (1024 * 1024)).toFixed(2)} MB
              </p>
            </div>
            <span className="ai-lab-badge">{result.language || "تلقائي"}</span>
          </div>
          <textarea className="text-input ai-lab-output" value={result.text} readOnly spellCheck={false} />
          <details className="ai-lab-raw">
            <summary>استجابة JSON الخام</summary>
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
