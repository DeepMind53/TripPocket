import { create } from 'zustand';
import { api } from './api/client';
import { db } from './db';
import { PREV_USER_ID, USER_ID } from './sync/syncKeys';
import { setMemberCounts, setTripRoles } from './tripRoles';

export interface Me {
  id: string;
  nickname: string;
  createdAt: string;
  providers: string[];
  /** 첫 계정 = 관리자 (사용자 관리 메뉴) */
  isAdmin?: boolean;
  /** false = 아직 닉네임을 직접 정하지 않음 (로그인 서비스 이름) → 정하기 시트 */
  nicknameSet?: boolean;
  /** 후기 (docs/17): 가린 이름 번호(User#N)·닉네임 가리기·포인트 잔액 */
  publicNo?: number;
  hideNickname?: boolean;
  points?: number;
  /** 관리자가 관찰 대상으로 고른 계정 (ADR-0015) → 사용 기록을 모아 보낸다 */
  usageDetail?: boolean;
  /** 확인하지 않은 관리자 메시지 수 (있을 때만) → 앱이 창을 띄운다 */
  messages?: number;
}

export interface DeviceSession {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  userAgent: string;
  current: boolean;
}

type Status = 'unknown' | 'anon' | 'user' | 'offline';

/** 로그인 상태. 로그인한 사람만 앱을 쓴다 (app/AuthGate.tsx) */
export const useAuth = create<{ status: Status; me: Me | null }>(() => ({
  status: 'unknown',
  me: null,
}));

/** 이 기기에서 로그인한 적 있음 (오프라인일 때도 앱을 열기 위해 — 비밀값 아님) */
const SIGNED_IN_KEY = 'tp-signed-in';
export function wasSignedIn(): boolean {
  try {
    return localStorage.getItem(SIGNED_IN_KEY) === '1';
  } catch {
    return false;
  }
}
/** 이 기기에서 마지막으로 로그인한 계정 id — 오프라인·시작 직후에도 내 준비물을 가려내려고 (비밀값 아님) */
const USER_KEY = 'tp-user-id';
export function myUserId(): string | undefined {
  const me = useAuth.getState().me?.id;
  if (me) return me;
  try {
    return localStorage.getItem(USER_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}
useAuth.subscribe((s) => {
  try {
    if (s.status === 'user') {
      localStorage.setItem(SIGNED_IN_KEY, '1');
      if (s.me) localStorage.setItem(USER_KEY, s.me.id);
    } else if (s.status === 'anon') {
      localStorage.removeItem(SIGNED_IN_KEY);
      localStorage.removeItem(USER_KEY);
    }
  } catch {
    // 저장 못 하면 오프라인일 때 로그인 화면이 보일 뿐
  }
});

/**
 * 서버에 닿지 않을 때 한 로그아웃 (2026-12-28 점검): 쿠키는 서버만 지울 수 있어서, 표시를 남겨 두고
 * 다음에 연결되면 로그인 상태를 묻기 전에 로그아웃부터 보낸다 — 없으면 저절로 다시 로그인됐다
 */
const LOGOUT_PENDING_KEY = 'tp-logout-pending';
const logoutPending = () => {
  try {
    return localStorage.getItem(LOGOUT_PENDING_KEY) === '1';
  } catch {
    return false;
  }
};
/** 미뤄 둔 로그아웃 마저 하기. 끝났거나 미룬 것이 없으면 true */
export async function finishLogout(): Promise<boolean> {
  if (!logoutPending()) return true;
  const res = await api('/auth/logout', { method: 'POST', body: '{}' });
  if (res.ok) localStorage.removeItem(LOGOUT_PENDING_KEY);
  return res.ok;
}

export async function refreshMe(): Promise<void> {
  if (!(await finishLogout())) return useAuth.setState({ status: 'offline', me: null });
  const res = await api<Me>('/api/me');
  if (res.ok) useAuth.setState({ status: 'user', me: res.data });
  else useAuth.setState({ status: res.reason === 'unauthorized' ? 'anon' : 'offline', me: null });
}

/** 알림 끄기. 서비스 워커가 답하지 않아도 로그아웃이 멈추지 않게 5초까지만 */
async function stopPush(): Promise<void> {
  try {
    const { disablePush, usePush } = await import('./push');
    if (!usePush.getState().enabled) return;
    await Promise.race([disablePush(), new Promise((ok) => setTimeout(ok, 5000))]);
  } catch {
    // 알림을 못 꺼도 로그아웃은 한다
  }
}

/** 로그아웃. wipe = 이 기기의 여행·사진·백업 파일·개인정보도 지움 (공용 기기, docs/09 §6.3) */
export async function logout(wipe: boolean): Promise<void> {
  // 이 기기로 오던 알림부터 끊는다 — 로그아웃한 뒤에는 서버가 누구 구독인지 모른다 (2026-12-28 점검)
  await stopPush();
  try {
    localStorage.setItem(LOGOUT_PENDING_KEY, '1');
  } catch {
    // 표시를 못 남기면 아래 요청 한 번이 전부
  }
  const res = await api('/auth/logout', { method: 'POST', body: '{}' });
  if (res.ok) localStorage.removeItem(LOGOUT_PENDING_KEY);
  await leaveDevice(wipe);
}

/** 로그아웃·탈퇴한 뒤의 이 기기: 비우거나, 여행을 남기고 누구 것이었는지만 적어 둔다 */
async function leaveDevice(wipe: boolean): Promise<void> {
  if (wipe) await (await import('./wipeDevice')).wipeDevice();
  else {
    // 다음 로그인 때 "이 기기 데이터를 올릴까요?"를 다시 묻도록
    const prev = await db.syncState.get(USER_ID);
    await db.syncState.clear();
    if (prev) await db.syncState.put({ key: PREV_USER_ID, value: prev.value });
  }
  // 이 계정의 여행 역할·멤버 수 — 남으면 다음 계정에서 보기 전용 여행 때문에 [올리기]가 실패한다 (F04)
  setTripRoles({});
  setMemberCounts({});
  useAuth.setState({ status: 'anon', me: null });
}

/** 탈퇴. wipe = 이 기기의 여행·개인정보도 지움 (2026-12-30 사용자 결정) */
export async function deleteAccount(wipe = false): Promise<boolean> {
  const res = await api('/api/me', { method: 'DELETE' });
  if (res.ok) await leaveDevice(wipe);
  return res.ok;
}

/** 닉네임 바꾸기 (서버가 다시 검사) */
export async function updateNickname(nickname: string): Promise<boolean> {
  const res = await api<{ nickname: string }>('/api/me/nickname', {
    method: 'PATCH',
    body: JSON.stringify({ nickname }),
  });
  if (!res.ok) return false;
  useAuth.setState((s) =>
    s.me ? { me: { ...s.me, nickname: res.data.nickname, nicknameSet: true } } : s,
  );
  return true;
}

export async function listSessions(): Promise<DeviceSession[] | null> {
  const res = await api<{ sessions: DeviceSession[] }>('/api/me/sessions');
  return res.ok ? res.data.sessions : null;
}

export async function revokeSession(id: string): Promise<boolean> {
  return (await api(`/api/me/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })).ok;
}

export async function loginProviders(): Promise<string[] | null> {
  const res = await api<{ providers: string[] }>('/auth/providers');
  return res.ok ? res.data.providers : null;
}
