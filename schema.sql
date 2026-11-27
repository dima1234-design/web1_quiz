PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'admin')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS instructors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  specialty TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workshops (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  room TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity >= 0),
  instructor_id INTEGER,
  FOREIGN KEY (instructor_id) REFERENCES instructors(id)
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT NOT NULL UNIQUE,
  workshop_id INTEGER NOT NULL,
  student_name TEXT NOT NULL,
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (workshop_id) REFERENCES workshops(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

INSERT OR IGNORE INTO instructors (id, name, specialty) VALUES
  (1, 'Nadia Khoury', 'Audio & Podcasting'),
  (2, 'Tarek Mansour', 'Portrait & Studio Photography'),
  (3, 'Rima Haddad', 'Digital Illustration');

INSERT OR IGNORE INTO workshops (id, title, room, capacity, instructor_id) VALUES
  (1, 'Podcast Recording', 'Studio A', 2, 1),
  (2, 'Portrait Photography', 'Lab 2', 1, 2),
  (3, 'Digital Illustration', 'Lab 4', 0, 3);