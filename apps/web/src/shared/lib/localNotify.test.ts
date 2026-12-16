import { afterEach, describe, expect, it, vi } from 'vitest';
import { notifyLocal, resetNotifySent } from './localNotify';

afterEach(() => {
  resetNotifySent();
  vi.unstubAllGlobals();
});

function setup(withSw: boolean) {
  const show = vi.fn(async () => undefined);
  const vibrate = vi.fn();
  // 안드로이드 크롬처럼 페이지 알림 생성자가 던진다
  const Ctor = vi.fn(() => {
    throw new TypeError('Illegal constructor');
  });
  vi.stubGlobal('Notification', Object.assign(Ctor, { permission: 'granted' }));
  vi.stubGlobal('navigator', {
    vibrate,
    serviceWorker: {
      getRegistration: async () => (withSw ? { showNotification: show } : undefined),
    },
  });
  return { show, vibrate, Ctor };
}

describe('notifyLocal', () => {
  it('서비스 워커로 알리고 진동한다, 같은 tag 는 한 번만', async () => {
    const { show, vibrate, Ctor } = setup(true);
    await notifyLocal('나갈 시각', '박물관', 'leave:1');
    await notifyLocal('나갈 시각', '박물관', 'leave:1');
    expect(show).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(Ctor).not.toHaveBeenCalled();
  });
  it('페이지 알림이 던져도 진동은 한다', async () => {
    const { vibrate, Ctor } = setup(false);
    await expect(notifyLocal('a', 'b', 'leave:2')).resolves.toBeUndefined();
    expect(Ctor).toHaveBeenCalled();
    expect(vibrate).toHaveBeenCalled();
  });
});
