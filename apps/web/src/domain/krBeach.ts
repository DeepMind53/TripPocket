import { distanceKm, KR_BEACHES } from '@trippocket/shared';

/**
 * 국내 공식 해수욕장 찾기 (실험실 "해변 파도·자외선", 기상청 전국 해수욕장 날씨 15102239) — 순수 함수.
 * 일정 이름에 공식 해수욕장 이름이 들어 있고, 장소 좌표가 그 해수욕장에서 5km 안일 때만 번호를 준다.
 * 같은 이름(송정·옥계 …)은 가까운 쪽. 좌표는 기기 안에서만 비교하고 서버에는 번호만 보낸다
 */
export interface KrBeach {
  num: number;
  name: string;
  lat: number;
  lng: number;
  /** 이름에서 찾을 말 (띄어쓰기·"해수욕장/해변" 뺀 것, 괄호 안 다른 이름) */
  keys: string[];
}

const SUFFIX = /(해수욕장|해변|해안|비치)$/;
const squash = (s: string) => s.toLowerCase().replace(/[\s·.()&-]/g, '');

/** "월정리해변(월정리해수욕장)" → ["월정리"], "송도해변(포항)" → ["송도"] */
export function beachKeys(name: string): string[] {
  const parts = [
    name.replace(/\(.*?\)/g, ''),
    ...[...name.matchAll(/\((.*?)\)/g)].map((m) => m[1]!),
  ];
  const keys = parts
    .map((p) => squash(p).replace(SUFFIX, ''))
    // 지역 표시 괄호(포항·부산·동해·옹진군)는 이름이 아니다 — 원래 이름에 해수욕장 말이 있던 것만
    .filter((k, i) => k.length >= 2 && (i === 0 || SUFFIX.test(squash(parts[i]!))));
  return [...new Set(keys)];
}

let table: KrBeach[] | null = null;
export function krBeaches(): KrBeach[] {
  table ??= KR_BEACHES.split('\n').map((line) => {
    const [num, name, lat, lng] = line.split(',');
    return {
      num: Number(num),
      name: name!,
      lat: Number(lat),
      lng: Number(lng),
      keys: beachKeys(name!),
    };
  });
  return table;
}

const MAX_KM = 5;

/** 일정 이름(제목·장소 이름)과 좌표 → 공식 해수욕장 (없으면 null) */
export function krBeachOf(text: string, at: { lat: number; lng: number }): KrBeach | null {
  const t = squash(text);
  let best: KrBeach | null = null;
  let bestKm = MAX_KM;
  for (const b of krBeaches()) {
    if (!b.keys.some((k) => t.includes(k))) continue;
    const d = distanceKm(at, b);
    if (d <= bestKm) {
      best = b;
      bestKm = d;
    }
  }
  return best;
}
