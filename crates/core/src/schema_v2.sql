CREATE TABLE categories (id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES categories(id),
  preset TEXT UNIQUE, name TEXT, color TEXT, sort INTEGER NOT NULL);
CREATE TABLE category_rules (id INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE, pattern TEXT NOT NULL);
CREATE TABLE focuses (id INTEGER PRIMARY KEY, preset TEXT UNIQUE, name TEXT,
  mode TEXT NOT NULL CHECK (mode IN ('allow','deny')), goal_ms INTEGER, deleted_ms INTEGER);
CREATE TABLE focus_apps (focus_id INTEGER NOT NULL REFERENCES focuses(id),
  app_key TEXT NOT NULL REFERENCES apps(app_key), PRIMARY KEY (focus_id, app_key));
CREATE TABLE focus_categories (focus_id INTEGER NOT NULL REFERENCES focuses(id),
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE, PRIMARY KEY (focus_id, category_id));
-- measured and hand-entered time stay apart (spec 7.1); manual_ms is written from plan 3 on
CREATE TABLE focus_days (focus_id INTEGER NOT NULL REFERENCES focuses(id), day TEXT NOT NULL,
  counted_ms INTEGER NOT NULL DEFAULT 0, manual_ms INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (focus_id, day));
ALTER TABLE timer_sessions ADD COLUMN focus_id INTEGER REFERENCES focuses(id);
ALTER TABLE timer_sessions ADD COLUMN focus_name TEXT;

INSERT INTO categories (id, parent_id, preset, name, color, sort) VALUES
  (1, NULL, 'work', NULL, '#2563EB', 1),
  (2, 1, 'programming', NULL, NULL, 2),
  (3, 1, 'documents', NULL, NULL, 3),
  (4, 1, 'design', NULL, NULL, 4),
  (5, 1, 'learning', NULL, NULL, 5),
  (6, NULL, 'communication', NULL, '#D97706', 6),
  (7, NULL, 'entertainment', NULL, '#DB2777', 7),
  (8, 7, 'games', NULL, NULL, 8),
  (9, 7, 'video', NULL, NULL, 9),
  (10, 7, 'social', NULL, NULL, 10);

INSERT INTO category_rules (category_id, pattern) VALUES
  (2, 'Visual Studio'), (2, 'VSCodium'), (2, 'Cursor.exe'), (2, 'IntelliJ'), (2, 'PyCharm'),
  (2, 'WebStorm'), (2, 'CLion'), (2, 'Android Studio'), (2, 'Xcode'), (2, 'Sublime Text'),
  (2, 'Notepad++'), (2, 'Windows Terminal'), (2, 'PowerShell'), (2, 'GitHub'), (2, 'GitLab'),
  (2, 'Stack Overflow'), (2, 'Postman'), (2, 'Docker'), (2, 'localhost'),
  (3, 'Microsoft Word'), (3, 'Microsoft Excel'), (3, 'Microsoft PowerPoint'), (3, 'LibreOffice'),
  (3, 'Google Docs'), (3, 'Google Dokümanlar'), (3, 'Google Sheets'), (3, 'Google E-Tablolar'),
  (3, 'Google Slides'), (3, 'Google Slaytlar'), (3, 'OneNote'), (3, 'Notion'), (3, 'Obsidian'),
  (3, 'Adobe Acrobat'), (3, 'Foxit'), (3, 'SumatraPDF'), (3, 'Zotero'), (3, 'Overleaf'), (3, '.pdf'),
  (4, 'Figma'), (4, 'Photoshop'), (4, 'Illustrator'), (4, 'Blender'), (4, 'GIMP'), (4, 'Inkscape'),
  (4, 'AutoCAD'),
  (5, 'Anki'), (5, 'Khan Academy'), (5, 'Coursera'), (5, 'Udemy'), (5, 'edX'), (5, 'Duolingo'),
  (5, 'Wikipedia'), (5, 'Vikipedi'), (5, 'BTK Akademi'), (5, 'Google Scholar'),
  (5, 'Google Akademik'), (5, 'Google Classroom'), (5, 'Moodle'),
  (6, 'Discord'), (6, 'Slack'), (6, 'WhatsApp'), (6, 'Telegram'), (6, 'Microsoft Teams'),
  (6, 'Zoom Workplace'), (6, 'Zoom Meeting'), (6, 'Outlook'), (6, 'Gmail'), (6, 'Thunderbird'),
  (6, 'Google Meet'),
  (8, 'Steam'), (8, 'Epic Games'), (8, 'Riot Client'), (8, 'League of Legends'), (8, 'VALORANT'),
  (8, 'Minecraft'), (8, 'Roblox'), (8, 'GOG Galaxy'), (8, 'Battle.net'),
  (9, 'YouTube'), (9, 'Netflix'), (9, 'Twitch'), (9, 'Prime Video'), (9, 'Disney+'), (9, 'Spotify'),
  (9, 'VLC'), (9, 'Apple Music'),
  (10, 'Instagram'), (10, 'Facebook'), (10, 'Twitter'), (10, '/ X'), (10, 'Reddit'), (10, 'TikTok'),
  (10, 'Pinterest'), (10, 'Ekşi Sözlük'), (10, 'LinkedIn');

INSERT INTO focuses (id, preset, name, mode, goal_ms) VALUES (1, 'work', NULL, 'allow', NULL);
INSERT INTO focus_categories (focus_id, category_id) VALUES (1, 1);
