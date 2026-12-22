/**
 * 실험실 "면세·검역 주의" (customsCheck, 2026-12-22 사용자 요청) — 나라·지역별 입국 면세 한도와 검역,
 * 한국인이 자주 걸리는 것. 성인·항공 입국 기준. 앱에 넣은 표라 **월간 갱신 A6에서 공식 사이트로 다시 확인**한다
 * (docs/22 A6, me/monthlyUpdate.ko.ts). 기준일은 CUSTOMS_CHECKED_AT.
 *
 * 지역 키: 나라 코드, 규정이 다른 곳은 따로 — US-HI 하와이, GU 괌, ID-BA 발리, EU(유럽연합 공통).
 * 공식 근거를 못 찾아 넣지 않은 곳(다음 갱신 때 확인): 필리핀 PH, 말레이시아 MY, 사이판 MP, 스위스 CH,
 * 중국 비거주자 면세액, 괌 면세액, 홍콩 고기 규정, 태국 전자담배 벌금액
 */
export const CUSTOMS_CHECKED_AT = '2026-12-22';

export interface CustomsRegion {
  /** 화면 이름 */
  name: string;
  /** 면세·한도 (한 줄씩, 22자 안쪽) */
  limits: readonly string[];
  /** 한국인이 자주 걸리는 것·검역 (강조) */
  watch: readonly string[];
  /** 공식 출처 */
  url: string;
}

export const ENTRY_CUSTOMS: Readonly<Record<string, CustomsRegion>> = {
  JP: {
    name: '일본',
    limits: ['물품 20만엔까지 면세', '술 3병(760ml)', '담배 200개비', '현금 100만엔 넘으면 신고'],
    watch: [
      '육포·소시지·햄 반입 금지',
      '고기 든 반찬도 걸려요',
      '슈도에페드린 든 감기약 주의',
      '약은 1개월분 넘으면 사전 확인',
    ],
    url: 'https://www.customs.go.jp/english/summary/passenger.htm',
  },
  CN: {
    name: '중국 본토',
    limits: ['술 1.5L(12도 이상)', '담배 400개비', '현금 2만위안 넘으면 신고'],
    watch: ['고기·과일·채소·유제품 금지', '소시지·육포·생과일 주의'],
    url: 'http://english.customs.gov.cn/',
  },
  HK: {
    name: '홍콩',
    limits: ['술 1L(30도 넘는 것)', '담배 19개비까지만 면세', '현금 12만 홍콩달러 넘으면 신고'],
    watch: ['담배 1갑(20개비)도 과세', '전자담배·가열담배 반입 금지'],
    url: 'https://www.customs.gov.hk/en/passenger_clearance/',
  },
  MO: {
    name: '마카오',
    limits: ['술 1L(30도 넘는 것)', '담배 19개비까지만 면세', '현금 12만 파타카 넘으면 신고'],
    watch: ['담배 1갑(20개비)도 과세', '전자담배 반입 금지'],
    url: 'https://www.customs.gov.mo/',
  },
  TW: {
    name: '대만',
    limits: ['물품 2만 대만달러까지 면세', '술 1.5L(18세 이상)', '담배 200개비(20세 이상)'],
    watch: [
      '돼지고기 가공품 금지(ASF)',
      '첫 적발 벌금 20만 대만달러',
      '라면 스프·소시지·육포 주의',
      '전자담배 반입 금지',
    ],
    url: 'https://web.customs.gov.tw/',
  },
  TH: {
    name: '태국',
    limits: ['물품 2만바트까지 면세', '술 1L', '담배 200개비(1보루)', '외화 2만달러 넘으면 신고'],
    watch: ['전자담배 반입·사용 금지', '담배 2보루는 걸려요'],
    url: 'https://www.customs.go.th/',
  },
  VN: {
    name: '베트남',
    limits: [
      '물품 1천만동까지 면세',
      '술 20도 이상 1.5L',
      '담배 200개비',
      '현금 5천달러 넘으면 신고',
    ],
    watch: ['전자담배·가열담배 금지', '아이코스도 벌금 대상'],
    url: 'https://www.customs.gov.vn/',
  },
  SG: {
    name: '싱가포르',
    limits: [
      '물품 500싱가포르달러 면세',
      '(48시간 안 귀국은 100)',
      '술 2L까지',
      '현금 2만 싱달러 넘으면 신고',
    ],
    watch: ['담배는 1개비부터 과세', '껌·전자담배 반입 금지', '일부 약은 사전 허가'],
    url: 'https://www.customs.gov.sg/individuals/going-through-customs/',
  },
  ID: {
    name: '인도네시아',
    limits: ['물품 500달러까지 면세', '술 1L', '담배 200개비', '세관 신고는 All Indonesia 앱'],
    watch: ['고기 든 반찬 주의'],
    url: 'https://www.beacukai.go.id/',
  },
  'ID-BA': {
    name: '발리',
    limits: ['물품 500달러까지 면세', '술 1L', '담배 200개비', '세관 신고는 All Indonesia 앱'],
    watch: ['관광세 15만 루피아 따로', '고기 든 반찬 주의'],
    url: 'https://lovebali.baliprov.go.id/',
  },
  US: {
    name: '미국',
    limits: [
      '선물 100달러까지 면세',
      '술 1L(21세 이상)',
      '담배 200개비',
      '현금 1만달러 넘으면 신고',
    ],
    watch: ['육포·소시지·햄 반입 금지', '고기 든 라면 스프도 주의', '생과일 반입 금지'],
    url: 'https://www.cbp.gov/travel/international-visitors',
  },
  'US-HI': {
    name: '하와이',
    limits: ['미국 세관 기준과 같아요', '술 1L(21세 이상)', '담배 200개비', '농산물 신고서 따로'],
    watch: ['육포·소시지·햄 반입 금지', '과일·식물·흙 엄격'],
    url: 'https://hdoa.hawaii.gov/pi/',
  },
  GU: {
    name: '괌',
    limits: ['미국과 따로인 괌 세관', '신고서는 짐 없어도 필수', '담배 200개비'],
    watch: ['과일·식물·동물 반입 금지', '고기는 허가 필요'],
    url: 'https://cqa.guam.gov/',
  },
  AU: {
    name: '호주',
    limits: ['물품 900호주달러 면세', '술 2.25L', '담배 25개비', '현금 1만 호주달러 넘으면 신고'],
    watch: [
      '음식은 모두 신고해야 해요',
      '김치·라면·과자도 신고',
      '미신고 벌금 2,664호주달러~',
      '고기 제품은 비자 취소 사례',
    ],
    url: 'https://www.agriculture.gov.au/biosecurity-trade/travelling/to-australia',
  },
  EU: {
    name: '유럽연합',
    limits: [
      '물품 430유로까지 면세',
      '술 22도 넘는 것 1L',
      '담배 200개비',
      '현금 1만유로 넘으면 신고',
    ],
    watch: ['고기·유제품 반입 금지', '육포·소시지·치즈 주의'],
    url: 'https://taxation-customs.ec.europa.eu/travellers_en',
  },
  GB: {
    name: '영국',
    limits: ['물품 390파운드까지 면세', '증류주 4L', '담배 200개비', '현금 1만파운드 넘으면 신고'],
    watch: ['고기·유제품 반입 금지', 'EU산 돼지고기·치즈도 금지'],
    url: 'https://www.gov.uk/duty-free-goods',
  },
};

/** 한국 귀국 (관세청·농림축산식품부) */
export const RETURN_CUSTOMS: CustomsRegion = {
  name: '한국 귀국',
  limits: [
    '물품 800달러까지 면세',
    '술 2병, 합계 2L·400달러',
    '담배 200개비',
    '향수 100ml',
    '만 19세 미만은 술·담배 없음',
  ],
  watch: [
    '미신고 적발 가산세 40%',
    '자진 신고 시 30% 감면',
    '돼지고기 가공품 과태료 500만원~',
    '소시지·육포·고기만두 주의',
    '생과일도 검역 대상',
  ],
  url: 'https://www.customs.go.kr/kcs/cm/cntnts/cntntsView.do?cntntsId=829&mi=2842',
};
