/** 실험실은 기본 꺼짐 — 예전에 샘플이 전부 켠 기기도 한 번 모두 끈다 (사용자 요청 2026-11-03) */
it('처음 읽을 때 예전 실험실 값을 지우고, 그 뒤에는 지금 목록에 있는 값만 읽는다', async () => {
  localStorage.removeItem('tp-labs-reset');
  localStorage.setItem('tp-labs', JSON.stringify({ offlineReady: true, leftDrive: true }));
  vi.resetModules();
  const first = await import('./labsStore');
  expect(first.useLabs.getState()).toEqual({});
  expect(localStorage.getItem('tp-labs')).toBeNull();

  // 지금 실험실 목록에 없는 값(빠졌거나 정식이 된 것)은 읽지 않는다
  localStorage.setItem('tp-labs', JSON.stringify({ quickTimer: true }));
  vi.resetModules();
  const again = await import('./labsStore');
  expect(again.useLabs.getState()).toEqual({});
  expect(localStorage.getItem('tp-labs-reset')).not.toBeNull();
});

it('기본으로 켜진 실험은 끈 값도 기억한다 (aiQuality, 2026-12-17)', async () => {
  vi.resetModules();
  localStorage.setItem('tp-labs-reset', '2026-11-03');
  localStorage.setItem('tp-labs', JSON.stringify({ aiQuality: false, packAssignee: false }));
  const m = await import('./labsStore');
  expect(m.useLabs.getState()).toEqual({ aiQuality: false });
  localStorage.setItem('tp-labs', '{}');
  vi.resetModules();
  const fresh = await import('./labsStore');
  expect(fresh.useLabs.getState()).toEqual({});
  expect(fresh.LABS_ON_BY_DEFAULT).toContain('aiQuality');
});
