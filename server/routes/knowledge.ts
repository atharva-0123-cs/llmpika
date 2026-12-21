import { Hono } from "hono";
import { db, type ChunkRow, type DocumentRow } from "../db";
import { chunkText, embedTexts, embeddingsEnabled, searchChunks } from "../rag";
import type {
  KnowledgeChunkResponse,
  KnowledgeDocument,
  KnowledgeDocumentListResponse,
  KnowledgeSearchResponse,
} from "../types";

import { deleteDocumentVectors, insertChunkVector } from "../vector-index";
import { asFiniteNumber, asString, readJsonObject } from "../validation";

const knowledge = new Hono();

const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "markdown",
  "csv",
  "json",
  "jsonl",
  "yaml",
  "yml",
  "toml",
  "xml",
  "html",
  "htm",
  "css",
  "js",
  "jsx",
  "ts",
  "tsx",
  "py",
  "rb",
  "go",
  "rs",
  "java",
  "c",
  "h",
  "cpp",
  "hpp",
  "sql",
  "sh",
  "log",
]);

type DocumentWithChunkCount = DocumentRow & { chunk_count: number };

function toDocument(row: DocumentWithChunkCount): KnowledgeDocument {
  return {
    id: row.id,
    name: row.name,
    mime: row.mime,
    size: row.size,
    chunkCount: row.chunk_count,
    createdAt: row.created_at,
  };
}

function isTextFile(name: string, mime: string): boolean {
  if (mime.startsWith("text/")) return true;
  if (
    mime === "application/json" ||
    mime === "application/xml" ||
    mime === "application/javascript" ||
    mime === "application/x-yaml"
  ) {
    return true;
  }
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  return TEXT_EXTENSIONS.has(extension);
}

knowledge.get("/documents", (c) => {
  const rows = db
    .prepare(
      `SELECT d.*, COUNT(c.id) AS chunk_count
       FROM documents d
       LEFT JOIN chunks c ON c.document_id = d.id
       GROUP BY d.id
       ORDER BY d.created_at DESC`,
    )
    .all() as DocumentWithChunkCount[];
  const response: KnowledgeDocumentListResponse = {
    documents: rows.map(toDocument),
    embeddings: embeddingsEnabled(),
  };
  return c.json(response);
});

knowledge.post("/documents", async (c) => {
  const contentType = c.req.header("content-type") ?? "";
  let name = "";
  let content = "";
  let mime: string | null = null;

  if (contentType.includes("multipart/form-data")) {
    let body: Record<string, string | File | Array<string | File>>;
    try {
      body = await c.req.parseBody();
    } catch {
      return c.json({ error: "Invalid form data" }, 400);
    }
    const file = body.file;
    if (!(file instanceof File)) {
      return c.json({ error: "A file upload is required" }, 400);
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      return c.json({ error: "File is larger than 4 MB" }, 413);
    }
    name = file.name || "Untitled document";
    mime = file.type || null;
    if (!isTextFile(name, file.type)) {
      return c.json(
        {
          error:
            "This file type is not supported yet. Upload text, Markdown, code, CSV, JSON, HTML, or paste text.",
        },
        415,
      );
    }
    content = await file.text();
  } else {
    const body = await readJsonObject(c.req.raw);
    if (!body) return c.json({ error: "Invalid JSON body" }, 400);
    name = asString(body.name)?.trim() || "Pasted note";
    content = asString(body.content) ?? "";
    mime = "text/plain";
    if (new TextEncoder().encode(content).byteLength > MAX_DOCUMENT_BYTES) {
      return c.json({ error: "Document is larger than 4 MB" }, 413);
    }
  }

  if (!content.trim()) {
    return c.json({ error: "Document is empty" }, 400);
  }

  const chunks = chunkText(content);
  if (chunks.length === 0) {
    return c.json({ error: "Document is empty" }, 400);
  }

  const embeddings: Array<number[] | null> = chunks.map(() => null);
  if (embeddingsEnabled()) {
    const batchSize = 16;
    for (let start = 0; start < chunks.length; start += batchSize) {
      const batch = chunks.slice(start, start + batchSize);
      const vectors = await embedTexts(batch);
      if (vectors) {
        vectors.forEach((vector, index) => {
          embeddings[start + index] = vector;
        });
      }
    }
  }

  const id = crypto.randomUUID();
  const now = Date.now();
  const safeName = Array.from(name)
    .filter((character) => character.charCodeAt(0) >= 32)
    .join("")
    .slice(0, 200);

  const insert = db.transaction(() => {
    db.prepare(
      `INSERT INTO documents (id, name, mime, size, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(id, safeName, mime, content.length, now);

    const insertChunk = db.prepare(
      `INSERT INTO chunks
        (id, document_id, document_name, ordinal, content, embedding, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );

    chunks.forEach((chunk, ordinal) => {
      const chunkId = crypto.randomUUID();
      const embedding = embeddings[ordinal];
      const inserted = insertChunk.run(
        chunkId,
        id,
        safeName,
        ordinal,
        chunk,
        embedding ? JSON.stringify(embedding) : null,
        now,
      );
      insertChunkVector(Number(inserted.lastInsertRowid), embedding);
    });
  });
  insert();

  const row = db
    .prepare("SELECT * FROM documents WHERE id = ?")
    .get(id) as DocumentRow;
  const response = toDocument({ ...row, chunk_count: chunks.length });
  return c.json(response, 201);
});

knowledge.delete("/documents/:id", (c) => {
  const id = c.req.param("id");
  const remove = db.transaction(() => {
    deleteDocumentVectors(id);
    db.prepare("DELETE FROM documents WHERE id = ?").run(id);
  });
  remove();
  return c.body(null, 204);
});

knowledge.post("/search", async (c) => {
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error: "Invalid JSON body" }, 400);
  const query = asString(body.query)?.trim();
  if (!query) {
    const empty: KnowledgeSearchResponse = { chunks: [] };
    return c.json(empty);
  }
  const limit = asFiniteNumber(body.limit) ?? 5;
  const chunks = await searchChunks(query, limit);
  const response: KnowledgeSearchResponse = {
    chunks: chunks.map((chunk) => ({
      ...chunk,
      content: chunk.content.slice(0, 2000),
    })),
  };
  return c.json(response);
});

knowledge.get("/chunks/:id", (c) => {
  const row = db
    .prepare("SELECT * FROM chunks WHERE id = ?")
    .get(c.req.param("id")) as ChunkRow | undefined;
  if (!row) return c.json({ error: "Chunk not found" }, 404);
  const response: KnowledgeChunkResponse = {
    id: row.id,
    documentId: row.document_id,
    documentName: row.document_name,
    content: row.content,
    ordinal: row.ordinal,
  };
  return c.json(response);
});

export { knowledge };
