interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(): Promise<T | null>;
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
          updatedAt: now,
          hasPasscode: Boolean(passcodeHash),
          onlineCount,
        });
      } catch (err) {
        console.error('Create room error:', err);
        return json({ error: '创建房间失败' }, 500);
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

        if (url.searchParams.get('meta') === '1') {
          return json({
            code: row.code,
            version: row.version,
            updatedAt: row.updated_at,
            hasPasscode: Boolean(row.passcode_hash),
            onlineCount,
          });
        }

        return json({
          code: row.code,
          version: row.version,
          updatedAt: row.updated_at,
          hasPasscode: Boolean(row.passcode_hash),
          onlineCount,
          project: JSON.parse(row.project_json),
        });
      }

      if (request.method === 'PUT') {
        try {
          const row = await env.DB.prepare(
            'SELECT code, passcode_hash, version FROM rooms WHERE code = ?'
          )
            .bind(code)
            .first<{ code: string; passcode_hash: string | null; version: number }>();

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
            project?: unknown;
            baseVersion?: number;
            force?: boolean;
          };
          if (!body.project || typeof body.project !== 'object') {
            return json({ error: '缺少项目数据' }, 400);
          }

          const projectStr = JSON.stringify(body.project);
          if (projectStr.length > 2_500_000) {
            return json({ error: '项目体积超过 2.5MB 上限' }, 413);
          }

          if (
            !body.force &&
            typeof body.baseVersion === 'number' &&
            body.baseVersion < row.version
          ) {
            return json(
              {
                error: '云端已有队友提交的新版本，请先拉取合并或强制覆盖',
                conflict: true,
                serverVersion: row.version,
              },
              409
            );
          }

          const nextVersion = row.version + 1;

          await env.DB.prepare(
            'UPDATE rooms SET project_json = ?, version = ?, updated_at = ? WHERE code = ?'
          )
            .bind(projectStr, nextVersion, now, code)
            .run();

          const onlineCount = await touchPresenceAndCount(env.DB, code, clientId, now);

          return json({
            code,
            version: nextVersion,
            updatedAt: now,
            onlineCount,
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
