ALTER TABLE products ADD COLUMN meta TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
CREATE TABLE transfers(id TEXT PRIMARY KEY);
