/**
 * OpenStreetMap `opening_hours` 글 → 요일별 영업시간 (실험실 "영업시간 OSM으로도", 2026-12-11, docs/23 §2).
 * 자주 쓰는 형태만 읽는다: "Mo-Fr 09:00-18:00; Sa,Su 10:00-17:00", "24/7", "Tu off", "11:00-14:00,17:00-22:00", "18:00-26:00".
 * 달·주·날짜·해 뜨는 시각처럼 못 읽는 규칙이 있으면 null (원문만 보여 준다). 공휴일(PH·SH)은 건너뛴다
 */
export type OsmDayHours = { open: string; close: string }[];

/** 요일 0=일 … 6=토. null = 그 요일 정보 없음, [] = 쉬는 날 */
export type OsmWeek = (OsmDayHours | null)[];

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const dayIndex = (s: string) => DAYS.indexOf(s as (typeof DAYS)[number]);

function parseDays(sel: string): number[] | null {
  const out = new Set<number>();
  for (const part of sel.split(',')) {
    const p = part.trim();
    if (p === 'PH' || p === 'SH') continue;
    const range = /^([A-Z][a-z])(?:-([A-Z][a-z]))?$/.exec(p);
    if (!range) return null;
    const a = dayIndex(range[1]!);
    const b = range[2] ? dayIndex(range[2]) : a;
    if (a < 0 || b < 0) return null;
    // Fr-Mo처럼 주말을 넘는 범위도
    for (let d = a; ; d = (d + 1) % 7) {
      out.add(d);
      if (d === b) break;
    }
  }
  return [...out];
}

const pad = (n: number) => String(n).padStart(2, '0');

function parseTimes(sel: string): OsmDayHours | null {
  const out: OsmDayHours = [];
  for (const part of sel.split(',')) {
    const m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(part.trim());
    if (!m) return null;
    const [oh, om, ch, cm] = [m[1], m[2], m[3], m[4]].map(Number) as [
      number,
      number,
      number,
      number,
    ];
    if (oh > 24 || ch > 48 || om > 59 || cm > 59) return null;
    // 26:00 = 다음 날 02:00 (자정을 넘는 영업), 24:00은 그대로 둔다
    const close =
      ch > 24 || (ch === 24 && cm > 0) ? `${pad(ch - 24)}:${pad(cm)}` : `${pad(ch)}:${pad(cm)}`;
    out.push({ open: `${pad(oh)}:${pad(om)}`, close });
  }
  return out;
}

export function parseOsmHours(text: string): OsmWeek | null {
  const src = text.replace(/"[^"]*"/g, '').trim();
  if (!src) return null;
  const week: OsmWeek = Array.from({ length: 7 }, () => null);
  if (src === '24/7') return week.map(() => [{ open: '00:00', close: '24:00' }]);
  for (const raw of src.split(/;|\|\|/)) {
    const rule = raw.trim();
    if (!rule) continue;
    const m = /^((?:[A-Z][A-Za-z]|-|,|\s)*?)\s*(off|closed|24\/7|[\d:,\-\s]+)$/.exec(rule);
    if (!m) return null;
    const daySel = m[1]!.trim();
    const days = daySel ? parseDays(daySel) : [0, 1, 2, 3, 4, 5, 6];
    if (!days) return null;
    // "PH off"처럼 공휴일만 말하는 규칙
    if (days.length === 0) continue;
    const what = m[2]!.trim();
    const hours =
      what === 'off' || what === 'closed'
        ? []
        : what === '24/7'
          ? [{ open: '00:00', close: '24:00' }]
          : parseTimes(what.replace(/\s+/g, ''));
    if (!hours) return null;
    // 뒤 규칙이 앞 규칙을 덮는다 (OSM 규칙)
    for (const d of days) week[d] = hours;
  }
  return week.some((d) => d !== null) ? week : null;
}

/** isOutsideHours에 넘길 형태 (요일 0=일) */
export function osmPeriods(week: OsmWeek): { day: number; open: string; close: string }[] {
  return week.flatMap((h, day) => (h ?? []).map((p) => ({ day, ...p })));
}

/** 쉬는 날 확인 결과: weekday = 그 요일에 쉬는 곳, holiday = 공휴일에 쉬는 곳("PH off")이고 그날이 현지 공휴일 */
export type ClosedReason = 'weekday' | 'holiday';

/** 규칙 하나의 요일 부분이 공휴일(PH)을 말하면 그 규칙이 쉬는지 — PH가 없으면 null */
function phRule(rule: string): boolean | null {
  const m = /^((?:[A-Z][A-Za-z]|-|,|\s)*?)\s*(off|closed|24\/7|[\d:,\-\s]+)$/.exec(rule);
  if (!m) return null;
  const sel = m[1]!.split(',').map((s) => s.trim());
  if (!sel.includes('PH')) return null;
  return m[2]!.trim() === 'off' || m[2]!.trim() === 'closed';
}

/**
 * 실험실 "쉬는 날 확인" (2026-12-15): 그 요일·그날 쉬는 곳일 수 있는지.
 * OSM 규칙대로 적히지 않은 요일도 쉬는 날로 본다 (요일을 하나라도 적었을 때만). 읽지 못하면 null — 확신하지 않는다.
 * 공휴일은 "PH off"처럼 적혀 있고 그날이 현지 공휴일일 때만
 */
export function osmClosedOn(text: string, wd: number, holiday: boolean): ClosedReason | null {
  const src = text.replace(/"[^"]*"/g, '').trim();
  if (holiday) {
    let ph: boolean | null = null;
    for (const raw of src.split(/;|\|\|/)) {
      const r = phRule(raw.trim());
      if (r !== null) ph = r;
    }
    if (ph) return 'holiday';
  }
  const week = parseOsmHours(src);
  if (!week) return null;
  const day = week[wd];
  return day === null || day?.length === 0 ? 'weekday' : null;
}
