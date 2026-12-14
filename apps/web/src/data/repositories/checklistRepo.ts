import {
  compareKeys,
  keyBetween,
  keysBetween,
  uuidv7,
  type ChecklistItem,
} from '@trippocket/shared';
import { loadSchemas } from './schemas';
import { nowIso } from '../clock';
import { myUserId } from '../authStore';
import { db, toDomain } from '../db';

export type ListKind = ChecklistItem['list'];
/** 준비 탭 목록 (준비물·할 일) — essentials(나라별 필수 항목)는 따로 화면 */
export type PrepList = Exclude<ListKind, 'essentials'>;
export interface NewChecklistEntry {
  text: string;
  category?: string | undefined;
}

/** 편집 화면의 한 줄 (id가 없으면 새 항목) */
export interface DraftEntry extends NewChecklistEntry {
  id?: string | undefined;
  checked: boolean;
}

const normalize = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/**
 * 내 것인가: 만든 사람이 없으면(이 기기에서 만들고 아직 안 올림) 내 것 (2026-10-27 개인별 준비 목록).
 * 계정 id는 기기에 기억한 값도 쓴다 — 오프라인·시작 직후에도 일행 것을 내 것으로 보지 않게
 */
export const isMyChecklistItem = (r: { ownerId?: string | undefined }) => {
  const me = myUserId();
  return !r.ownerId || !me || r.ownerId === me;
};
const mine = isMyChecklistItem;

/** 필수 항목 중 직접 추가한 것 (나라별 항목은 "나라:항목" 키 행이라 category가 없다) */
export const CUSTOM_ESSENTIAL = 'custom';

/** 받은 항목 id: (원본 id, 내 계정)으로 정한 UUID v8 */
async function copyIdOf(sourceId: string, userId: string): Promise<string> {
  const data = new TextEncoder().encode(`essential-copy:${sourceId}:${userId}`);
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', data)).slice(0, 16);
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x80;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function listRows(tripId: string, list: ListKind) {
  const rows = await db.checklistItems
    .where('[tripId+list]')
    .equals([tripId, list])
    .filter((r) => !r.deletedAt && mine(r))
    .toArray();
  return rows.sort((a, b) => compareKeys(a.order, b.order) || compareKeys(a.id, b.id));
}

export const checklistRepo = {
  async list(tripId: string, list: ListKind): Promise<ChecklistItem[]> {
    return (await listRows(tripId, list)).map(toDomain);
  },

  /** 일행이 공유한 준비물 (읽기 전용) */
  async listShared(tripId: string): Promise<ChecklistItem[]> {
    const rows = await db.checklistItems
      .where('[tripId+list]')
      .equals([tripId, 'packing'])
      .filter((r) => !r.deletedAt && !mine(r) && r.shared === true)
      .toArray();
    return rows.sort((a, b) => compareKeys(a.order, b.order)).map(toDomain);
  },

  /**
   * 내 준비물 중 공유할 것 정하기: ids에 있는 것만 공유, 나머지는 공유 끔. 바뀐 행만 고친다
   * (처음 공유하면 sharedAt을 남긴다 — 끈 것도 일행 기기에 내려가 숨겨지도록)
   */
  async setShared(tripId: string, ids: ReadonlySet<string>): Promise<number> {
    return db.transaction('rw', db.checklistItems, async () => {
      const now = nowIso();
      let changed = 0;
      for (const r of await listRows(tripId, 'packing')) {
        const on = ids.has(r.id);
        if ((r.shared === true) === on) continue;
        changed++;
        await db.checklistItems.update(r.id, {
          shared: on,
          ...(on && !r.sharedAt ? { sharedAt: now } : {}),
          updatedAt: now,
          dirty: 1,
        });
      }
      return changed;
    });
  },

  /** 맨 뒤에 추가 */
  async add(tripId: string, list: ListKind, entry: NewChecklistEntry): Promise<ChecklistItem> {
    const { ChecklistItemSchema } = await loadSchemas();
    return db.transaction('rw', db.checklistItems, async () => {
      const last = (await listRows(tripId, list)).at(-1)?.order ?? null;
      const now = nowIso();
      const item = ChecklistItemSchema.parse({
        id: uuidv7(),
        tripId,
        list,
        text: entry.text,
        ...(entry.category ? { category: entry.category } : {}),
        checked: false,
        order: keyBetween(last, null),
        createdAt: now,
        updatedAt: now,
      });
      await db.checklistItems.add({ ...item, dirty: 1 });
      return item;
    });
  },

  /**
   * 템플릿 등 여러 개를 한 번에 추가. 이미 있는 항목(공백·대소문자 무시 같은 글)은 건너뛴다.
   * @returns 실제로 추가된 개수
   */
  async addMany(
    tripId: string,
    list: ListKind,
    entries: readonly NewChecklistEntry[],
  ): Promise<number> {
    const { ChecklistItemSchema } = await loadSchemas();
    return db.transaction('rw', db.checklistItems, async () => {
      const rows = await listRows(tripId, list);
      const seen = new Set(rows.map((r) => normalize(r.text)));
      const fresh = entries.filter((e) => {
        const key = normalize(e.text);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const keys = keysBetween(rows.at(-1)?.order ?? null, null, fresh.length);
      const now = nowIso();
      await db.checklistItems.bulkAdd(
        fresh.map((e, i) => ({
          ...ChecklistItemSchema.parse({
            id: uuidv7(),
            tripId,
            list,
            text: e.text,
            ...(e.category ? { category: e.category } : {}),
            checked: false,
            order: keys[i],
            createdAt: now,
            updatedAt: now,
          }),
          dirty: 1 as const,
        })),
      );
      return fresh.length;
    });
  },

  /**
   * 편집 화면의 [저장]: 화면에서 고친 목록 전체를 한 번에 반영한다 (전부 저장되거나 전부 취소).
   * - id가 있으면 수정, 없으면 새로 추가, 목록에서 빠진 기존 항목은 휴지통으로
   * - 순서는 화면 순서대로 다시 매긴다
   */
  async applyDraft(tripId: string, list: ListKind, draft: readonly DraftEntry[]): Promise<void> {
    const { ChecklistItemSchema } = await loadSchemas();
    await db.transaction('rw', db.checklistItems, async () => {
      const rows = await listRows(tripId, list);
      const byId = new Map(rows.map((r) => [r.id, r]));
      const keys = keysBetween(null, null, draft.length);
      const now = nowIso();
      const kept = new Set<string>();
      const puts = draft.map((d, i) => {
        const prev = d.id ? byId.get(d.id) : undefined;
        if (prev) kept.add(prev.id);
        const { category: _c, ...base } = prev ? toDomain(prev) : ({} as Partial<ChecklistItem>);
        return {
          ...ChecklistItemSchema.parse({
            ...base,
            id: prev?.id ?? uuidv7(),
            tripId,
            list,
            text: d.text,
            ...(d.category ? { category: d.category } : {}),
            checked: d.checked,
            order: keys[i],
            createdAt: prev?.createdAt ?? now,
            updatedAt: now,
          }),
          dirty: 1 as const,
        };
      });
      await db.checklistItems.bulkPut(puts);
      const removed = rows.filter((r) => !kept.has(r.id));
      for (const r of removed) {
        await db.checklistItems.update(r.id, { deletedAt: now, updatedAt: now, dirty: 1 });
      }
    });
  },

  /** 필수 항목 중 내가 직접 추가했거나 일행에게서 받은 것 (2026-12-03) */
  async listCustomEssentials(tripId: string): Promise<ChecklistItem[]> {
    return (await listRows(tripId, 'essentials'))
      .filter((r) => r.category === CUSTOM_ESSENTIAL)
      .map(toDomain);
  },

  /** 일행이 지금 공유 중인 필수 항목 id들 (받을 것이 생겼는지 보는 용도) */
  async offeredEssentialIds(tripId: string): Promise<string[]> {
    return (
      await db.checklistItems
        .where('[tripId+list]')
        .equals([tripId, 'essentials'])
        .filter(
          (r) => !mine(r) && !r.deletedAt && r.shared === true && r.category === CUSTOM_ESSENTIAL,
        )
        .toArray()
    ).map((r) => r.id);
  },

  async addCustomEssential(tripId: string, text: string): Promise<ChecklistItem> {
    return this.add(tripId, 'essentials', { text, category: CUSTOM_ESSENTIAL });
  },

  async renameItem(id: string, text: string): Promise<void> {
    const t = text.trim();
    if (!t) return;
    await db.checklistItems.update(id, { text: t, updatedAt: nowIso(), dirty: 1 });
  },

  /** 직접 추가한 필수 항목 하나를 일행과 공유·끄기 (처음 공유하면 sharedAt) */
  async shareEssential(id: string, on: boolean): Promise<void> {
    const r = await db.checklistItems.get(id);
    if (!r || !mine(r) || (r.shared === true) === on) return;
    const now = nowIso();
    await db.checklistItems.update(id, {
      shared: on,
      ...(on && !r.sharedAt ? { sharedAt: now } : {}),
      updatedAt: now,
      dirty: 1,
    });
  },

  /**
   * 일행이 공유한 필수 항목을 내 목록에 한 부씩 받는다 (2026-12-03 사용자 요청 "공유된 뒤에는 각자 준비").
   * 받은 것은 내 것이라 체크·이름·삭제가 내 목록에만 적용된다. 지운 것도 기록이 남아 다시 받지 않는다.
   * 받은 항목의 id는 (원본, 나)로 정해져 기기가 여러 대여도 한 번만 생긴다. 계정을 모르면 하지 않는다
   * @returns 새로 받은 개수
   */
  async adoptSharedEssentials(tripId: string): Promise<number> {
    const { ChecklistItemSchema } = await loadSchemas();
    const me = myUserId();
    if (!me) return 0;
    const offered = (
      await db.checklistItems
        .where('[tripId+list]')
        .equals([tripId, 'essentials'])
        .filter(
          (r) => !mine(r) && !r.deletedAt && r.shared === true && r.category === CUSTOM_ESSENTIAL,
        )
        .toArray()
    ).map((r) => ({ text: r.text, root: r.sourceId ?? r.id }));
    // 받을 id는 거래 밖에서 계산 (crypto는 Dexie 거래 안에서 기다리면 거래가 먼저 끝난다)
    const ids = await Promise.all(offered.map((o) => copyIdOf(o.root, me)));
    return db.transaction('rw', db.checklistItems, async () => {
      const own = (
        await db.checklistItems.where('[tripId+list]').equals([tripId, 'essentials']).toArray()
      ).filter((r) => mine(r));
      const ownIds = new Set(own.map((r) => r.id));
      const ownSources = new Set(own.flatMap((r) => (r.sourceId ? [r.sourceId] : [])));
      let last = (await listRows(tripId, 'essentials')).at(-1)?.order ?? null;
      let n = 0;
      for (const [i, o] of offered.entries()) {
        const id = ids[i];
        // 일행이 받은 것을 다시 공유하면 원래 항목 기준 — 내 원본이거나 이미 받은(지운 것 포함) 것이면 건너뜀
        if (!id || ownIds.has(o.root) || ownSources.has(o.root) || ownIds.has(id)) continue;
        if (await db.checklistItems.get(id)) continue;
        const now = nowIso();
        const order = keyBetween(last, null);
        last = order;
        await db.checklistItems.add({
          ...ChecklistItemSchema.parse({
            id,
            tripId,
            list: 'essentials',
            category: CUSTOM_ESSENTIAL,
            text: o.text,
            checked: false,
            order,
            sourceId: o.root,
            createdAt: now,
            updatedAt: now,
          }),
          dirty: 1,
        });
        ownSources.add(o.root);
        n++;
      }
      return n;
    });
  },

  /** 나라별 필수 항목 체크 (docs/19): 키("JP:arrival")로 찾아 켜고 끄기, 없으면 만든다 */
  async setEssential(tripId: string, key: string, checked: boolean): Promise<void> {
    const existing = (await listRows(tripId, 'essentials')).find(
      (r) => r.text === key && r.category !== CUSTOM_ESSENTIAL,
    );
    if (existing) return this.setChecked(existing.id, checked);
    if (!checked) return;
    const item = await this.add(tripId, 'essentials', { text: key });
    await this.setChecked(item.id, true);
  },

  /** 실험실 "짐 무게 어림": 무게(g), 없으면 지움 */
  async setWeight(id: string, weightG: number | undefined): Promise<void> {
    await db.checklistItems.update(id, { weightG, updatedAt: nowIso(), dirty: 1 });
  },

  /** 실험실 "준비물 담당": 챙길 사람, 없으면 지움 */
  async setAssignee(id: string, assignee: string | undefined): Promise<void> {
    const a = assignee?.trim().slice(0, 20) || undefined;
    await db.checklistItems.update(id, { assignee: a, updatedAt: nowIso(), dirty: 1 });
  },

  async setChecked(id: string, checked: boolean): Promise<void> {
    await db.checklistItems.update(id, { checked, updatedAt: nowIso(), dirty: 1 });
  },

  async softDelete(id: string): Promise<void> {
    const now = nowIso();
    await db.checklistItems.update(id, { deletedAt: now, updatedAt: now, dirty: 1 });
  },

  async restore(id: string): Promise<void> {
    await db.checklistItems.update(id, { deletedAt: undefined, updatedAt: nowIso(), dirty: 1 });
  },
};
