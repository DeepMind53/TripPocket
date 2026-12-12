/**
 * 국내 교통 운행 상태 응답 (서버 routes/transport.ts → 웹 실험실 "열차 운행 정보"·"여객선 운항 상태").
 * 공공데이터포털 값을 그대로 옮긴 것 — 판단 문구 없음
 */
export interface TrainStop {
  station: string;
  /** 도착 HH:mm */
  arr?: string | undefined;
  /** 출발 HH:mm */
  dep?: string | undefined;
}

export interface TrainRun {
  /** 앞의 0을 뺀 열차 번호 ("101") */
  trainNo: string;
  /** 코레일 계획: 출발역·종착역과 그 시각 */
  plan?:
    { from: string; to: string; dep?: string | undefined; arr?: string | undefined } | undefined;
  /** 운행 기록 (정차역 순서) — 아직 안 올라왔으면 빈 배열 */
  stops: TrainStop[];
}

export interface FerrySailing {
  ship: string;
  /** 면허 항로 이름 그대로 ("목포-제주") */
  route: string;
  /** 운항 방향에 맞춘 출발·도착 항 */
  from?: string | undefined;
  to?: string | undefined;
  /** 출항 시각 HH:mm */
  sailTm: string;
  /** 마지막 운항 상태 이름 그대로 ("출항중"·"완료" …) */
  status: string;
  /** 그 상태가 기록된 시각 HH:mm */
  at?: string | undefined;
  /** 그 상태의 항구 */
  port?: string | undefined;
}
