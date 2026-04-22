import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../src/app.js';
import { openDatabase, type DB } from '../src/db.js';

export type IntegrationHarness = {
  baseUrl: string;
  server: Server;
  db: DB;
  dbDir: string;
  close: () => Promise<void>;
};

export async function startHarness(): Promise<IntegrationHarness> {
  const dbDir = mkdtempSync(path.join(tmpdir(), 'anya-it-'));
  const dbPath = path.join(dbDir, 'anya.db');
  const db = openDatabase(dbPath);
  const { app } = createApp({ db, staticDir: null, openapiPath: null });

  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const close = async (): Promise<void> => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    rmSync(dbDir, { recursive: true, force: true });
  };

  return { baseUrl, server, db, dbDir, close };
}

export async function req(
  baseUrl: string,
  path: string,
  init?: RequestInit,
): Promise<{ status: number; body: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : undefined;
  return { status: res.status, body };
}
