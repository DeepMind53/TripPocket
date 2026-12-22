import { CITY_LOCAL } from '../../data/cityLocal';
import { CHECKED_DATES } from './checkedDates';

/**
 * 관리자 월간 갱신 요청문 (사용자 요청 2026-10-27): 팝업에서 [복사]해 Claude에게 그대로 붙여 넣는 글.
 * 긴 글이라 i18n 키 대신 이 파일에 둔다 (법적 고지와 같은 방식). 목록 근거: docs/22-recurring-tasks.md (번호 같게).
 * 2026-12-12 다시 정리 (사용자 요청 "요점 위주로, 업데이트 날짜가 꼭 바뀌게"): 화면에 보이는 확인 날짜는
 * checkedDates.ts 목록에서 만들어 빠지지 않게 하고, 오늘 날짜를 요청문에 넣는다
 */
export function monthlyUpdateRequest(month: string, today: string): string {
  const dates = CHECKED_DATES.map(
    (d) =>
      `- ${d.name} = ${d.date} · ${d.what} · ${d.file}` +
      (d.shown ? ` · 화면: ${d.shown}` : '') +
      (d.onlyWhenChanged ? ' · 글을 고친 날만' : ''),
  ).join('\n');
  return `트립포켓 ${month} 월간 정보 갱신을 해 줘. (D:\\Travel_Planner, docs/22-recurring-tasks.md 기준, 오늘 ${today})

[규칙]
- 공식 출처(정부·공관·관광청·운영사·서비스 문서)로 확인하고, 바뀐 것만 고친다
- 확인한 항목은 내용이 그대로여도 아래 [날짜]의 값을 ${today}로 바꾼다 (화면에 "업데이트"로 보임)
- 확인 못 한 항목은 날짜를 두고 보고한다
- 먼저 지난 갱신 이후 커밋을 보고, 주기적으로 확인할 정보가 새로 생겼으면 이 요청문
  (apps/web/src/features/me/monthlyUpdate.ko.ts)·checkedDates.ts·docs/22에 같은 번호로 더한다

[날짜] 확인하면 ${today}로 바꿀 값
${dates}

[A. 출국·안전]
A1. 입국 필수 항목 20개국 (비자·무비자 기간·입국신고·전자여행허가·여권) — essentials.ts
A2. 나라별 이벤트: 끝난 것 빼고 새 공식 이벤트 더하기 — TRAVEL_EVENTS
A2-2. 해외 도시 축제·행사·연휴 (일본·중국·대만 30곳씩, 그 밖 100곳, 도시 목록·이모지 data/cities.ts): 끝난 것 빼고, 앞으로 12개월 중 새로 발표된 날짜 더하기,
    "예상" 날짜(라마단·녜피 등)는 확정되면 고치기, 도시 목록이 바뀌었으면 고치기 — apps/web/src/data/cityEvents.data.ts
A3. 전자여행허가 (ETIAS 시행일·ETA-IL·JESTA·새 나라) — health.ts ENTRY_PERMITS
A4. 긴급 연락처 (경찰·구급·영사콜센터, 빠진 나라 추가) — emergency.ts
A5. 여행지 특보: 나라별 링크, 일본 JMA_CODE 새 코드, 홍콩 천문대 코드표,
    MeteoAlarm 피드 이름·이용 조건 — alerts.ts, 서버 services/nationalAlerts.ts
A6. 나라·지역별 입국 면세 한도·검역·한국인이 자주 걸리는 것, 한국 귀국 면세·과태료
    (일본·중국·홍콩·마카오·대만·태국·베트남·싱가포르·인도네시아·발리·미국·하와이·괌·호주·EU·영국,
    빠진 필리핀·말레이시아·사이판·스위스는 공식 근거를 찾으면 더하기) — apps/web/src/data/customs.data.ts

[B. 이동·현지]
B1. 공항 목록·터미널 — airports.ts
B2. 공공데이터포털 API 응답 형식·주소 (인천공항·한국공항공사·외교부·기상청·코레일·
    해양교통안전공단·질병관리청·관광공사) — 서버 services/*, 응답이 바뀌었으면 시험 fixture도
B3. 수하물 대표값 (official: false 확인) — baggage.ts
B4. 항공사 회원 등급 — airlineTiers.ts
B5. 철도·지하철·버스 이름 — transit.ts
B6. 국내 역·터미널 (신설·폐지·정차역) — krStations.ts
B7. 교통카드·결제 팁·카드 사진·공식 링크 — transitCards.ts, ko.json localInfo
    (사진 없는 카드는 위키미디어 자유 이용 사진 360px + 작가·라이선스)
B8. 도시별 현지 정보 (지금 ${CITY_LOCAL.length}곳, 계속 더하기) — cityLocal.ts·cityLocal2.ts
B9. 대중교통 안내 (요금·환승·앱, note의 "곧 바뀜" 날짜 지남) — transitGuide.ts
B10. 공휴일: 다음 해 태국·말레이시아(scripts/gen-holidays.mjs), 대만 TaiwanCalendar, 한국 임시공휴일
B11. B5·B7·B8·B9가 같은 도시끼리 어긋나지 않는지, 공항 → 숙소 길찾기 링크

[C. 기능에 쓰는 외부 정보]
C1. 숙소 최저가 링크 (아고다 경로·할인 페이지, 예약 앱 검색 주소) — agodaRoutes.ts, lodgingLinks.ts
C2. 환율 보조 출처 — fxService.ts
C3. 회화·택시·건강 카드 번역 — phrases.ts, health.ts
C4. 영수증 인식: 한·일·영 영수증 2~3장 → 품목 표 (receipt.test.ts에 새 모양 추가)
C5. AI 추천 0곳인 기준점이 있는지 (성수역·서면역·신주쿠역·타이베이역)
C6. 도움말·소개 카드 문구가 지금 화면과 맞는지 — IntroCarousel.tsx, content.ko.ts HELP

[D. 무료 사용량·과금 방지]
D1. 서버 apiUsage.ts APIS 전체를 차례로: 무료 한도·요금 변경 → APIS와 docs/code-map.md §3 표
D2. 한도가 끝났을 때 대체 동작 — docs/23
D3. API 주소·버전 폐기 공지 (Azure Image Analysis 4.0 종료 2028-09-25)
D4. AI 모델 폐기 (Gemini·Workers AI·Groq) — 서버 config.ts *_MODEL
D5. 키 유효기간 (.env 각 키 위 안내, 값은 출력하지 말 것)
D6. 유료 가격 참고 — docs/21

[E. 법적 고지]
E1. APIS의 외부 서비스가 개인정보처리방침 3절·DATA_SOURCES에 모두 있는지 — content.ko.ts
    (글을 고쳤으면 UPDATED를 ${today}로)
E2. 오픈소스 목록 — node apps/web/scripts/gen-licenses.mjs

[F. 보안·품질]
F1. pnpm audit --prod (high 이상만, 메이저 버전은 먼저 묻기), pnpm outdated는 목록만
F2. pnpm check, pnpm e2e
F3. 문구 규칙 — copy.test.ts

[G. 문서]
G1. PROGRESS.md 현재·다음 할 일
G2. docs/code-map.md·03-architecture.md가 실제 파일과 맞는지
G3. docs/README.md 문서 상태

[H. 사람이 직접 — 보고 끝에 체크리스트로]
- 백업이 매일 생기는지(E:\\TripPocketBackup), 분기마다 복구 리허설(1·4·7·10월)
- Windows 업데이트 뒤 서버 자동 시작
- 키 도메인 제한, Google Cloud 하루 할당량 상한
- 도메인 갱신일, Google 결제 카드·Cloudflare 토큰 만료
- 공공데이터포털 활용기간 (한 달 전 연장신청)
- API 사용량 20% 아래였던 API, 숨긴 후기·개선 제안
- 실험실에서 정식으로 넣거나 뺄 것

끝나면 바뀐 것·출처·확인 못 한 것을 표로 보고해 줘. 커밋·푸시는 보고를 보고 내가 말할게.`;
}
