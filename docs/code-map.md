# 코드 지도 (실제 구조) — 고칠 때 여기서 시작

> 2026-11-12 만듦 · 2026-12-04 코드와 맞춤. **어디를 고치나**는 이 문서, 전체 그림과 이유는 [`03-architecture.md`](03-architecture.md), 문서 목록은 [`README.md`](README.md).
> 구조가 바뀌면 같은 커밋에서 이 문서도 고친다.

## 1. 한눈에

```
휴대폰·PC 브라우저 ── https://trippocket.day (Cloudflare Pages: 정적 파일 + functions/)
   │  화면·데이터: IndexedDB(Dexie)가 1차 저장소 → 서버 없이도 전부 동작
   │  /api/*, /auth/* 만 ─▶ functions/_proxy.ts (비밀 헤더 x-tp-proxy + 들어온 주소 x-tp-origin)
   ▼
Tailscale Funnel https://jin-server.tail0844c0.ts.net ─▶ 홈 PC 127.0.0.1:8787 (Fastify + node:sqlite)
   └─▶ 외부 API: Google Places·Routes · Geoapify · NAVER API HUB · 카카오 로컬 · 수출입은행 · AviationStack
        · Gemini → Workers AI → Groq · 특보(GDACS·USGS·외교부·기상청 한국·일본·미국·대만·캐나다)
        · 공공데이터포털(공항·입국·안전공지·축제·미세먼지) · 위키백과 · Google Vision → Azure Read · 아고다 · SerpApi
```

- 옛 주소 `trippocket.pages.dev`의 화면 이동은 `functions/_middleware.ts`가 새 주소로 301. 앱 파일·API·로그인은 그대로 통과
  (설치된 앱은 `MovedBanner`로 안내). 서버 `WEB_ORIGIN`은 두 주소를 모두 허용
- 결정 근거: ADR-0001(로컬 우선)·0002(PWA)·0003(홈 PC 서버)·0004(지도)·0005(스택)·0006(Pages 프록시)·0007(무료 백업)·0008(여행지 특보)
  ·0009(사용 통계)·0010(숙소 최저가)·0011(디자인 개편 "여행 노선")·0012(영수증 글자 인식·기기 사진)·0013(나갈 시각 알림)·0014(내 기록 계정마다)·0016(사진 멤버 공유)

## 2. 폴더

| 위치 | 하는 일 |
|---|---|
| `packages/shared/src` | 웹·서버 공용 **순수 함수와 Zod 스키마**. 날짜(`date/`), 정렬 키(`order/`), 스키마(`schema/`), 설정·백업·동기화 형식, 장소 데이터·검색(`data/`, `places/`), 환율(`fx/`), 공유용 변환(`share/`), AI 점수(`ai/`), 거리(`geo/`) |
| `apps/web/src/app` | 라우터(`router.tsx` — 홈과 내 여행 `/trips`만 바로, 나머지 화면은 지연 로딩), 로그인 문(`AuthGate`)·관리자 문(`AdminGate`), 레이아웃(`layouts/AppShell`·`TripLayout` — 하단 탭과 ⚡ 플로팅 버튼), PWA 등록(`pwa.ts`) |
| `apps/web/src/features/<기능>` | 화면 단위. 둘 이상이 쓰는 것은 `features/common`으로. 다른 기능의 조각을 바로 쓰는 곳은 꼭 필요할 때만. 지금은 26개 파일이 다른 기능을 쓴다(많은 순: `itinerary`·`bookings`·`travel`·`photos`). 정식이 된 기능은 `labs`에서 제 기능 폴더로 옮겼다(축제·행사 화면은 `events`) — 그 파일을 고칠 때 `common`으로 옮긴다 (2026-12-16 점검 D9) |
| `apps/web/src/data` | **DB 접근은 여기만**: `repositories/`(Dexie), `services/`(여러 저장소를 묶는 일), `sync/`(동기화 엔진), `api/`(서버 호출 — `client.ts`의 `api()`는 오류 대신 결과 종류를 돌려준다), 작은 스토어(`authStore`·`settingsStore`·`labsStore`) |
| `apps/web/src/domain` | 웹 전용 순수 로직 (숙소 밤 계산·일정 정렬·하늘 장면 등). data·shared·features를 import 하지 않는다 (공유 텍스트는 `features/common/shareText.ts`) |
| `apps/web/src/shared` | UI 부품(`ui/`), 훅(`hooks/`), 유틸(`lib/`), 지도 SDK 감싸기(`maps/`) |
| `apps/web/src/sw/sw-template.js` | 직접 만든 서비스 워커 (빌드 때 `vite.config.ts` 플러그인이 파일 목록을 채움) |
| `apps/web/public` | `_headers`(CSP·캐시), `_routes.json`(함수가 도는 경로 — 앱 파일 제외), 아이콘·매니페스트 |
| `apps/server/src/routes` | API. `auth`(소셜 로그인·가입 요청), `me`, `admin`(사용자 관리·API 사용량), `sync`, `share`, `places`, `ai`, `usage`(지도 로드 기록), `routes`(이동 시간), `flights`, `reviews`, `push`, `attachments`(예약 문서·일정 메모 사진·문서), `suggestions`(개선 제안), `alerts`(여행지 특보), `info`(여행지 소개·축제·입국 정보 점검), `krInfo`(국내 공공 정보), `labInfo`(공개 정보: 공항 주차·근처 관광공사·근처 위키·환율 2주), `transport`(열차·여객선 운행), `messages`(관리자 메시지), `observe`(관찰 기록), `lodging`(숙소 최저가: 가격 기록·아고다 찾기·참고 가격), `ocr`(영수증 글자 인식), `vision`(사진 번역·장소·분류), `translate`(개인정보 카드 번역), `stats`(사용 통계) |
| `apps/server/src/services` | 외부 API 호출. **모든 외부 호출은 `apiUsage.ts`의 `guardApi`/`trackApi`를 거친다** |
| `apps/server/src/db` | `migrations.ts` — 이미 배포된 항목은 고치지 말고 뒤에 추가 (지금 34번까지). 웹 기기 DB는 `apps/web/src/data/db.ts` (지금 Dexie 23번) |
| `functions/` | Cloudflare Pages Functions: `_proxy.ts`(→ 홈 서버), `_middleware.ts`(옛 주소 이동) |
| `ops/` | 홈 PC 설치(`install.ps1`, 작업 스케줄러 S4U)·Funnel·운영 문서·`restart-server.ps1`(바탕화면 "TripPocket 서버 재시작.bat") |
| `apps/server/.env` | 비밀값·키. 기능별로 묶고 키마다 [유효기간] 안내 (`.env.example`이 같은 틀, 값 비움). 값은 절대 출력·커밋하지 않는다 |

레이어 방향: `app → features → shared / data / domain` (거꾸로 금지), `packages/shared`는 앱을 import 하지 않는다.

## 3. 자주 하는 수정 — 어디를 고치나

- **화면 문구**: `apps/web/src/i18n/ko.json` (키는 타입 검사됨 — 없는 키는 빌드 실패, 안 쓰는 키는 `i18n/unusedKeys.test.ts`가 실패)
- **기기 캐시 (설정 표에 두는 다시 받을 값)**: 접두어를 `data/cacheKeys.ts`에 더한다 — 백업 파일에서 빠진다
- **여행 멤버 역할 확인 (서버)**: `repositories/membersRepo.ts` `tripRoleOf` 하나만 쓴다. 외부 API 실패 503은 `routes/unavailable.ts`
- **앱이 열려 있을 때 기기 알림**: `shared/lib/localNotify.ts` `notifyLocal` (안드로이드는 서비스 워커 알림만 됨, 같은 tag 한 번)
- **설치·기기 판별 (iOS·안드로이드·앱 안 브라우저)**: `shared/lib/pwaEnv.ts` (서비스 워커 등록은 `app/pwa.ts`)
- **화면 오류 (흰 화면 대신)**: `app/RouteError.tsx` — 라우터 `errorElement`, 1분에 한 번 저절로 새로고침(`app/autoReload.ts`), 사용 횟수 `error.screen`
- **여행에서 빠짐·나가기**: 서버 `DELETE /api/trips/:id/members/:userId`가 남이 내보내면 `member_notices`에 `removed`(`ownerHandover.ts` `noteRemoved`) → 받기 때 웹 `data/services/forgetTrip.ts`로 기기에서 지움(사진은 남김). [나가기]는 `share/ShareSheet` 멤버 목록
- **백업 전체 바꾸기와 계정**: 복원한 행은 `dirty = 2`(계정과 비교 전) + `syncState.restoreMerge` → 다음 받기가 처음부터, 서버 것이 더 새로우면 그것, 아니면 올림 (`data/sync/syncKeys.ts`, `syncEngine` `finishRestoreMerge`)
- **다른 계정의 여행 파일**: 백업 `exportedBy`(선택 칸)가 지금 계정과 다르면 합치기 때 새 id 사본 (`data/services/backupCopy.ts` `asCopy`)
- **오래된 캐시 정리**: 한가할 때 60일 넘은 접두어 캐시를 지움 (`data/cacheKeys.ts` `pruneOldCaches`, `app/App.tsx`)
- **새 화면**: `features/<기능>/XxxPage.tsx` + `app/router.tsx`에 `lazy` 경로. 첫 화면 예산 300KB(`pnpm size`)
- **일정 화면** (2026-11-17 나눔, 파일당 컴포넌트 1개): `itinerary/PlanPage.tsx`(화면 상태·시트) → `DaySection.tsx`(하루) → `ItemRow`·`BookingLine`·`LegLine`·`SunLine`, 빈 날 `EmptyDayRow`·`EmptyRun`(묶기 `planSections.ts`), 크게 본 지도 아래 카드 `MapPager`. 지도 크기 규칙 `domain/mapView.ts`, 시트 대상(날짜·일정)은 `useRouteSheet(...)`의 `setOpen(true, arg)` → `useSheetArg` (브라우저 기록에 저장돼 새로고침해도 같은 대상)
- **방문 기록** (2026-11-24, docs/32): 기록 탭 요약 `records/VisitSummary.tsx` → 전체 `/records/visits` `records/VisitLogPage.tsx`(묶음 `VisitGroup`·줄 `VisitRow`·상세 `VisitItemSheet`). 도시 판정·검색·묶기는 `domain/visitLog.ts`
- **여행 목록**: `features/trips/TripList.tsx`(목록·묶음·카드 — 홈·기록·내 여행이 함께 씀), `TripsPage.tsx`는 `/trips` 화면 틀만 (2026-11-12 나눔)
- **여행 ⋯ 메뉴**: `features/trips/TripMenuSheet.tsx` — 검색·여행 모드·인쇄·공유·설정·삭제. 여행 안 머리 막대(`TripLayout`)·홈 큰 카드·목록 카드가 같은 메뉴를 씀 (2026-12-03)
- **시간대별 날씨 시트**: `features/common/DayHoursSheet.tsx` — 날씨 정보 화면 날짜와 일정 화면 일차 머리 날씨(`DaySection`·`EmptyDayRow` `onWeather`)가 같이 씀 (2026-12-03)
- **필수 항목 직접 추가·공유**: `features/essentials/CustomEssentials.tsx` + `checklistRepo`의 `addCustomEssential`·`shareEssential`·`adoptSharedEssentials` (essentials 목록, category `custom`). 체크는 사람마다 따로. 일행이 공유한 항목은 내 기기가 한 부 받아(`sourceId` = 원본, id = (원본, 나)로 정한 UUID v8) 그 뒤 체크·이름·삭제는 각자 (2026-12-03)
- **역·터미널 예약 동선**: `domain/dayTools.ts` `stationEnds`·`dayLegs`·`routePoints` — 기차·버스·픽업 예약 일정은 이전 장소 → 출발역, 도착역(예약 `end.coords`) → 다음 장소. 걷는 거리 알약(`LegLine`)·지도 순서선과 도착역 핀(`TripMap`, `domain/dayRoute.ts` `exitOf`)·미니맵·하루 동선 길찾기(`dayRouteStops` → 해외 `dayRouteUrl` Google, 국내 `shared/lib/directions.ts` `routeLink` 네이버·카카오, 2026-12-15)·숙소까지 거리에 씀 (2026-12-03)
- **일정 메모 사진·문서**: 예약 문서와 같은 저장소·부품(`BookingDocs` `ownerKey`). 붙인 곳 칸에 `item:<일정 id>`(`attachmentRepo.itemDocKey`), 서버 `POST /api/trips/:tripId/items/:itemId/attachments`. 붙이기는 일정 고치기, 상세에서는 열기만 (2026-12-03)
- **음식점 예약 앱 (설정 `restaurantReserve`, 예전 실험실)**: `domain/reserveLinks.ts`(링크 판별·찾기 주소) + `features/itinerary/ReserveSheet.tsx`. 국내 여행의 음식점 예약 카드(`BookingCard`)·맛집 일정 상세(`ItemDetailSheet`)의 [예약하기] → 네이버 예약·캐치테이블·테이블링. 붙여 둔 링크(`reserveLinks`, 일정 또는 연결된 음식점 예약에)는 예약 화면을 바로, 없으면 이름으로 찾기(테이블링은 웹 검색 `tabling.co.kr/search?keyword=`). 한 줄에 로고 버튼 셋, 로고는 `public/reserve/*.png`(서비스 워커가 미리 받음). 가게 등록 여부를 알려 주는 공개 API가 없어 외부 호출 없음 (2026-12-04)
- **동기화 주기 (docs/35 A4)**: `data/sync/syncSchedule.ts`(간격·쉬기 계산) + `syncTriggers.ts` — 실패하면 30초→최대 10분, 화면이 가려졌거나 3분 동안 만지지 않으면 주기 동기화를 쉬고 다시 만지면 바로. 고친 직후(3초)·온라인·화면 복귀는 그대로
- **실패 안내 (docs/35 A5)**: 누르는 동작은 `shared/lib/runWithToast.ts`로 감싼다 — 예외나 `{ok:false}`면 실패 문구
- **하루 한도 (docs/35 A6)**: 서버의 사람별 하루 한도는 모두 `repositories/userDailyRepo.ts`의 `seoulToday`(한국 자정) 기준·DB 저장 (AI·장소 검색·번역·후기 포인트·길 조회·영수증)
- **시계 (docs/35 A9)**: `useMinuteClock`은 앱 전체가 타이머 하나를 함께 쓴다. 여행 카드 일정 수는 `itemRepo.countByTrip`
- **그림 카드 글자 맞추기**: `shared/lib/svgText.ts` `fitText` — 여행 카드·도장 이미지의 긴 이름을 줄이고 …로 자름
- **공유 링크 기한 (docs/35 B11)**: shared `share/expiry.ts`(trip = 귀국 다음 날까지·d7·d30·none) + 서버 `shares.expiry`·`expires_on`(마이그레이션 26), `PATCH /api/trips/:id/share`로 바꾸기, 지난 링크는 공개 API가 410 → `PublicTripPage` "기한이 지난 링크예요". 끝난 여행의 새 링크는 기본 30일
- **백업 복원 미리보기 (docs/35 B12)**: `domain/backupPreview.ts` `compareBackup` — 파일의 여행 목록, 전체 바꾸기 때 사라질(이 기기에만 있는) 여행 경고
- **여행 끝난 뒤 자동 백업 (docs/35 B20)**: `data/services/autoTripBackup.ts` — 귀국 다음 날부터 7일 안에 홈을 열면 한 번, 사진 빼고 기기 파일 공간(`localBackups`, 최근 5개)에. 끄기는 백업 화면 스위치(`tp-auto-backup`)
- **주인 탈퇴 (docs/35 A7)**: 서버 `repositories/ownerHandover.ts` — 먼저 들어온 편집 일행이 새 주인(함께 쓰는 행도 넘김, `member_notices` → 동기화 받기 `notices`로 한 번 안내), 보기 일행만 있으면 여행 전체를 삭제 표시로 내려보냄
- **일정 화면 성능 (docs/35 A3)**: `DaySection`은 `memo` — `PlanPage`가 날짜별 값(`itemsByDate`·`perDay`·`sunByDay`)을 묶고 함수는 `dayCb`(최신 상태는 ref)로 고정해 넘긴다. 날짜 칸 함수는 날짜를 받는다(`onAdd(date)` 등). 일정 목록 `<ol>`은 `content-visibility:auto`. 날짜 ⋯ 메뉴는 `DayMenuSheet.tsx`, 손동작은 `usePlanGestures.ts`
- **3단계 실험실 (docs/35)**: 예약 시각 맞추기 `domain/bookingDrift.ts`+`DriftNote`(그대로 두기 = item `bookingDriftOk`) · 하루 이동 거리 `dayTools.dayDistance`+`DayDistanceLine` · 짐 맡기기 `domain/luggage.ts`+`LuggageHint` · 도착역→숙소 `DaySection` `stationStay` · 비 오는 시간 `domain/rainHours.ts`+`RainNote`(예보 `hours.pop`, 날씨 캐시 키 `weather4:`)·시간대별 날씨 시트 `itemsAt`
- **사진 축소판 (docs/35 A2)**: `photos.thumb`(Dexie v19, 짧은 변 320px, `shared/lib/imageThumb.ts`) — 붙일 때 만들고, 예전 사진은 목록을 열 때 `photoRepo.fillThumbs`. 목록은 `thumb ?? blob` + `loading="lazy"`. 백업 파일에는 넣지 않는다
- **소개 슬라이드 (docs/35 A11)**: `features/me/IntroCarousel.tsx` 그림 속 글자는 `sample.intro.*`, 지금 장과 양옆 장만 그린다
- **5단계 실험실 (docs/35)**: 오프라인 준비 `data/services/offlinePrep.ts`+`common/OfflinePrepCard`(홈·일정 위, 출발 2일 전부터) · 여권 만료 `domain/passportCheck.ts`+`common/PassportBanner`(홈·일정·새 여행) · 동기화 상태 `me/SyncStatus`(`rejected`) · 회고 카드 `records/TripRecapCard`+`recapTrip.ts`(귀국 뒤 3일, 홈·기록) · 저장 장소 넣기 `saved/SavedToPlanSheet` · 준비물 마지막 확인 `checklist/PackCheckSheet` · 택시 `travel/TaxiPickButton`(여행 모드, 해외)
- **6단계 알림 (docs/35)**: 알림 종류 `flight`·`docs` 추가(shared `PUSH_KINDS`). 필수 항목 기한은 출발 전날 한 번 더(`entry-last:`) · 항공편 변경 `services/flightPush.ts`(30분마다, 출발 6시간 전부터, AirLabs, 마지막 상태 `flight_watch`) · 문서 정리 전 `pushScheduler`(여행 마지막 날 18시, 받은 문서는 `POST /api/attachments/received` → `attachment_received`, 마이그레이션 28) + 홈 `DocsExpiryCard`
- **7단계 실험실 (docs/35)**: 여행 복제 `data/services/cloneTrip.ts`+`trips/CloneTripSheet`(⋯ 메뉴, 날짜 밀기, 개인 기록·예약번호 빼고) · 날짜 미정 여행: shared `Trip.undated` + 날짜 칸 `UNDATED_DATE`(2999-12-31 — 날짜 기반 기능이 저절로 건너뜀), 여행 목록 "언젠가" 묶음, 일정은 가고 싶은 곳만, 설정에서 날짜를 고르면 풀림
- **실험실 → 설정 정식 (2026-12-05, 사용자 요청 "2,3,6,7 빼고 모두 적용")**: 22개가 설정 "일정" 항목(`PLAN_FEATURES`, 설정 키 = 예전 실험실 id)으로. 실험실에는 남은 일정 미루기·캘린더로 내보내기·단위 바꾸기·타이머만 남겼다가 2026-12-10 모두 뺐다(사용자 결정). 지금 실험실은 아래 "지금 실험실" 2개. 일정 기능 묶음은 6개(`PLAN_FEATURE_GROUPS`: 화면·일정 만들기·여행 준비·여행 중·알림·현지 정보). 켜 둔 기기는 `migrateGraduatedLabs`, 처음엔 끔 + 접속마다 `PlanFeaturePrompt`가 하나씩 묻는다
- **설정 "일정"에서 빼고 늘 켬 (2026-12-14, 사용자 요청)**: 지금 일정으로 이동·체크아웃 시각·날씨 주의·시차·현지 공휴일·외교부 안전공지·오프라인 준비(출발 전)·첫 여행 시작 안내·미세먼지·자외선 안내·관광지 방문 집중률·지난 일정 흐리게·다음 장소까지 거리·일출 일몰 (13개). 화면은 `useSettings` 대신 `true`, 값은 옛 백업용으로 `Settings`·`SETTINGS_DEFAULTS`에 남김. `parseSettings`는 `planPromptSeen`에서 모르는 기능만 버린다. 남은 설정 "일정"은 `PLAN_FEATURES`(shared `settings/settings.ts`)
- **실험실 5차 (2026-12-24, 기본 꺼짐, [샘플] `labs/samples/Lab5Samples.tsx`, 테스트 `domain/lab5.test.ts`·`labs/lab5.test.tsx`)**: 시각 맞춰 끼워 넣기 `timeInsert`(`domain/formTimes.timeInsertIndex` → `itemRepo.create` index, `ItemFormSheet`) · 계속 추가 `addAnother`(`ItemFormSheet` [저장하고 하나 더] `resetForNext`) · 머무는 시간 칩 `stayChips`(`formTimes.plusMinutes`) · 고친 내용 되돌리기 `editUndo`(편집 저장 → `snackbar` 전 값 `itemRepo.update`) · 되돌리기 넉넉히 `longUndo`(`app/App` → `toastStore.setUndoDuration(8000)`, `Toaster` 남은 시간 막대 `.tp-toast-bar`·누르는 동안 멈춤) · 챙긴 것 아래로 `checkedSink`(`ChecklistBoard` 보이는 순서만, "챙김 N개") · 박 수 맞춤 수량 `nightQty`(`domain/nightQty`, `ChecklistPage.applyTemplate`) · 숙소 떠나기 전 확인 `checkoutList`(`itinerary/CheckoutChecks` ← `DaySection` 체크아웃 줄, `domain/checkoutItems`, localStorage `tp-checkout:날짜:숙소`) · 오늘 옷차림 `outfitTip`·예보 바뀐 날 `forecastShift`(`itinerary/DayWeatherLines` ← `DaySection`, `domain/outfit`·`domain/forecastShift`, localStorage `tp-fc:시간대:날짜` 하루 한 장) · 기온 범위 막대 `tempBar`(`weather/TempRangeBar` + `domain/tempBar` — 날씨 화면 `WeatherPage` 연결 대기) · 지난 예약 도장 `pastStamp`(`domain/bookingDone`, `BookingsPage` 아래로 + `BookingCard` `stamp`) · 사진 찍은 시각으로 `photoTime`(`domain/photoTime` EXIF 직접 읽기, `photos/usePhotoAttach` → `AttachPickSheet` `guessLabel`) · 검색 결과 바로 열기 `searchOpen`(`trips/TripSearchSheet` → 예약 `?focus=`, 일정은 `item-detail` 시트 arg → `PlanPage` `searchPick`)
- **실험실 4차 → 정식 (2026-12-24 사용자 요청 "1,2,4~11,13,14 기본, 나머지 설정")**: 아래 12개는 늘 켜짐, 면세·검역 주의 `customsCheck`(설정 "여행 준비")·별 보기 좋은 밤 `starNight`(설정 "현지 정보")는 `Settings`로 (켜 둔 기기는 `migrateGraduatedLabs`). 체크 바로 저장은 `useChecklistDraft`의 `instant`가 초안에 바로 저장한 체크를 덮어 씌운다. 경로 다시 보기 샘플 재생은 동선이 없는 여행 카드의 [샘플 재생]. 예전 목록: 체크 바로 저장 `checkSaveNow`(`checklist/useChecklistDraft` toggle → `checklistRepo.setChecked`, 고치던 초안이 없을 때만) · 상세 이전·다음 `detailStep`(`ItemDetailSheet` `onStep`, PlanPage `sameDay`) · 면세·검역 주의 `customsCheck`(표 `data/customs.data.ts` 나라·지역 키 — US-HI·GU·ID-BA·EU 따로, 월간 갱신 A6, 시기·지역 `domain/customsRules.ts`, `home/CustomsCard` ← `HomeLabs`: 출발 3일 전~첫날 여행지, 마지막 날 전날~마지막 날 한국 귀국) · 비행 기록 `flightStats`(`domain/flightLog.ts`, `records/TravelReview`) · 환승 시간 점검 `layoverCheck`(`domain/layover.ts`, `bookings/LayoverLine`·`LayoverText`, `BookingCard`) · 높은 곳 주의 `altitudeNote`(`itinerary/AltitudeNote`, `data/services/labExtras.ts` Open-Meteo Elevation) · 실행 취소 넓히기 `moreUndo`(PlanPage 옮기기·정렬·방문, `DuplicateDaySheet` `undo`) · 다른 날과 바꾸기 `swapDays`(`domain/swapDays.ts` → `itemRepo.setDates`, `DayMenuSheet` → `MoveDaySheet` `title`·`noWish`, 시트 `swap-day`) · 지난 여행 준비물 `pastTripPacking`(`checklist/PastTripPacking` in `TemplateSheet`) · 여러 개 골라 옮기기 `multiPick`(`EditModeList` 체크 칸 + `itinerary/MultiPickBar`) · 해 드는 창가 `sunSideSeat`(`domain/sunSide.ts` 대권 12점·태양 방위, `FlightInfoBar` [창가] `SunSideLine`) · 별 보기 좋은 밤 `starNight`(`domain/starNight.ts` 시간별 날씨 코드 20~23시 + `moonAt`, `DaySection`) · 가기 좋은 달 `bestMonths`(`domain/bestMonths.ts`, `labExtras.getMonthClimate` archive 3년, `trips/BestMonths` in `NewTripPage`) · 여행 경로 다시 보기 `routeReplay`(`domain/routeReplay.ts`, `records/RouteReplay` → `ReplayPlayer`(지도·0.5/1/2배·화면 밖이면 멈춤)·`ReplayStopCard`(종류·메모·사진 누르면 사진 창)·`useReplayData`(내 사진+멤버 공유 사진)·`replayFrame.ts`(저장 그림·동영상 아래 여행 이름·지도 출처 띠) · 첫 화면 `ReplayPreview`(지도 위 전체 동선 한 장 ← `replayStill.ts` 화면 밖 지도, 못 불러오면 `RouteReplayCanvas`)·`ReplayDayLegend`(일차 색) · 동영상 저장(2026-12-28)은 재생과 따로 `replayVideoStore`(한 번에 하나, 화면을 떠나도 계속) → `replayVideo.ts`(장면마다 H.264 → `domain/mp4.ts`, 안 되면 녹화) → `backupUtils.downloadFile`, 장면 계산 `domain/replayVideo.ts`, 샘플 재생 `labs/samples/RouteReplayLabSample` → `records/RouteReplaySample`). [샘플]은 `labs/samples/Lab4Samples.tsx`. 같은 날 준비물 담당 `packAssignee`·컨셉 준비물 `conceptPacking`은 설정 "여행 준비"로 정식(켜 둔 기기는 `migrateGraduatedLabs`). 예전 기록: 2026-12-15 실험실은 준비물 담당·컨셉 준비물 (사용자 보류). 3차 7개(에이전트 토의로 고름, 문구 `lab3.<id>`, 샘플 `labs/samples/<Id>Sample.tsx`)는 같은 날 정리(사용자 요청 "3,4,7,8 기본·9 설정·5,6 삭제"): 늘 켜짐 = 먼 날 비 확률 `climateOdds`(`domain/climateOdds`·`data/services/climateService` Open-Meteo archive 10년 ±3일, `weather/ClimateOddsLine` 날씨 화면) · 쉬는 날 확인 `closedDayCheck`(`domain/osmHours` `osmClosedOn`, `data/closedDayHours`·`itinerary/useClosedDays`·`ClosedDayNote`, 기존 `/api/places/osm-hours`, 보이는 날만·30일 저장·켠 동안 20회) · 여권 잃었을 때 `lostPassportSteps`(`common/LostPassportSteps`, 긴급 시트) · 1년 중 지금 환율 `fxYearRange`(`domain/fxYearRange`·`data/services/fxYearService` Frankfurter 1년, 없는 통화는 `GET /api/labs/fx-year/:cur` ← 서버 `services/fxHistory.ts` `fx_history` 1년치·6시간마다 빠진 날 채움, `fx/FxYearRange`). 설정 "여행 준비" = 시차 적응 `jetLagPlan`(`domain/jetLagPlan`, `home/JetLagPlanBox`, 켜 둔 기기는 `migrateGraduatedLabs`). 뺌 = 도착 첫 한 시간·이동 예약 확인. 같은 날 정식(늘 켜짐, 사용자 요청 "2,3,4,5,7,8,9,10"): 환율 목표 알림 `fxTarget` · 여행 카드 표지 `tripCover` · 환율 2주 `fxTrend` · 더 한산한 날 `quietDay` · 온라인 체크인 `checkinOpen` · 빠른 시각 `quickTimes` · 초성 검색 `chosungSearch` · 도시 소개 `cityWiki`(새 여행 만들기 1단계, `trips/CityWiki` → `/api/info/summary`). 이 기기에서 켜 둔 값은 버림(늘 켜짐이라 옮길 것 없음). `tourNear`·`wikiNear`는 설정 "근처 추천"(`nearbyWish`)으로 합침
- **특정 지역 전용 기능 뺌 (2026-12-15, 사용자 결정)**: 일본 더위 지수·홍콩 태풍·폭우 신호·홍콩 버스 도착·미국 국립공원 알림·미국 공항 지연·유럽 꽃가루. 서버 `services/heatJp`·`hkBus`·`npsAlerts`·`usAirports`, 경로 `/api/labs/heat-jp`·`hk-bus`·`nps`·`us-airports`, APIS `env_wbgt`·`kmb_eta`·`nps`·`faa_status`, `NPS_API_KEY`, 웹 `labs/HeatJpSection`·`useHkSignal`·`HkBusEta`·`NpsSection`·`PollenSection`, `travelInfo.getPollen` 모두 지움. 홍콩 천문대 특보(`services/nationalAlerts.ts` `hko`)는 여행지 특보에 그대로
- **설정 "일정"에서 뺀 꾸밈 기능 (2026-12-15, 사용자 결정)**: 오늘의 한마디 `phraseOfDay`·여행지 소개 `cityIntro`(`home/CityIntro` 지움)·장소 맞춤 팁 `placeTips`. 축제는 일정 추가 [축제·행사](`itinerary/FestivalPick`)와 마이 → 도시 축제(늘 보임)만 남기고 `festivals`(빠른 메뉴 `common/FestivalsSection`)·`cityEvents`(`common/CityEventsSection`, 현지 정보·새 여행) 뺌. 값은 옛 백업용으로 `Settings`에 남기고 `PLAN_FEATURES`·묶음·`planLabels.ts`에서만 뺐다
- **근처 추천 (설정 `nearbyWish`, 2026-12-15 합침)**: 하루 칸 "근처 가고 싶은 곳" 줄 + 일정 상세 `itinerary/NearPicks` — 1km 안 가고 싶은 곳은 기기 자료로 바로(`domain/nearPicks.ts` `wishesNear`), [근처 추천 보기]를 누르면 국내 관광공사·해외 위키백과(`POST /api/labs/tour-near`·`wiki-near`)
- **더 짧은 순서 닫기 (2026-12-15)**: `itinerary/ShorterOrderHint` [X] — 그날 장소 순서·좌표 지문을 localStorage `tp-shorter-closed`(최근 50개)에 남기고, 장소·순서가 바뀌면 다시 보인다
- **항공 예약 → 일정 (2026-12-06)**: `domain/bookingPlan.ts` `planDraftsFromBooking` — [출발 공항 "OO 체크인", 출발 2시간 전] → [항공편, 출발 시각] → [도착 공항 "OO 도착", 도착 1시간 뒤], 자정을 넘으면 날짜도(`shiftTime`). 예약을 고치면 `pairDrafts`가 공항 이름으로 짝지어 맞춘다(예전 예약은 출발 공항 일정을 새로 만들지 않음)
- **일정 사이 이동 수단 (2026-12-06, 사용자 요청)**: 일정 사이 [?] (`features/itinerary/LegLine.tsx`, 늘 보임) → `LegModeSheet` 9가지(도보·지하철·기차·자동차·비행기·버스·택시·자전거·기타, 선 아이콘 `legModes.ts`). 값은 도착하는 일정 `ItineraryItem.legMode`(shared 스키마, Dexie v20 — 인덱스 없음, 동기화됨). 하루 이동 거리(`domain/dayTools.ts` `dayDistance`)는 수단별 합, 걷기 = 도보 + 안 고른 구간(많이 걷는 날 판단)
- **시간 입력 (2026-12-07, 사용자 요청)**: `shared/ui/TimeInput.tsx` 시·분 두 칸(시 두 자리 → 분 칸으로, "0930" 붙여 넣기도), 치는 동안 [확인], 시를 비우면 시간 지움. 치는 동안엔 바깥 값으로 덮지 않는다(늦게 돌아온 저장값이 칸을 되돌리던 문제). 테스트는 `test/time.ts` `typeTime`·`timeOf`
- **이동 수단으로 재기 (2026-12-07, 사용자 요청)**: 고른 수단(`items.legModes`, Dexie v21 — 예전 `legMode`는 첫 수단으로 같이 저장)으로 한 번 잰다. 버스·지하철·기차는 함께 골라 그 조합의 가장 빠른 길(`legMeasure`, shared). 서버 `POST /api/routes/leg`(`routes/routes.ts`, `services/routes.ts` `googleLeg`·`geoapifyLeg`) — Google Routes Essentials(교통 반영 없음), 한 사람 하루 50번(`legUsageRepo`, 길 조회와 따로). 결과는 기기에만 30일(`data/api/legEta.ts`), 줄 끝 [다시 재기]. 길이 없으면(일본 대중교통 등) "경로 없음"과 직선거리. 대중교통 줄에는 역·정류장까지 걷는 시간(`parts`의 walk)도 보이고, 하루 이동 거리는 잰 구간이면 실제 거리·수단별 몫을 쓴다(2026-12-13, `dayDistance` `kmOf`)
  - 구간 끝 중 좌표가 없으면 칩 옆 "위치가 없어 못 재요". 주소·이름만 있는 일정(이름으로 친 숙소 예약 등)은 `data/placeCoordsFill.ts`가 주소로 한 번 찾아 일정·숙소/음식점 예약에 좌표를 채운다. 기차·버스 예약의 빈 출발역·도착역 좌표도 역 이름으로 (2026-12-10)
- **주의 — 공용 스키마를 바꾸면 서버도 다시 빌드·재시작**: 서버 동기화가 `parseRecord`(shared zod)로 거르며 모르는 칸을 지운다. 2026-12-07 `legMode`가 옛 서버에서 지워져 고른 이동 수단이 사라졌다
- **새 설정 항목**: shared `settings/settings.ts`(검사·기본값) → `SettingsPage`
- **일정 표시 기능 (설정 "일정")**: shared `PLAN_FEATURES`에 추가 + `features/settings/planLabels.ts` + `FeaturePreview` 샘플. 처음엔 끔, `features/me/PlanFeaturePrompt.tsx`가 접속마다 하나씩 묻고 `planPromptSeen`(계정 설정, 서버가 합침)에 남긴다. `planPromptV`가 없는 옛 설정은 모두 끄고 다시 묻는다
- **앱 안 국내 지도**: 설정 `domesticMap` → `data/mapChoice.ts`(매번 묻기는 메모리에만) → `shared/maps` `chooseProvider`
- **좁은 화면·큰 글씨**: Tailwind `tight:` 변형(폭 340px 이하 또는 글자 115% 이상, `html[data-big-text]`). 검사 `tests/e2e/text-fit.spec.ts`
- **여행 도시 목록 (2026-12-13 사용자 요청)**: `data/cities.ts` 한국 50·일본/중국/대만 30씩·그 밖 100곳, 도시마다 특색 이모지 5~8개(2026-12-15 늘림), 이모지·아이콘 줄은 빈칸 없이 한 흐름으로 이어 붙임(묶음은 `contents`로 보조기기용만) — 여행 만들기 이모지 맨 위 "여행 도시 이모지" 줄(`trips/EmojiPicker` → `shared/lib/emojiRows` `cityEmojis`), 여행지 → 도시는 `domain/cityEvents.ts` `citiesOfTrip`(이름·행정 단위, 아니면 60km 안 가장 가까운 한 곳)
- **날씨 배경 (`weatherBackdrop`, 2026-12-13 사용자 요청, 2026-12-14 정식·늘 켜짐)**: `app/layouts` AppShell·TripLayout → `features/common/WeatherBackdrop`(따로 불러옴) → `WeatherBackdropLayers` — 앱 화면은 가장 가까운 여행, 여행 화면은 그 여행(`tripId`, 2026-12-16) 여행지의 지금 시각 날씨·나라·도시 배경(2026-12-15, 시간별 예보 `weatherAt`, 분마다 다시 봄)(`domain/weatherBackdrop.ts`: 하늘·비 세기·바람·계절·눈사람·물 높이). 그림은 `WeatherCanvas`(색 토큰 풀기·빈 곳 누르기) → `weatherEngine.ts`(canvas 2D: 해·구름·안개·눈 쌓임·눈사람·차오르는 물·물고기·상어·번개·바람 물건·미세먼지). 예보에 하루 최대 풍속(`wind_speed_10m_max`) 추가.
  - 밤하늘·나라·도시 (2026-12-15 사용자 요청): `domain/skyScene.ts`(달 모양 `moonAt`·밤 `isNightAt`·나라 꽃·단풍·명절·유성우·오로라·무지개·아지랑이·서리·반딧불이·노을·나비·잠자리) + `domain/citySky.ts`(도시 id별: 바닷가 갈매기·열대 야자수·항구 불빛·은하수·레이저 쇼·에펠탑·제주 유채·축제 날짜). 그리기는 `features/common/skyExtras.ts`(달·토끼·고양이·별·꽃잎·등불)·`skyCity.ts`(불꽃·비행기·열기구·박쥐 등)·`skyMore.ts`(별자리·금성·산타·우박·연·칠석)·`skyLandmarks.ts`(도시 실루엣 17가지), 색은 `weatherColors.ts`. 날씨와 겹칠 때 어색한 것은 `skyScene.fitWeather`가 뺀다(비·눈엔 등·전구·실루엣만, 뇌우엔 실루엣·우박만), `weatherEngine`이 `scene.layer`로 부른다. 음력·인도 명절 날짜 표는 2028년까지라 해마다 늘린다
- **여행 그림** (실험실 `tripArt`): 2026-12-14 뺐다 (사용자 결정). 옛 `art:` 표시는 이모지로 보인다 (`shared/lib/tripMark.ts`가 모름)
- **도시 축제·행사 (2026-12-13 사용자 요청, 2026-12-15 설정 없이 두 곳만)**: 국내는 관광공사 자료(`data/api/festivals.ts` → `POST /api/info/festivals`), 해외 행사 자료 `data/cityEvents.data.ts`(처음 쓸 때 `data/cityEvents.ts` `useCityEvents`로 받음, 첫 화면 크기 밖), 맞추기 `domain/cityEvents.ts`(여행지 좌표 60km 안·이름). 보이는 곳은 일정 추가 [축제·행사] `itinerary/FestivalPick.tsx`와 도시별 목록 `/city-events` `events/CityEventsPage`(마이 메뉴에 늘 보임, 검색 결과만 — 맞는 도시 3곳까지, 검색어는 `?q=`). 설정 `cityEvents`·`festivals`와 `common/CityEventsSection`·`FestivalsSection`은 2026-12-15 뺐다. 월간 갱신 A2-2
- **새 실험 기능**: `data/labsStore.ts`의 `LABS`에 id 추가 → `ko.json` `labs.item.<id>.name/desc` → 기능 코드에서 `useLab('<id>')`. 실험을 정식으로 옮기면 `Settings`·`PLAN_FEATURES`(묶음)·`planLabels.ts`에 넣고, 켜 둔 기기 값은 `settingsStore.migrateGraduatedLabs`로 옮긴다 (2026-11-10). 새 실험은 반드시 [샘플]도: `common/previewIds.ts` + `FeaturePreview.tsx` case.
- **여행 표시** (이모지·선 아이콘·글자 도장, 실험실 `tripMark` 2026-12-03): 저장은 `trip.cover.emoji` + `cover.mark`(`icon:<이름>`·`stamp:<글자>`, 해석 `shared/lib/tripMark.ts`). 화면은 `shared/ui/TripMark`(아이콘 그림은 처음 쓸 때 불러옴), 고르기는 `trips/EmojiPicker`. 나라별 이모지는 `shared/lib/coverColors.ts` (나라마다 10개). 글로 보낼 때·옛 앱은 emoji를 쓴다
  정식 기능이 되면 `LABS`에서 빼고 `useLab` 분기를 지운다
  - 2026-12-11 실험 12개 (계산 `domain/labIdeas.ts`): 정식이 된 것 — 예약 글 붙여 넣기 `pasteBooking`(`bookings/BookingScanButton.tsx`)·새로 바뀐 일정 `groupChanges`(`data/changedItems.ts`, `ItemRow` 점)·이동 수단 추천 `legSuggest`·위치 없을 때 바로 고치기 `noPlaceFix`(`DaySection`·`LegLine`)·이동 수단 한 번에 `dayLegMode`(`DayMenuSheet`, 2026-12-14 설정)·도움말 검색 `helpSearch`·첫 여행 시작 안내 `firstTripGuide`. 공유로 장소 저장·앱 아이콘 바로가기·새 일정 시각 제안·하루 이동 시간 합계·최근 장소는 2026-12-14 뺐다. 테스트 `labs/ideaLabs.test.tsx`
  - 13번째 영업시간 OSM으로도 `osmHours` (2026-12-11, docs/23 §2): `itinerary/OsmHours.tsx` → `POST /api/places/osm-hours`(`services/osmHours.ts`, Overpass 60m·이름 맞춤, 메모리 하루 캐시) → `domain/osmHours.ts`로 요일별 해석. Google 좌표는 보내지 않음
  - 2026-12-14 새 실험 10개 → 1~7번 늘 켜짐(useLab 지움), 짐 무게 `bagWeight` 뺌(`weightG` 칸은 옛 백업용) (사용자 요청, 계산 `domain/labWorld.ts`, 서버 `routes/labInfo.ts`, 테스트 `labs/worldLabs.test.tsx`·`test/labInfo.test.ts`):
    (일본 더위 지수·유럽 꽃가루·미국 국립공원 알림·홍콩 신호·미국 공항 지연·홍콩 버스 도착은 2026-12-15 뺐다 — 위 "특정 지역 전용 기능 뺌") ·
    공항 주차 `airportParking`(`bookings/FlightLabLines` 항공 예약 카드 → `GET /api/labs/parking/:airport`, `services/airportParking.ts`) ·
    준비물 담당 `packAssignee`(`checklist/AssigneeSheet`, 준비물 `assignee`, Dexie v22) ·
    환율 목표 알림 `fxTarget`(환율 계산기 제목 줄 오른쪽 종 `fx/FxTargetSection` `FxTargetButton` → 팝업에 목표 칸·이하(빨강)/이상(파랑) 토글·저장, 저장값은 종 왼쪽에, 목표는 이 기기 `data/fxTargets.ts`, 앱을 열 때 `fx/FxTargetCheck`를 `AppShell`이 목표 있을 때만 불러옴)
  - 여행 카드 표지 `tripCover`(2026-12-14, 2026-12-15 바꿈: 노선 실루엣·여권 도장 뺌 → 이모지 + 컨셉 배지 최대 4개, 타일 모서리마다 하나). `domain/tripCover.ts` `TRIP_CONCEPTS`·`MAX_CONCEPTS`·`conceptsMark`·`parseConcepts`·`toggleConcept`·`conceptColor`, 저장 `cover.mark = c:<글자들>`(f 미식·r 휴양·c 도시·n 자연·s 쇼핑·b 출장·y 가족·a 액티비티, 옛 `concept:<id>`도 읽음). 화면 `trips/TripCover`(지연 로딩)·`TripCoverArt`·`TripCoverSample`, 고르기 `EmojiPicker`. 컨셉 준비물 `conceptPacking`은 고른 컨셉 모두를 씀. 테두리 진행 고리(2026-12-15 사용자 선택) `tripRing` — 출발 30일 전부터 차오름·여행 중 며칠째·지난 여행은 흐리게, 날짜 미정은 없음
  - 2026-12-14 실험 2차 (사용자 요청, 샘플 `labs/samples/*Samples.tsx`): 근처 관광공사·위키 `tourNear`·`wikiNear`(2026-12-15 설정 "근처 추천" `nearbyWish`로 합침, `itinerary/NearPicks` → `services/labMore.ts`, KorService2 locationBasedList2·위키 geosearch) ·
    환율 2주 `fxTrend`(`fx/FxTrend` → `GET /api/labs/fx-trend/:cur`, 서버 `fx_rates`, 수출입은행에 없는 통화(대만 달러·베트남 동 등)는 `labMore.fxTrendAny`가 jsDelivr currency-api 날짜별 파일로 14일을 채움(6시간 묶음). 2026-12-15: 작은 선 그림 왼쪽에 2주 최고(위)·최저(아래), 글 "100엔 어제보다 +34.3원 (0.4%)" · "2주 최고대비 …"·"2주 최저대비 …"(두 줄, %에도 부호). 글자색 `labTrend.fxTone` — 내리면 빨강·오르면 파랑, 1%마다 10%씩 진하게(10%부터 최대). 계산 `domain/labTrend.ts` `FxTrendSummary` `dayChange`·`dayPct`·`fromMax`·`fromMaxPct`·`fromMin`·`fromMinPct`, 단위 이름 `fx/fxTargetLabel.ts` `fxShortLabel`) · 더 한산한 날 `quietDay`(`useKrCrowdDays`·`CrowdNote`, `domain/labTrend.ts`) ·
    컨셉 준비물 `conceptPacking`(`domain/conceptPacking.ts`) · 온라인 체크인 `checkinOpen`(`bookings/CheckinOpenLine`, `domain/checkinOpen.ts`) · 빠른 시각 `quickTimes`(ItemFormSheet) · 초성 검색 `chosungSearch`(`domain/chosung.ts`, 설정 검색·도시 축제)
  - 2026-12-14 일정 추가 [축제·행사] `itinerary/FestivalPick.tsx`(국내 관광공사 30km·해외 앱 안 자료, + 로 칸 채움, 장소 모르면 네이버·구글 검색) · 도시 축제 화면은 검색 결과만(`events/CityEventsPage`, `?q=`) · 환율 [+금액] `domain/fxQuick.ts`(누르면 더함, 네이버 링크 아래 2×2, 1칸이 약 300원어치인 10의 거듭제곱부터 10배씩 4개)
  - 2026-12-14 정식(사용자 요청 "7~16번"): `beachSea`·`trainRun`·`ferryStatus`·`quarantineRegion`·`weatherBackdrop`은 늘 켜짐, `airportNow`·`embassyContacts`·`crowdForecast`·`airportBus`·`cityEvents`(2026-12-15 설정에서 뺌)는 설정 "일정"(`useSettings`, 켜 둔 기기는 `migrateGraduatedLabs`). 아래 이름은 옛 실험실 id 그대로
  - 재외공관 연락처 `embassyContacts` (2026-12-12, docs/34 §4.4 K6): `common/EmergencySheet.tsx` → `common/EmbassyContacts.tsx`·`MissionCard.tsx` → `travelInfo.getMissions`(기기 30일) → 서버 `GET /api/info/missions`(`routes/info.ts`) → `services/mofaMissions.ts`(외교부 EmbassyService2, APIS `mofa_missions`, 메모리 하루) + 현지 연락처 `localContacts`(LocalContactService2, `mofa_contacts`, HTML → 글자 `htmlToText`). 가까운 순 `domain/missions.ts`
  - 해변 파도·자외선 `beachSea` (2026-12-12, docs/34 §4.3): `domain/beachSpot.ts`(바다 말 + 좌표) → `itinerary/useSeaWaves.ts` → `travelInfo.getMarine`(Open-Meteo Marine, 브라우저 직접, 3시간 캐시) → `itinerary/SeaNote.tsx`. 자외선은 예보 `uvMax`
  - 열차 운행 정보 `trainRun`·여객선 운항 상태 `ferryStatus` (2026-12-12, 공공데이터포털): `domain/transportStatus.ts`(대상 고르기·열차 한 줄) → `data/api/transport.ts` → 서버 `routes/transport.ts` `GET /api/transport/train/:no`·`/api/transport/ferry`(`services/transportStatus.ts`, 코레일 5분·여객선 날짜마다 30분, 맞추기 `matchFerry`는 서버) → `bookings/TransportStatusLine.tsx`(BookingCard·DaySection). 코레일 운행 기록은 다음 날 올라옴
  - 검역감염병 지정 나라 `quarantineRegion` (2026-12-12): 서버 `services/quarantine.ts`(질병관리청 NationDisease `resType=2`, 전체 목록 하루 한 번, 한국어 나라 이름 → ISO `countryCodeFromKo` = Intl 이름 + 별칭) → `GET /api/info/quarantine/:cc` → 웹 `data/services/quarantineInfo.ts`(기기 하루 저장) → `weather/QuarantineNotice.tsx`(외교부 안전공지 아래)
    국내 공식 해수욕장(이름 + 5km, `domain/krBeach.ts`, 표 `shared/data/krBeaches.ts` — `scripts/gen-kr-codes.mjs beach`로 생성, 켜질 때만 불러옴)은 `itinerary/useKrBeaches.ts` → `GET /api/info/beach-kr`(`routes/krInfo.ts`, `services/beachKr.ts` 기상청 15102239: 파고·수온·6~8월 물때, 번호·날짜만) 값이 먼저
  - 관광지 방문 집중률 `crowdForecast` (2026-12-12, 한국관광공사 15128555): `domain/krCrowd.ts`(주소·여행지 이름 → 시군구 코드, 표 `shared/data/krSigungu.ts` — `scripts/gen-kr-codes.mjs sigungu`; 관광지 이름 맞춤) → `itinerary/useKrCrowd.ts` → `GET /api/info/crowd-kr`(`services/crowdKr.ts`, 코드만, 하루 보관) → `itinerary/CrowdNote.tsx`
  - 공항 버스 `airportBus` (2026-12-12, 15095045·15158690): `bookings/AirportBus.tsx`(국내 공항 항공 예약 카드 버튼, `domain/airportBus.ts`) → `bookings/AirportBusList.tsx`(기기 localStorage 7일) → `GET /api/info/airport-bus/:iata`(`services/airportBus.ts`, 공항 코드만, 7일 보관). 공항 출발일 카드(`airportInfo`)와 따로
  - 2026-12-04 실험 12개 (지금은 정식이 되거나 빠짐): 아래 "2026-11-13 3차" 줄의 일정 붙여 넣기·지도 링크·나눠 내기 +
    여행 표시 `tripMark`·음식점 예약 앱 `restaurantReserve`(위 항목) +
    여행 모드 3개 (docs/27 §6.2): 나갈 시각 알림 `leavePush`(`home/OngoingTrip.tsx` → `data/push.ts` `sendLeaveTime` → 서버 `PUT /api/push/leave`, `repositories/pushLeaveRepo.ts`, `pushScheduler.ts`, ADR-0013)·
    오늘 일정 보내기 `todayShare`(`travel/TodayShareButton.tsx`, 공유 링크 `?day=`는 `share/PublicTripPage.tsx`)·모이는 곳 `meetup`(일정 `meetup` 칸 Dexie v15, `itinerary/ItemFormSheet.tsx` 스위치, `home/OngoingTrip.tsx` 카드)
- **2026-11-13 실험실 → 정식 (사용자 요청)**: 설정 "일정·화면" `sunsetDark`(`travel/SunsetDark.tsx`)·`dayNote`·`nextStopDayColor`, 늘 켜짐: 여권 도장 이미지(`records/CountryGrid.tsx`)·여행 요약 카드(`records/TripCardSaveButton.tsx`, 2026-12-23부터 다녀온 여행 카드 안)·메뉴판·안내문 번역(`phrases/PhotoTranslate.tsx`)·사진 속 장소(`photos/LandmarkFinder.tsx`)·사진 분류.
- **2026-11-13 2차 (사용자 요청)**: 회화 소리로 듣기(`phrases/SpeakButton.tsx`, 기기 speechSynthesis)·숙소 방향(빠른 메뉴 `common/LodgingCompass.tsx`, `domain/compass.ts`)은 늘 켜짐으로 정식. 금액 크게 보여 주기·일정 사이 빈 시간·여행기 글로 복사는 뺐다.
  같은 날 2차 실험 11개 중 4개는 설정 "일정"으로 정식(계산 `domain/tripHints.ts`): 오늘의 한마디 `phraseOfDay`(2026-12-15 뺌)·걷기 좋은 시간 `bestWalkTime`·해 지기까지 `daylightLeft`(묶음 "날씨와 현지 정보", 화면 `home/TodayTips.tsx` — `home/OngoingTrip.tsx`에서 지연 로딩),
  더 짧은 순서 `shorterOrder`(묶음 "알림", `itinerary/ShorterOrderHint.tsx` — PlanPage DaySection, 2026-12-15 [X] 닫기). 나머지 7개(숙소 알려 주기·멀리 떨어진 장소·다시 찾은 도시·서울과 기온 비교·한국 연휴 겹침·몇 년 전 오늘·예약 날짜 점검)는 뺐다.
  2026-11-13 3차 실제 기능 (계산 `domain/labTools.ts`, 화면 `features/labs/`, 지금은 설정 "일정" 정식): 하루 메뉴(PlanPage) 여러 일정 붙여 넣기 `BulkAddSheet`,
  일정 입력 지도 링크로 장소 `MapLinkField`(ItemFormSheet, 링크 글자만 읽음), 환율 나눠 내기(FxPage). 남은 일정 미루기·캘린더로 내보내기·단위 바꾸기·타이머는 2026-12-10 뺐다(사용자 결정).
- **예약 추가·편집 (2026-11-24 나눔)**: `features/bookings/BookingFormSheet.tsx`(상태·불러오기·픽업 드랍·식당·기타 칸) + 항공 칸 `FlightFields.tsx` · 숙소 칸 `LodgingFields.tsx` · 작은 칸 부품 `BookingFields.tsx` · 처음 값·저장할 예약 만들기 `bookingForm.ts`(화면 없는 함수, `bookingForm.test.ts`).
  사진으로 예약 정보 자동 채우기 (늘 켜짐) `BookingScanButton.tsx`(종류 고르기 위, 종류 자동 판단 `guessBookingKind`, 글자 인식은 `receiptOcr.readReceipt`, 칸 나누기는 `domain/bookingScan.ts` — 기기 안에서만, 탑승권 바코드는 `parseBoardingPass`로 먼저, ADR-0012 추가)
- **여행 중 오늘 화면 (홈·여행 모드 공통, 2026-11-13)**: `home/OngoingTrip.tsx`(다음 일정 카드·오늘 일정표+시각별 날씨, `travel`이면 특보·숙소 카드 빼고 [일정 보기]는 여행 모드를 끄고 그날로, 나갈 시각 알림) + `home/TripStrip.tsx`(여행 카드·일정 막대). 여행 모드(`travel/TravelModePage.tsx`)는 머리·주의 줄·아침/저녁 칸·엄지 버튼만 따로. 다음 일정 아래 한 줄은 고른 이동 수단 하나만 (`travel/useNextLeg.ts`)
- **다음 일정까지 이동 (여행 모드·여행 중 홈 공통, 2026-11-13)**: `features/travel/useNextLeg.ts`(자동 조회·[새로고침]·[자동차] 조회) + `LegControls.tsx`([도보|대중교통|자동차] + [새로고침 n회 남음]) + `DepartCountdown.tsx`. 서버 `POST /api/routes/eta` `drive: true` → `services/routes.ts` `googleDrive`/`geoapifyDrive`
- **노선도 (설정 "일정·화면" `routeMap`, 2026-11-10 실험실에서 정식)**: 일차 미니맵 `itinerary/DayMiniMap.tsx` → 누르면 여행 전체 노선도 `TripRouteView.tsx`·`TripRouteSheet.tsx`
- **기록 탭 (2026-12-23 순서)**: `records/RecordsPage` = 통계 → 다녀온 여행 `PastTrips`(최근 5개 + [더 보기], `?open=<id>`면 펼친 채로 — 회고 카드) → 펼치면 `PastTripPanel`(요약 한 줄·[일정 보기]·`TripCardSaveButton`·`RouteReplay`·`TripDayNotes`·`TripVisitLine`·`TripPhotoStrip`) → 여행 리뷰 → 방문 기록 → 사진 모아보기
- **사진 멤버 공유·모아보기 (2026-12-23, ADR-0016)**: 서버 `routes/tripPhotos.ts`·`services/tripPhotos.ts`(30일 정리), 웹 `data/api/tripPhotos.ts`·`data/services/photoShare.ts`(공유·옮기기·지우기)·`photoDownload.ts`(모두 받기)·`data/photoSaved.ts`(받음·안내 단계), 목록 훅 `photos/useRemotePhotos.ts`(일정 화면이 미리 받음). 사진 창 `photos/PhotoViewer.tsx`(위 사진·좌우 넘기기) + 아래 칸 `LocalPhotoPanel`·`MemberPhotoPanel`·`ReceiptPanel`, 작은 칸 `PhotoThumb`. 모아보기 `records/PhotoAlbum.tsx`(여행별 `PhotoAlbumTrips` ← `domain/photoGroups.ts`, 여러 장 `PhotoSelectBar`), 받기 안내 `photos/PhotoKeepReminder.tsx`(App, 단계 `domain/photoKeep.ts`)
- **사진·영수증 (늘 켜짐, ADR-0012, 2026-11-11 실험실에서 정식)**: 기기 전용 `photos` 표·`data/repositories/photoRepo.ts`, 찍기 `features/photos/PhotoCaptureButtons.tsx`,
  상세 `ItemPhotos.tsx`·`PhotoViewer.tsx`([다시 분석] 포함), 기록 탭 모아보기 `records/PhotoAlbum.tsx`(사진·영수증 전부, 지운 일정 사진은 "일정 없음", 눌러서 지우기·옮기기·[분류하기]),
  사진 위에 번역 덮기(2026-11-25) `photos/TranslatedPhoto.tsx`(자리 계산 `domain/photoText.ts`, 서버 줄 자리 `ocrRows.ts` `rowBoxes`, 영수증 줄 번역 `POST /api/vision/translate-text` → 기기 `photos.rows`, Dexie v16) — 메뉴판 번역 `phrases/PhotoTranslate.tsx`·영수증 `photos/PhotoViewer.tsx`,
  글자 인식 `data/services/receiptOcr.ts`(서버 `routes/ocr.ts` → `services/ocr.ts`, 글자 상자를 같은 높이끼리 줄로 묶는 `services/ocrRows.ts`) → `deviceOcr.ts`(Tesseract, 한 열 모드), 품목 표 `domain/receipt.ts`(이름·금액 짝짓기, 수량·세금 표시·할인 처리)
- **숙소 최저가 (늘 켜짐, docs/28·ADR-0010)**: 웹 `features/lodging/`(`/lodging-price` 화면 + 숙소 예약 시트 안 시트), 서버 `routes/lodging.ts` + `services/agodaLookup.ts`·`serpapiHotels.ts`, 관리자 `/admin/lodging`
- **여행 모드 (설정 "일정" `tripMode`, docs/25-travel-mode·docs/27)**: `features/travel/TravelModePage.tsx`(`/trips/:tripId/go`), 기기 설정 `data/travelModeStore.ts`
- **시트(아래에서 올라오는 창)**: `shared/ui/BottomSheet.tsx`(처음 열 때 `BottomSheetImpl`을 불러옴). 시트 안 양식 제출은 바깥 양식으로 올라가지 않게 막는다 (2026-11-11). 시트는 한 번에 하나만 보인다 (2026-11-12): 시트 위에 시트가 열리면 `sheetStack.ts`가 열린 순서를 기억해 아래 시트를 숨기고(그려 둔 채라 입력 내용 유지) 위 시트에 "뒤로"를 둔다 — 새 시트를 만들 때 따로 할 일 없음. "뒤로"가 필요 없는 시트는 `backButton={false}`(삭제 확인 창)
- **일정표 출력 (2026-11-25)**: `itinerary/PrintPage.tsx`([간단|상세], 브라우저 인쇄 → PDF 저장) + 하루 칸 `PrintDay.tsx`. 날짜 옆 날씨·작년 기록 문구 `domain/dayPrint.ts` `weatherText`(공유 글·이미지 `features/common/shareText.ts`도 같은 함수), 상세 지도 점 `mapPointsParam`(번호 = 일정 목록 번호)
- **지도·노선도 번호 = 일정 목록 번호 (2026-11-25)**: `TripMap.tsx` `numberOf`, `TripRouteView` 역 `n` — 좌표 없는 일정·메모도 세고 건너뛴다
- **허용·거절할 요청 팝업 (2026-11-25)**: `me/PendingApprovals.tsx`(App에서 로그인하면 늘) ← 서버 `GET /api/me/pending-approvals`(관리자 = 가입 요청, 소유자 = 여행 참여 요청). 고를 때까지 앱을 열 때마다, [나중에]는 이번 실행만
- **공항 색 (2026-11-25)**: `domain/airportColors.ts` — 한 여행 항공이 둘 이상이면 공항마다 노선 색 점선(`BookingCard` `FlightTicket`의 `Point`)
- **꾹 눌러 복사 (2026-11-25)**: `features/common/useLongPressCopy.ts` — 일정 줄 이름·주소, 일정 상세 주소. 줄의 다른 곳을 꾹 누르면 지금처럼 편집 모드
- **알림(toast) (docs/31 B1, 2026-11-25)**: `shared/ui/toastStore.ts` — 한 번에 하나(같은 문구는 시간만 다시), [실행 취소] 알림은 남김, 시트가 열리면 일반 알림 닫기(`sheetStack.ts`). `Toaster.tsx`는 시트 아래 버튼 줄(`data-sheet-footer`)·⚡ 버튼(`data-quick-fab`) 위에 띄운다
- **새 외부 API (서버)**: `services/apiUsage.ts`의 `APIS`에 id·분류(`paid`=과금 가능 / `free`)·무료 월 사용량 추가 →
  호출 직전에 `guardApi(id)`(멈춤이면 `ApiPaused` → 503 `api_paused`), `trackApi(id)` → `ko.json` `apiUsage.name/note`.
  브라우저에서 직접 부르는 유료 API는 `routes/usage.ts`처럼 허용 여부 확인 + 사용 기록 엔드포인트를 둔다
- **AI 엔진 추가·순서**: `services/llm.ts`의 `llmProviders` (OpenAI 호환이면 주소·키·모델만). 모두 실패하면 `basicRecommend.ts`(AI 없이)
- **서버 DB 표 추가**: `db/migrations.ts` 끝에 새 항목 + 테스트
- **웹 DB 표 추가**: `data/db.ts` 버전 올림 + `data/migrations` + 마이그레이션 테스트 (CLAUDE.md)
- **기차·버스 역 고르기 (2026-11-03)**: 예약 폼 `features/bookings/StationPicker.tsx` — 국내는 `data/krStations.ts`(앱에 넣은 역·터미널, 칩으로 노선 거르기, 도시에 하나면 자동 선택), 해외는 서버 `POST /api/places/stations` → `services/stations.ts`(Geoapify 지오코딩+Places, 7일 메모리 캐시, 사람마다 검색 한도 함께). 도착역은 `end.place`
- **Plan B (설정 "일정·화면" `planB`, 2026-11-03 실험실에서 정식)**: 여행 `trip.dayPlans`(날짜별 대안 플랜·조건, 동기화)와 일정 `item.planId`(없으면 기본 일정), Dexie v11. 조건 판단·피로도는 `domain/dayPlan.ts`, 보일 플랜 고르기 `features/itinerary/usePlanView.ts`(일정 화면은 이 목록만 씀), 시트 `DayPlanSheet.tsx`(날짜 머리글을 누름), 아침 컨디션 체크 `ConditionCheck.tsx`(App에서 켰을 때만). 설정 "일정"은 `PLAN_FEATURE_GROUPS` 묶음(화면·알림·날씨와 현지 정보·빠른 메뉴), [지금 설정을 내 기본으로 저장]은 이 기기 `tp-settings-defaults` → 되돌리기가 그 값으로(`settingsStore.resetSettings`), 컨디션·직접 고른 플랜은 기기에만 `data/dayPlanStore.ts`. 피로도 = 당일 컨디션 2 : 전날 이동 거리(장소 사이 직선거리) 1
- **항공 예약 카드 정보 버튼 (2026-12-15, 사용자 요청 "정보가 너무 많아 정신없음")**: `features/bookings/FlightInfoBar.tsx` — 볼 수 있는 정보만 [공항]·[지연]·[체크인]·[주차]·[수하물]·[공항버스] 버튼 한 줄, 누르면 카드 아래 작은 칸에 하나만 (다시 누르면 닫힘, 값은 누를 때 받음). 어느 버튼을 보일지는 `domain/flightInfo.ts` `flightInfoIds`. 칸 안은 기존 `FlightAirportInfo`·`FlightDelay`·`bookings/CheckinOpenLine`·`bookings/FlightLabLines`(주차만)·`BaggageInfo expanded`·`AirportBus`를 그대로 쓴다
- **국내 공항 정보 (2026-11-02)**: 서버 `services/airportInfo.ts`(인천 `B551177/statusOfAllFltDeOdp` = 체크인 카운터·터미널·게이트·수하물, 3일 전~6일 후 / 한국공항공사 `B551178/flight-search/info` = 게이트, 당일만 + `B551178/flight-status` depart·arrival = 3일 전~6일 후 시각, detail = 어제~내일 게이트·수하물(거르기 없어 예정 시각으로 쪽을 반씩 찾음), 2026-12-14) + `routes/flights.ts` `GET /api/flights/:no/airport`. 키는 `DATA_GO_KR_KEY`, 사용량 `icn_flights`·`kac_flights`·`kac_flight_status`. 웹 `features/bookings/FlightAirportInfo.tsx`(확인 시각은 기기에만, `data/flightAirportStore.ts`)
  - 출발 날 공항 지금 `airportNow` (설정, 2026-12-12, docs/33 §2.1): 서버 `services/airportNow.ts`(인천 출국장 T1·T2 2분·편명 카운터 10분·한국공항공사 소요시간·혼잡도 5분 보관) → `GET /api/flights/airport-now?airport=&flight=`. 타입 `packages/shared` `airport/airportNow.ts`. 웹 `bookings/useAirportNow.ts`(출발 날·온라인만) → `AirportNowLines.tsx`, 출국장 묶기 `domain/airportNow.ts`. 사용량 `icn_departure_t1`·`icn_departure_t2`·`icn_baggage`·`kac_process_time`·`kac_congestion`
- **빠른 메뉴 (2026-11-02)**: `features/common/QuickMenuSheets.tsx`. 바로가기 4칸은 `quickShortcuts.ts`(목록·주소·기기 저장) + `ShortcutEditSheet.tsx`,
  이동 정보 카드 `TravelLegCard.tsx`(규칙 `domain/travelLeg.ts`: 출국편 → 렌터카 반납 전 → 귀국편), 렌터카 `CarCard.tsx`,
  위치 저장 `SavedSpotsButtons.tsx` + `data/savedSpots.ts`(이 기기·이번 여행만), 바우처 `LocalInfoSection.tsx`
- **개인정보 (마이)**: `data/travelProfile.ts`(기기에만) — 전자여행허가(`shared data/health.ts` PERMIT_FOR_COUNTRY), 회원번호(`membershipFor`, 등급 `shared data/airlineTiers.ts`),
  보험·비상 연락처(`MySafetyInfo.tsx`), 알레르기 23종·직접 추가(`CustomFoodsField.tsx`)·번역(`TranslateCardsButton.tsx` → 서버 `routes/translate.ts`)
- **건강 카드**: `features/phrases/HealthCardButton.tsx` + `shared data/health.ts`(12개 언어 문장). 모든 보여 주기 카드는 `ShowCard.tsx`(영어 함께)
- **예약 입력**: 교통수단 칩 `shared data/transit.ts`, 역·렌터카 지점 검색(좌표 `start/end.coords`, Dexie v10), 차종·차량번호(`details.carModel/plate`)
- **자판·취소**: 입력칸·펼친 목록이 가려지지 않게 `shared/hooks/useAutoReveal.ts`(App 공통 — 입력칸 위로·입력 뒤 아래 생긴 버튼·결과·펼친 목록 보이게·입력 중 탭 바/빠른 메뉴 숨김 `kb-open`, 계산은 `shared/lib/reveal.ts`, 아래 붙은 줄은 `data-bottom-bar`로 표시), 누른 결과로 이동 `useRevealOn`, 저장 시 빠진 칸으로 `focusField` + 시트 `useKeyboardInset.ts`, 빨간 취소 `shared/ui/CancelSaveRow.tsx`
- **사용 통계 (ADR-0009)**: 서버 `repositories/statsRepo.ts`(저장·요약) + `routes/stats.ts`(앱이 보낸 횟수 받기·관리자 조회),
  요청·로그인 사용자는 `app.ts`의 `onResponse` 훅, 입력·삭제는 `syncRepo`의 `onApplied`. 웹은 `shared/lib/usageCount.ts`의 `countUse('이름')`로 세고
  `data/usageStats.ts`가 동기화 뒤 보낸다. 화면 `features/me/AdminStatsPage.tsx`. 이름에 입력값·id를 넣지 않는다
- **관찰 기록 (ADR-0015)**: 관리자가 고른 사람만 사람별로. 서버 `repositories/observeRepo.ts`(저장·요약·특이 행동 `FLAG_RULES`·90일 정리) + `routes/observe.ts`,
  API 기록은 `app.ts` `onResponse`, `/api/me`의 `usageDetail`. 웹 `data/observe.ts`(대상일 때만 App에서 불러옴, 버튼은 문구 키 또는 `other`),
  화면 `features/me/AdminObservePage.tsx`(`/admin/observe`), 켜기·끄기는 `AdminUsersPage`
- **관리자 전용 기능**: 서버는 `routes/admin.ts`의 `requireAdmin`, 웹은 `useAuth((s) => s.me?.isAdmin)`로 메뉴 표시
- **삭제 확인 팝업**: `shared/ui/confirmStore.ts`의 `confirmDelete(문구)` (모든 삭제는 한 번 더 묻는다)
- **여행지 특보 나라 추가**: 링크는 shared `alerts/alerts.ts` `WEATHER_WARNING_LINKS`, 내용은 서버 `services/nationalAlerts.ts`에 파서 + `APIS` 등록 + docs/24 §7 표
- **월간 갱신 요청문**: 주기적으로 확인할 정보를 넣으면 `features/me/monthlyUpdate.ko.ts`와 docs/22에 같은 번호로 함께 더한다
- **백업·복원**: `features/backup/BackupPage.tsx`, 파일 저장·열기 `backupUtils.ts`(PC 크롬·엣지는 저장 창 `id`로 폴더 기억, 휴대폰은 공유 시트·파일 입력), 이 기기 최근 백업 5개 `data/services/localBackups.ts`(OPFS 파일 — Dexie 표 아님), 형식·검사 shared `backup/`

### 여행 회화·음성 (2026-11-26 20개 언어 × 20문장)
- 문장: `packages/shared/src/data/phrases.ts` (나라 → 언어 `COUNTRY_LANG`)
- 음성: 미리 만든 mp3 `apps/web/public/phrases/` (이름 = `domain/phraseAudio.ts` 해시). 문장을 고치면 `apps/web`에서 `node scripts/gen-phrase-audio.mjs` (Edge 신경망 음성, 중국어 학습 앱의 모듈을 빌려 씀 — `EDGE_TTS_JS`). 시험 `phraseAudio.test.ts`가 빠진·남은 파일을 잡는다
- 받기·재생 (중국어 학습 앱과 같은 방식): 받기 목록 `public/phrases/manifest.json`(언어 → [파일, 바이트]) → `data/phraseAudioCache.ts` `downloadPhraseAudio`가 6개씩 받아 크기를 맞춰 보고 기기 저장소 `tp-phrases`에 → 재생은 같은 주소 `/phrases/…`를 서비스 워커(`sw-template.js` phraseAudio)가 저장본으로 응답(Range는 206). 안 받은 소리는 서버에서 바로
- 화면: 회화 화면 위 [받기] 줄(`features/phrases/PhraseAudioRow.tsx`, 그 말 20개) · 설정 데이터 화면 "회화 소리 데이터"(`features/settings/PhraseAudioGroup.tsx`, 400개 받기·지우기) · [소리로 듣기](`SpeakButton.tsx`)는 안 받았으면 그 말을 먼저 받고 튼다. 여행을 열면 여행지 말을 조용히 받는다(`prefetchPhraseAudio`)
- 화면 시험: `tests/e2e/phraseAudio.prod.spec.ts` (배포 빌드, 갤럭시 엔진. 윈도용 시험 WebKit은 소리를 못 틀어 건너뜀)
- 기기 소리 점검 (2026-11-30): `public/sound-check.html`·`sound-check.js` — 로그인 없이 여는 정적 페이지 `/sound-check.html`. 삐 소리·앱 재생 방식·Web Audio·기기 음성을 차례로 틀어 보고 결과·서비스 워커·저장소 상태를 보여 준다

### 투어·티켓을 기존 일정에 연결 (2026-11-26)
- 규칙: `data/bookingAttach.ts` (`attachBooking`·`detachBooking`), 후보 고르기: `domain/bookingAttach.ts`
- 예약 `attachedItemId` + 일정 `bookingId`. 연결한 일정은 이름·시간·장소 그대로 — `syncBookingToPlan`이 덮어쓰지 않고, 예약을 지워도 일정은 남는다(`bookingRepo.softDelete`)
- 화면: 예약 입력 [일정 장소](`features/bookings/AttachStopField.tsx`), 일정 상세 [예약 연결](`features/itinerary/ItemBookingLink.tsx`)

### 내 기록 (계정마다 따로, ADR-0014)
- 방문·미방문·다녀옴: `data/repositories/markRepo.ts` (표 `itemMarks`). `itemRepo`가 읽을 때 덮어 쓰고, `update`·`setVisit`의 visit·done은 여기로만 저장
- **여행 기록 (2026-12-15 사용자 결정, 설정 `dayNote` 하나)**: 하루 한 줄 기록·하루 끝 돌아보기(`dayRecap`)·여행 회고 카드(`tripRecap`)를 합침. 일정 하루 끝 한 칸에 방문 수·거리 + 한 줄(`itinerary/DaySection`·`DayNoteField`), 귀국 뒤 `records/TripRecapCard`에 날마다 쓴 한 줄(3개까지). 옛 `dayRecap`·`tripRecap`을 켜 둔 설정은 `parseSettings`가 `dayNote`를 켠다
- 하루 한 줄: `data/repositories/dayNoteRepo.ts` (표 `dayNotes`, 훅 `useTripDayNotes`·`useAllDayNotes`). `trip.dayNotes`는 예전 백업 호환용으로만 남음
- 서버: `PERSONAL_TRIP_SCOPED`(packages/shared sync) → `syncRepo.authorize`·`pull`이 자기 행만. 마이그레이션 25가 예전 표시를 여행 주인 것으로 옮김

## 4. 주요 흐름

- **로그인**: 카카오·Google (네이버 로그인은 2026-11-03 뺌, 서버 마이그레이션 22). `/auth/<제공자>/start` → 제공자 → `/auth/<제공자>/callback`. state는 서버 저장 + `__Host-oauth` 쿠키로 대조, 구글은 PKCE.
  콜백 주소는 사용자가 들어온 주소 기준(`requestOrigin`). 처음 보는 계정 → 첫 계정이면 관리자로 가입, 아니면 가입 요청(`join_requests`)
- **동기화**: 기기에서 고친 행에 `dirty` → `syncEngine` push(행마다 멤버십 인가) → pull(서버 rev 이후). 충돌은 나중 도착 채택 + `conflicts` 보관
- **첨부 파일** (예약 문서·일정 메모 사진·문서): 기기 `attachments` 표에 파일째 저장(붙인 곳 = 예약 id 또는 `item:<일정 id>`) →
  여행이 끝나기 전이면 `attachmentRepo`가 `POST /api/trips/:tripId/bookings/:id/attachments` 또는 `.../items/:id/attachments`로 올림
  (파일 10MB, 서버 용량 여행 250MB·계정 500MB — 차면 507 → 기기에만, 하루 뒤 다시) → 다른 기기·일행은 `GET /api/trips/:tripId/attachments`로 받음 — 둘 다 `attachmentRepo.syncTrip`, 예약 화면·일정 화면을 열 때(온라인). 오프라인에서 지운 문서는 `syncState.attachmentDeletes`에 기억했다가 다음 맞추기 때 서버에서 지운다(그동안 받지 않음). 업로드 크기는 경로마다 `bodyLimit`으로만 정한다(파일 형식 파서에는 상한 없음). 같은 첨부 id를 다른 여행·예약으로 올리면 `400 bad_id`.
  끝난 여행의 서버 파일은 `services/attachments.ts` `purgeEndedTripFiles`가 지우고 기기에 받아 둔 것만 남는다. 동기화(`/api/sync`)와는 따로
- **AI 추천** (`routes/ai.ts`): 기준점(가까운 역·숙소·직접 입력 — 드롭다운에서 고르면 그 장소 좌표) → 카테고리(맛집·카페·놀거리 + 직접 키워드 `custom`)끼리 동시에 {
  블로그 수집(NAVER API HUB) → AI 장소 추출(Gemini → Workers AI → Groq → 없으면 지도 검색 + 언급 수) → 근거 id 검증·점수(shared `buildRecommendations`) →
  **국내**: 카카오로 위치 확인, 가까운 곳이 모자라면 Google 장소로 채움 / **해외**: Google 장소 검색이 먼저, 블로그 언급·요약을 이름으로 붙임(블로그에만 있는 곳은 뒤) →
  거리 단계 5 → 10km(shared `pickRadius`, 3곳 이상이면 그 반경, 10km 밖·위치 모르는 곳은 뺀다 — 2026-10-27) } → 6시간 캐시.
  Google 장소 정보는 AI에 보내지 않는다(목록에만 표시). Google 장소 검색은 API 사용량 자동 중지 안에서만 — 멈추면 블로그만으로
- **API 사용량**: `api_usage`(날짜별 호출 수, 날짜는 API마다 무료량 초기화 시간대) + `api_controls`(수동 중지·월/하루 자동 상한).
  무료 월·하루 사용량을 아는 API는 그 95%(남은 5%)에서 자동 중지 (2026-10-27, 전에는 90%). 서버 호출은 `guardApi`/`trackApi`, 브라우저 호출은
  `data/api/usage.ts`의 `externalAllowed`/`reportExternal`(→ `/api/usage/flags`·`/api/usage/map-load`). 브라우저 사용은 늘 기록하고,
  유료 지도(Google·네이버·카카오)는 한 사람 하루 100번을 넘으면 그 사람에게 `flags`가 false → 무료 지도로 (2026-11-12, 전에는 넘으면 기록만 멈춰 덜 세졌다)
  서버에 닿지 않으면(홈 PC 꺼짐·오류) 셀 수 없으니 유료 지도만 막는다(30초 뒤 다시 확인), 무료 API는 그대로 (2026-11-13)

- **후기·포인트** (docs/17): 템플릿·장소 키·검사 = shared `reviews/reviews.ts` (`REVIEW_ASPECTS`·`placeKeyOf`·`ReviewInputSchema`) →
  서버 `routes/reviews.ts`(쓰기는 소유자·편집자만, 동기화된 지난 일정만, 포인트는 서버만 `point_ledger`) →
  웹 `features/reviews/`(상세 시트 [후기 입력]·목록, `ReviewSheet`, `/me/reviews`), 오프라인은 `data/reviewQueue.ts`(동기화 뒤 올림).
  사진(2026-12-28, ADR-0017, 5장): `ReviewPhotoField`·`reviewPhotoDraft` → 서버 `routes/reviewPhotos.ts`·`services/reviewPhotos.ts`(EXIF 지우기·정리).
  장소 검색 결과의 후기 수: `usePlaceReviews` → `PlaceReviewButton` → `PlaceReviewsSheet` (`places/PlacesPage`·`common/PlaceAutocomplete`), 키는 shared `placeKeyOfResult`.
  닉네임 가리기 = `users.hide_nickname` → 보여 줄 때 `User#public_no`, 탈퇴하면 후기의 user_id만 NULL
- **삭제·복원**: 지우면 `deletedAt`(삭제 표시)만 → 마이 → 삭제 기록 복원(`trashRepo`, 7일). 기기는 동기화된 7일 지난 삭제 표시를 한가할 때 정리,
  서버는 `services/maintenance.ts`가 6시간마다 7일 지난 삭제 기록의 내용을 비우고(`purged`) 표시만 남긴다. 받은 기기는 `domain/tombstone.ts` 기준으로 바로 지운다
- **여행지 특보** (docs/24·ADR-0008): 웹 `features/weather/DestinationAlerts`·`useTripAlerts` → `GET /api/alerts?countries=&points=` →
  서버 `services/alerts.ts`(GDACS·USGS·외교부, 10분·3시간 보관) + `nationalAlerts.ts`(기상청: 한국 전국·대만 전국·일본·미국·캐나다는 목적지 좌표 약 10km).
  알림은 `services/alertPush.ts`(출발 7일 전~귀국일, 새 빨강 특보, 여행마다 하루 1번) — `pushScheduler`가 30분마다

### API 사용량 — 등록된 외부 API와 무료 사용량

> Google 장소(검색 Text Search Pro 월 5,000 · 상세 Enterprise 월 1,000 · 현지어 이름 Pro 월 5,000)는 **월 단위 과금이라 하루 한도 없음 (2026-10-26 사용자 결정)** — 월 95% 자동 중지만. 과금 기준은 매번 최신 공식 자료로 확인 (docs/22 D1)
 (2026-10-24 최신 자료로 확인)

| id | 분류 | 무료 사용량 (자동 중지 = 95%) | 근거·메모 |
|---|---|---|---|
| google_places_search | 과금 가능 | 월 5,000 | Text Search **Pro** (FieldMask: id·이름·주소·좌표·지도 링크). 2025-03 SKU별 무료: Essentials 1만·Pro 5천·Enterprise 1천 |
| google_places_details | 과금 가능 | 월 1,000 | Place Details **Enterprise** (평점·영업시간·전화·웹사이트). FieldMask를 바꾸면 등급이 바뀌니 주의 |
| google_maps_js | 과금 가능 | 월 10,000 | Dynamic Maps (지도 1회 로드). 브라우저 |
| google_places_local | 과금 가능 | 월 5,000 | 택시 카드용 현지어 이름 — Place Details **Pro** (docs/20 G4) |
| google_autocomplete | 과금 가능 | 월 10,000 | **검색 백업**(docs/23·ADR-0007): Text Search 무료량이 끝나면 Autocomplete (New). 세션 토큰 |
| google_details_basic | 과금 가능 | 월 10,000 | 자동완성에서 고른 장소의 주소·좌표 — Place Details **Essentials** (FieldMask: formattedAddress,location) |
| google_routes | 과금 가능 | 월 10,000 | 다음 일정 바·구간 시간: Compute Routes Essentials(걷기·대중교통 2건씩, FieldMask: routes.duration. [자동차]를 고를 때만 DRIVE 1건, FieldMask: routes.duration,routes.distanceMeters — 2026-11-13). Google 좌표가 낀 구간만 — 나머지는 Geoapify 먼저. 둘 다 없으면 웹이 직선거리로 어림(팝업 없음). `services/routes.ts`·`POST /api/routes/eta` |
| google_routes_traffic | 과금 가능 | 월 5,000 | 일정 사이 차(자가용·택시) 구간을 교통 반영(Compute Routes Pro, `routingPreference: TRAFFIC_AWARE` + 앞 일정 시각 `departureTime`, 지난 시각이면 지금 교통) — 2026-12-15 사용자 요청 "무료까지만". 무료량 95%에서 자동 중지 → Essentials(막힘 없는 시간). 한국 안 차 길은 Google에 없어 부르지 않음(OSM). 교통을 못 잰 값은 웹이 출발 시각별 혼잡 배수(`domain/driveTraffic.ts`, "혼잡 예상"). `services/routes.ts` `googleLeg`·`POST /api/routes/leg` |
| google_static_maps | 과금 가능 | 월 10,000 | 일정표 상세 출력의 일차 지도(2026-11-25): Maps Static API Essentials, 번호 핀(1~9) + 순서선. `services/staticMap.ts`·`GET /api/maps/static`(한 사람 하루 60장, 기기에만 하루 캐시). **Google Cloud 콘솔에서 Maps Static API를 켜야 함** — 꺼져 있으면 지도 없이 출력 |
| google_vision | 과금 가능 | 월 1,000 | 영수증 글자 인식(ADR-0012): Document Text Detection, [영수증 분석]을 누를 때만, 한 사람 하루 20장. 키 `GOOGLE_VISION_KEY`(없으면 `GOOGLE_PLACES_KEY`). `services/ocr.ts`·`POST /api/ocr` |
| azure_read | 무료 | 월 5,000 | 영수증 백업: Azure AI Vision Read F0 (분당 20). **2028-09-25 서비스 종료 예정**(Image Analysis 4.0, `APIS`의 `retires` → 관리자 화면에 표시). 키 `AZURE_VISION_ENDPOINT`·`AZURE_VISION_KEY`. 둘 다 안 되면 웹이 기기 안 Tesseract.js |
| google_vision_landmark | 과금 가능 | 월 1,000 | 사진 속 장소(ADR-0012): Landmark Detection, 이름만(좌표 버림), 하루 20장. `POST /api/vision/landmark` |
| google_vision_labels | 과금 가능 | 월 1,000 | 사진 분류: Label Detection, 하루 60장. `POST /api/vision/labels`. 사진 번역은 `POST /api/vision/translate`(google_vision → azure_read → 무료 AI) |
| geoapify | 무료 | 하루 3,000 | Google 백업까지 멈추면 검색·택시 카드(역지오코딩), 출발 시각(걷기·approximated_transit). OSM 데이터, 출처 표기 필수. 키 `GEOAPIFY_KEY` |
| openfreemap | 무료 | 없음 | 지도 백업(MapLibre). Google·네이버 지도를 못 쓸 때. 기록만. 브라우저 |
| naver_maps_js | 과금 가능 | 하루·월 6,000,000 | NCP Maps Web Dynamic Map, **대표 계정만** 무료 이용량 (2026-10-24 콘솔 확인: 대표 계정). 브라우저 |
| kakao_map | 과금 가능 | 월 3,000,000 (합산) | 카카오맵 REST API 전체 월 합산 묶음(`pool`). 멈추면 아래 카카오 API 모두 멈춤. 무료 쿼터는 개발자 계정의 첫 카카오맵 앱만(이 앱은 받음, 2026-10-24 사용자 확인) |
| kakao_maps_js | 과금 가능 | 하루 300,000 | 카카오 지도 Web SDK (국내 앱 안 지도를 카카오로 고른 경우). 월은 카카오맵 합산, 넘으면 0.1원/건. 브라우저 |
| kakao_keyword | 과금 가능 | 하루 100,000 | 키워드로 장소 검색, 넘으면 2원/건 |
| kakao_category | 과금 가능 | 하루 100,000 | 카테고리로 장소 검색(가까운 역), 넘으면 2원/건 |
| naver_search | 과금 가능 | 월 775,000 · 하루 25,000 | NAVER API HUB 한시적 무료, 유료 전환은 사전 공지 예정. 하루 값은 옛 개발자센터 기준 |
| gemini | 무료 | 하루 500 | 결제 없는 프로젝트 → 넘으면 거절. Flash-Lite 하루 500~1,000 (태평양 자정) |
| workers-ai | 무료 | 하루 50 | 무료 플랜 1만 Neurons/일 ≈ 분석 50회. Workers 유료 플랜이면 과금되므로 유지 |
| groq | 무료 | 하루 1,000 | 카드 없음 |
| exim | 무료 | 하루 1,000 | |
| aviationstack | 무료 | 월 100 (하루 제한 없음) | 편명으로 항공편 불러오기 — 최근 운항(실시간)만, 미래 시간표는 유료. 같은 편명 7일 저장. 무료는 HTTPS 막힘 → 서버에서 HTTP로 |
| overpass | 무료 | 하루 1000 | 정해진 횟수 없음 — 권장 하루 약 1만 미만, 넘치면 IP별 429. 역 찾기·쉬는 날 확인이 함께 씀 (2026-12-20). User-Agent 필수 |
| open_meteo | 무료 | 하루 10,000 | 비상업, IP당. 브라우저 |
| nager_date · jsdelivr · frankfurter | 무료 | 없음 | 공휴일 · 대만 공휴일·환율 보조 · 환율 보조 2번째(유럽중앙은행, docs/26 C1). 브라우저 |
| icn_flights · kac_flights | 무료 | 하루 500 · 5,000 | 국내 공항 정보: 인천공항 · 한국공항공사 (공공데이터포털 `DATA_GO_KR_KEY`) |
| kac_flight_status | 무료 | 하루 10,000 (개발계정 추정) | 지방 공항 편 3일 전~6일 후 시각, 어제~내일 게이트·수하물 (15158625) |
| korail_train · ferry_status | 무료 | 하루 10,000 · 100 | 실험실 열차 운행 정보 · 여객선 운항 상태 (공공데이터포털 개발 계정, 2026-12-12) |
| mofa_entry · mofa_safety · tourapi | 무료 | 하루 1,000씩 | 외교부 입국 정보 · 안전공지 · 관광공사 축제와 행사(일정 추가 [축제·행사]), 일정 장소 근처 관광지·음식점(KorService2 `locationBasedList2`, 설정 "근처 추천", 좌표 약 100m마다 하루 보관) (docs/26, 같은 키, 서비스마다 활용신청) |
| airkorea | 무료 | 하루 500 | 미세먼지 안내 (같은 키) |
| kdca_quarantine | 무료 | 하루 1,000 | 질병관리청 검역관리지역 — 검역감염병 지정 나라 (같은 키, 전체 목록 하루 한 번) |
| airlabs | 무료 | 월 1,000 | 항공편 지연 (docs/26) |
| google_places_rating | 과금 가능 | 월 1,000 (장소 상세와 합산) | AI 추천 정확도 높이기의 해외 평점 — Place Details Enterprise, `google_places_details` 묶음 (docs/14 §6.1) |
| mois_restaurants | 무료 | 하루 1,000 (스스로 정함) | 행정안전부 식품 인허가 일반음식점·휴게음식점 — AI 추천 국내 폐업 확인 (같은 키, 활용신청 필요) |
| wikivoyage | 무료 | 하루 2,000 (스스로 정함) | AI 추천 정확도 높이기의 해외 확인 출처 — 첫 후보 가게 좌표 10km 안 문서 2개의 볼거리·먹거리 목록 (docs/14 §6.1, 하루 보관) |
| wikipedia | 무료 | 하루 5,000 | 해외 일정 장소 1km 안 명소(geosearch, 한국어 3개 미만이면 영어, 설정 "근처 추천", 7일 보관). 위키백과 요약(`/api/info/summary`, 서버 `wikiSummary`)은 새 여행 만들기의 도시 소개 `trips/CityWiki`가 쓴다 (홈 여행지 소개는 2026-12-15 뺐다) |
| agoda_lookup | 무료 | 하루 100 (스스로 정함) | 숙소 최저가: 아고다 숙소 자동 찾기 (docs/28 §4.2). 공개 API가 아니라 사이트 부담·차단 위험을 줄이려는 한도 |
| serpapi_hotels | 무료 | 월 250 | 숙소 최저가: 구글 호텔 참고 가격 (docs/28 §4.3). 검색 1번에 최대 2회, 6시간 재사용. 결제 수단 없음 |
| oauth_kakao · oauth_google | 무료 | 없음 | 기록만 (멈추면 로그인 불가) |
| cf_functions | 무료 | 하루 100,000 | Pages Functions 무료 플랜(넘으면 오류). 홈 서버까지 온 요청만 셈. 기록만 |
| web_push | 무료 | 없음 | 브라우저 회사 푸시 서버. 기록만 |
| gdacs · usgs | 무료 | 없음 | 여행지 특보 (전 세계 재난·지진). 10분에 한 번만 받음. 기록만 |
| mofa_alert | 무료 | 하루 10,000 | 외교부 여행경보·특별여행주의보 (공공데이터포털 `DATA_GO_KR_KEY`). 3시간 보관 |
| kma_warning | 무료 | 하루 10,000 | 한국 기상청 특보 현황 (같은 키). 10분 보관 |
| jma · nws · cwa · eccc | 무료 | 없음 | 일본·미국·대만(`CWA_API_KEY`)·캐나다 기상청 특보. 10분 보관. 기록만 |
| kma_beach | 무료 | 하루 10,000 | 기상청 전국 해수욕장 날씨 (같은 키, 실험실 `beachSea`). 예보 3시간·수온 1시간·물때 하루 보관 |
| kto_crowd | 무료 | 하루 1,000 | 한국관광공사 관광지 집중률 예측 (같은 키, 2026-12-14 늘 켜짐 — 실험실 `quietDay`는 같은 값으로 한산한 날). 시군구마다 하루 1번
| icn_bus · kac_bus | 무료 | 하루 1,000씩 | 인천공항 버스정보·한국공항공사 전국공항 버스노선 (같은 키, 실험실 `airportBus`). 공항마다 7일 보관
| mofa_missions · mofa_contacts | 무료 | 하루 10,000씩 | 외교부 재외공관·현지 연락처 (같은 키, 설정 `embassyContacts`). 나라마다 하루 한 번 서버 보관 |
| hko · meteoalarm | 무료 | 한도 없음(기록만) | 홍콩 천문대 특보·유럽 MeteoAlarm 피드 (여행지 특보, docs/34 §4.1·4.2) |
| icn_departure_t1 · icn_departure_t2 · icn_baggage | 무료 | 하루 1,000씩 | 인천공항 출국장 혼잡(T1·T2, 2분 보관)·편명별 카운터(10분 보관) (같은 키, 설정 `airportNow`) |
| kac_process_time · kac_congestion | 무료 | 하루 5,000씩 | 한국공항공사 출국 소요시간·혼잡도 (같은 키, 설정 `airportNow`, 5분 보관) |
| icn_parking · kac_parking | 무료 | 하루 1,000씩 | 인천공항 주차 정보·한국공항공사 전국공항 실시간 주차정보(15158681) (같은 키, 활용신청 필요, 2026-12-14 늘 켜짐). 5분 보관 |

새 외부 API를 넣으면 이 표와 `APIS`를 함께 고친다. `test/apiUsage.test.ts`가 잡는 것: 등록 안 된 id, `guardApi`·`trackApi` 없이 부르는 서버 `fetch(`, 웹 `BrowserApi`와 서버 `browser` 목록 차이

## 5. 확인 명령

```
pnpm check          # lint + 타입 + 단위 테스트 (shared·server·web)
pnpm check:full     # 포맷 + check + 배포 빌드 시험(오프라인·CSP) — 큰 변경·주소 변경을 푸시하기 전
pnpm e2e            # Playwright (모바일 화면 + 배포 빌드의 오프라인·CSP)
pnpm --filter @trippocket/web size   # 첫 화면 합계 (빌드 후 측정, 예산 300KB)
pnpm format:check
```

- 실제 키로 외부 API를 시험할 때는 `apps/server/test/`에 임시 테스트를 만들어 `node --env-file=.env ./node_modules/vitest/vitest.mjs run <파일>`로 돌리고 지운다 (키는 출력하지 않는다)
- 서버 반영: `pnpm --filter @trippocket/server build` → `ops/restart-server.ps1` (작업 스케줄러 TripPocket Server를 끄고 3초 뒤 다시 켬)
  - main에 push할 때 `packages/shared`·서버 코드가 바뀌었으면 `.husky/pre-push`가 이 두 단계를 먼저 한다 (홈 서버 PC에서만, 2026-12-22). 서버 번들에 shared 스키마가 들어가서, 재시작을 빼먹으면 새 칸이 동기화 때 지워진다. 건너뛰기 `TP_SKIP_SERVER_RESTART=1`
  - 웹 저장소는 있는 행을 고칠 때 `repositories/parseKeeping.ts`로 검사한다 — 옛 앱이 모르는 칸(새 버전 칸)을 지우지 않게
