import { DATA_GO_KR, getDataGoKr, memo, okItems, str } from './dataGoKr';

/**
 * 국내 공항 주차장 남은 자리 (실험실 "airportParking", 2026-12-14) — 공공데이터포털, 서비스마다 활용신청 필요.
 * - 인천: 인천국제공항공사 주차 정보(StatusOfParking) — 주차장마다 주차 대수·전체 면수
 * - 그 밖 14곳: 한국공항공사 전국공항 실시간 주차정보(15158681) — 공항 한글 이름으로 거른다
 * 보내는 것은 키뿐 (공항 코드도 보내지 않고 전체 목록을 받아 서버가 거른다). 5분 보관
 */
export interface ParkingLot {
  name: string;
  /** 전체 면수 */
  total: number;
  /** 지금 주차된 차 */
  used: number;
}

/** 한국공항공사 공항 → 응답의 한글 공항 이름에 들어 있는 글자 */
export const KAC_PARKING: Readonly<Record<string, string>> = {
  GMP: '김포',
  PUS: '김해',
  CJU: '제주',
  TAE: '대구',
  CJJ: '청주',
  KWJ: '광주',
  RSU: '여수',
  USN: '울산',
  KPO: '포항',
  WJU: '원주',
  YNY: '양양',
  MWX: '무안',
  HIN: '사천',
  KUV: '군산',
};
export const isParkingAirport = (code: string) => code === 'ICN' || code in KAC_PARKING;

const num = (v: unknown) => {
  const n = Number(str(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : NaN;
};
const lot = (name: string, total: number, used: number): ParkingLot[] =>
  name && total > 0 && used >= 0 ? [{ name, total, used: Math.min(used, total) }] : [];

export function parseIcnParking(raw: unknown): ParkingLot[] {
  return okItems(raw).flatMap((r) => lot(str(r.floor), num(r.parkingarea), num(r.parking)));
}

export function parseKacParking(raw: unknown, airport: string): ParkingLot[] {
  const want = KAC_PARKING[airport];
  if (!want) return [];
  return okItems(raw)
    .filter((r) => str(r.aprKor).includes(want))
    .flatMap((r) =>
      lot(str(r.parkingAirportCodeName), num(r.parkingFullSpace), num(r.parkingIstay)),
    );
}

export async function airportParking(airport: string, key: string): Promise<ParkingLot[]> {
  const k = encodeURIComponent(key);
  if (airport === 'ICN')
    return memo('icn-parking', 5, async () =>
      parseIcnParking(
        await getDataGoKr(
          'icn_parking',
          `${DATA_GO_KR}/B551177/StatusOfParking/getTrackingParking?serviceKey=${k}&type=json&numOfRows=50&pageNo=1`,
        ),
      ),
    );
  // 한국공항공사는 한 번에 모든 공항 — 받은 목록을 공항마다 거른다
  const all = await memo('kac-parking', 5, () =>
    getDataGoKr(
      'kac_parking',
      `${DATA_GO_KR}/B551178/parking-realtime-status/info?serviceKey=${k}&type=json&numOfRows=200&pageNo=1`,
    ),
  );
  return parseKacParking(all, airport);
}
