CREATE TABLE IF NOT EXISTS pro_sales(id TEXT PRIMARY KEY,customer TEXT,phone TEXT,items TEXT,total INTEGER,cost INTEGER,created TEXT);
CREATE TABLE IF NOT EXISTS pro_contacts(id TEXT PRIMARY KEY,kind TEXT,name TEXT,phone TEXT,address TEXT);
CREATE TABLE IF NOT EXISTS pro_invoices(seq INTEGER PRIMARY KEY AUTOINCREMENT,source TEXT NOT NULL,sourceId TEXT NOT NULL,created TEXT NOT NULL,snapshot TEXT NOT NULL,UNIQUE(source,sourceId));
CREATE TABLE IF NOT EXISTS pro_purchases(id TEXT PRIMARY KEY,supplier TEXT NOT NULL,reference TEXT NOT NULL,items TEXT NOT NULL,total INTEGER NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pro_expenses(id TEXT PRIMARY KEY,label TEXT,amount INTEGER,created TEXT);
CREATE TABLE IF NOT EXISTS pro_service(id TEXT PRIMARY KEY,customer TEXT,phone TEXT,article TEXT,serial TEXT,description TEXT,status TEXT,created TEXT);
CREATE TABLE IF NOT EXISTS pro_movements(id TEXT PRIMARY KEY,product TEXT,qty INTEGER,reason TEXT,created TEXT);
