import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import Database from "better-sqlite3";
import { z } from "zod";
import fs from "fs";

// Initialize Database
const db = new Database("lf_translate.db");

// Initial table creation
db.exec(`
  CREATE TABLE IF NOT EXISTS translation_memory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    target TEXT NOT NULL,
    source_lang TEXT NOT NULL,
    target_lang TEXT NOT NULL,
    context TEXT,
    embedding TEXT,
    status TEXT DEFAULT 'pending',
    last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source, source_lang, target_lang)
  );

  CREATE TABLE IF NOT EXISTS rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lang TEXT NOT NULL,
    rule TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS agent_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent TEXT NOT NULL,
    action TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Migration for existing databases
const tableInfo = db.prepare("PRAGMA table_info(translation_memory)").all();
const columns = tableInfo.map((c: any) => c.name);

if (!columns.includes("status")) {
  db.exec("ALTER TABLE translation_memory ADD COLUMN status TEXT DEFAULT 'pending'");
}
if (!columns.includes("last_updated")) {
  db.exec("ALTER TABLE translation_memory ADD COLUMN last_updated DATETIME DEFAULT CURRENT_TIMESTAMP");
}
if (!columns.includes("embedding")) {
  db.exec("ALTER TABLE translation_memory ADD COLUMN embedding TEXT");
}

// Initialize Gemini
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
});

function cosineSimilarity(vecA: number[], vecB: number[]) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dotProduct = 0;
  let mA = 0;
  let mB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    mA += vecA[i] * vecA[i];
    mB += vecB[i] * vecB[i];
  }
  return dotProduct / (Math.sqrt(mA) * Math.sqrt(mB));
}

async function getEmbeddings(texts: string[]) {
  try {
    const result = await ai.models.embedContent({
      model: 'gemini-embedding-2-preview',
      contents: texts
    });
    // result.embeddings is an array of Embedding objects wrapper
    return (result.embeddings || []).map(e => e.values);
  } catch (err) {
    console.error("Embedding error:", err);
    return texts.map(() => []);
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "50mb" }));

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // TM Endpoints
  app.get("/api/tm", (req, res) => {
    const entries = db.prepare("SELECT * FROM translation_memory ORDER BY last_updated DESC").all();
    res.json(entries);
  });

  app.post("/api/tm/status/:id", (req, res) => {
    const { status } = req.body;
    db.prepare("UPDATE translation_memory SET status = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?").run(status, req.params.id);
    res.json({ success: true });
  });

  app.post("/api/tm/bulk-status", (req, res) => {
    const { ids, status } = req.body;
    try {
      const stmt = db.prepare("UPDATE translation_memory SET status = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?");
      const transaction = db.transaction((idList) => {
        for (const id of idList) {
          stmt.run(status, id);
        }
      });
      transaction(ids);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/tm/bulk-delete", (req, res) => {
    const { ids } = req.body;
    try {
      const stmt = db.prepare("DELETE FROM translation_memory WHERE id = ?");
      const transaction = db.transaction((idList) => {
        for (const id of idList) {
          stmt.run(id);
        }
      });
      transaction(ids);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/tm/import", async (req, res) => {
    const { entries, source_lang, target_lang } = req.body;
    // entries: [{source: string, target: string}]
    try {
      const texts = entries.map((e: any) => e.source);
      const embeddings = await getEmbeddings(texts);

      const insert = db.prepare(`
        INSERT INTO translation_memory (source, target, source_lang, target_lang, embedding, status, last_updated)
        VALUES (?, ?, ?, ?, ?, 'official', CURRENT_TIMESTAMP)
        ON CONFLICT(source, source_lang, target_lang) DO UPDATE SET
          target = excluded.target,
          embedding = excluded.embedding,
          status = 'official',
          last_updated = CURRENT_TIMESTAMP
      `);

      const transaction = db.transaction((items) => {
        for (let i = 0; i < items.length; i++) {
          const embArr = embeddings[i];
          const emb = (embArr && embArr.length > 0) ? JSON.stringify(embArr) : null;
          insert.run(items[i].source, items[i].target, source_lang, target_lang, emb);
        }
      });

      transaction(entries);
      res.json({ success: true, count: entries.length });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/tm/:id", (req, res) => {
    try {
      db.prepare("DELETE FROM translation_memory WHERE id = ?").run(req.params.id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/tm/merge", (req, res) => {
    const { winnerId, loserId } = req.body;
    try {
      db.prepare("DELETE FROM translation_memory WHERE id = ?").run(loserId);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/tm/health", (req, res) => {
    // 1. Inconsistencies (Broader: Identical source across variants OR Case variations in same variant)
    const inconsistencies = db.prepare(`
      SELECT 
        a.id as id1, a.source as s1, a.target as t1, a.source_lang as sl1, a.status as st1,
        b.id as id2, b.source as s2, b.target as t2, b.source_lang as sl2, b.status as st2,
        a.target_lang
      FROM translation_memory a
      JOIN translation_memory b ON 
        (
          (a.source = b.source AND a.target_lang = b.target_lang AND a.id < b.id) -- Exact identical source string
          OR
          (LOWER(TRIM(a.source)) = LOWER(TRIM(b.source)) AND a.source_lang = b.source_lang AND a.target_lang = b.target_lang AND a.id < b.id) -- Near-identical variant
        )
        AND a.target != b.target
    `).all();

    // 2. Semantic near-duplicates (High similarity, different source text)
    const allEntries = db.prepare("SELECT id, source, target, embedding, source_lang, target_lang FROM translation_memory WHERE embedding IS NOT NULL").all();
    const nearDuplicates: any[] = [];
    
    for (let i = 0; i < allEntries.length; i++) {
      for (let j = i + 1; j < allEntries.length; j++) {
        const e1 = allEntries[i] as any;
        const e2 = allEntries[j] as any;
        
        if (e1.source_lang !== e2.source_lang || e1.target_lang !== e2.target_lang) continue;
        if (e1.source === e2.source) continue; 

        try {
          const sim = cosineSimilarity(JSON.parse(e1.embedding), JSON.parse(e2.embedding));
          if (sim > 0.95 && sim < 1.0) { 
            nearDuplicates.push({
              id1: e1.id, s1: e1.source, t1: e1.target,
              id2: e2.id, s2: e2.source, t2: e2.target,
              similarity: sim.toFixed(4)
            });
          }
        } catch(e) {}
      }
    }

    // 3. Copy-Paste Errors (Source equals Target while languages differ)
    const copyPasteErrors = db.prepare(`
      SELECT id, source, target, source_lang, target_lang
      FROM translation_memory
      WHERE source = target 
        AND source_lang != target_lang
        AND LENGTH(source) > 3 
    `).all();

    // 4. Integrity Checks (Casing, Punctuation, Whitespace)
    const integrityIssues: any[] = [];
    const allForIntegrity = db.prepare("SELECT id, source, target, source_lang, target_lang FROM translation_memory").all();
    
    allForIntegrity.forEach((entry: any) => {
      const issues: string[] = [];
      const s = entry.source.trim();
      const t = entry.target.trim();

      // Punctuation mismatch
      const punc = [".", "!", "?", ":", ";"];
      punc.forEach(p => {
        if (s.endsWith(p) && !t.endsWith(p)) issues.push(`Missing trailing "${p}"`);
        if (!s.endsWith(p) && t.endsWith(p)) issues.push(`Unexpected trailing "${p}"`);
      });

      // Casing mismatch (Simple check for first letter)
      if (s.length > 0 && t.length > 0) {
        const sFirst = s[0];
        const tFirst = t[0];
        const sIsCap = sFirst === sFirst.toUpperCase() && sFirst !== sFirst.toLowerCase();
        const tIsCap = tFirst === tFirst.toUpperCase() && tFirst !== tFirst.toLowerCase();
        if (sIsCap && !tIsCap) issues.push("Inconsistent capitalization (Source is capitalized, Target is not)");
      }

      // Trailing space mismatch
      if (entry.source.endsWith(" ") && !entry.target.endsWith(" ")) issues.push("Missing trailing space");
      if (!entry.source.endsWith(" ") && entry.target.endsWith(" ")) issues.push("Unexpected trailing space");

      if (issues.length > 0) {
        integrityIssues.push({
          ...entry,
          issues
        });
      }
    });

    res.json({ inconsistencies, nearDuplicates, copyPasteErrors, integrityIssues });
  });

  app.post("/api/tm/detect", async (req, res) => {
    const { text, expectedLang } = req.body;
    if (!text || text.trim().length < 3) {
      return res.json({ detectedLang: null, isPlaceholder: false, isCorrect: true });
    }
    try {
      const prompt = `
        Analyze the following text: "${text.substring(0, 500)}"
        Supported languages: en-US, en-GB, de-DE, de-CH, fr-FR, fr-CH, it-CH, pt-PT, zh-CN, zh-TW.
        
        1. Identify the most likely language from the supported list or other BCP-47 code.
        2. Is it likely written in ${expectedLang}? 
        3. Is it a placeholder (e.g. {{key}}) or purely non-translatable brand name?
        
        Respond ONLY with a JSON object: {"isCorrect": boolean, "detectedLang": string, "isPlaceholder": boolean}
      `;
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: { 
          responseMimeType: "application/json",
          temperature: 0, // Deterministic
        }
      });
      
      const data = JSON.parse(response.text || "{}");
      res.json(data);
    } catch (err) {
      console.error("Detection error:", err);
      res.status(500).json({ isCorrect: true, detectedLang: expectedLang, isPlaceholder: false });
    }
  });

  app.get("/api/docs/*", async (req, res) => {
    const filePath = req.params[0] || "index.md";
    const fullPath = path.join(process.cwd(), "docs", filePath);
    try {
      if (fs.existsSync(fullPath)) {
        const content = fs.readFileSync(fullPath, "utf-8");
        res.json({ content });
      } else {
        res.status(404).json({ error: "File not found" });
      }
    } catch (err) {
      res.status(500).json({ error: "Could not read doc file" });
    }
  });

  app.post("/api/tm", async (req, res) => {
    const { source, target, source_lang, target_lang, context } = req.body;
    try {
      const embeddings = await getEmbeddings([source]);
      const embeddingJson = (embeddings[0] && embeddings[0].length > 0) ? JSON.stringify(embeddings[0]) : null;

      // Manual addition starts as 'pending'
      db.prepare(`
        INSERT INTO translation_memory (source, target, source_lang, target_lang, context, embedding, status, last_updated)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP)
        ON CONFLICT(source, source_lang, target_lang) DO UPDATE SET
          target = excluded.target,
          status = 'pending',
          last_updated = CURRENT_TIMESTAMP
      `).run(source, target, source_lang, target_lang, context, embeddingJson);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Rules Endpoints
  app.get("/api/rules", (req, res) => {
    const rules = db.prepare("SELECT * FROM rules").all();
    res.json(rules);
  });

  app.post("/api/rules", (req, res) => {
    const { lang, rule } = req.body;
    db.prepare("INSERT INTO rules (lang, rule) VALUES (?, ?)").run(lang, rule);
    res.json({ success: true });
  });

  app.delete("/api/rules/:id", (req, res) => {
    db.prepare("DELETE FROM rules WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Translation Engine
  app.post("/api/translate", async (req, res) => {
    const { jsonContent, targetLang, sourceLang, agentName } = req.body;

    if (!jsonContent || !targetLang) {
      return res.status(400).json({ error: "Missing content or target language" });
    }

    try {
      const sourceData = typeof jsonContent === "string" ? JSON.parse(jsonContent) : jsonContent;
      const translatedData: any = {};
      const stats = { tmHits: 0, aiTranslations: 0 };

      // Get rules for context
      const rules = db.prepare("SELECT rule FROM rules WHERE lang = ? OR lang = 'all'").all(targetLang);
      const ruleText = rules.map((r: any) => r.rule).join("\n");

      // Extract all keys and values to translate
      const tasks: { path: string[]; value: string }[] = [];
      const walk = (obj: any, path: string[]) => {
        for (const key in obj) {
          if (typeof obj[key] === "object") {
            walk(obj[key], [...path, key]);
          } else {
            tasks.push({ path: [...path, key], value: obj[key] });
          }
        }
      };
      walk(sourceData, []);

      // Batch process translations
      const output: any = JSON.parse(JSON.stringify(sourceData));
      
      // Step 1: Check TM (Priority: Official > Approved)
      const pendingAI: { path: string[]; value: string }[] = [];
      for (const task of tasks) {
        const tmMatch = db.prepare(`
          SELECT target FROM translation_memory 
          WHERE source = ? AND source_lang = ? AND target_lang = ?
          AND status IN ('official', 'approved')
          ORDER BY CASE WHEN status = 'official' THEN 1 ELSE 2 END ASC
          LIMIT 1
        `).get(task.value, sourceLang || "en-US", targetLang);

        if (tmMatch) {
          setDeepValue(output, task.path, (tmMatch as any).target);
          stats.tmHits++;
        } else {
          pendingAI.push(task);
        }
      }

      // Step 2: Check Semantic TM matches for pending items (Only Approved/Official)
      const stillPending: { path: string[]; value: string }[] = [];
      if (pendingAI.length > 0) {
        const tmEntries = db.prepare(`
          SELECT source, target, embedding, status FROM translation_memory 
          WHERE source_lang = ? AND target_lang = ? 
          AND embedding IS NOT NULL
          AND status IN ('official', 'approved')
          ORDER BY CASE WHEN status = 'official' THEN 1 ELSE 2 END ASC
        `).all(sourceLang || "en-US", targetLang);

        if (tmEntries.length > 0) {
          const sourceEmbeddings = await getEmbeddings(pendingAI.map(p => p.value));
          for (let i = 0; i < pendingAI.length; i++) {
            const task = pendingAI[i];
            const taskEmbedding = sourceEmbeddings[i];
            
            if (!taskEmbedding || taskEmbedding.length === 0) {
              stillPending.push(task);
              continue;
            }

            let bestMatch: any = null;
            let bestScore = 0;

            for (const entry of tmEntries) {
              try {
                const entryEmbedding = JSON.parse((entry as any).embedding);
                const score = cosineSimilarity(taskEmbedding, entryEmbedding);
                if (score > bestScore) {
                  bestScore = score;
                  bestMatch = entry;
                }
              } catch(e) {}
            }

            if (bestScore > 0.88) { // Aggressive threshold for high confidence semantic match
              setDeepValue(output, task.path, (bestMatch as any).target);
              stats.tmHits++;
            } else {
              stillPending.push(task);
            }
          }
        } else {
          stillPending.push(...pendingAI);
        }
      }

      // Step 3: Use AI for items that failed both exact and semantic TM
      if (stillPending.length > 0) {
        const chunkSize = 40; // Increased chunk size for better throughput
        const chunks = [];
        for (let i = 0; i < stillPending.length; i += chunkSize) {
          chunks.push(stillPending.slice(i, i + chunkSize));
        }

        // Process chunks in parallel (max 5 at a time to stay safe)
        const processChunk = async (chunk: { path: string[]; value: string }[]) => {
          const chunkMap = chunk.map((c, idx) => `[ID:${idx}] "${c.value}"`).join("\n");

          const prompt = `
            Act as a professional localizer. Translate the following key-value pairs from ${sourceLang || "en-US"} to ${targetLang}.
            
            RULES_TO_ENFORCE:
            ${ruleText || "Standard localization best practices."}
            
            OUTPUT_FORMAT:
            Return ONLY a JSON array of strings, where each entry matches the [ID:x] order.
            
            INPUT_DATA:
            ${chunkMap}
          `;

          const result = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: prompt,
            config: {
              responseMimeType: "application/json",
            }
          });

          const translations = JSON.parse(result.text || "[]");
          if (Array.isArray(translations)) {
            const chunkEmbeddings = await getEmbeddings(chunk.map(c => c.value));

            translations.forEach((t: string, idx: number) => {
              if (chunk[idx]) {
                setDeepValue(output, chunk[idx].path, t);
                
                const embedding = chunkEmbeddings[idx] && chunkEmbeddings[idx].length > 0 
                  ? JSON.stringify(chunkEmbeddings[idx]) 
                  : null;

                db.prepare(`
                  INSERT OR IGNORE INTO translation_memory (source, target, source_lang, target_lang, embedding, status)
                  VALUES (?, ?, ?, ?, ?, 'pending')
                `).run(chunk[idx].value, t, sourceLang || "en-US", targetLang, embedding);
                stats.aiTranslations++;
              }
            });
          }
        };

        // Batch the parallel execution to avoid hitting rate limits too hard
        const parallelLimit = 5;
        for (let i = 0; i < chunks.length; i += parallelLimit) {
          const batch = chunks.slice(i, i + parallelLimit).map(chunk => processChunk(chunk));
          await Promise.all(batch);
        }
      }

      // Log agent action
      db.prepare("INSERT INTO agent_logs (agent, action) VALUES (?, ?)").run(
        agentName || "Unknown Agent",
        `Translated file to ${targetLang}. TM Hits: ${stats.tmHits}, AI: ${stats.aiTranslations}`
      );

      res.json({ translated: output, stats });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/logs", (req, res) => {
    const logs = db.prepare("SELECT * FROM agent_logs ORDER BY timestamp DESC LIMIT 100").all();
    res.json(logs);
  });

  // Vite middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Linguistic Forge server running on http://localhost:${PORT}`);
  });
}

function setDeepValue(obj: any, path: string[], value: any) {
  let current = obj;
  for (let i = 0; i < path.length - 1; i++) {
    current = current[path[i]];
  }
  current[path[path.length - 1]] = value;
}

startServer();
