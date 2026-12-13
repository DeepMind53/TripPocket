import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { loadAllText } from '../i18n';
import { HomePage } from '../features/home/HomePage';
import { TripsPage } from '../features/trips/TripsPage';
import { AdminGate } from './AdminGate';
import { AuthGate } from './AuthGate';
import { AppShell } from './layouts/AppShell';
import { NotFoundPage } from './NotFoundPage';

// 라우트 표: docs/code-map.md
const allRoutes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      // 목록(TripList)은 홈이 이미 쓰고 화면 자체는 몇 줄이라 나눠 받지 않는다 (삭제 뒤 바로 열려야 함)
      { path: 'trips', element: <TripsPage /> },
      // 첫 화면(홈) 밖의 탭은 누를 때 불러온다 (첫 화면 크기 예산, 설치 후에는 기기에 저장돼 바로 열림)
      {
        path: 'records',
        lazy: async () => ({
          Component: (await import('../features/records/RecordsPage')).RecordsPage,
        }),
      },
      // 방문 기록 전체 (2026-11-24, docs/32) — 탭 아래 화면이라 탭 바는 그대로
      {
        path: 'records/visits',
        lazy: async () => ({
          Component: (await import('../features/records/VisitLogPage')).VisitLogPage,
        }),
      },
      {
        path: 'saved',
        lazy: async () => ({ Component: (await import('../features/saved/SavedPage')).SavedPage }),
      },
      {
        path: 'me',
        lazy: async () => ({ Component: (await import('../features/me/MePage')).MePage }),
      },
      {
        path: 'help',
        lazy: async () => ({ Component: (await import('../features/me/HelpPage')).HelpPage }),
      },
    ],
  },
  {
    // 만들기 화면은 열 때만 불러온다 (도시 목록·달력 포함)
    path: 'trips/new',
    lazy: async () => {
      const { NewTripPage } = await import('../features/trips/NewTripPage');
      return { Component: NewTripPage };
    },
  },
  {
    path: 'trips/:tripId/settings',
    lazy: async () => ({
      Component: (await import('../features/trips/TripSettingsPage')).TripSettingsPage,
    }),
  },
  {
    path: 'trips/:tripId',
    lazy: async () => ({ Component: (await import('./layouts/TripLayout')).TripLayout }),
    children: [
      { index: true, element: <Navigate to="plan" replace /> },
      // 여행 탭 화면은 열 때 불러온다 (첫 화면 크기 줄이기)
      {
        path: 'plan',
        lazy: async () => ({
          Component: (await import('../features/itinerary/PlanPage')).PlanPage,
        }),
      },
      {
        path: 'places',
        lazy: async () => ({
          Component: (await import('../features/places/PlacesPage')).PlacesPage,
        }),
      },
      {
        path: 'bookings',
        lazy: async () => ({
          Component: (await import('../features/bookings/BookingsPage')).BookingsPage,
        }),
      },
      {
        path: 'checklist',
        lazy: async () => ({
          Component: (await import('../features/checklist/ChecklistPage')).ChecklistPage,
        }),
      },
    ],
  },
  {
    path: 'settings',
    lazy: async () => ({
      Component: (await import('../features/settings/SettingsPage')).SettingsPage,
    }),
  },
  {
    path: 'settings/:section',
    lazy: async () => ({
      Component: (await import('../features/settings/SettingsSectionPage')).SettingsSectionPage,
    }),
  },
  {
    path: 's/:shareId',
    lazy: async () => ({
      Component: (await import('../features/share/PublicTripPage')).PublicTripPage,
    }),
  },
  {
    path: 'invite/:token',
    lazy: async () => ({
      Component: (await import('../features/share/InvitePage')).InvitePage,
    }),
  },
  {
    path: 'legal/:doc',
    lazy: async () => ({
      Component: (await import('../features/legal/LegalPage')).LegalPage,
    }),
  },
  {
    path: 'ai',
    lazy: async () => ({
      Component: (await import('../features/ai/AiPage')).AiPage,
    }),
  },
  {
    path: 'fx',
    lazy: async () => ({
      Component: (await import('../features/fx/FxPage')).FxPage,
    }),
  },
  // 실험실 "숙소 최저가" — 아고다 경로별·예약 앱 링크 (docs/28)
  {
    path: 'lodging-price',
    lazy: async () => ({
      Component: (await import('../features/lodging/LodgingPricePage')).LodgingPricePage,
    }),
  },
  {
    path: 'login',
    lazy: async () => ({
      Component: (await import('../features/me/LoginPage')).LoginPage,
    }),
  },
  // 홈 "날씨 정보" 카드 → 여행 앞뒤 하루·출발 공항 날씨
  {
    path: 'trips/:tripId/weather',
    lazy: async () => ({
      Component: (await import('../features/weather/WeatherPage')).WeatherPage,
    }),
  },
  // 실험실 "여행 모드" — 여행 탭 없이 오늘·내일만 크게 (2026-11-03)
  {
    path: 'trips/:tripId/go',
    lazy: async () => ({
      Component: (await import('../features/travel/TravelModePage')).TravelModePage,
    }),
  },
  // 실험실 "인쇄용 일정표" — 여행 탭 없이 종이용 한 장
  {
    path: 'trips/:tripId/print',
    lazy: async () => ({
      Component: (await import('../features/itinerary/PrintPage')).PrintPage,
    }),
  },
  {
    path: 'trips/:tripId/essentials',
    lazy: async () => ({
      Component: (await import('../features/essentials/EssentialsPage')).EssentialsPage,
    }),
  },
  {
    path: 'phrases',
    lazy: async () => ({
      Component: (await import('../features/phrases/PhrasesPage')).PhrasesPage,
    }),
  },
  {
    path: 'me/reviews',
    lazy: async () => ({
      Component: (await import('../features/reviews/MyReviewsPage')).MyReviewsPage,
    }),
  },
  // 실험실 "공유로 장소 저장"·"앱 아이콘 바로가기" (2026-12-11, manifest share_target·shortcuts)
  {
    path: 'share',
    lazy: async () => ({
      Component: (await import('../features/labs/SharePage')).SharePage,
    }),
  },
  {
    path: 'go/:target',
    lazy: async () => ({
      Component: (await import('../features/labs/GoShortcutPage')).GoShortcutPage,
    }),
  },
  {
    path: 'labs',
    lazy: async () => ({
      Component: (await import('../features/labs/LabsPage')).LabsPage,
    }),
  },
  // 실험실 "해외 도시 축제·행사" (2026-12-13): 도시별 목록
  {
    path: 'city-events',
    lazy: async () => ({
      Component: (await import('../features/labs/CityEventsPage')).CityEventsPage,
    }),
  },
  // 마이 → 개인정보 (여권 만료일 등, 이 기기에만)
  {
    path: 'me/profile',
    lazy: async () => ({
      Component: (await import('../features/me/ProfilePage')).ProfilePage,
    }),
  },
  // 마이 → 삭제 기록 복원 (7일)
  {
    path: 'me/trash',
    lazy: async () => ({
      Component: (await import('../features/me/TrashPage')).TrashPage,
    }),
  },
  {
    path: 'me/suggestions',
    lazy: async () => ({
      Component: (await import('../features/me/SuggestionsPage')).SuggestionsPage,
    }),
  },
  {
    path: 'backup',
    lazy: async () => ({
      Component: (await import('../features/backup/BackupPage')).BackupPage,
    }),
  },
  // 관리자 화면은 관리자에게만 (AdminGate). ai = AI 수집 원자료 점검 (docs/16 A3)
  {
    path: 'admin',
    element: <AdminGate />,
    children: [
      {
        path: 'suggestions',
        lazy: async () => ({
          Component: (await import('../features/me/AdminSuggestionsPage')).AdminSuggestionsPage,
        }),
      },
      {
        path: 'api-usage',
        lazy: async () => ({
          Component: (await import('../features/me/ApiUsagePage')).ApiUsagePage,
        }),
      },
      {
        path: 'stats',
        lazy: async () => ({
          Component: (await import('../features/me/AdminStatsPage')).AdminStatsPage,
        }),
      },
      {
        path: 'users',
        lazy: async () => ({
          Component: (await import('../features/me/AdminUsersPage')).AdminUsersPage,
        }),
      },
      {
        path: 'observe',
        lazy: async () => ({
          Component: (await import('../features/me/AdminObservePage')).AdminObservePage,
        }),
      },
      {
        path: 'ai',
        lazy: async () => ({
          Component: (await import('../features/dev/DevAiPage')).DevAiPage,
        }),
      },
      {
        path: 'lodging',
        lazy: async () => ({
          Component: (await import('../features/me/AdminLodgingPage')).AdminLodgingPage,
        }),
      },
      {
        path: 'entry-check',
        lazy: async () => ({
          Component: (await import('../features/me/AdminEntryCheckPage')).AdminEntryCheckPage,
        }),
      },
    ],
  },
  // 개발용 화면은 개발 서버에서만 (운영 빌드에는 경로 자체가 없음)
  ...(import.meta.env.DEV
    ? [
        {
          path: 'dev/ui',
          lazy: async () => {
            const { DevUiPage } = await import('../features/dev/DevUiPage');
            return { Component: DevUiPage };
          },
        },
        {
          path: 'dev/db',
          lazy: async () => {
            const { DevDbPage } = await import('../features/dev/DevDbPage');
            return { Component: DevDbPage };
          },
        },
      ]
    : []),
  { path: '*', element: <NotFoundPage /> },
];

/** 로그인 없이 여는 화면: 로그인, 법적 고지, 보기 전용 링크, 초대 수락(그 안에서 로그인 안내), 없는 주소 */
const PUBLIC = new Set(['login', 'legal/:doc', 's/:shareId', 'invite/:token', '*']);
const isPublic = (r: RouteObject) => r.path !== undefined && PUBLIC.has(r.path);

/** 나중에 여는 화면은 첫 화면 밖 문구(i18n/index.ts)를 받은 뒤 그린다 — 문구가 비어 보이지 않게 */
function withText(list: RouteObject[]): RouteObject[] {
  return list.map((r) => {
    const load = typeof r.lazy === 'function' ? r.lazy : undefined;
    const children = r.children ? withText(r.children) : undefined;
    const next = { ...r, ...(children ? { children } : {}) } as RouteObject;
    if (load)
      next.lazy = async () => {
        const [route] = await Promise.all([load(), loadAllText()]);
        return route;
      };
    return next;
  });
}

export const routes: RouteObject[] = withText([
  { element: <AuthGate />, children: allRoutes.filter((r) => !isPublic(r)) },
  ...allRoutes.filter(isPublic),
]);

export function createAppRouter() {
  return createBrowserRouter(routes);
}
