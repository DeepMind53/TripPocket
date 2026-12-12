import { KR_SIGUNGU, type LocalDate } from '@trippocket/shared';

/**
 * 관광지 붐빔 예측 (실험실 "관광지 붐빔 예측", 한국관광공사 15128555) — 순수 함수.
 * 1) 장소 주소(없으면 여행지 이름) → 시군구 코드: 이 기기 안에서 표로 찾는다 (좌표·내 위치를 쓰지 않음)
 * 2) 그 시군구 관광지 목록에서 장소 이름이 맞는 곳 → 그날 집중률 (공사 예측값 그대로, 판단 문구 없음)
 */
interface Sigungu {
  code: string;
  /** 시도 이름 여러 꼴 ("서울특별시" · "서울시" · "서울") */
  sido: string[];
  /** "수원시 장안구" → ["수원시", "장안구"] */
  words: string[];
}

/** 시도 줄임말 (주소에 흔히 쓰는 꼴) */
const SIDO_SHORT: Record<string, string[]> = {
  충청북도: ['충북'],
  충청남도: ['충남'],
  전라북도: ['전북'],
  전북특별자치도: ['전북', '전라북도'],
  전라남도: ['전남'],
  경상북도: ['경북'],
  경상남도: ['경남'],
  강원특별자치도: ['강원', '강원도'],
  제주특별자치도: ['제주', '제주도'],
};

function sidoNames(full: string): string[] {
  const city = /(특별자치시|특별시|광역시)$/.exec(full);
  // 서울특별시 → 서울·서울시, 경기도 → 경기 (제주특별자치도 → 제주시로 줄이면 시군구 제주시와 겹친다)
  const base = city ? full.slice(0, city.index) : full.replace(/(특별자치도|도)$/, '');
  return [...new Set([full, base, ...(city ? [`${base}시`] : []), ...(SIDO_SHORT[full] ?? [])])];
}

let table: Sigungu[] | null = null;
function sigungus(): Sigungu[] {
  table ??= KR_SIGUNGU.split('\n').map((line) => {
    const [code, sido, name] = line.split(',');
    return { code: code!, sido: sidoNames(sido!), words: name!.split(' ') };
  });
  return table;
}

/**
 * 한국 주소 → 시군구 코드 ("서울특별시 종로구 사직로 161" → "11110", "제주 제주시 …" → "50110").
 * 시도가 없으면 전국에서 하나뿐인 이름만, 구가 나뉜 시(수원시 …)는 구까지 있어야. 모르면 null
 */
export function sigunguOf(address: string): string | null {
  const tokens = address
    .replace(/[(),]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && t !== '대한민국');
  if (tokens.length === 0) return null;
  const all = sigungus();
  const inSido = all.filter((s) => s.sido.includes(tokens[0]!));
  // 세종처럼 시도 하나가 곧 시군구 하나
  if (inSido.length === 1) return inSido[0]!.code;
  const rest = inSido.length ? tokens.slice(1) : tokens;
  const pool = inSido.length ? inSido : all;
  const hits = pool.filter((s) => s.words.every((w, i) => rest[i] === w));
  // "수원시 장안구"처럼 더 긴 이름이 맞으면 그것, 같은 길이가 여럿이면(시도 없는 "중구") 모름
  const best = Math.max(0, ...hits.map((h) => h.words.length));
  const top = hits.filter((h) => h.words.length === best);
  if (top.length !== 1) return null;
  // 구가 나뉜 시를 시까지만 적었으면 모름 (수원시 → 장안구? 권선구?)
  const city = top[0]!;
  if (
    pool.some(
      (s) => s !== city && s.words.length > city.words.length && s.words[0] === city.words[0],
    )
  )
    return null;
  return city.code;
}

/** 여행지 이름 → 시군구 코드 ("강릉" → 강릉시). 하나로 정해질 때만 */
export function sigunguOfName(name: string): string | null {
  const n = name.trim().replace(/\s+/g, '');
  if (n.length < 2) return null;
  const hits = sigungus().filter(
    (s) => s.words.length === 1 && [`${n}시`, `${n}군`, `${n}구`, n].includes(s.words[0]!),
  );
  return hits.length === 1 ? hits[0]!.code : null;
}

const squash = (s: string) => s.toLowerCase().replace(/[\s·.,'"\-_/]/g, '');

/** 관광지 이름 → 찾을 말: 괄호·대괄호 설명을 뺀 본 이름 + 괄호 안 다른 이름 ("거슨세미(세미오름, 샘오름)") */
export function crowdKeys(name: string): string[] {
  const main = squash(name.replace(/\[.*?\]|\(.*?\)/g, ''));
  const alt = [...name.matchAll(/\((.*?)\)/g)]
    .flatMap((m) => m[1]!.split(','))
    .map(squash)
    // "관덕정(제주)"처럼 지역 표시는 빼려고 3글자 이상만
    .filter((k) => k.length >= 3);
  return [...new Set([main, ...alt])].filter((k) => k.length >= 2);
}

export interface CrowdData {
  days: string[];
  spots: { name: string; rates: (number | null)[] }[];
}

/**
 * 장소 이름 → 그날 집중률 (%). 이름이 같거나, 장소 이름이 관광지 이름(3글자 이상)을 품으면 맞음 — 가장 긴 것.
 * 맞는 곳이 없거나 그날 값이 없으면 null
 */
export function crowdRateOf(placeName: string, date: LocalDate, data: CrowdData): number | null {
  const p = squash(placeName.replace(/\[.*?\]|\(.*?\)/g, ''));
  if (p.length < 2) return null;
  const di = data.days.indexOf(date);
  if (di < 0) return null;
  let best: { len: number; rate: number | null } | null = null;
  for (const s of data.spots)
    for (const k of crowdKeys(s.name)) {
      const ok = k === p || (k.length >= 3 && p.includes(k));
      if (ok && (!best || k.length > best.len)) best = { len: k.length, rate: s.rates[di] ?? null };
    }
  return best?.rate ?? null;
}
