CREATE TABLE business_events (
 id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, day TEXT NOT NULL,
 kind TEXT NOT NULL, visitor TEXT NOT NULL DEFAULT '',
 label TEXT NOT NULL DEFAULT '', entity TEXT NOT NULL DEFAULT '',
 platform TEXT NOT NULL DEFAULT '', result_count INTEGER NOT NULL DEFAULT 0,
 flow TEXT NOT NULL DEFAULT ''
);
CREATE INDEX business_events_day_kind ON business_events(day,kind);
CREATE UNIQUE INDEX business_events_flow ON business_events(kind,flow) WHERE flow!='';
CREATE TABLE analytics_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO analytics_metadata VALUES ('business_started_at', strftime('%Y-%m-%dT%H:%M:%fZ','now'));
