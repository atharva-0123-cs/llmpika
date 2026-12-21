import * as sqliteVec from "sqlite-vec";
import { db } from "./db";
import { isNumberArray } from "./validation";

type StoredVectorRow = {
  rowid: number;
  embedding: string;
};

type VectorRowId = {
  rowid: number;
};

type VectorMatchRow = {
  id: string;
  document_id: string;
  document_name: string;
  content: string;
  distance: number;
};

let vectorIndexAvailable = false;

try {
  sqliteVec.load(db);
  vectorIndexAvailable = true;
} catch (error) {
  console.warn("[pika] sqlite-vec unavailable; vector search disabled:", error);
}

function vectorTableName(dimensions: number): string {
  return `chunk_vectors_${dimensions}`;
}

function tableExists(name: string): boolean {
  const row = db
    .prepare(
      "SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?",
    )
    .get(name) as { found: number } | undefined;
  return Boolean(row);
}

function vectorTables(): string[] {
  const rows = db
    .prepare(
      `SELECT name FROM sqlite_master
       WHERE type = 'table'
         AND name LIKE 'chunk_vectors_%'
         AND sql LIKE 'CREATE VIRTUAL TABLE%'`,
    )
    .all() as Array<{ name: string }>;
  return rows.map((row) => row.name);
}

export function ensureVectorTable(dimensions: number): string | null {
  if (
    !vectorIndexAvailable ||
    !Number.isInteger(dimensions) ||
    dimensions <= 0
  ) {
    return null;
  }
  const name = vectorTableName(dimensions);
  if (!tableExists(name)) {
    db.exec(
      `CREATE VIRTUAL TABLE ${name} USING vec0(embedding float[${dimensions}] distance_metric=cosine)`,
    );
  }
  return name;
}

function insertVector(table: string, rowid: number, embedding: number[]): void {
  db.prepare(`DELETE FROM ${table} WHERE rowid = ?`).run(BigInt(rowid));
  db.prepare(`INSERT INTO ${table}(rowid, embedding) VALUES (?, ?)`).run(
    BigInt(rowid),
    new Float32Array(embedding),
  );
}

export function insertChunkVector(
  rowid: number,
  embedding: number[] | null,
): void {
  if (!embedding || embedding.length === 0) return;
  try {
    const table = ensureVectorTable(embedding.length);
    if (!table) return;
    insertVector(table, rowid, embedding);
  } catch (error) {
    console.warn("[pika] vector index insert failed:", error);
  }
}

export function deleteChunkVectors(rowids: readonly number[]): void {
  if (!vectorIndexAvailable || rowids.length === 0) return;
  const tables = vectorTables();
  if (tables.length === 0) return;

  try {
    for (const table of tables) {
      const remove = db.prepare(`DELETE FROM ${table} WHERE rowid = ?`);
      for (const rowid of rowids) {
        remove.run(BigInt(rowid));
      }
    }
  } catch (error) {
    console.warn("[pika] vector index delete failed:", error);
  }
}

export function deleteDocumentVectors(documentId: string): void {
  const rows = db
    .prepare("SELECT rowid FROM chunks WHERE document_id = ?")
    .all(documentId) as VectorRowId[];
  deleteChunkVectors(rows.map((row) => row.rowid));
}

export function searchChunkVectors(
  queryVector: number[],
  limit: number,
): Array<{
  id: string;
  documentId: string;
  documentName: string;
  content: string;
  score: number;
}> {
  if (
    !vectorIndexAvailable ||
    queryVector.length === 0 ||
    !Number.isInteger(limit) ||
    limit <= 0
  ) {
    return [];
  }
  const table = vectorTableName(queryVector.length);
  if (!tableExists(table)) return [];

  try {
    const rows = db
      .prepare(
        `SELECT c.id, c.document_id, c.document_name, c.content, v.distance
         FROM ${table} v
         JOIN chunks c ON c.rowid = v.rowid
         WHERE v.embedding MATCH ? AND k = ?
         ORDER BY v.distance`,
      )
      .all(new Float32Array(queryVector), limit) as VectorMatchRow[];

    return rows.map((row) => ({
      id: row.id,
      documentId: row.document_id,
      documentName: row.document_name,
      content: row.content,
      score: 1 - row.distance,
    }));
  } catch (error) {
    console.warn("[pika] vector search failed:", error);
    return [];
  }
}

function initializeVectorIndex(): void {
  if (!vectorIndexAvailable) return;

  try {
    const rows = db
      .prepare(
        "SELECT rowid, embedding FROM chunks WHERE embedding IS NOT NULL",
      )
      .all() as StoredVectorRow[];
    if (rows.length === 0) return;

    const entriesByDimension = new Map<
      number,
      Array<{ rowid: number; embedding: number[] }>
    >();
    for (const row of rows) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(row.embedding);
      } catch {
        continue;
      }
      if (!isNumberArray(parsed) || parsed.length === 0) continue;
      const entries = entriesByDimension.get(parsed.length) ?? [];
      entries.push({ rowid: row.rowid, embedding: parsed });
      entriesByDimension.set(parsed.length, entries);
    }

    for (const [dimensions, entries] of entriesByDimension) {
      const table = ensureVectorTable(dimensions);
      if (!table) continue;
      const existingRows = db
        .prepare(`SELECT rowid FROM ${table}`)
        .all() as VectorRowId[];
      const existing = new Set(existingRows.map((row) => row.rowid));
      const run = db.transaction(() => {
        for (const entry of entries) {
          if (existing.has(entry.rowid)) continue;
          insertVector(table, entry.rowid, entry.embedding);
        }
      });
      run();
    }
  } catch (error) {
    console.warn("[pika] vector index initialization failed:", error);
  }
}

initializeVectorIndex();
