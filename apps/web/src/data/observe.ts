import { allText, loadAllText } from '../i18n';
import { onCountUse, screenName } from '../shared/lib/usageCount';
import { api } from './api/client';

/**
 * 관찰 대상 사용 기록 (ADR-0015): 관리자가 [관찰]을 켠 계정에서만 불러온다 (App.tsx, me.usageDetail).
 * 접속(열기·숨김·머문 시간)·화면·시트·누른 버튼·기능 사용·화면 오류를 시각과 함께 기기에 모았다가 보낸다.
 * 버튼은 글자가 앱 문구와 똑같을 때만 그 문구 키로 남기고, 아니면 "other" — 여행 이름·입력값은 보내지 않는다.
 * 위치·입력 내용·검색어는 넣지 않는다
 */
const KEY = 'tp-observe';
const MAX = 3000;
const NAME = /^[a-zA-Z0-9_.:/|-]{1,80}$/;

interface Ev {
  t: number;
  v: string;
  k: string;
  n: string;
  s?: string;
  ms?: number;
}

const visit = Math.random().toString(36).slice(2, 14).padEnd(8, '0');
let started = false;
let fgSince = Date.now();
let timer = 0;
/** 버튼 글자 → 문구 키 (값 자리 {{ }} 가 있는 문구는 뺀다) */
let textKeys: Map<string, string> | null = null;

function load(): Ev[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Ev[];
  } catch {
    return [];
  }
}
function save(list: Ev[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    // 저장 못 하면 이번 기록은 버린다
  }
}

const here = () => screenName(location.pathname).slice(7) || '/';

function push(k: string, n: string, extra: { s?: string; ms?: number } = {}): void {
  if (!NAME.test(n)) return;
  const list = load();
  list.push({ t: Date.now(), v: visit, k, n, ...extra });
  save(list);
}

function buildTextKeys(): Map<string, string> {
  const map = new Map<string, string>();
  const walk = (node: unknown, path: string) => {
    if (typeof node === 'string') {
      const text = node.replace(/\s+/g, ' ').trim();
      if (text && !node.includes('{{') && !map.has(text)) map.set(text, path);
    } else if (node && typeof node === 'object')
      for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
  };
  walk(allText(), '');
  return map;
}

const TAPPABLE =
  'button, a[href], summary, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="option"], [role="radio"], [role="checkbox"], input[type="checkbox"], input[type="radio"]';

function onClick(e: MouseEvent): void {
  const el = (e.target as Element | null)?.closest?.(TAPPABLE);
  if (!el) return;
  const raw = (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
  const key = (textKeys ?? buildTextKeys()).get(raw);
  push('tap', key && NAME.test(key) ? key : 'other', { s: here() });
}

function onVisibility(): void {
  if (document.visibilityState === 'hidden') {
    push('span', 'fg', { ms: Date.now() - fgSince });
    push('hide', here());
    void flush(true);
  } else {
    fgSince = Date.now();
    push('show', here());
  }
}

const onOnline = () => push('online', here());
const onOffline = () => push('offline', here());
const onError = () => push('error', here());

/** 센 기능(countUse)을 시각과 함께 — 화면·시트 이름은 그대로, 기기 환경·앱 열기는 뺀다 */
function onUse(name: string): void {
  if (name.startsWith('screen:')) push('screen', name.slice(7) || '/');
  else if (name.startsWith('sheet:')) push('sheet', name.slice(6));
  else if (name === 'error.screen') return;
  else if (!name.startsWith('env.') && !name.startsWith('app.open')) push('use', name);
}

let sending = false;

/** 모은 기록 보내기. 관찰 대상이 아니라고 하면 멈추고 버린다 */
export async function flush(keepalive = false): Promise<void> {
  if (sending || !navigator.onLine) return;
  const list = load();
  if (list.length === 0) return;
  sending = true;
  try {
    const batch = list.slice(0, 500);
    const res = await api<{ observed: boolean }>('/api/observe/events', {
      method: 'POST',
      body: JSON.stringify({ events: batch }),
      keepalive,
    });
    if (!res.ok) return;
    if (!res.data.observed) {
      stopObserve();
      return;
    }
    // 보낸 동안 더 쌓인 것은 남긴다
    save(load().slice(batch.length));
  } finally {
    sending = false;
  }
}

export function startObserve(): void {
  if (started) return;
  started = true;
  fgSince = Date.now();
  push('open', navigator.onLine ? 'online' : 'offline', { s: here() });
  push('screen', here());
  // 버튼 글자를 문구 키로 바꾸려면 문구 전체가 필요하다
  void loadAllText()
    .then(() => {
      textKeys = buildTextKeys();
    })
    .catch(() => {});
  onCountUse(onUse);
  document.addEventListener('click', onClick, { capture: true, passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  window.addEventListener('error', onError);
  timer = window.setInterval(() => void flush(), 60_000);
  void flush();
}

export function stopObserve(): void {
  started = false;
  onCountUse(null);
  document.removeEventListener('click', onClick, { capture: true });
  document.removeEventListener('visibilitychange', onVisibility);
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
  window.removeEventListener('error', onError);
  window.clearInterval(timer);
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 지우지 못해도 다음에 서버가 다시 거절한다
  }
}
