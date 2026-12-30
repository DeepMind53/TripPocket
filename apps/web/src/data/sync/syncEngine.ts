import { canEditTrip, setMemberCounts, setTripRoles, tripRole } from '../tripRoles';
import {
  SYNC_BATCH,
  SYNC_TABLES,
  type PullResult,
  type PushResult,
  type SyncTable,
} from '@trippocket/shared';
import { isExpiredTombstone } from '../../domain/tombstone';
import { api } from '../api/client';
import { refreshMe, useAuth } from '../authStore';
import { t } from '../../i18n';
import { toast } from '../../shared/ui/toastStore';
import { db, toDomain } from '../db';

/**
 * 동기화 엔진 (docs/09 §6). 화면은 늘 기기 DB만 읽고, 이 엔진이 뒤에서 서버와 맞춘다.
 * 1) push: dirty 행을 올림 → 서버 rev 받으면 dirty 해제(그사이 또 고쳤으면 유지)
 * 2) pull: 마지막 rev 이후를 받음 → 기기에서 아직 안 올린 행은 덮어쓰지 않음
 * 백업·계정 합치기 중(RESTORE_MERGE)이면 받기부터 한다.
 * 서버가 없거나 꺼져 있으면 조용히 다음 기회에 (앱은 그대로 동작)
 */
export { useSync, type SyncState } from './syncStore';
import { useSync } from './syncStore';
import { markChanged } from '../changedItems';
import { forgetTrip } from '../services/forgetTrip';
import {
  LAST_REV,
  PREV_USER_ID,
  RESTORE_KEEP,
  RESTORE_MERGE,
  restoredTripId,
  SERVER_RESTORED,
  USER_ID,
} from './syncKeys';
import { startDiag } from './syncDiag';
import { isMyChecklistItem } from '../repositories/checklistRepo';
import { SEEDED_KEY } from '../repositories/templateRepo';

/** 이번 동기화의 진단 기록 (syncDiag.ts) — 도는 동안만 있다 */
let diag: ReturnType<typeof startDiag> | null = null;

/**
 * 개인별 준비 목록(Dexie v8) 전에 받은 준비물에는 만든 사람(ownerId)이 없다 → 한 번 처음부터 다시 받아 채우고,
 * 그래도 비어 있는 서버 행(= 일행이 공유하지 않은 것)은 기기에서 지운다
 */
const OWNER_FILL = 'ownerFill1';

interface Row {
  id: string;
  updatedAt: string;
  rev?: number | undefined;
  dirty: 0 | 1 | 2;
  /** 백업 [전체 바꾸기]에서 되살리기로 한 여행의 행 — 서버의 삭제를 이긴다 (이 기기에서만) */
  revive?: 1 | undefined;
  [k: string]: unknown;
}
const table = (t: SyncTable) =>
  db[t] as unknown as {
    where(i: string): {
      equals(v: number): {
        limit(n: number): { toArray(): Promise<Row[]> };
        toArray(): Promise<Row[]>;
        count(): Promise<number>;
      };
    };
    get(id: string): Promise<Row | undefined>;
    put(row: Row): Promise<unknown>;
    update(id: string, changes: Partial<Row>): Promise<number>;
    delete(id: string): Promise<void>;
    filter(fn: (r: Row) => boolean): { toArray(): Promise<Row[]> };
  };

export async function getSyncValue<T>(key: string): Promise<T | undefined> {
  return (await db.syncState.get(key))?.value as T | undefined;
}
const setSyncValue = (key: string, value: unknown) => db.syncState.put({ key, value });

/** 아직 서버에 없는 변경 수 — 비교를 기다리는 백업 행(2)도 센다. 빼면 로그아웃 때 "안 올린 것 0개"로 지워진다 */
export async function pendingCount(): Promise<number> {
  let n = 0;
  for (const t of SYNC_TABLES)
    for (const dirty of [1, 2]) n += await table(t).where('dirty').equals(dirty).count();
  return n;
}

let running: Promise<void> | null = null;
/** 도는 중에 또 불렸음 — 끝나면 한 번 더 (그사이 고친 것을 30초 주기까지 미루지 않게) */
let again = false;
/** 한 번 부른 뒤 이어서 도는 최대 횟수 (계속 불려도 끝없이 돌지 않게) */
const MAX_RUNS = 3;

/** 한 번 동기화 (이미 도는 중이면 그것을 기다리고, 끝나면 한 번 더 돈다) */
/** 처음부터 다시 받기 — 새로 들어간 여행(초대 수락 등)의 지난 기록까지 받도록 마지막 rev를 지운다 */
export async function resyncFromStart(): Promise<void> {
  await db.syncState.delete(LAST_REV);
}

export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    for (let i = 0; i < MAX_RUNS; i++) {
      again = false;
      await run();
      if (!again) break;
    }
  })().finally(() => {
    running = null;
    again = false;
  });
  return running;
}

async function run(): Promise<void> {
  if (useAuth.getState().status !== 'user' || useSync.getState().choiceFor) return;
  if (!(await sameAccount())) return;
  useSync.setState({ state: 'syncing' });
  const d = (diag = startDiag());
  let ok: Step;
  try {
    // 합치는 중이면 받기부터: 계정에 아직 없는 여행 안에서 고친 일정이 여행보다 먼저 올라가 거부되지 않게
    ok =
      (await getSyncValue<boolean>(RESTORE_MERGE)) === true
        ? await d.step('merge', pull, String)
        : true;
    if (ok === true) ok = await d.step('push', push, String);
    if (ok === true) ok = await d.step('pull', pull, String);
    // 설정도 계정과 맞춘다 (일정 동기화와 따로 — 실패해도 다음에 다시)
    if (ok === true)
      await d.step('settings', async () => (await import('../settingsSync')).syncSettings());
    // 오프라인에서 쓴 후기 — 일정이 서버에 올라간 뒤에 (docs/17 §6)
    if (ok === true)
      await d.step('reviews', async () => (await import('../reviewQueue')).flushReviewQueue());
    // 기능 사용 횟수 (ADR-0009) — 실패해도 동기화 결과와 상관없음
    if (ok === true) await d.step('usage', () => sendUsage().catch(() => {}));
  } catch {
    // 기기 DB 오류·불러오기 실패 등: "동기화 중"에 멈춰 있지 않게 오류로 두고 다음 기회에 다시
    ok = 'error';
  }
  d.end(String(ok));
  diag = null;
  useSync.setState(
    ok === true
      ? { state: 'idle', lastSyncedAt: new Date().toISOString() }
      : { state: ok === 'offline' ? 'offline' : 'error' },
  );
}

/**
 * 이 기기 자료가 지금 로그인한 계정 것인가. 아니면 동기화하지 않는다 — 묻기 전이나 다른 탭에서 계정을 바꾼 뒤에
 * 앞 계정의 안 올린 것이 새 계정으로 올라갔다. 로그인 상태를 다시 확인하고, 필요하면 올릴지 묻는 창을 띄운다
 */
async function sameAccount(): Promise<boolean> {
  const owner = await getSyncValue<string>(USER_ID);
  if (owner !== undefined && owner === useAuth.getState().me?.id) return true;
  await refreshMe();
  const { status, me } = useAuth.getState();
  if (status !== 'user' || !me) return false;
  if (!(await needsAccountChoice(me.id))) return true;
  useSync.setState({ choiceFor: me.id });
  return false;
}

/** 기기 설정(테마·글자 크기)·실험실은 서버에 없으므로 기기 환경으로 함께 센다 */
async function sendUsage(): Promise<void> {
  const [{ flushUsage }, { useSettings }, { LABS, LABS_ON_BY_DEFAULT, useLabs }] =
    await Promise.all([
      import('../usageStats'),
      import('../settingsStore'),
      import('../labsStore'),
    ]);
  const s = useSettings.getState();
  const labs = useLabs.getState();
  await flushUsage({
    [`theme.${s.theme}`]: true,
    [`font.${Math.round(s.fontScale * 100)}`]: true,
    ...Object.fromEntries(
      LABS.map((id) => [`lab.${id}`, labs[id] ?? LABS_ON_BY_DEFAULT.includes(id)]),
    ),
  });
}

/** 이번 실행에서 여행 없는 행을 정리했나 */
let orphansChecked = false;

type Step = true | 'offline' | 'error';

/** 올린 뒤 바뀌었는지 볼 행 내용 (동기화 표시 dirty·서버 버전 rev 제외) */
function contentOf(row: Row): string {
  return JSON.stringify({ ...row, dirty: undefined, rev: undefined });
}

/** 서버가 지운 여행의 내용을 비우기(7일) 하루 전부터는 이미 비웠다고 본다 (기기와 서버의 시계 차이) */
const SERVER_PURGE_MS = 6 * 86_400_000;

/**
 * 지운 지 오래된 여행을 오프라인에서 되살렸으면 안의 것도 다시 올린다.
 * 여행 행만 올리면, 7일이 지나 서버가 이미 비운 일정·예약이 서버·다른 기기에서는 빈 채로 남는다
 */
async function reuploadRestoredTrips(now = Date.now()): Promise<void> {
  const marks = (await db.syncState.toArray()).flatMap((r) => {
    const tripId = restoredTripId(r.key);
    return tripId ? [{ key: r.key, tripId, deletedAt: String(r.value) }] : [];
  });
  for (const m of marks) {
    await db.transaction('rw', [...SYNC_TABLES.map((t) => db[t]), db.syncState], async () => {
      const trip = await db.trips.get(m.tripId);
      const late = !(now - Date.parse(m.deletedAt) < SERVER_PURGE_MS);
      if (trip && !trip.deletedAt && !late && trip.dirty) return; // 아직 안 올라감 — 다음에 다시 본다
      if (trip && !trip.deletedAt && late)
        for (const t of ['items', 'bookings', 'checklistItems', 'itemMarks', 'dayNotes'] as const) {
          const rows = await table(t)
            .filter((r) => r.tripId === m.tripId && r.dirty === 0 && !r.deletedAt)
            .toArray();
          for (const r of rows)
            if (
              editable(t, r) &&
              (t !== 'checklistItems' || isMyChecklistItem(r as { ownerId?: string }))
            )
              await table(t).update(r.id, { dirty: 1 });
        }
      await db.syncState.delete(m.key);
    });
  }
}

async function push(): Promise<Step> {
  await reuploadRestoredTrips();
  // 서버 본문 한도(1MB)를 넘으면(413) 묶음을 반씩 줄인다 — 아니면 같은 묶음을 영영 다시 보낸다 (2026-12-16 점검 F10)
  let size = SYNC_BATCH;
  for (;;) {
    const batch: { table: SyncTable; row: Row }[] = [];
    for (const t of SYNC_TABLES) {
      if (batch.length >= size) break;
      const rows = await table(t)
        .where('dirty')
        .equals(1)
        .limit(size - batch.length)
        .toArray();
      batch.push(...rows.map((row) => ({ table: t, row })));
    }
    if (batch.length === 0) return true;
    diag?.count('올린 행', batch.length);
    const res = await api<PushResult>('/api/sync/push', {
      method: 'POST',
      body: JSON.stringify({
        changes: batch.map(({ table: t, row }) => ({
          table: t,
          record: toDomain(row),
          baseRev: row.rev ?? null,
        })),
      }),
    });
    if (!res.ok && res.status === 413) {
      if (batch.length > 1) {
        size = Math.ceil(batch.length / 2);
        continue;
      }
      // 한 행만으로도 너무 크다 → 서버가 거부한 행처럼 이 기기에만 남긴다
      const [{ table: t, row }] = batch as [(typeof batch)[number]];
      await settleRejected(t, row.id, contentOf(row));
      useSync.setState((s) => ({ rejected: s.rejected + 1 }));
      continue;
    }
    if (!res.ok) return fail(res.reason);
    // 서버가 받은 것도 거부한 것도 없다고 하면(예전·고장 난 서버) 같은 묶음을 끝없이 다시 보내지 않는다
    if (res.data.applied.length === 0 && res.data.rejected.length === 0) return 'error';
    let reverted = 0;
    const sent = new Map(batch.map((b) => [`${b.table}|${b.row.id}`, contentOf(b.row)]));
    await db.transaction(
      'rw',
      SYNC_TABLES.map((t) => db[t]),
      async () => {
        for (const a of res.data.applied) {
          const cur = await table(a.table).get(a.id);
          if (!cur) continue;
          // 보낸 뒤 또 고쳤으면 dirty 유지 (다음 push에서 올라감).
          // 수정 시각(밀리초)이 아니라 내용으로 비교 — 같은 밀리초에 또 고치면 시각이 같아 놓쳤다 (CI 실행, 2026-11-18)
          const unchanged = contentOf(cur) === sent.get(`${a.table}|${a.id}`);
          await table(a.table).update(a.id, { rev: a.rev, ...(unchanged ? { dirty: 0 } : {}) });
        }
        // 서버가 거부한 행(권한·형식·이미 지워짐)은 다시 보내지 않고 서버 내용으로 되돌린다
        for (const r of res.data.rejected)
          if (await settleRejected(r.table, r.id, sent.get(`${r.table}|${r.id}`), r.current))
            reverted++;
      },
    );
    // 되돌린 것은 한 번 알리고, 서버 내용이 없어 이 기기에만 남은 것은 마이 화면에 수로
    if (reverted) toast(t('offline.reverted'));
    const left = res.data.rejected.length - reverted;
    if (left > 0) useSync.setState((s) => ({ rejected: s.rejected + left }));
  }
}

/**
 * 거부된 행은 다시 보내지 않게 한다. 보낸 뒤 또 고쳤으면(예: 짧게 줄임) 새 내용으로 한 번 더 올려 본다.
 * 서버 내용이 함께 오면 그것으로 되돌린다 — 이 기기만 다른 내용을 계속 보여 주지 않게 (2026-12-30). 되돌렸으면 true
 */
async function settleRejected(
  t: SyncTable,
  id: string,
  sent: string | undefined,
  server?: PushResult['rejected'][number]['current'],
): Promise<boolean> {
  return db.transaction('rw', db[t], async () => {
    const cur = await table(t).get(id);
    if (!cur || contentOf(cur) !== sent) return false;
    if (!server) await table(t).update(id, { dirty: 0 });
    else if (isExpiredTombstone(server)) await table(t).delete(id);
    else await table(t).put({ ...(server as Row), dirty: 0 });
    return !!server;
  });
}

/** 서버에 올라가 있고 이 기기에서 고친 것이 없는 여행 — 받기 전에 세어 둔다 (받는 사이 다른 탭이 올린 여행을 지우지 않게) */
async function settledTrips(): Promise<Set<string>> {
  const rows = await table('trips')
    .filter((r) => r.rev !== undefined && r.dirty === 0 && !r.deletedAt)
    .toArray();
  return new Set(rows.map((r) => r.id));
}

/**
 * 이제 멤버가 아닌 여행을 기기에서 정리한다 (bugs B12, 2026-12-30 사용자 결정) — '내보냄' 안내는 한 기기만 받으므로
 * 내 역할 표에 없는 여행으로 가려낸다
 */
async function forgetLeftTrips(before: Set<string>, roles: Record<string, unknown>): Promise<void> {
  const keep = new Set((await getSyncValue<string[]>(RESTORE_KEEP)) ?? []);
  for (const id of before) {
    if (id in roles || keep.has(id)) continue;
    const now = await table('trips').get(id);
    if (!now || now.dirty !== 0) continue;
    const title = await forgetTrip(id);
    if (title !== null) toast(t('share.removedMe', { trip: title }));
  }
}

/**
 * 서버를 백업으로 되돌린 뒤 첫 받기: 이미 올렸던 행도 "비교 전"(2)으로 돌려, 서버 것보다 새롭거나 서버에 없으면 다시 올린다.
 * 백업 뒤에 만든 남의 여행은 주인만 다시 올린다 — 일행이 먼저 올리면 주인이 바뀐다
 */
async function compareAfterServerRestore(at: number, roles: Record<string, unknown>) {
  await db.transaction('rw', [...SYNC_TABLES.map((t) => db[t]), db.syncState], async () => {
    const notMine = (tripId: string) => !(tripId in roles) && tripRole(tripId) !== 'owner';
    const kept = await table('trips')
      .filter((r) => r.rev !== undefined && notMine(r.id))
      .toArray();
    for (const t of SYNC_TABLES) {
      const rows = await table(t)
        .filter((r) => {
          const tripId = t === 'trips' ? r.id : (r.tripId as string | undefined);
          return r.rev !== undefined && r.dirty === 0 && !(tripId && notMine(tripId));
        })
        .toArray();
      for (const r of rows)
        if (
          editable(t, r) &&
          (t !== 'checklistItems' || isMyChecklistItem(r as { ownerId?: string }))
        )
          await table(t).update(r.id, { dirty: 2 });
    }
    await setSyncValue(RESTORE_KEEP, [
      ...new Set([
        ...((await getSyncValue<string[]>(RESTORE_KEEP)) ?? []),
        ...kept.map((r) => r.id),
      ]),
    ]);
    await setSyncValue(RESTORE_MERGE, true);
    await setSyncValue(SERVER_RESTORED, at);
    await db.syncState.delete(LAST_REV);
  });
}

async function pull(): Promise<Step> {
  const fill = !(await getSyncValue<boolean>(OWNER_FILL));
  const merge = (await getSyncValue<boolean>(RESTORE_MERGE)) === true;
  const settled = await settledTrips();
  let since = fill || merge ? 0 : ((await getSyncValue<number>(LAST_REV)) ?? 0);
  // 처음부터 받는 중이면(새 기기·다시 받기) 바뀐 일정으로 세지 않는다
  const incremental = since > 0;
  for (;;) {
    const res = await api<PullResult>(`/api/sync/pull?since=${since}&limit=${SYNC_BATCH}`);
    if (!res.ok) return fail(res.reason);
    diag?.count('받은 행', res.data.changes.length);
    if (since === 0) diag?.count('처음부터 받기');
    // 서버가 백업으로 되돌아갔으면 받기 전에 비교할 준비부터 하고 처음부터 다시 받는다 (역할 표를 바꾸기 전에)
    const back = res.data.restoredAt;
    if (back && (await getSyncValue<number>(SERVER_RESTORED)) !== back) {
      await compareAfterServerRestore(back, res.data.roles ?? {});
      return pull();
    }
    if (res.data.roles) setTripRoles(res.data.roles);
    if (res.data.memberCounts) setMemberCounts(res.data.memberCounts);
    // 새 참여 요청이 오면 요청 창이 바로 다시 뜬다 (2026-12-16 사용자 요청)
    if (useSync.getState().approvalsAt !== (res.data.approvalsAt ?? null))
      useSync.setState({ approvalsAt: res.data.approvalsAt ?? null });
    // 주인이 떠나 내가 새 주인이 됨 (docs/35 A7) — 서버가 한 번만 내려준다
    for (const n of res.data.notices ?? []) {
      if (n.kind === 'ownerLeft') toast(t('share.ownerLeft', { name: n.from }));
      // 주인이 나를 내보냄 → 이 기기에서도 그 여행을 지운다 (2026-12-16 점검 Q2)
      if (n.kind === 'removed') {
        const title = await forgetTrip(n.tripId);
        if (title !== null) toast(t('share.removedMe', { trip: title }));
      }
    }
    // 실험실 "새로 바뀐 일정 표시": 처음 받기가 아닐 때, 이 기기와 다른 내용으로 온 일정
    const changedIds: string[] = [];
    await db.transaction('rw', [...SYNC_TABLES.map((t) => db[t]), db.syncState], async () => {
      for (const c of res.data.changes) {
        const local = await table(c.table).get(c.record.id);
        if (local?.dirty === 2) {
          // 앱이 스스로 채운 행(좌표): 서버 쪽이 그대로면 두고, 바뀌었으면 양보한다 (2026-12-30)
          if (!merge && local.rev === c.rev) continue;
          // 백업에서 넣은 행: 서버 것보다 새로우면 올릴 차례로, 아니면 서버 것을 받는다 (점검 Q1).
          // 되살리기로 한 여행의 행은 서버의 삭제를 이긴다. 비교해서 이겼으니 rev는 뺀다 (서버가 삭제를 못 본 수정으로 보지 않게)
          const newer = merge && local.updatedAt > ((c.record as Row).updatedAt ?? '');
          const revive = local.revive === 1 && !!c.record.deletedAt;
          if ((newer || revive) && editable(c.table, local)) {
            await table(c.table).update(local.id, {
              dirty: 1,
              rev: undefined,
              revive: undefined,
            });
            continue;
          }
        } else if (local?.dirty) continue; // 기기에서 고친 것이 이긴다 (다음 push)
        if (
          c.table === 'items' &&
          incremental &&
          !c.record.deletedAt &&
          local?.updatedAt !== (c.record as Row).updatedAt
        )
          changedIds.push(c.record.id);
        if (isExpiredTombstone(c.record)) {
          await table(c.table).delete(c.record.id);
          continue;
        }
        if (c.table === 'checklistTemplates') await dropPristineTwin(c.record as Row);
        await table(c.table).put({ ...(c.record as Row), dirty: 0 });
      }
      since = res.data.nextRev;
      await setSyncValue(LAST_REV, since);
    });
    markChanged(changedIds);
    if (!res.data.hasMore) {
      if (fill) await dropUnownedChecklist();
      await releaseCompared(merge);
      if (res.data.roles) await forgetLeftTrips(settled, res.data.roles);
      // 계정 것을 다 받았으니 여행이 없는 일정·예약은 지운 여행에서 남은 것이다 (앱을 연 뒤 한 번)
      if (!orphansChecked) {
        orphansChecked = true;
        await (await import('../repositories/trashRepo')).trashRepo.purgeOrphans();
      }
      return true;
    }
  }
}

/** 여행 단위 표는 고칠 수 있는 여행일 때만 올린다 — 보기 전용이면 쓰기 확인 훅이 트랜잭션을 막는다 */
function editable(t: SyncTable, row: Row): boolean {
  if (t === 'trips') return canEditTrip(row.id);
  if (t === 'items' || t === 'bookings') return canEditTrip(row.tripId as string | undefined);
  return true;
}

/** 계정 것을 다 받은 뒤 남은 비교 전 행(서버에 없던 백업 행, 서버가 그대로인 좌표 채움)은 올린다 (점검 Q1) */
async function releaseCompared(merge: boolean): Promise<void> {
  let n = 0;
  await db.transaction('rw', [...SYNC_TABLES.map((t) => db[t]), db.syncState], async () => {
    for (const t of SYNC_TABLES)
      for (const row of await table(t).where('dirty').equals(2).toArray())
        n += await table(t).update(row.id, {
          dirty: editable(t, row) ? 1 : 0,
          revive: undefined,
        });
    if (merge) await db.syncState.delete(RESTORE_MERGE);
  });
  if (n) again = true;
}

/** 처음부터 다시 받은 뒤에도 만든 사람이 없는 서버 준비물 = 받을 수 없게 된 일행 것 → 지운다 */
async function dropUnownedChecklist(): Promise<void> {
  await db.transaction('rw', [db.checklistItems, db.syncState], async () => {
    await db.checklistItems
      .filter((r) => r.rev !== undefined && r.dirty === 0 && !r.ownerId)
      .delete();
    await setSyncValue(OWNER_FILL, true);
  });
}

/** 같은 이름의 기본 템플릿이 계정에서 오면, 이 기기에서 손대지 않은 기본 템플릿은 지운다 (중복 방지) */
async function dropPristineTwin(incoming: Row): Promise<void> {
  const twins = await table('checklistTemplates')
    .filter(
      (r) =>
        r.id !== incoming.id &&
        r.list === incoming.list &&
        r.name === incoming.name &&
        r.rev === undefined &&
        r.dirty === 0,
    )
    .toArray();
  for (const t of twins) await table('checklistTemplates').delete(t.id);
}

function fail(reason: 'unauthorized' | 'offline' | 'error' | 'limit'): Step {
  if (reason === 'unauthorized') useAuth.setState({ status: 'anon', me: null });
  return reason === 'offline' ? 'offline' : 'error';
}

/**
 * 로그인한 계정이 이 기기의 마지막 동기화 계정과 다른가 (첫 로그인·계정 바꿈).
 * 기기에 여행이 있으면 올릴지 물어야 한다 (docs/09 §6.3)
 */
export async function needsAccountChoice(userId: string): Promise<boolean> {
  if ((await getSyncValue<string>(USER_ID)) === userId) return false;
  const trips = await db.trips.filter((t) => !t.deletedAt).count();
  if (trips === 0) {
    // 앞 계정에서 받은 순번이 남아 있으면 이 계정의 지난 기록을 건너뛴다 → 처음부터 받는다
    await resyncFromStart();
    await setSyncValue(USER_ID, userId);
  }
  return trips > 0;
}

/** 이 기기 자료가 다른 계정에서 받은 것인가 (그 계정 id) — [올리기] 안내와 사본 만들기 */
export async function foreignOwner(userId: string): Promise<string | null> {
  const prev = (await getSyncValue<string>(USER_ID)) ?? (await getSyncValue<string>(PREV_USER_ID));
  return prev && prev !== userId ? prev : null;
}

/**
 * 첫 로그인 선택: upload = 이 기기 데이터를 계정에 합침, replace = 이 기기 데이터를 지우고 계정 것만.
 * 다른 계정에서 받은 여행은 서버가 남의 것으로 보고 거부하므로 새 id 사본으로 올린다 (2026-12-30 사용자 결정)
 */
export async function chooseAccountData(userId: string, mode: 'upload' | 'replace'): Promise<void> {
  if (mode === 'replace') {
    const all = [...SYNC_TABLES.map((t) => db[t]), db.syncState, db.settings];
    await db.transaction('rw', all, async () => {
      for (const t of SYNC_TABLES) await db[t].clear();
      await db.syncState.clear();
      // 기본 템플릿도 비웠으니 다시 넣게 (손대지 않은 것은 계정에도 없다)
      await db.settings.delete(SEEDED_KEY);
    });
  } else {
    const prev = await foreignOwner(userId);
    if (prev) await (await import('../services/copyAccountRows')).copyAccountRows(prev);
    // 다른 계정에서 받은 rev는 이 계정에 의미 없음 → 처음부터 받아 비교한다.
    // 이미 올라갔던 행은 "비교 전"(2)으로 — 바로 올리면 그사이 다른 기기에서 고치거나 지운 것을 옛 내용으로 덮는다.
    // 아직 못 올린 행(1)은 그대로 이 기기가 이긴다
    await db.transaction('rw', [...SYNC_TABLES.map((t) => db[t]), db.syncState], async () => {
      for (const t of SYNC_TABLES)
        await (
          db[t] as unknown as {
            filter(fn: (r: Row) => boolean): { modify(fn: (r: Row) => void): Promise<number> };
          }
        )
          // 보기 전용으로 받은 여행은 건드리지 않는다 — 쓰기 확인이 트랜잭션 전체를 막는다 (2026-12-16 점검 F04).
          // modify 안에서 건너뛰어도 Dexie 쓰기 훅은 불리므로 미리 거른다
          .filter((r) => {
            if (t !== 'trips' && t !== 'items' && t !== 'bookings') return true;
            return canEditTrip(t === 'trips' ? r.id : (r as { tripId?: string }).tripId);
          })
          .modify((r) => {
            // 고치다 만 행이 그사이 서버에서 지워졌으면 삭제가 이기게 — 올라간 적 있다는 표시만 남긴다
            if (r.rev !== undefined && r.dirty === 1) r.rev = 0;
            else delete r.rev;
            if (!(t === 'checklistTemplates' && r.dirty === 0) && r.dirty !== 1) r.dirty = 2;
          });
      await db.syncState.delete(LAST_REV);
      await setSyncValue(RESTORE_MERGE, true);
    });
  }
  await setSyncValue(USER_ID, userId);
}
