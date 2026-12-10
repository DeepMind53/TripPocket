/**
 * 2026-11-13 실험 3차에서 정식이 된 계산 (여러 일정 붙여 넣기·지도 링크·나눠 내기): 순수 계산만 — 화면은 features/labs/*
 */

const pad = (n: string) => n.padStart(2, '0');
const validHM = (h: string, m: string) => Number(h) < 24 && Number(m) < 60;

/** 붙여 넣을 수 있는 줄 수 (한 번에) */
export const BULK_MAX = 30;

/**
 * 여러 일정 붙여 넣기: 한 줄에 일정 하나. "10:00 센소지", "10:00~11:30 센소지", "9시 센소지", "센소지".
 * 앞의 "-", "•", "1." 같은 목록 기호는 뗀다. 빈 줄은 건너뛰고 30줄까지
 */
export function parseBulkLines(
  text: string,
): { title: string; startTime?: string; endTime?: string }[] {
  const out: { title: string; startTime?: string; endTime?: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\s*(?:[-•·*]|\d+[.)])\s*/, '').trim();
    if (!line) continue;
    const m =
      /^(\d{1,2})(?::(\d{2})|시(?:\s*(\d{1,2})분)?)(?:\s*[~\-–]\s*(\d{1,2}):(\d{2}))?\s+(.+)$/.exec(
        line,
      );
    if (m) {
      const [, h, mm, mk, eh, em, title] = m;
      const min = mm ?? mk ?? '00';
      if (validHM(h!, min)) {
        const item: { title: string; startTime?: string; endTime?: string } = {
          title: title!.slice(0, 100),
          startTime: `${pad(h!)}:${pad(min)}`,
        };
        if (eh && em && validHM(eh, em)) item.endTime = `${pad(eh)}:${pad(em)}`;
        out.push(item);
      } else out.push({ title: line.slice(0, 100) });
    } else out.push({ title: line.slice(0, 100) });
    if (out.length >= BULK_MAX) break;
  }
  return out;
}

const okCoords = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/**
 * 지도 링크로 장소: 구글·애플·네이버 지도 주소에 든 좌표(와 장소 이름)를 꺼낸다. 인터넷 요청 없음 —
 * 짧은 링크(maps.app.goo.gl, naver.me)는 좌표가 없어서 null
 */
export function parseMapLink(text: string): { lat: number; lng: number; name?: string } | null {
  const url = text.trim();
  if (!/^https?:\/\//.test(url)) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const decoded = decodeURIComponent(u.pathname).replace(/\+/g, ' ');
  const name = /\/place\/([^/]+)/.exec(decoded)?.[1]?.trim();
  const named = (lat: number, lng: number) =>
    okCoords(lat, lng) ? { lat, lng, ...(name ? { name } : {}) } : null;
  // 구글: 장소 핀 좌표 !3d..!4d.. 가 가장 정확, 다음 @lat,lng
  const pin = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(url);
  if (pin) return named(Number(pin[1]), Number(pin[2]));
  const at = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(url);
  if (at) return named(Number(at[1]), Number(at[2]));
  for (const key of ['q', 'query', 'll', 'destination', 'daddr', 'sll']) {
    const v = u.searchParams.get(key);
    const m = v ? /^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/.exec(v) : null;
    if (m) return named(Number(m[1]), Number(m[2]));
  }
  // 네이버 지도: ?lat=..&lng=.. 또는 c=경도,위도,줌
  const lat = u.searchParams.get('lat');
  const lng = u.searchParams.get('lng');
  if (lat && lng) return named(Number(lat), Number(lng));
  const c = u.searchParams.get('c');
  const cm = c ? /^(-?\d+\.\d+),(-?\d+\.\d+)/.exec(c) : null;
  if (cm && Math.abs(Number(cm[1])) <= 180 && Math.abs(Number(cm[2])) <= 90)
    return named(Number(cm[2]), Number(cm[1]));
  return null;
}

/** 나눠 내기: 한 사람 몫 (소수 자리수만큼 올림 — 모자라지 않게) */
export function splitShare(total: number, people: number, digits: number): number {
  if (people < 1) return total;
  const f = 10 ** digits;
  return Math.ceil((total / people) * f) / f;
}
