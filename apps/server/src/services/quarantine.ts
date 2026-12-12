import { guardApi, trackApi } from './apiUsage';
import { dataItems } from './publicInfo';

/**
 * 질병관리청 검역관리지역 (공공데이터포털 15139251, 2026-12-12 실험실 "검역감염병 지정 나라").
 * 나라별로 지금 지정된 검역감염병(뎅기열·황열·콜레라 …)을 그대로 옮긴다 — 자체 판단·건강 조언 없음.
 * 보내는 것은 키·쪽 번호뿐(사용자 정보 없음). 전체 목록을 하루 한 번 받아 서버 메모리에 두고 나라 코드로 거른다
 */
const URL_BASE = 'https://apis.data.go.kr/1790387/QuarantineRegion/NationDisease';
const DAY = 86_400_000;
const ROWS = 2000;

export interface QuarantineDisease {
  /** 검역감염병 이름 (원문, 예: "뎅기열") */
  name: string;
  /** 지정 시작일 YYYY-MM-DD */
  since: string;
}

/**
 * 질병관리청 나라 이름 중 브라우저·Node 내장 한국어 이름(Intl.DisplayNames)과 다른 것 (2026-12-12 실제 응답으로 확인).
 * 띄어쓰기는 비교 전에 뺀다
 */
const ALIASES: Record<string, string> = {
  러시아연방: 'RU',
  '마이크로네시아(코스라이제도)': 'FM',
  미국령버진제도: 'VI',
  버뮤다제도: 'BM',
  '보스니아-헤르체고비나': 'BA',
  세이쉴: 'SC',
  세인트마틴섬: 'MF',
  세인트킷츠네비스: 'KN',
  솔로몬아일랜드: 'SB',
  아랍에미레이트: 'AE',
  아프카니스탄: 'AF',
  안굴라: 'AI',
  에리트레아: 'ER',
  영국령버진제도: 'VG',
  '왈리,푸트나제도': 'WF',
  우르과이: 'UY',
  중앙아프리카: 'CF',
  콩고: 'CG',
  콩고민주공화국: 'CD',
  쿠크제도: 'CK',
  키르바시: 'KI',
};

const squash = (s: string) => s.replace(/\s+/g, '');

let byName: Map<string, string> | null = null;
/** 한국어 나라 이름 → ISO 코드 표 (AA~ZZ 중 Intl이 이름을 아는 것 + 별칭). 처음 한 번만 만든다 */
function nameTable(): Map<string, string> {
  if (byName) return byName;
  const m = new Map<string, string>();
  try {
    const dn = new Intl.DisplayNames(['ko'], { type: 'region' });
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (const a of A)
      for (const b of A) {
        const code = a + b;
        const n = dn.of(code);
        if (n && n !== code) m.set(squash(n), code);
      }
  } catch {
    // Intl 한국어 데이터가 없으면 별칭만
  }
  for (const [n, code] of Object.entries(ALIASES)) m.set(squash(n), code);
  byName = m;
  return m;
}

/** 질병관리청 나라 이름 → ISO 3166-1 코드. 모르는 이름("OTHER", "00" 등)은 null */
export function countryCodeFromKo(name: string): string | null {
  const n = squash(name);
  if (!n) return null;
  return nameTable().get(n) ?? null;
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * NationDisease 응답 → 나라 코드별 지금 지정된 검역감염병.
 * 사용 중(useYn Y)이고, 시작일이 오늘 이전이고, 종료일이 없거나 오늘 이후인 줄만. 같은 감염병은 하나로
 */
export function parseQuarantine(raw: unknown, today: string): Record<string, QuarantineDisease[]> {
  const out: Record<string, QuarantineDisease[]> = {};
  for (const i of dataItems(raw)) {
    if (str(i.useYn) !== 'Y') continue;
    const name = str(i.ovseaIcdKornNm);
    const since = str(i.srvlncBgngYmd);
    const end = str(i.srvlncEndYmd);
    if (!name || (DATE_RE.test(since) && since > today) || (end && end < today)) continue;
    const cc = countryCodeFromKo(str(i.ntnNm));
    if (!cc) continue;
    const list = (out[cc] ??= []);
    if (list.some((d) => d.name === name)) continue;
    list.push({ name: name.slice(0, 40), since: DATE_RE.test(since) ? since : '' });
  }
  for (const list of Object.values(out)) list.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return out;
}

const seoulToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());

let cache: { at: number; value: Record<string, QuarantineDisease[]> } | null = null;
let failedAt = 0;
export const resetQuarantineCache = () => {
  cache = null;
  failedAt = 0;
};

async function fetchAll(key: string): Promise<Record<string, QuarantineDisease[]>> {
  const pages: unknown[] = [];
  // 전체 약 1,200줄 — 보통 한 번, 늘어나도 최대 3쪽
  for (let page = 1; page <= 3; page++) {
    guardApi('kdca_quarantine');
    trackApi('kdca_quarantine');
    const q = `serviceKey=${encodeURIComponent(key)}&pageNo=${page}&numOfRows=${ROWS}&resType=2`;
    const res = await fetch(`${URL_BASE}?${q}`, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`kdca_quarantine ${res.status}`);
    const body = (await res.json()) as {
      response?: { body?: { totalCount?: number | string } };
    };
    pages.push(body);
    const total = Number(body.response?.body?.totalCount ?? 0);
    if (!(total > page * ROWS)) break;
  }
  const today = seoulToday();
  const out: Record<string, QuarantineDisease[]> = {};
  for (const p of pages) {
    for (const [cc, list] of Object.entries(parseQuarantine(p, today))) {
      const acc = (out[cc] ??= []);
      for (const d of list) if (!acc.some((x) => x.name === d.name)) acc.push(d);
    }
  }
  return out;
}

/** 한 나라의 지금 지정된 검역감염병. 전체 목록은 하루 한 번 (실패하면 사흘 안의 지난 값, 없으면 throw) */
export async function quarantineFor(cc: string, key: string): Promise<QuarantineDisease[]> {
  // 실패하면 10분 동안 다시 부르지 않는다 (장애 때 요청마다 외부 호출이 몰리지 않게)
  if ((!cache || Date.now() - cache.at >= DAY) && Date.now() - failedAt >= 10 * 60_000) {
    try {
      cache = { at: Date.now(), value: await fetchAll(key) };
    } catch (e) {
      failedAt = Date.now();
      if (!cache || Date.now() - cache.at >= 3 * DAY) throw e;
    }
  }
  if (!cache || Date.now() - cache.at >= 3 * DAY) throw new Error('kdca_quarantine cooling down');
  return cache.value[cc] ?? [];
}
