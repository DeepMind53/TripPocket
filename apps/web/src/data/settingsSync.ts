import { pickSynced, type Settings } from '@trippocket/shared';
import { api } from './api/client';
import { useAuth } from './authStore';
import { settingsRepo } from './repositories/settingsRepo';
import {
  applyRemoteSettings,
  currentSettings,
  SETTINGS_META_KEY,
  type SettingsMeta,
} from './settingsStore';

/**
 * 설정을 계정과 맞추기 (사용자 요청 2026-10-24 — 사용자마다 각자의 설정).
 * - 기기에서 바꾸면 settingsStore가 "바꾼 시각 + 아직 안 올림"을 남긴다 → 연결되면 올림 (오프라인이어도 기기에서는 바로 적용)
 * - 올릴 것이 없으면 계정 설정을 받아, 기기 것보다 나중에 바뀐 것이면 적용
 * - 같은 항목을 두 기기가 바꿨으면 나중에 바꾼 쪽이 이긴다 (서버가 시각으로 비교)
 * 기기별 설정(테마·글자 크기·진동)은 올리지 않는다 (shared DEVICE_SETTINGS)
 */
let running: Promise<void> | null = null;
/** 이 기기 설정이 어느 계정 것인지 */
const OWNER_KEY = 'settingsOwner';
/** 이번 실행에서 계정 설정을 한 번이라도 맞췄나 (기능 안내 팝업은 그 뒤에만) */
let confirmed = false;
export const settingsConfirmed = (): boolean => confirmed;
/** 시험용 */
export const resetSettingsConfirmed = (): void => {
  confirmed = false;
};

/** 도는 중에 또 바뀌었음 — 끝나면 한 번 더 (그사이 바꾼 설정을 다음 변경까지 미루지 않게) */
let again = false;

export function syncSettings(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    // 최대 3번 — 계속 불려도 끝없이 돌지 않게
    for (let i = 0; i < 3; i++) {
      again = false;
      await run();
      if (!again) break;
    }
  })().finally(() => {
    running = null;
    again = false;
  });
  return running;
}

const metaNow = () =>
  settingsRepo.get<SettingsMeta>(SETTINGS_META_KEY, { updatedAt: null, dirty: false });

type Remote = { data: Partial<Settings> | null; updatedAt: string | null };

async function run(): Promise<void> {
  const auth = useAuth.getState();
  if (auth.status !== 'user' || !auth.me) return;
  const owner = await settingsRepo.get<string | null>(OWNER_KEY, null);
  if (owner && owner !== auth.me.id) {
    confirmed = false;
    const res = await api<Remote>('/api/me/settings');
    if (!res.ok) return;
    await applyRemoteSettings(res.data.data ?? {}, true);
    await settingsRepo.set(SETTINGS_META_KEY, { updatedAt: res.data.updatedAt, dirty: false });
    await settingsRepo.set(OWNER_KEY, auth.me.id);
    confirmed = true;
    return;
  }
  if (!owner) await settingsRepo.set(OWNER_KEY, auth.me.id);
  const meta = await metaNow();
  if (meta.dirty && meta.updatedAt) {
    const res = await api<Remote>('/api/me/settings', {
      method: 'PUT',
      body: JSON.stringify({ data: pickSynced(currentSettings()), updatedAt: meta.updatedAt }),
    });
    // 실패(오프라인 등)하면 "안 올림"을 그대로 두고 다음 동기화 때 다시
    if (!res.ok) return;
    confirmed = true;
    // 올리는 사이 기기에서 또 바꿨으면 "안 올림"을 그대로 둔다 → 다음 차례에 새 값을 올림
    if ((await metaNow()).updatedAt !== meta.updatedAt) {
      again = true;
      return;
    }
    await settingsRepo.set(SETTINGS_META_KEY, {
      updatedAt: res.data.updatedAt,
      dirty: false,
    });
    // 다른 기기에서 더 나중에 바꿨으면 그것을 받는다
    if (res.data.data && res.data.updatedAt !== meta.updatedAt)
      await applyRemoteSettings(res.data.data);
    return;
  }
  const res = await api<Remote>('/api/me/settings');
  if (!res.ok) return;
  confirmed = true;
  if (!res.data.data || !res.data.updatedAt) return;
  if (meta.updatedAt && res.data.updatedAt <= meta.updatedAt) return;
  // 받는 사이 기기에서 바꿨으면 계정 값으로 덮지 않는다 (다음 차례에 올리고, 서버가 시각으로 비교)
  if ((await metaNow()).dirty) {
    again = true;
    return;
  }
  await applyRemoteSettings(res.data.data);
  await settingsRepo.set(SETTINGS_META_KEY, {
    updatedAt: res.data.updatedAt,
    dirty: false,
  });
}
