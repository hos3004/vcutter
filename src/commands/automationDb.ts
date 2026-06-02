export interface AutomationTableInfo {
  name: string;
  purpose: string;
}

export interface AutomationDatabaseStatus {
  initialized: false;
  databasePath: string;
  schemaVersion: number;
  tableCount: number;
  tables: AutomationTableInfo[];
}

const automationTables: AutomationTableInfo[] = [
  { name: "automation_settings", purpose: "Global trigger, channel, and review settings" },
  { name: "program_profiles", purpose: "Recurring program identity and rules" },
  { name: "program_sections", purpose: "Fixed ordered sections for each program" },
  { name: "training_episodes", purpose: "Historical episodes used as examples" },
  { name: "training_clips", purpose: "Approved/rejected golden clip examples" },
  { name: "source_videos", purpose: "Detected or manually added source files" },
  { name: "automation_jobs", purpose: "State machine record per source video" },
  { name: "provider_runs", purpose: "Speechmatics and future provider runs" },
  { name: "transcripts", purpose: "Full normalized transcript records" },
  { name: "transcript_segments", purpose: "Timestamped words/segments and speakers" },
  { name: "clip_candidates", purpose: "LLM-proposed clip windows and captions" },
  { name: "render_jobs", purpose: "Queued render tasks for approved clips" },
  { name: "telegram_schedules", purpose: "Backup/official Telegram scheduling" },
  { name: "telegram_publications", purpose: "Published messages and forward tracking" },
  { name: "automation_logs", purpose: "Auditable automation events" },
];

export function getAutomationSchemaPreview(): AutomationDatabaseStatus {
  return {
    initialized: false,
    databasePath: "Deferred: schema-only phase to avoid native SQLite build artifacts",
    schemaVersion: 1,
    tableCount: automationTables.length,
    tables: automationTables,
  };
}
