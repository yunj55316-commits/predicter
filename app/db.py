import sqlite3, os
DB=os.getenv("DB_PATH","football_intel.db")
def connect():
    c=sqlite3.connect(DB); c.row_factory=sqlite3.Row; return c
def init():
    with connect() as c:
        c.executescript('''
        CREATE TABLE IF NOT EXISTS matches(
        id TEXT PRIMARY KEY,date TEXT,competition TEXT,home_team TEXT,away_team TEXT,
        home_goals INTEGER,away_goals INTEGER,status TEXT,source TEXT,fetched_at TEXT);
        CREATE TABLE IF NOT EXISTS predictions(
        id INTEGER PRIMARY KEY AUTOINCREMENT,created_at TEXT,home_team TEXT,away_team TEXT,
        p_home REAL,p_draw REAL,p_away REAL,expected_home REAL,expected_away REAL,model TEXT);
        ''')
