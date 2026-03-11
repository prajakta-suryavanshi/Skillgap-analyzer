import express, { Request, Response } from "express";
import path from "path";
import multer from "multer";
import mammoth from "mammoth";
import Database from "better-sqlite3";
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const pdf = require('pdf-parse');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const db = new Database("database.sqlite");

interface MulterRequest extends Request {
  file?: Express.Multer.File;
}

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    password TEXT,
    name TEXT,
    education TEXT,
    branch TEXT,
    career_interest TEXT
  );

  CREATE TABLE IF NOT EXISTS analyses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    job_role TEXT,
    resume_text TEXT,
    analysis_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    skill_name TEXT,
    status TEXT DEFAULT 'Learning',
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

app.use(express.json({ limit: '10mb' }));

const upload = multer({ storage: multer.memoryStorage() });

// Auth Endpoints (Simplified for demo)
app.post("/api/auth/signup", (req, res) => {
  const { email, password, name } = req.body;
  try {
    const stmt = db.prepare("INSERT INTO users (email, password, name) VALUES (?, ?, ?)");
    const info = stmt.run(email, password, name);
    res.json({ id: info.lastInsertRowid, email, name });
  } catch (e) {
    res.status(400).json({ error: "User already exists" });
  }
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare("SELECT * FROM users WHERE email = ? AND password = ?").get(email, password);
  if (user) {
    res.json(user);
  } else {
    res.status(401).json({ error: "Invalid credentials" });
  }
});

app.post("/api/user/profile", (req, res) => {
    const { id, education, branch, career_interest } = req.body;
    db.prepare("UPDATE users SET education = ?, branch = ?, career_interest = ? WHERE id = ?")
      .run(education, branch, career_interest, id);
    res.json({ success: true });
});

// Resume Parsing Endpoint
app.post("/api/parse-resume", upload.single("file"), async (req: MulterRequest, res: Response) => {
  if (!req.file) return res.status(400).send("No file uploaded.");
  
  let text = "";
  try {
    if (req.file.mimetype === "application/pdf") {
      const data = await pdf(req.file.buffer);
      text = data.text;
    } else if (req.file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const data = await mammoth.extractRawText({ buffer: req.file.buffer });
      text = data.value;
    } else {
      // For images, we'll send the base64 to Gemini on the frontend
      return res.json({ type: "image", data: req.file.buffer.toString("base64") });
    }
    res.json({ type: "text", text });
  } catch (error) {
    console.error("Parse error:", error);
    res.status(500).json({ error: "Failed to parse file" });
  }
});

// Analysis Storage
app.post("/api/save-analysis", (req, res) => {
    const { user_id, job_role, resume_text, analysis_json } = req.body;
    const stmt = db.prepare("INSERT INTO analyses (user_id, job_role, resume_text, analysis_json) VALUES (?, ?, ?, ?)");
    const info = stmt.run(user_id, job_role, resume_text, JSON.stringify(analysis_json));
    res.json({ id: info.lastInsertRowid });
});

app.get("/api/analyses/:userId", (req, res) => {
    const analyses = db.prepare("SELECT * FROM analyses WHERE user_id = ? ORDER BY created_at DESC").all(req.params.userId);
    res.json(analyses.map(a => ({ ...a, analysis_json: JSON.parse(a.analysis_json as string) })));
});

// Progress Tracking
app.post("/api/progress", (req, res) => {
    const { user_id, skill_name, status } = req.body;
    const existing = db.prepare("SELECT * FROM progress WHERE user_id = ? AND skill_name = ?").get(user_id, skill_name);
    if (existing) {
        db.prepare("UPDATE progress SET status = ? WHERE user_id = ? AND skill_name = ?").run(status, user_id, skill_name);
    } else {
        db.prepare("INSERT INTO progress (user_id, skill_name, status) VALUES (?, ?, ?)").run(user_id, skill_name, status);
    }
    res.json({ success: true });
});

app.get("/api/progress/:userId", (req, res) => {
    const progress = db.prepare("SELECT * FROM progress WHERE user_id = ?").all(req.params.userId);
    res.json(progress);
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
