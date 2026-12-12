import type { LodgingReportView } from '@trippocket/shared';
import { api } from './client';

/** 사용자 관리 API — 관리자만 (서버 routes/admin.ts) */
export interface JoinRequest {
  id: string;
  provider: string;
  nickname: string;
  /** 가입 대기 화면에서 남긴 말 (승인·거절하면 지움) */
  note?: string;
  status: 'pending' | 'rejected';
  requestedAt: string;
}
export interface ManagedUser {
  id: string;
  nickname: string;
  status: 'active' | 'disabled';
  isAdmin: boolean;
  createdAt: string;
  providers: string[];
  lastSeenAt: string | null;
  /** 관찰 대상 (ADR-0015) */
  observed?: boolean;
}

const enc = encodeURIComponent;
const post = (path: string) => api(path, { method: 'POST' });

export const adminApi = {
  list: () => api<{ requests: JoinRequest[]; users: ManagedUser[] }>('/api/admin/users'),
  approve: (id: string) => post(`/api/admin/requests/${enc(id)}/approve`),
  reject: (id: string) => post(`/api/admin/requests/${enc(id)}/reject`),
  /** 거절한 요청을 목록에서 지우기 */
  remove: (id: string) => api(`/api/admin/requests/${enc(id)}`, { method: 'DELETE' }),
  disable: (userId: string) => post(`/api/admin/users/${enc(userId)}/disable`),
  enable: (userId: string) => post(`/api/admin/users/${enc(userId)}/enable`),
  /** 사용 중지된 사용자만 — 지우면 다시 가입 요청부터 */
  removeUser: (userId: string) => api(`/api/admin/users/${enc(userId)}`, { method: 'DELETE' }),
  observe: (userId: string, on: boolean) =>
    api(`/api/admin/users/${enc(userId)}/observe`, {
      method: 'POST',
      body: JSON.stringify({ on }),
    }),
};

/** 관리자 메시지 (서버 routes/messages.ts, 2026-12-12) — 보낸 글·읽은 시각·답장 */
export interface AdminMessage {
  id: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  reply: string | null;
  repliedAt: string | null;
}
export const messageAdminApi = {
  list: (userId: string) =>
    api<{ messages: AdminMessage[] }>(`/api/admin/users/${enc(userId)}/messages`),
  send: (userId: string, body: string) =>
    api<{ message: AdminMessage }>(`/api/admin/users/${enc(userId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),
};

/** 관찰 기록 (서버 routes/observe.ts, ADR-0015) */
export interface ObserveFlag {
  code: 'limit' | 'burst' | 'errors' | 'night' | 'devices';
  value: number;
}
export interface ObservedUser {
  id: string;
  nickname: string;
  status: string;
  observedAt: string;
  lastSeenAt: string | null;
  visits: number;
  activeMs: number;
  api: number;
  flags: ObserveFlag[];
}
export interface ObserveEvent {
  at: string;
  visit: string | null;
  kind: string;
  name: string;
  screen: string | null;
  ms: number | null;
  status: number | null;
}
export interface ObserveReport {
  user: { id: string; nickname: string; observedAt: string };
  days: number;
  totals: {
    visits: number;
    activeMs: number;
    screens: number;
    taps: number;
    uses: number;
    errors: number;
    api: number;
    apiFailed: number;
    limit: number;
    devices: number;
  };
  flags: ObserveFlag[];
  daily: { date: string; activeMs: number; visits: number; api: number }[];
  hours: StatRow[];
  screens: StatRow[];
  sheets: StatRow[];
  taps: StatRow[];
  uses: StatRow[];
  api: { name: string; n: number; e4: number; e5: number; limit: number; ms: number }[];
  visits: {
    visit: string;
    start: string;
    end: string;
    activeMs: number;
    events: number;
    offline: boolean;
  }[];
  recent: ObserveEvent[];
}

export const observeApi = {
  list: () => api<{ keepDays: number; users: ObservedUser[] }>('/api/admin/observe'),
  report: (id: string, days: number) =>
    api<ObserveReport>(`/api/admin/observe/${enc(id)}?days=${days}`),
  export: (id: string, days: number) =>
    api<{ events: ObserveEvent[] }>(`/api/admin/observe/${enc(id)}/export?days=${days}`),
};

/** API 사용량 (서버 services/apiUsage.ts) */
export interface ApiUsage {
  id: string;
  group: 'paid' | 'free';
  freeMonthly: number | null;
  freeDaily: number | null;
  /** 이번 달 자동 중지 상한 */
  autoLimit: number | null;
  /** 오늘 자동 중지 상한 */
  dailyLimit: number | null;
  used: number;
  today: number;
  daily: { date: string; count: number }[];
  paused: boolean;
  /** false = 수동 중지 불가 (로그인·프록시) */
  pausable: boolean;
  browser: boolean;
  /** 월 무료량을 함께 쓰는 묶음 id (예: kakao_map) */
  pool: string | null;
  poolOnly: boolean;
  /** 서비스 종료 예정일 (YYYY-MM-DD) */
  retires: string | null;
  autoStopped: boolean;
  autoStoppedBy: 'month' | 'day' | null;
}
export interface ApiUsageReport {
  month: string;
  apis: ApiUsage[];
}

export const apiUsageApi = {
  report: () => api<ApiUsageReport>('/api/admin/api-usage'),
  update: (
    id: string,
    body: { paused?: boolean; limit?: number | null; dailyLimit?: number | null },
  ) =>
    api<ApiUsageReport>(`/api/admin/api-usage/${enc(id)}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};

/** 숙소 최저가 관리 (서버 routes/lodging.ts, docs/28 6단계) — 작성자는 오지 않는다 */
export interface LodgingSource {
  id: 'agoda_lookup' | 'serpapi_hotels';
  configured: boolean;
  breaker: { paused: boolean; off: boolean; quota: boolean; until: number | null };
  cacheSize: number;
  lastHour?: number;
  hourly?: number;
  used: number;
  today: number;
  autoLimit: number | null;
  dailyLimit: number | null;
  paused: boolean;
  autoStopped: boolean;
}
export interface LodgingAdmin {
  sources: LodgingSource[];
  reports: { total: number; recent: LodgingReportView[] };
}

export const lodgingAdminApi = {
  report: () => api<LodgingAdmin>('/api/admin/lodging'),
  resume: (id: string) => post(`/api/admin/lodging/sources/${enc(id)}/resume`),
  remove: (id: string) => api(`/api/admin/lodging/reports/${enc(id)}`, { method: 'DELETE' }),
};

/** 사용 통계 (서버 routes/stats.ts, 관리자만) — 사람 구분 없는 합계 */
export interface StatRow {
  name: string;
  n: number;
}
export interface StatsReport {
  days: number;
  since: string;
  today: string;
  users: {
    total: number;
    active1: number;
    active7: number;
    active30: number;
    daily: { date: string; n: number }[];
    signups: { date: string; n: number }[];
    providers: StatRow[];
    retention7: { base: number; back: number };
    retention30: { base: number; back: number };
    activeDays: StatRow[];
    hours: StatRow[];
  };
  events: StatRow[];
  /** 기능을 쓴 기기 수 (기기마다 하루 한 번) */
  reach: StatRow[];
  search: StatRow[];
  env: StatRow[];
  data: StatRow[];
  sync: StatRow[];
  ai: StatRow[];
  api: {
    route: string;
    n: number;
    e4: number;
    e5: number;
    limit: number;
    p50: number | null;
    p95: number | null;
  }[];
  trips: {
    total: number;
    domestic: number;
    countries: StatRow[];
    cities: StatRow[];
    avgDays: number;
    perTrip: { items: number; bookings: number; checklistItems: number };
    shared: number;
  };
  settings: {
    users: number;
    features: StatRow[];
    domesticMap: StatRow[];
    prompt: { seen: number; on: number };
  };
  devices: { sessions: number; os: StatRow[]; browser: StatRow[] };
}

export const statsApi = {
  report: (days: number) => api<StatsReport>(`/api/admin/stats?days=${days}`),
};
