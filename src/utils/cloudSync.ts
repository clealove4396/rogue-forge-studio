import { ProjectData } from '../types/card';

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

export interface RoomMeta {
  code: string;
  version: number;
  updatedAt: number;
  hasPasscode: boolean;
}

export interface RoomFullResponse extends RoomMeta {
  project: ProjectData;
}

export async function createCloudRoom(params: {
  project: ProjectData;
  code?: string;
  passcode?: string;
}): Promise<RoomMeta> {
  const res = await fetch(`${getCloudApiBase()}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
  const headers: Record<string, string> = {};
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
  const headers: Record<string, string> = {};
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
