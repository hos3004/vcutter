import { useState } from "react";
import { useTelegram } from "../store/telegramStore";
import { useProject } from "../store/projectStore";

function maskToken(token: string): string {
  if (token.length <= 8) return "****";
  return token.slice(0, 4) + "..." + token.slice(-4);
}

export default function TelegramView() {
  const {
    settings,
    queue,
    setSettings,
    addToQueue,
    removeFromQueue,
    updateQueueItem,
    publishNow,
    retryItem,
    skipItem,
    rescheduleItem,
    testConnection,
    saveSettings,
    saveQueue,
    missedItems,
    dismissMissed,
    publishMissed,
  } = useTelegram();

  const { exportStatuses } = useProject();

  const [tokenVisible, setTokenVisible] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState("");
  const [testError, setTestError] = useState("");
  const [editingCaption, setEditingCaption] = useState<string | null>(null);
  const [captionEditValue, setCaptionEditValue] = useState("");
  const [editingTime, setEditingTime] = useState<string | null>(null);
  const [timeEditValue, setTimeEditValue] = useState("");
  const [batchSchedule, setBatchSchedule] = useState(false);
  const [batchInterval, setBatchInterval] = useState(5);
  const [batchStartTime, setBatchStartTime] = useState("");
  const [selectedForBatch, setSelectedForBatch] = useState<Record<string, boolean>>({});
  const [confirmPublish, setConfirmPublish] = useState<string | null>(null);

  const exportedClips = Object.values(exportStatuses).filter(
    (s) => s.status === "done" && s.outputPath,
  );

  const handleTest = async () => {
    setTesting(true);
    setTestResult("");
    setTestError("");
    try {
      const result = await testConnection();
      setTestResult(result);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : String(err));
    } finally {
      setTesting(false);
    }
  };

  const handleAddToQueue = async () => {
    const items = exportedClips.map((s) => ({
      clipId: s.clipId,
      clipName: s.clipId,
      filePath: s.outputPath!,
    }));
    await addToQueue(items);
    await saveQueue();
  };

  const handlePublishNow = async (id: string) => {
    setConfirmPublish(id);
  };

  const confirmPublishNow = async () => {
    if (!confirmPublish) return;
    await publishNow(confirmPublish);
    await saveQueue();
    setConfirmPublish(null);
  };

  const handleRetry = async (id: string) => {
    await retryItem(id);
    await saveQueue();
  };

  const handleSkip = (id: string) => {
    skipItem(id);
    saveQueue();
  };

  const handleRemove = (id: string) => {
    removeFromQueue(id);
    saveQueue();
  };

  const handleSaveCaption = (id: string) => {
    updateQueueItem(id, { caption: captionEditValue });
    setEditingCaption(null);
    saveQueue();
  };

  const handleSaveTime = (id: string) => {
    const isoDate = new Date(timeEditValue).toISOString();
    rescheduleItem(id, isoDate);
    setEditingTime(null);
    saveQueue();
  };

  const handleRescheduleMissed = (id: string) => {
    const future = new Date(Date.now() + 3600000).toISOString();
    rescheduleItem(id, future);
    dismissMissed(id);
    saveQueue();
  };

  const handleSkipMissed = (id: string) => {
    skipItem(id);
    dismissMissed(id);
    saveQueue();
  };

  const handlePublishMissed = async (id: string) => {
    await publishMissed(id);
    saveQueue();
  };

  const applyBatchSchedule = () => {
    if (!batchStartTime) return;
    const start = new Date(batchStartTime).getTime();
    if (isNaN(start)) return;

    const selected = queue.filter((item) => selectedForBatch[item.id]);
    if (selected.length === 0) return;

    selected.forEach((item, idx) => {
      const scheduled = new Date(start + idx * batchInterval * 60000);
      rescheduleItem(item.id, scheduled.toISOString());
    });
    saveQueue();
    setBatchSchedule(false);
    setSelectedForBatch({});
  };

  const toggleBatchSelect = (id: string) => {
    setSelectedForBatch((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const statusLabel: Record<string, string> = {
    pending: "Pending",
    waiting: "Waiting",
    uploading: "Uploading",
    published: "Published",
    failed: "Failed",
    missed: "Missed",
    blocked_too_large: "Blocked - Too Large",
    skipped: "Skipped",
  };

  const statusClass: Record<string, string> = {
    pending: "status-queued",
    waiting: "status-queued",
    uploading: "status-exporting",
    published: "status-done",
    failed: "status-error",
    missed: "status-error",
    blocked_too_large: "status-error",
    skipped: "status-queued",
  };

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return iso;
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="view-container telegram-view">
      {/* Missed items banner */}
      {missedItems.length > 0 && (
        <div className="card missed-banner">
          <div className="card-title">Missed Scheduled Publications</div>
          <div className="card-description">
            {missedItems.length} item(s) were scheduled while the app was closed.
          </div>
          {missedItems.map((item) => (
            <div key={item.id} className="missed-item">
              <span>{item.clipName}</span>
              <span className="missed-time">Scheduled: {formatTime(item.scheduledTime)}</span>
              <div className="missed-actions">
                <button className="btn btn-small btn-primary" onClick={() => handlePublishMissed(item.id)}>
                  Publish Now
                </button>
                <button className="btn btn-small btn-secondary" onClick={() => handleRescheduleMissed(item.id)}>
                  Reschedule
                </button>
                <button className="btn btn-small btn-secondary" onClick={() => handleSkipMissed(item.id)}>
                  Skip
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Settings */}
      <div className="card telegram-settings">
        <div className="card-title">Telegram Publishing Settings</div>
        {!settings.enabled && (
          <div className="error-message">
            Scheduled publishing is disabled. Queue items will remain pending until it is enabled.
          </div>
        )}

        <div className="settings-field">
          <label className="field-label">Bot Token</label>
          <div className="tg-token-row">
            <input
              type={tokenVisible ? "text" : "password"}
              className="text-input tg-token-input"
              value={settings.botToken}
              onChange={(e) => setSettings({ ...settings, botToken: e.target.value })}
              placeholder="123456:ABCdefGHIjklmNOPqrStuVWXyz"
              spellCheck={false}
            />
            <button
              className="btn btn-small btn-secondary"
              onClick={() => setTokenVisible(!tokenVisible)}
              title={tokenVisible ? "Hide token" : "Show token"}
            >
              {tokenVisible ? "Hide" : "Show"}
            </button>
          </div>
          {settings.botToken && !tokenVisible && (
            <div className="tg-masked-token">Token: {maskToken(settings.botToken)}</div>
          )}
        </div>

        <div className="settings-field">
          <label className="field-label">Chat ID / Username</label>
          <input
            type="text"
            className="text-input"
            value={settings.chatId}
            onChange={(e) => setSettings({ ...settings, chatId: e.target.value })}
            placeholder="@channel_username, -1001234567890"
            spellCheck={false}
          />
        </div>

        <div className="settings-field">
          <label className="field-label">
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
            />
            <span style={{ marginLeft: "0.375rem" }}>Enable scheduled publishing</span>
          </label>
        </div>

        <div className="settings-field">
          <label className="field-label">Caption Template</label>
          <input
            type="text"
            className="text-input"
            value={settings.captionTemplate}
            onChange={(e) => setSettings({ ...settings, captionTemplate: e.target.value })}
            placeholder="{clipName} - {date} {time}"
            spellCheck={false}
          />
          <div className="tg-placeholders">
            Available: {"{clipName}"} {"{date}"} {"{time}"} {"{duration}"} {"{fileName}"} {"{sourceName}"}
          </div>
        </div>

        <div className="settings-field">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={settings.silent}
              onChange={(e) => setSettings({ ...settings, silent: e.target.checked })}
            />
            <span>Silent notification</span>
          </label>
        </div>

        <div className="settings-field">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={settings.protectContent}
              onChange={(e) => setSettings({ ...settings, protectContent: e.target.checked })}
            />
            <span>Protect content (disable forwarding/saving)</span>
          </label>
        </div>

        <div className="settings-actions">
          <button className="btn btn-primary" onClick={handleTest} disabled={testing || !settings.botToken || !settings.chatId}>
            {testing ? "Testing..." : "Test Connection"}
          </button>
          <button className="btn btn-secondary" onClick={() => { saveSettings(); }}>
            Save Settings
          </button>
        </div>

        {testResult && <div className="success-message">{testResult}</div>}
        {testError && <div className="error-message">{testError}</div>}
      </div>

      {/* Queue */}
      <div className="card telegram-queue">
        <div className="card-title">Publishing Queue</div>
        {!settings.enabled && queue.length > 0 && (
          <div className="card-description" style={{ color: "var(--warning)" }}>
            Scheduler is paused while Telegram publishing is disabled.
          </div>
        )}

        {exportedClips.length > 0 && (
          <div className="tg-add-queue">
            <button className="btn btn-primary btn-small" onClick={handleAddToQueue}>
              Add {exportedClips.length} exported clip(s) to queue
            </button>
          </div>
        )}

        {queue.length === 0 ? (
          <div className="card-description">
            No items in queue. Export clips and add them to the Telegram queue.
          </div>
        ) : (
          <>
            {/* Batch scheduling toggle */}
            <div className="tg-batch-toggle">
              <button
                className="btn btn-small btn-secondary"
                onClick={() => setBatchSchedule(!batchSchedule)}
              >
                {batchSchedule ? "Cancel Batch" : "Batch Schedule"}
              </button>
            </div>

            {batchSchedule && (
              <div className="tg-batch-form">
                <div className="tg-batch-field">
                  <label className="field-label">Start date/time</label>
                  <input
                    type="datetime-local"
                    className="text-input"
                    value={batchStartTime}
                    onChange={(e) => setBatchStartTime(e.target.value)}
                  />
                </div>
                <div className="tg-batch-field">
                  <label className="field-label">Interval (minutes)</label>
                  <input
                    type="number"
                    className="text-input"
                    value={batchInterval}
                    onChange={(e) => setBatchInterval(Math.max(1, parseInt(e.target.value) || 5))}
                    min={1}
                    style={{ width: "100px" }}
                  />
                </div>
                <button className="btn btn-small btn-primary" onClick={applyBatchSchedule}>
                  Apply Batch Schedule
                </button>
              </div>
            )}

            <div className="tg-queue-list">
              {queue.map((item) => (
                <div key={item.id} className={`tg-queue-item ${statusClass[item.status] || ""}`}>
                  <div className="tg-queue-header">
                    {batchSchedule && (
                      <input
                        type="checkbox"
                        checked={!!selectedForBatch[item.id]}
                        onChange={() => toggleBatchSelect(item.id)}
                        className="tg-batch-check"
                      />
                    )}
                    <span className="tg-queue-name">{item.clipName}</span>
                    <span className={`status-badge ${statusClass[item.status] || ""}`}>
                      {item.status === "uploading"
                        ? "Uploading..."
                        : statusLabel[item.status] || item.status}
                    </span>
                  </div>
                  <div className="tg-queue-meta">
                    <span>Size: {formatFileSize(item.fileSize)}</span>
                    <span>Scheduled: {formatTime(item.scheduledTime)}</span>
                  </div>
                  {editingCaption === item.id ? (
                    <div className="tg-edit-caption">
                      <input
                        type="text"
                        className="text-input"
                        value={captionEditValue}
                        onChange={(e) => setCaptionEditValue(e.target.value)}
                        spellCheck={false}
                      />
                      <button className="btn btn-small btn-primary" onClick={() => handleSaveCaption(item.id)}>
                        Save
                      </button>
                      <button className="btn btn-small btn-secondary" onClick={() => setEditingCaption(null)}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="tg-queue-caption">
                      <span className="tg-caption-text">{item.caption}</span>
                      {(item.status === "pending" || item.status === "waiting" || item.status === "missed" || item.status === "failed") && (
                        <button
                          className="btn btn-small btn-secondary"
                          onClick={() => {
                            setCaptionEditValue(item.caption);
                            setEditingCaption(item.id);
                          }}
                        >
                          Edit Caption
                        </button>
                      )}
                    </div>
                  )}
                  {editingTime === item.id ? (
                    <div className="tg-edit-time">
                      <input
                        type="datetime-local"
                        className="text-input"
                        value={timeEditValue}
                        onChange={(e) => setTimeEditValue(e.target.value)}
                      />
                      <button className="btn btn-small btn-primary" onClick={() => handleSaveTime(item.id)}>
                        Save
                      </button>
                      <button className="btn btn-small btn-secondary" onClick={() => setEditingTime(null)}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="tg-queue-actions">
                      {(item.status === "pending" || item.status === "waiting" || item.status === "missed") && (
                        <>
                          <button className="btn btn-small btn-primary" onClick={() => handlePublishNow(item.id)}>
                            Publish Now
                          </button>
                          <button
                            className="btn btn-small btn-secondary"
                            onClick={() => {
                              const d = new Date(item.scheduledTime);
                              const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
                                .toISOString()
                                .slice(0, 16);
                              setTimeEditValue(local);
                              setEditingTime(item.id);
                            }}
                          >
                            Reschedule
                          </button>
                        </>
                      )}
                      {item.status === "failed" && (
                        <button className="btn btn-small btn-primary" onClick={() => handleRetry(item.id)}>
                          Retry
                        </button>
                      )}
                      {item.status === "blocked_too_large" && (
                        <span className="tg-too-large-msg">
                          This file is too large for Telegram Bot API upload. Export a Telegram-optimized version or reduce bitrate/resolution.
                        </span>
                      )}
                      {(item.status === "pending" || item.status === "waiting" || item.status === "missed" || item.status === "failed" || item.status === "blocked_too_large") && (
                        <button className="btn btn-small btn-secondary" onClick={() => handleSkip(item.id)}>
                          Skip
                        </button>
                      )}
                      <button className="btn btn-small btn-secondary" onClick={() => handleRemove(item.id)}>
                        Remove
                      </button>
                    </div>
                  )}
                  {item.error && <div className="error-message tg-error">{item.error}</div>}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Confirm publish dialog */}
      {confirmPublish && (
        <div className="tg-confirm-overlay" onClick={() => setConfirmPublish(null)}>
          <div className="tg-confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="card-title">Publish Now</div>
            <div className="card-description">
              Publish this video immediately? This action cannot be undone.
            </div>
            <div className="tg-confirm-actions">
              <button className="btn btn-primary" onClick={confirmPublishNow}>
                Publish
              </button>
              <button className="btn btn-secondary" onClick={() => setConfirmPublish(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
