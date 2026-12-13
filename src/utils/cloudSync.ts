import { ProjectData } from '../types/card';
import type { SyncOp } from './syncOps';

/** Live Cloudflare Workers API endpoint (works from both hosted URL and local file:// HTML!) */
export const DEFAULT_CLOUD_API_BASE =
  'https://rogue-forge-studio.rogueforge-studio.workers.dev';

export function getCloudApiBase(): string {
  if (
    typeof window !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
    window.location.hostname.endsWith('.workers.dev')
  ) {
    return '';
  }
  return DEFAULT_CLOUD_API_BASE;
}

const CLIENT_ID_KEY = 'rogueforge_tab_client_id';
let cachedClientId: string | null = null;

export function getClientId(): string {
  if (cachedClientId) return cachedClientId;
  try {
    const existing = window.sessionStorage.getItem(CLIENT_ID_KEY);
    if (existing) {
      cachedClientId = existing;
      return existing;
    }
    const created =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
        : `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem(CLIENT_ID_KEY, created);
    cachedClientId = created;
    return created;
  } catch {
    cachedClientId = `c_${Date.now().toString(36)}`;
    return cachedClientId;
  }
}

export interface RoomMeta {
  code: string;
  version: number;
  latestSeq?: number;
  updatedAt: number;
  hasPasscode: boolean;
  onlineCount?: number;
  mergedProject?: ProjectData;
}

export interface RoomFullResponse extends RoomMeta {
  project: ProjectData;
}

export interface RoomOpsResponse {
  code: string;
  version: number;
  updatedAt: number;
  onlineCount?: number;
  latestSeq: number;
  ackOpIds?: string[];
  ops: SyncOp[];
}

export async function createCloudRoom(params: {
  project: ProjectData;
  code?: string;
  passcode?: string;
}): Promise<RoomMeta> {
  const res = await fetch(`${getCloudApiBase()}/api/rooms`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Client-Id': getClientId(),
    },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `创建房间失败 (${res.status})`);
  }
  return data as RoomMeta;
}

export async function fetchCloudRoom(
  code: string,
  passcode?: string
): Promise<RoomFullResponse> {
  const headers: Record<string, string> = {
    'X-Client-Id': getClientId(),
  };
  if (passcode) headers['X-Room-Passcode'] = passcode;
  const res = await fetch(
    `${getCloudApiBase()}/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}`,
    { headers }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `加入房间失败 (${res.status})`);
  }
  return data as RoomFullResponse;
}

export async function fetchCloudRoomMeta(
  code: string,
  passcode?: string
): Promise<RoomMeta> {
  const headers: Record<string, string> = {
    'X-Client-Id': getClientId(),
  };
  if (passcode) headers['X-Room-Passcode'] = passcode;
  const res = await fetch(
    `${getCloudApiBase()}/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}?meta=1`,
    { headers }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `检查更新失败 (${res.status})`);
  }
  return data as RoomMeta;
}

export async function pushCloudRoom(params: {
  code: string;
  passcode?: string;
  project: ProjectData;
  baseVersion?: number;
  force?: boolean;
}): Promise<RoomMeta> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Client-Id': getClientId(),
  };
  if (params.passcode) headers['X-Room-Passcode'] = params.passcode;

  const res = await fetch(
    `${getCloudApiBase()}/api/rooms/${encodeURIComponent(params.code.trim().toUpperCase())}`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        project: params.project,
        baseVersion: params.baseVersion,
        force: params.force,
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || `同步失败 (${res.status})`) as Error & {
      conflict?: boolean;
      serverVersion?: number;
    };
    err.conflict = Boolean(data.conflict);
    err.serverVersion = data.serverVersion;
    throw err;
  }
  return data as RoomMeta;
}

export function leaveCloudRoomPresence(code: string) {
  const url = `${getCloudApiBase()}/api/rooms/${encodeURIComponent(
    code.trim().toUpperCase()
  )}/presence?clientId=${encodeURIComponent(getClientId())}`;
  try {
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      navigator.sendBeacon(url);
      return;
    }
  } catch {
    // fallback
  }
  void fetch(url, { method: 'DELETE', keepalive: true }).catch(() => {});
}

export async function pushCloudOps(params: {
  code: string;
  passcode?: string;
  ops: SyncOp[];
  sinceSeq: number;
}): Promise<RoomOpsResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Client-Id': getClientId(),
  };
  if (params.passcode) headers['X-Room-Passcode'] = params.passcode;

  const res = await fetch(
    `${getCloudApiBase()}/api/rooms/${encodeURIComponent(
      params.code.trim().toUpperCase()
    )}/ops`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ops: params.ops,
        sinceSeq: params.sinceSeq,
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `增量推送失败 (${res.status})`);
  }
  return data as RoomOpsResponse;
}

export async function pullCloudOps(params: {
  code: string;
  passcode?: string;
  sinceSeq: number;
}): Promise<RoomOpsResponse> {
  const headers: Record<string, string> = {
    'X-Client-Id': getClientId(),
  };
  if (params.passcode) headers['X-Room-Passcode'] = params.passcode;

  const res = await fetch(
    `${getCloudApiBase()}/api/rooms/${encodeURIComponent(
      params.code.trim().toUpperCase()
    )}/ops?since=${Math.max(0, Math.floor(params.sinceSeq || 0))}`,
    { headers }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `增量拉取失败 (${res.status})`);
  }
  return data as RoomOpsResponse;
}
