PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS automation_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  trigger_mode TEXT NOT NULL DEFAULT 'manual' CHECK (trigger_mode IN ('manual', 'folder_watch')),
  watch_folder_path TEXT NOT NULL DEFAULT '',
  backup_channel_id TEXT NOT NULL DEFAULT '',
  official_channel_id TEXT NOT NULL DEFAULT '',
  publish_interval_minutes INTEGER NOT NULL DEFAULT 60 CHECK (publish_interval_minutes > 0),
  review_mode TEXT NOT NULL DEFAULT 'backup_channel_forward' CHECK (review_mode IN ('manual_review', 'backup_channel_forward', 'autopilot')),
  autopilot_enabled INTEGER NOT NULL DEFAULT 0 CHECK (autopilot_enabled IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS program_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_label TEXT NOT NULL DEFAULT '',
  expected_episode_cadence TEXT NOT NULL DEFAULT 'daily',
  default_language TEXT NOT NULL DEFAULT 'ar',
  backup_channel_id TEXT NOT NULL DEFAULT '',
  official_channel_id TEXT NOT NULL DEFAULT '',
  llm_profile_json TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS program_sections (
  id TEXT PRIMARY KEY,
  program_profile_id TEXT NOT NULL REFERENCES program_profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  expected_order INTEGER NOT NULL,
  approx_start_ms INTEGER,
  approx_end_ms INTEGER,
  cue_phrases_json TEXT NOT NULL DEFAULT '[]',
  required INTEGER NOT NULL DEFAULT 1 CHECK (required IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (approx_start_ms IS NULL OR approx_start_ms >= 0),
  CHECK (approx_end_ms IS NULL OR approx_end_ms >= 0),
  CHECK (approx_end_ms IS NULL OR approx_start_ms IS NULL OR approx_end_ms > approx_start_ms),
  UNIQUE (program_profile_id, expected_order)
);

CREATE TABLE IF NOT EXISTS training_episodes (
  id TEXT PRIMARY KEY,
  program_profile_id TEXT NOT NULL REFERENCES program_profiles(id) ON DELETE CASCADE,
  episode_title TEXT NOT NULL,
  local_video_path TEXT NOT NULL DEFAULT '',
  episode_date TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER,
  transcript_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS training_clips (
  id TEXT PRIMARY KEY,
  training_episode_id TEXT NOT NULL REFERENCES training_episodes(id) ON DELETE CASCADE,
  program_profile_id TEXT NOT NULL REFERENCES program_profiles(id) ON DELETE CASCADE,
  section_id TEXT REFERENCES program_sections(id) ON DELETE SET NULL,
  start_ms INTEGER NOT NULL CHECK (start_ms >= 0),
  end_ms INTEGER NOT NULL CHECK (end_ms > start_ms),
  title TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  approval_state TEXT NOT NULL DEFAULT 'approved' CHECK (approval_state IN ('approved', 'rejected', 'needs_review')),
  approval_source TEXT NOT NULL DEFAULT 'human',
  evidence_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS source_videos (
  id TEXT PRIMARY KEY,
  program_profile_id TEXT REFERENCES program_profiles(id) ON DELETE SET NULL,
  local_video_path TEXT NOT NULL UNIQUE,
  file_hash TEXT NOT NULL DEFAULT '',
  file_size_bytes INTEGER,
  duration_ms INTEGER,
  detected_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'detected',
  metadata_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS automation_jobs (
  id TEXT PRIMARY KEY,
  source_video_id TEXT NOT NULL REFERENCES source_videos(id) ON DELETE CASCADE,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('manual', 'folder_watch')),
  status TEXT NOT NULL DEFAULT 'registered',
  current_stage TEXT NOT NULL DEFAULT 'registered',
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS provider_runs (
  id TEXT PRIMARY KEY,
  automation_job_id TEXT NOT NULL REFERENCES automation_jobs(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'ar',
  provider_job_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued',
  request_json TEXT NOT NULL DEFAULT '{}',
  raw_result_path TEXT NOT NULL DEFAULT '',
  cost_estimate_usd REAL,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transcripts (
  id TEXT PRIMARY KEY,
  automation_job_id TEXT NOT NULL REFERENCES automation_jobs(id) ON DELETE CASCADE,
  provider_run_id TEXT NOT NULL REFERENCES provider_runs(id) ON DELETE CASCADE,
  source_video_id TEXT NOT NULL REFERENCES source_videos(id) ON DELETE CASCADE,
  language TEXT NOT NULL DEFAULT 'ar',
  full_text TEXT NOT NULL DEFAULT '',
  raw_json_path TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transcript_segments (
  id TEXT PRIMARY KEY,
  transcript_id TEXT NOT NULL REFERENCES transcripts(id) ON DELETE CASCADE,
  start_ms INTEGER NOT NULL CHECK (start_ms >= 0),
  end_ms INTEGER NOT NULL CHECK (end_ms > start_ms),
  text TEXT NOT NULL,
  speaker_id TEXT,
  confidence REAL,
  provider_segment_id TEXT
);

CREATE TABLE IF NOT EXISTS clip_candidates (
  id TEXT PRIMARY KEY,
  automation_job_id TEXT NOT NULL REFERENCES automation_jobs(id) ON DELETE CASCADE,
  transcript_id TEXT NOT NULL REFERENCES transcripts(id) ON DELETE CASCADE,
  program_profile_id TEXT REFERENCES program_profiles(id) ON DELETE SET NULL,
  section_id TEXT REFERENCES program_sections(id) ON DELETE SET NULL,
  start_ms INTEGER NOT NULL CHECK (start_ms >= 0),
  end_ms INTEGER NOT NULL CHECK (end_ms > start_ms),
  title TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  confidence REAL NOT NULL DEFAULT 0 CHECK (confidence >= 0 AND confidence <= 1),
  status TEXT NOT NULL DEFAULT 'suggested' CHECK (status IN ('suggested', 'approved', 'rejected', 'render_queued', 'rendered', 'scheduled', 'published')),
  source_model TEXT NOT NULL DEFAULT '',
  evidence_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS render_jobs (
  id TEXT PRIMARY KEY,
  clip_candidate_id TEXT NOT NULL REFERENCES clip_candidates(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued',
  output_path TEXT NOT NULL DEFAULT '',
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS telegram_schedules (
  id TEXT PRIMARY KEY,
  render_job_id TEXT REFERENCES render_jobs(id) ON DELETE SET NULL,
  clip_candidate_id TEXT NOT NULL REFERENCES clip_candidates(id) ON DELETE CASCADE,
  target_channel_type TEXT NOT NULL DEFAULT 'backup' CHECK (target_channel_type IN ('backup', 'official')),
  chat_id TEXT NOT NULL,
  scheduled_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting',
  caption TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS telegram_publications (
  id TEXT PRIMARY KEY,
  telegram_schedule_id TEXT NOT NULL REFERENCES telegram_schedules(id) ON DELETE CASCADE,
  telegram_message_id TEXT NOT NULL DEFAULT '',
  forwarded_to_official INTEGER NOT NULL DEFAULT 0 CHECK (forwarded_to_official IN (0, 1)),
  forwarded_at TEXT,
  status TEXT NOT NULL DEFAULT 'published_to_backup',
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS automation_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  automation_job_id TEXT REFERENCES automation_jobs(id) ON DELETE SET NULL,
  level TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('debug', 'info', 'warning', 'error')),
  message TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_program_sections_profile ON program_sections(program_profile_id, expected_order);
CREATE INDEX IF NOT EXISTS idx_training_clips_profile ON training_clips(program_profile_id, approval_state);
CREATE INDEX IF NOT EXISTS idx_source_videos_status ON source_videos(status, detected_at);
CREATE INDEX IF NOT EXISTS idx_automation_jobs_status ON automation_jobs(status, current_stage);
CREATE INDEX IF NOT EXISTS idx_provider_runs_job ON provider_runs(automation_job_id, provider_id);
CREATE INDEX IF NOT EXISTS idx_transcript_segments_time ON transcript_segments(transcript_id, start_ms, end_ms);
CREATE INDEX IF NOT EXISTS idx_clip_candidates_status ON clip_candidates(status, confidence);
CREATE INDEX IF NOT EXISTS idx_telegram_schedules_due ON telegram_schedules(status, scheduled_at);

INSERT OR IGNORE INTO automation_settings (id) VALUES (1);
INSERT OR IGNORE INTO schema_migrations (version, name) VALUES (1, 'automation_core_schema');
