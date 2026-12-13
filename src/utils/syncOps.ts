import {
  migrateRelicsToBackpack,
  ProjectData,
} from '../types/card';

export type SyncEntityType = 'card' | 'event' | 'backpack' | 'enemy' | 'meta';
export type SyncOpKind = 'upsert' | 'delete' | 'meta';

export interface SyncOp {
  opId: string;
  clientId: string;
  seq?: number;
  entityType: SyncEntityType;
  entityId: string;
  kind: SyncOpKind;
  payload?: unknown;
  ts: number;
}

let opCounter = 0;

function makeOpId(clientId: string): string {
  opCounter = (opCounter + 1) % 100000;
  return `${clientId}-${Date.now().toString(36)}-${opCounter.toString(36)}`;
}

const META_FIELDS = [
  'projectName',
  'forms',
  'jobs',
  'classes',
  'rarities',
  'keywords',
  'effectTemplates',
  'customFieldDefs',
  'layout',
] as const;

function hasNonEntityTombstoneChange(
  prevT: Record<string, number> | undefined,
  nextT: Record<string, number> | undefined
): boolean {
  const a = prevT ?? {};
  const b = nextT ?? {};
  for (const [k, v] of Object.entries(b)) {
    if (k.startsWith('job:') && a[k] !== v) return true;
  }
  return false;
}

function diffEntityList<T extends { id: string; updatedAt?: number }>(
  prevList: T[],
  nextList: T[],
  entityType: Exclude<SyncEntityType, 'meta'>,
  nextTombstones: Record<string, number> | undefined,
  clientId: string,
  now: number,
  out: SyncOp[]
) {
  const prevMap = new Map<string, T>();
  for (const item of prevList) {
    if (item && item.id) prevMap.set(item.id, item);
  }
  const nextIds = new Set<string>();
  for (const item of nextList) {
    if (!item || !item.id) continue;
    nextIds.add(item.id);
    if (prevMap.get(item.id) !== item) {
      out.push({
        opId: makeOpId(clientId),
        clientId,
        entityType,
        entityId: item.id,
        kind: 'upsert',
        payload: item,
        ts: item.updatedAt || now,
      });
    }
  }
  for (const prevItem of prevList) {
    if (!prevItem || !prevItem.id) continue;
    if (!nextIds.has(prevItem.id)) {
      const delTs = nextTombstones?.[`${entityType}:${prevItem.id}`] || now;
      out.push({
        opId: makeOpId(clientId),
        clientId,
        entityType,
        entityId: prevItem.id,
        kind: 'delete',
        ts: delTs,
      });
    }
  }
}

/**
 * Compute granular delta ops from `prev` -> `next` project state.
 * Mirrors online-office document edits so only changed entities are transmitted.
 */
export function diffProjectToOps(
  prev: ProjectData,
  next: ProjectData,
  clientId: string
): SyncOp[] {
  const ops: SyncOp[] = [];
  const now = next.updatedAt || Date.now();

  diffEntityList(prev.cards ?? [], next.cards ?? [], 'card', next.tombstones, clientId, now, ops);
  diffEntityList(prev.events ?? [], next.events ?? [], 'event', next.tombstones, clientId, now, ops);
  diffEntityList(prev.backpackItems ?? [], next.backpackItems ?? [], 'backpack', next.tombstones, clientId, now, ops);
  diffEntityList(prev.enemies ?? [], next.enemies ?? [], 'enemy', next.tombstones, clientId, now, ops);

  const metaPatch: Record<string, unknown> = {};
  let hasMetaChange = false;

  for (const key of META_FIELDS) {
    if (prev[key] !== next[key]) {
      metaPatch[key] = next[key];
      hasMetaChange = true;
    }
  }

  if (hasNonEntityTombstoneChange(prev.tombstones, next.tombstones)) {
    const jobTombstones: Record<string, number> = {};
    for (const [k, v] of Object.entries(next.tombstones ?? {})) {
      if (k.startsWith('job:')) jobTombstones[k] = v;
    }
    metaPatch.tombstones = jobTombstones;
    hasMetaChange = true;
  }

  if (hasMetaChange) {
    ops.push({
      opId: makeOpId(clientId),
      clientId,
      entityType: 'meta',
      entityId: 'project',
      kind: 'meta',
      payload: metaPatch,
      ts: now,
    });
  }

  return ops;
}

/**
 * Coalesce pending ops by `(entityType, entityId)` so rapid keystrokes
 * collapse into one latest op per modified item before hitting the network.
 */
export function coalescePendingOps(existing: SyncOp[], incoming: SyncOp[]): SyncOp[] {
  if (incoming.length === 0) return existing;
  const map = new Map<string, SyncOp>();
  const order: string[] = [];

  for (const op of existing) {
    const key = `${op.entityType}:${op.entityId}`;
    if (!map.has(key)) order.push(key);
    map.set(key, op);
  }

  for (const op of incoming) {
    const key = `${op.entityType}:${op.entityId}`;
    const prev = map.get(key);
    if (!prev) {
      order.push(key);
      map.set(key, op);
      continue;
    }
    if (op.kind === 'meta' && prev.kind === 'meta') {
      const mergedPayload = {
        ...((prev.payload as Record<string, unknown>) ?? {}),
        ...((op.payload as Record<string, unknown>) ?? {}),
      };
      map.set(key, {
        ...op,
        payload: mergedPayload,
        ts: Math.max(prev.ts, op.ts),
      });
    } else {
      map.set(key, op);
    }
  }

  return order.map((k) => map.get(k)!);
}

function upsertInArray<T extends { id: string; updatedAt?: number }>(
  list: T[],
  incoming: T,
  opTs: number
): T[] {
  const idx = list.findIndex((item) => item.id === incoming.id);
  if (idx === -1) {
    return [...list, incoming];
  }
  const current = list[idx];
  const curTs = current.updatedAt ?? 0;
  const incTs = incoming.updatedAt ?? opTs;
  if (incTs >= curTs) {
    const copy = [...list];
    copy[idx] = incoming;
    return copy;
  }
  return list;
}

function deleteInArray<T extends { id: string; updatedAt?: number }>(
  list: T[],
  targetId: string,
  opTs: number
): T[] {
  const idx = list.findIndex((item) => item.id === targetId);
  if (idx === -1) return list;
  const curTs = list[idx].updatedAt ?? 0;
  if (curTs > opTs) return list;
  return list.filter((item) => item.id !== targetId);
}

/**
 * Apply remote (or coalesced) SyncOps onto a ProjectData snapshot cleanly.
 * Respects `protectedKeys` so in-flight local edits are never overwritten mid-typing.
 */
export function applySyncOps(
  project: ProjectData,
  ops: SyncOp[],
  protectedKeys?: Set<string>
): ProjectData {
  if (!ops || ops.length === 0) return project;

  let next: ProjectData = {
    ...project,
    tombstones: { ...(project.tombstones ?? {}) },
  };
  let changed = false;
  let maxTs = project.updatedAt || 0;

  for (const op of ops) {
    if (!op || !op.entityType || !op.entityId) continue;
    const key = `${op.entityType}:${op.entityId}`;
    if (protectedKeys && protectedKeys.has(key)) {
      continue;
    }
    maxTs = Math.max(maxTs, op.ts || 0);

    if (op.entityType === 'meta' && op.kind === 'meta' && op.payload && typeof op.payload === 'object') {
      const patch = op.payload as Record<string, unknown>;
      for (const f of META_FIELDS) {
        if (f in patch && patch[f] !== undefined) {
          (next as unknown as Record<string, unknown>)[f] = patch[f];
          changed = true;
        }
      }
      if (patch.tombstones && typeof patch.tombstones === 'object') {
        const mergedT = { ...(next.tombstones ?? {}) };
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
          next.jobs = (next.jobs ?? []).filter((j) => !deletedJobs.has(j));
          next.cards = (next.cards ?? []).map((c) =>
            c.job && deletedJobs.has(c.job.trim()) ? { ...c, job: undefined } : c
          );
        }
        changed = true;
      }
      continue;
    }

    if (op.kind === 'upsert' && op.payload && typeof op.payload === 'object') {
      const tombKey = `${op.entityType}:${op.entityId}`;
      const delAt = next.tombstones?.[tombKey] ?? 0;
      const payloadObj = op.payload as { id: string; updatedAt?: number };
      const itemTs = payloadObj.updatedAt ?? op.ts ?? 0;
      if (delAt > itemTs) continue;

      if (delAt > 0 && next.tombstones) {
        delete next.tombstones[tombKey];
      }

      if (op.entityType === 'card') {
        next.cards = upsertInArray(next.cards, payloadObj as ProjectData['cards'][number], op.ts);
        changed = true;
      } else if (op.entityType === 'event') {
        next.events = upsertInArray(next.events, payloadObj as ProjectData['events'][number], op.ts);
        changed = true;
      } else if (op.entityType === 'backpack') {
        next.backpackItems = upsertInArray(next.backpackItems, payloadObj as ProjectData['backpackItems'][number], op.ts);
        changed = true;
      } else if (op.entityType === 'enemy') {
        next.enemies = upsertInArray(next.enemies, payloadObj as ProjectData['enemies'][number], op.ts);
        changed = true;
      }
    } else if (op.kind === 'delete') {
      const tombKey = `${op.entityType}:${op.entityId}`;
      next.tombstones = next.tombstones ?? {};
      next.tombstones[tombKey] = Math.max(next.tombstones[tombKey] ?? 0, op.ts || Date.now());

      if (op.entityType === 'card') {
        next.cards = deleteInArray(next.cards, op.entityId, op.ts);
        changed = true;
      } else if (op.entityType === 'event') {
        next.events = deleteInArray(next.events, op.entityId, op.ts);
        changed = true;
      } else if (op.entityType === 'backpack') {
        next.backpackItems = deleteInArray(next.backpackItems, op.entityId, op.ts);
        changed = true;
      } else if (op.entityType === 'enemy') {
        next.enemies = deleteInArray(next.enemies, op.entityId, op.ts);
        changed = true;
      }
    }
  }

  if (!changed) return project;
  next.updatedAt = Math.max(project.updatedAt || 0, maxTs, Date.now());
  return migrateRelicsToBackpack(next);
}
