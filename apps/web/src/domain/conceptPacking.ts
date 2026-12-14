import { type TripConceptId } from './tripCover';

/**
 * 실험실 "컨셉 맞춤 준비물" (2026-12-14): 여행 표지 컨셉(tripCover)마다 챙기면 좋은 준비물 후보.
 * 이미 있는 항목은 넣을 때 건너뛴다 (useChecklistDraft.applyTemplate)
 */
export const CONCEPT_PACKING: Record<TripConceptId, readonly string[]> = {
  food: ['소화제', '물티슈', '휴대용 손 소독제', '예약 확인 캡처', '보조 배터리'],
  rest: ['수영복', '선크림', '선글라스', '모자', '방수 팩', '샌들'],
  city: ['편한 운동화', '보조 배터리', '교통카드', '작은 크로스백', '접이식 우산'],
  nature: ['등산화', '바람막이', '벌레 기피제', '물병', '상비약', '헤드랜턴'],
  shopping: ['접이식 장바구니', '여분 캐리어 공간', '여권 사본', '면세 한도 메모', '휴대용 저울'],
  business: ['노트북', '충전기', '명함', '정장', '멀티 어댑터', '회의 자료'],
  family: ['아이 간식', '상비약', '물티슈', '여벌 옷', '휴대용 유모차', '체온계'],
  activity: ['운동복', '여벌 양말', '선크림', '물병', '밴드', '방수 팩'],
};

export const conceptPacking = (id: TripConceptId): readonly string[] => CONCEPT_PACKING[id];
