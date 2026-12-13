interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success: boolean }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
}

interface RoomRow {
  code: string;
  passcode_hash: string | null;
  project_json: string;
  version: number;
  updated_at: number;
  created_at: number;
}

const PRESENCE_TTL_MS = 25_000;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Room-Passcode, X-Client-Id',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

async function hashPasscode(passcode: string): Promise<string> {
  const data = new TextEncoder().encode(`rogueforge:${passcode.trim()}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function mergeByIdServer<T extends { id?: string; updatedAt?: number }>(
  baseList: T[],
  incList: T[],
  useTimestamp: boolean,
  tombstones?: Record<string, number>,
  prefix?: string
): T[] {
  const out = [...(Array.isArray(baseList) ? baseList : [])];
  const byId = new Map<string, number>();
  out.forEach((item, idx) => {
    if (item && item.id) byId.set(item.id, idx);
  });
  for (const inc of Array.isArray(incList) ? incList : []) {
    if (!inc || !inc.id) continue;
    const idx = byId.get(inc.id);
    if (idx !== undefined) {
      if (useTimestamp && (inc.updatedAt ?? 0) > (out[idx]?.updatedAt ?? 0)) {
        out[idx] = inc;
      }
    } else {
      byId.set(inc.id, out.length);
      out.push(inc);
    }
  }
  if (tombstones && prefix) {
    return out.filter((item) => {
      if (!item || !item.id) return false;
      const delAt = tombstones[`${prefix}${item.id}`] ?? 0;
      return !(delAt > (item.updatedAt ?? 0));
    });
  }
  return out;
}

function mergeStringUnion(a: unknown, b: unknown): string[] {
  const set = new Set<string>();
  for (const list of [a, b]) {
    if (!Array.isArray(list)) continue;
    for (const v of list) {
      const s = String(v || '').trim();
      if (s) set.add(s);
    }
  }
  return Array.from(set);
}

function mergeTombstonesServer(
  a: unknown,
  b: unknown
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const src of [a, b]) {
    if (!src || typeof src !== 'object') continue;
    for (const [k, v] of Object.entries(src as Record<string, unknown>)) {
      if (typeof v === 'number' && v > (out[k] ?? 0)) {
        out[k] = v;
      }
    }
  }
  return out;
}

function mergeProjectsNonDestructiveServer(
  stored: Record<string, unknown>,
  incoming: Record<string, unknown>
): Record<string, unknown> {
  const baseName = String(stored.projectName || '').trim();
  const incName = String(incoming.projectName || '').trim();
  const projectName =
    baseName && baseName !== '未命名项目' ? stored.projectName : incName || stored.projectName;

  const tombstones = mergeTombstonesServer(stored.tombstones, incoming.tombstones);
  const deletedJobSet = new Set(
    Object.entries(tombstones)
      .filter(([k, v]) => k.startsWith('job:') && v > 0)
      .map(([k]) => k.slice(4))
  );

  const mergedJobs = mergeStringUnion(stored.jobs, incoming.jobs).filter(
    (j) => !deletedJobSet.has(j)
  );

  const rawCards = mergeByIdServer(
    (stored.cards as Array<{ id?: string; updatedAt?: number; job?: string }>) ?? [],
    (incoming.cards as Array<{ id?: string; updatedAt?: number; job?: string }>) ?? [],
    true,
    tombstones,
    'card:'
  );
  const cards =
    deletedJobSet.size > 0
      ? rawCards.map((c) =>
          c.job && deletedJobSet.has(c.job.trim())
            ? { ...c, job: undefined }
            : c
        )
      : rawCards;

  return {
    ...stored,
    ...incoming,
    version: 2,
    projectName,
    layout: stored.layout ?? incoming.layout,
    forms: mergeStringUnion(stored.forms, incoming.forms),
    jobs: mergedJobs,
    tombstones,
    classes: mergeByIdServer(
      (stored.classes as Array<{ id?: string }>) ?? [],
      (incoming.classes as Array<{ id?: string }>) ?? [],
      false
    ),
    rarities: mergeByIdServer(
      (stored.rarities as Array<{ id?: string }>) ?? [],
      (incoming.rarities as Array<{ id?: string }>) ?? [],
      false
    ),
    keywords: mergeByIdServer(
      (stored.keywords as Array<{ id?: string }>) ?? [],
      (incoming.keywords as Array<{ id?: string }>) ?? [],
      false
    ),
    effectTemplates: mergeByIdServer(
      (stored.effectTemplates as Array<{ id?: string }>) ?? [],
      (incoming.effectTemplates as Array<{ id?: string }>) ?? [],
      false
    ),
    customFieldDefs: mergeByIdServer(
      (stored.customFieldDefs as Array<{ id?: string }>) ?? [],
      (incoming.customFieldDefs as Array<{ id?: string }>) ?? [],
      false
    ),
    cards,
    events: mergeByIdServer(
      (stored.events as Array<{ id?: string; updatedAt?: number }>) ?? [],
      (incoming.events as Array<{ id?: string; updatedAt?: number }>) ?? [],
      true,
      tombstones,
      'event:'
    ),
    backpackItems: mergeByIdServer(
      (stored.backpackItems as Array<{ id?: string; updatedAt?: number }>) ?? [],
      (incoming.backpackItems as Array<{ id?: string; updatedAt?: number }>) ?? [],
      true,
      tombstones,
      'backpack:'
    ),
    enemies: mergeByIdServer(
      (stored.enemies as Array<{ id?: string; updatedAt?: number }>) ?? [],
      (incoming.enemies as Array<{ id?: string; updatedAt?: number }>) ?? [],
      true,
      tombstones,
      'enemy:'
    ),
    relics: mergeByIdServer(
      (stored.relics as Array<{ id?: string; updatedAt?: number }>) ?? [],
      (incoming.relics as Array<{ id?: string; updatedAt?: number }>) ?? [],
      true,
      tombstones,
      'relic:'
    ),
    updatedAt: Math.max(
      Number(stored.updatedAt) || 0,
      Number(incoming.updatedAt) || 0,
      Date.now()
    ),
  };
}

interface SyncOpServer {
  opId: string;
  clientId: string;
  seq?: number;
  entityType: 'card' | 'event' | 'backpack' | 'enemy' | 'meta';
  entityId: string;
  kind: 'upsert' | 'delete' | 'meta';
  payload?: unknown;
  ts: number;
}

interface RoomOpRow {
  seq: number;
  op_id: string;
  client_id: string;
  entity_type: 'card' | 'event' | 'backpack' | 'enemy' | 'meta';
  entity_id: string;
  kind: 'upsert' | 'delete' | 'meta';
  payload_json: string | null;
  ts: number;
}

const VALID_ENTITY_TYPES = new Set(['card', 'event', 'backpack', 'enemy', 'meta']);
const VALID_OP_KINDS = new Set(['upsert', 'delete', 'meta']);
const META_SYNC_FIELDS = [
  'projectName',
  'forms',
  'jobs',
  'classes',
  'rarities',
  'keywords',
  'effectTemplates',
  'customFieldDefs',
  'layout',
];

function applyOpsToSnapshotServer(
  stored: Record<string, unknown>,
  ops: SyncOpServer[]
): Record<string, unknown> {
  if (!ops || ops.length === 0) return stored;

  const next: Record<string, unknown> = {
    ...stored,
    tombstones: { ...((stored.tombstones as Record<string, number>) ?? {}) },
  };
  let maxTs = Number(stored.updatedAt) || 0;

  const listKeyByType: Record<string, string> = {
    card: 'cards',
    event: 'events',
    backpack: 'backpackItems',
    enemy: 'enemies',
  };

  for (const op of ops) {
    if (!op || !VALID_ENTITY_TYPES.has(op.entityType) || !op.entityId) continue;
    maxTs = Math.max(maxTs, Number(op.ts) || 0);
    const tombstones = (next.tombstones as Record<string, number>) ?? {};

    if (
      op.entityType === 'meta' &&
      op.kind === 'meta' &&
      op.payload &&
      typeof op.payload === 'object'
    ) {
      const patch = op.payload as Record<string, unknown>;
      for (const f of META_SYNC_FIELDS) {
        if (f in patch && patch[f] !== undefined) {
          next[f] = patch[f];
        }
      }
      if (patch.tombstones && typeof patch.tombstones === 'object') {
        const mergedT = { ...tombstones };
        for (const [tk, tv] of Object.entries(patch.tombstones as Record<string, unknown>)) {
          if (typeof tv === 'number' && tv > (mergedT[tk] ?? 0)) {
            mergedT[tk] = tv;
          }
        }
        next.tombstones = mergedT;
        const deletedJobs = new Set(
          Object.entries(mergedT)
            .filter(([k, v]) => k.startsWith('job:') && v > 0)
            .map(([k]) => k.slice(4))
        );
        if (deletedJobs.size > 0) {
          if (Array.isArray(next.jobs)) {
            next.jobs = (next.jobs as string[]).filter((j) => !deletedJobs.has(j));
          }
          if (Array.isArray(next.cards)) {
            next.cards = (next.cards as Array<{ job?: string }>).map((c) =>
              c.job && deletedJobs.has(c.job.trim()) ? { ...c, job: undefined } : c
            );
          }
        }
      }
      continue;
    }

    const listKey = listKeyByType[op.entityType];
    if (!listKey) continue;
    const arr = Array.isArray(next[listKey])
      ? [...(next[listKey] as Array<{ id?: string; updatedAt?: number }>)]
      : [];
    const tombKey = `${op.entityType}:${op.entityId}`;

    if (op.kind === 'upsert' && op.payload && typeof op.payload === 'object') {
      const inc = op.payload as { id?: string; updatedAt?: number };
      const incTs = Number(inc.updatedAt ?? op.ts ?? 0);
      const delAt = tombstones[tombKey] ?? 0;
      if (delAt > incTs) continue;
      if (delAt > 0) delete tombstones[tombKey];

      const idx = arr.findIndex((x) => x && x.id === op.entityId);
      if (idx === -1) {
        arr.push(inc);
      } else if (incTs >= Number(arr[idx]?.updatedAt ?? 0)) {
        arr[idx] = inc;
      }
      next[listKey] = arr;
    } else if (op.kind === 'delete') {
      const delTs = Number(op.ts) || Date.now();
      tombstones[tombKey] = Math.max(tombstones[tombKey] ?? 0, delTs);
      next.tombstones = tombstones;
      next[listKey] = arr.filter((x) => {
        if (!x || x.id !== op.entityId) return true;
        return Number(x.updatedAt ?? 0) > delTs;
      });
    }
  }

  next.version = 2;
  next.updatedAt = Math.max(maxTs, Date.now());
  return next;
}

async function getLatestSeq(db: D1Database, roomCode: string): Promise<number> {
  try {
    const res = await db
      .prepare('SELECT COALESCE(MAX(seq), 0) AS max_seq FROM room_ops WHERE room_code = ?')
      .bind(roomCode)
      .first<{ max_seq: number }>();
    return Number(res?.max_seq ?? 0);
  } catch {
    return 0;
  }
}

async function fetchOpsSince(
  db: D1Database,
  roomCode: string,
  sinceSeq: number,
  excludeClientId?: string
): Promise<{ latestSeq: number; ops: SyncOpServer[] }> {
  try {
    const res = await db
      .prepare(
        'SELECT seq, op_id, client_id, entity_type, entity_id, kind, payload_json, ts FROM room_ops WHERE room_code = ? AND seq > ? ORDER BY seq ASC LIMIT 200'
      )
      .bind(roomCode, sinceSeq)
      .all<RoomOpRow>();
    const rows = res.results ?? [];
    if (rows.length === 0) {
      const latestSeq = Math.max(sinceSeq, await getLatestSeq(db, roomCode));
      return { latestSeq, ops: [] };
    }
    let latestSeq = sinceSeq;
    const ops: SyncOpServer[] = [];
    for (const r of rows) {
      latestSeq = Math.max(latestSeq, Number(r.seq) || 0);
      if (excludeClientId && r.client_id === excludeClientId) continue;
      let payload: unknown = undefined;
      if (r.payload_json) {
        try {
          payload = JSON.parse(r.payload_json);
        } catch {
          payload = undefined;
        }
      }
      ops.push({
        seq: Number(r.seq),
        opId: r.op_id,
        clientId: r.client_id,
        entityType: r.entity_type,
        entityId: r.entity_id,
        kind: r.kind,
        payload,
        ts: Number(r.ts),
      });
    }
    return { latestSeq, ops };
  } catch {
    return { latestSeq: sinceSeq, ops: [] };
  }
}

async function touchPresenceAndCount(
  db: D1Database,
  roomCode: string,
  clientId: string | null,
  now: number
): Promise<number> {
  try {
    const cleanClient = (clientId ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
    if (cleanClient) {
      await db
        .prepare(
          'INSERT OR REPLACE INTO room_presence (room_code, client_id, last_seen) VALUES (?, ?, ?)'
        )
        .bind(roomCode, cleanClient, now)
        .run();
    }
    const cutoff = now - PRESENCE_TTL_MS;
    await db
      .prepare('DELETE FROM room_presence WHERE room_code = ? AND last_seen < ?')
      .bind(roomCode, cutoff)
      .run();
    const res = await db
      .prepare('SELECT COUNT(*) AS cnt FROM room_presence WHERE room_code = ? AND last_seen >= ?')
      .bind(roomCode, cutoff)
      .first<{ cnt: number }>();
    return Math.max(1, Number(res?.cnt ?? 1));
  } catch {
    return 1;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (url.pathname === '/api/health') {
      return json({ ok: true, service: 'rogue-forge-studio' });
    }

    const clientId = request.headers.get('X-Client-Id');

    // DELETE /api/rooms/:code/presence — Leave room cleanly
    const leaveMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9-]+)\/presence$/);
    if (leaveMatch && (request.method === 'DELETE' || request.method === 'POST')) {
      const code = normalizeCode(leaveMatch[1]);
      const bodyClient =
        clientId ||
        url.searchParams.get('clientId') ||
        '';
      const cleanClient = bodyClient.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
      if (cleanClient) {
        try {
          await env.DB.prepare(
            'DELETE FROM room_presence WHERE room_code = ? AND client_id = ?'
          )
            .bind(code, cleanClient)
            .run();
        } catch {
          // ignore
        }
      }
      return json({ ok: true });
    }

    // POST /api/rooms — Create a new collaborative room
    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      try {
        const body = (await request.json()) as {
          code?: string;
          passcode?: string;
          project?: unknown;
        };
        if (!body.project || typeof body.project !== 'object') {
          return json({ error: '缺少项目数据' }, 400);
        }

        const projectStr = JSON.stringify(body.project);
        if (projectStr.length > 2_500_000) {
          return json({ error: '项目体积超过 2.5MB，请精简部分大尺寸图片后再上传' }, 413);
        }

        const passcodeHash = body.passcode?.trim()
          ? await hashPasscode(body.passcode)
          : null;

        let code = body.code ? normalizeCode(body.code) : '';
        if (code && code.length < 3) {
          return json({ error: '自定义房间码至少需要 3 位字母或数字' }, 400);
        }

        const now = Date.now();

        if (code) {
          const existing = await env.DB.prepare(
            'SELECT code FROM rooms WHERE code = ?'
          )
            .bind(code)
            .first<{ code: string }>();
          if (existing) {
            return json({ error: `房间码 ${code} 已被占用，请换一个或直接加入` }, 409);
          }
        } else {
          for (let attempt = 0; attempt < 5; attempt++) {
            const candidate = generateRoomCode();
            const existing = await env.DB.prepare(
              'SELECT code FROM rooms WHERE code = ?'
            )
              .bind(candidate)
              .first<{ code: string }>();
            if (!existing) {
              code = candidate;
              break;
            }
          }
          if (!code) {
            return json({ error: '生成房间码失败，请重试' }, 500);
          }
        }

        await env.DB.prepare(
          'INSERT INTO rooms (code, passcode_hash, project_json, version, updated_at, created_at) VALUES (?, ?, ?, 1, ?, ?)'
        )
          .bind(code, passcodeHash, projectStr, now, now)
          .run();

        const onlineCount = await touchPresenceAndCount(env.DB, code, clientId, now);

        return json({
          code,
          version: 1,
          latestSeq: 0,
          updatedAt: now,
          hasPasscode: Boolean(passcodeHash),
          onlineCount,
        });
      } catch (err) {
        console.error('Create room error:', err);
        return json({ error: '创建房间失败' }, 500);
      }
    }

    // GET / POST /api/rooms/:code/ops — Online-office incremental op-log sync
    const opsMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9-]+)\/ops$/);
    if (opsMatch) {
      const code = normalizeCode(opsMatch[1]);
      const suppliedPass = request.headers.get('X-Room-Passcode') ?? '';
      const cleanClient = (clientId ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
      const now = Date.now();

      const row = await env.DB.prepare(
        'SELECT code, passcode_hash, project_json, version, updated_at FROM rooms WHERE code = ?'
      )
        .bind(code)
        .first<{
          code: string;
          passcode_hash: string | null;
          project_json: string;
          version: number;
          updated_at: number;
        }>();

      if (!row) {
        return json({ error: `未找到房间 ${code}` }, 404);
      }

      if (row.passcode_hash) {
        const hash = suppliedPass ? await hashPasscode(suppliedPass) : '';
        if (hash !== row.passcode_hash) {
          return json({ error: '房间密码不正确', needPasscode: true }, 401);
        }
      }

      if (request.method === 'GET') {
        const since = Math.max(0, Number(url.searchParams.get('since') || 0) || 0);
        const onlineCount = await touchPresenceAndCount(env.DB, code, clientId, now);
        const { latestSeq, ops } = await fetchOpsSince(
          env.DB,
          code,
          since,
          cleanClient || undefined
        );
        return json({
          code: row.code,
          version: row.version,
          updatedAt: row.updated_at,
          onlineCount,
          latestSeq,
          ops,
        });
      }

      if (request.method === 'POST') {
        try {
          const body = (await request.json()) as {
            ops?: SyncOpServer[];
            sinceSeq?: number;
          };
          const rawOps = Array.isArray(body.ops) ? body.ops : [];
          const validOps = rawOps.filter(
            (op) =>
              op &&
              typeof op.opId === 'string' &&
              op.opId.trim().length > 0 &&
              VALID_ENTITY_TYPES.has(op.entityType) &&
              typeof op.entityId === 'string' &&
              op.entityId.length > 0 &&
              VALID_OP_KINDS.has(op.kind)
          );

          const ackOpIds: string[] = [];
          for (const op of validOps) {
            const payloadJson =
              op.payload !== undefined ? JSON.stringify(op.payload) : null;
            await env.DB.prepare(
              'INSERT OR IGNORE INTO room_ops (room_code, op_id, client_id, entity_type, entity_id, kind, payload_json, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            )
              .bind(
                code,
                op.opId.slice(0, 64),
                cleanClient || op.clientId || 'anon',
                op.entityType,
                op.entityId.slice(0, 128),
                op.kind,
                payloadJson,
                Number(op.ts) || now
              )
              .run();
            ackOpIds.push(op.opId);
          }

          let nextVersion = row.version;
          let nextUpdatedAt = row.updated_at;

          if (validOps.length > 0) {
            const storedObj = JSON.parse(row.project_json) as Record<string, unknown>;
            const nextProject = applyOpsToSnapshotServer(storedObj, validOps);
            const projectStr = JSON.stringify(nextProject);
            if (projectStr.length > 2_500_000) {
              return json({ error: '项目体积超过 2.5MB 上限' }, 413);
            }
            nextVersion = row.version + 1;
            nextUpdatedAt = now;
            await env.DB.prepare(
              'UPDATE rooms SET project_json = ?, version = ?, updated_at = ? WHERE code = ?'
            )
              .bind(projectStr, nextVersion, nextUpdatedAt, code)
              .run();
          }

          const sinceSeq = Math.max(0, Number(body.sinceSeq ?? 0) || 0);
          const { latestSeq, ops: remoteOps } = await fetchOpsSince(
            env.DB,
            code,
            sinceSeq,
            cleanClient || undefined
          );
          const onlineCount = await touchPresenceAndCount(env.DB, code, clientId, now);

          return json({
            code,
            version: nextVersion,
            updatedAt: nextUpdatedAt,
            onlineCount,
            latestSeq,
            ackOpIds,
            ops: remoteOps,
          });
        } catch (err) {
          console.error('Push ops error:', err);
          return json({ error: '增量同步失败' }, 500);
        }
      }
    }

    // GET / PUT /api/rooms/:code
    const roomMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9-]+)$/);
    if (roomMatch) {
      const code = normalizeCode(roomMatch[1]);
      const suppliedPass = request.headers.get('X-Room-Passcode') ?? '';
      const now = Date.now();

      if (request.method === 'GET') {
        const row = await env.DB.prepare(
          'SELECT code, passcode_hash, project_json, version, updated_at, created_at FROM rooms WHERE code = ?'
        )
          .bind(code)
          .first<RoomRow>();

        if (!row) {
          return json({ error: `未找到房间 ${code}` }, 404);
        }

        if (row.passcode_hash) {
          const hash = suppliedPass ? await hashPasscode(suppliedPass) : '';
          if (hash !== row.passcode_hash) {
            return json(
              { error: '该房间需要输入正确的访问密码', needPasscode: true },
              401
            );
          }
        }

        const onlineCount = await touchPresenceAndCount(env.DB, code, clientId, now);
        const latestSeq = await getLatestSeq(env.DB, code);

        if (url.searchParams.get('meta') === '1') {
          return json({
            code: row.code,
            version: row.version,
            latestSeq,
            updatedAt: row.updated_at,
            hasPasscode: Boolean(row.passcode_hash),
            onlineCount,
          });
        }

        return json({
          code: row.code,
          version: row.version,
          latestSeq,
          updatedAt: row.updated_at,
          hasPasscode: Boolean(row.passcode_hash),
          onlineCount,
          project: JSON.parse(row.project_json),
        });
      }

      if (request.method === 'PUT') {
        try {
          const row = await env.DB.prepare(
            'SELECT code, passcode_hash, project_json, version FROM rooms WHERE code = ?'
          )
            .bind(code)
            .first<{
              code: string;
              passcode_hash: string | null;
              project_json: string;
              version: number;
            }>();

          if (!row) {
            return json({ error: `房间 ${code} 不存在` }, 404);
          }

          if (row.passcode_hash) {
            const hash = suppliedPass ? await hashPasscode(suppliedPass) : '';
            if (hash !== row.passcode_hash) {
              return json({ error: '房间密码不正确，无法保存' }, 401);
            }
          }

          const body = (await request.json()) as {
            project?: Record<string, unknown>;
            baseVersion?: number;
            force?: boolean;
          };
          if (!body.project || typeof body.project !== 'object') {
            return json({ error: '缺少项目数据' }, 400);
          }

          const storedObj = JSON.parse(row.project_json) as Record<string, unknown>;
          const nextProject = body.force
            ? body.project
            : mergeProjectsNonDestructiveServer(storedObj, body.project);

          const projectStr = JSON.stringify(nextProject);
          if (projectStr.length > 2_500_000) {
            return json({ error: '项目体积超过 2.5MB 上限' }, 413);
          }

          const nextVersion = row.version + 1;

          await env.DB.prepare(
            'UPDATE rooms SET project_json = ?, version = ?, updated_at = ? WHERE code = ?'
          )
            .bind(projectStr, nextVersion, now, code)
            .run();

          const onlineCount = await touchPresenceAndCount(env.DB, code, clientId, now);
          const latestSeq = await getLatestSeq(env.DB, code);

          return json({
            code,
            version: nextVersion,
            latestSeq,
            updatedAt: now,
            onlineCount,
            mergedProject: nextProject,
          });
        } catch (err) {
          console.error('Update room error:', err);
          return json({ error: '同步到云端失败' }, 500);
        }
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    if (request.method === 'GET' || request.method === 'HEAD') {
      const upstream = await fetch(
        'https://raw.githubusercontent.com/clealove4396/rogue-forge-studio/main/RogueForge.html',
        {
          // @ts-expect-error Cloudflare Workers cf fetch init
          cf: { cacheTtl: 10, cacheEverything: true },
        }
      );
      if (upstream.ok) {
        return new Response(request.method === 'HEAD' ? null : upstream.body, {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache, must-revalidate',
          },
        });
      }
    }

    return new Response('Not Found', { status: 404 });
  },
};
