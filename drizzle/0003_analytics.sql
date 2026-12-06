CREATE TABLE traffic_events (
 id INTEGER PRIMARY KEY,
 created_at TEXT NOT NULL,
 day TEXT NOT NULL,
 path TEXT NOT NULL,
 method TEXT NOT NULL,
 status INTEGER NOT NULL,
 duration_ms INTEGER NOT NULL,
 visitor TEXT NOT NULL,
 device TEXT NOT NULL
);
CREATE INDEX traffic_events_day ON traffic_events(day);
