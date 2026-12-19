import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { loadSettings, updateSettings, useSettings } from '../../data/settingsStore';
import { formatTime } from '../../shared/lib/dateFormat';
import { openDirectionsDirect } from '../common/openDirections';

beforeEach(async () => {
  await resetLocalDb();
  await loadSettings();
  delete document.documentElement.dataset.theme;
  document.documentElement.style.fontSize = '';
});

describe('설정 화면', () => {
  it('바꾸면 바로 적용되고 저장된다, 섹션별 기본값 되돌리기', async () => {
    const user = userEvent.setup();
    render(
      <RouterProvider
        router={createMemoryRouter(routes, { initialEntries: ['/settings/display'] })}
      />,
    );

    const display = await screen.findByRole('region', { name: '화면' });
    await user.click(within(display).getByRole('radio', { name: '다크' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    await user.click(within(display).getByRole('radio', { name: /오전·오후/ }));
    expect(useSettings.getState().timeFormat).toBe('12h');
    await waitFor(async () =>
      expect(await settingsRepo.get<{ theme: string }>('settings', { theme: '' })).toMatchObject({
        theme: 'dark',
        timeFormat: '12h',
      }),
    );

    await user.click(within(display).getByRole('button', { name: '기본값으로 되돌리기' }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(useSettings.getState().timeFormat).toBe('24h');

    // 백업 알림 스테퍼: 14 → 21일 (설정 → 데이터)
    cleanup();
    render(
      <RouterProvider
        router={createMemoryRouter(routes, { initialEntries: ['/settings/data'] })}
      />,
    );
    const data = await screen.findByRole('region', { name: '데이터' });
    await user.click(within(data).getByRole('button', { name: /늘리기|더하기|\+/ }));
    expect(useSettings.getState().backupReminderDays).toBe(21);
  });
});

describe('환전 수수료 칸 (2026-12-04)', () => {
  it('기본값으로 되돌리면 수수료율 칸도 기본값으로 바뀐다', async () => {
    const user = userEvent.setup();
    updateSettings({ fxFeeEnabled: true, fxFeePercent: 3 });
    render(
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/settings/fx'] })} />,
    );
    const box = await screen.findByRole('region', { name: '환율' });
    expect(within(box).getByRole('spinbutton')).toHaveValue(3);
    // 되돌리면 스위치도 꺼지니 다시 켜서 칸을 본다
    await user.click(screen.getByRole('button', { name: '기본값으로 되돌리기' }));
    updateSettings({ fxFeeEnabled: true });
    await waitFor(() => expect(within(box).getByRole('spinbutton')).toHaveValue(1.75));
  });
});

describe('설정 저장소', () => {
  it('예전 길찾기 이동수단 설정을 옮겨 오고, 잘못된 값은 기본값', async () => {
    await settingsRepo.set('directions', { mode: 'walk' });
    await settingsRepo.set('settings', { fontScale: 5, theme: 'light' });
    await loadSettings();
    const s = useSettings.getState();
    expect(s.travelMode).toBe('walk');
    expect(s.fontScale).toBe(0.9);
    expect(s.theme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('실험실에서 켜 둔 기능은 정식이 되면 설정으로 옮긴다 (2026-12-14)', async () => {
    localStorage.setItem('tp-labs', JSON.stringify({ cityEvents: true, airportBus: true }));
    await loadSettings();
    const s = useSettings.getState();
    expect(s.cityEvents).toBe(true);
    expect(s.airportBus).toBe(true);
    expect(s.airportNow).toBe(false);
    expect(localStorage.getItem('tp-labs')).toBe('{}');
    updateSettings({ cityEvents: false, airportBus: false });
  });

  it('글자 크기는 화면 전체 배율', () => {
    // 작게·보통·크게 = 0.81·0.9·0.99 (2026-11-10) — 글자 토큰 배율만, 화면 전체 배율(버튼·간격)은 그대로
    const root = document.documentElement;
    updateSettings({ fontScale: 0.99 });
    expect(root.style.getPropertyValue('--tp-font')).toBe('0.99');
    expect(root.style.fontSize).toBe('');
    updateSettings({ fontScale: 0.9 });
    expect(root.style.getPropertyValue('--tp-font')).toBe('0.9');
  });

  it('시간 표기', () => {
    expect(formatTime('09:05', '24h')).toBe('09:05');
    expect(formatTime('09:05', '12h')).toBe('오전 9:05');
    expect(formatTime('00:30', '12h')).toBe('오전 12:30');
    expect(formatTime('13:00', '12h')).toBe('오후 1:00');
  });

  it('해외는 늘 Google, 국내는 고른 네이버·카카오 (매번 묻기면 시트) — 2026-10-27', () => {
    // PC(마우스) 환경으로 — 웹 링크를 새 탭으로 연다
    window.matchMedia = vi
      .fn()
      .mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const tokyo = { name: '센소지', coords: { lat: 35.71, lng: 139.79 } };
    const seoul = { name: '경복궁', coords: { lat: 37.58, lng: 126.98 } };
    updateSettings({ directionsApp: 'ask', travelMode: 'walk' });
    // 해외: 묻지 않고 Google
    expect(openDirectionsDirect(tokyo)).toBe(true);
    expect(open.mock.calls[0]?.[0]).toMatch(/google\.com\/maps.*travelmode=walking/);
    // 국내: 매번 묻기면 시트
    expect(openDirectionsDirect(seoul)).toBe(false);
    updateSettings({ directionsApp: 'kakao' });
    expect(openDirectionsDirect(seoul)).toBe(true);
    expect(open.mock.calls[1]?.[0]).toMatch(/map\.kakao\.com/);
    open.mockRestore();
  });
});

describe('설정 묶음·기본값 저장 (2026-11-03)', () => {
  it('일정 기능은 묶음으로 나뉘고, 기본값을 저장하면 되돌리기가 그 값으로', async () => {
    const user = userEvent.setup();
    localStorage.removeItem('tp-settings-defaults');
    render(
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/settings'] })} />,
    );
    // 첫 화면은 묶음 목록 (2026-11-14) — 일정 기능 4묶음은 켜진 개수와 함께
    const plan = await screen.findByRole('region', { name: '일정 기능' });
    for (const name of [
      '일정 화면',
      '일정 만들기',
      '여행 준비',
      '여행 중',
      '알림·안내',
      '날씨·현지 정보',
    ])
      expect(within(plan).getByRole('link', { name: new RegExp(name) })).toBeInTheDocument();
    // 빠른 메뉴 3개는 늘 켜짐이 되어 묶음째 빠졌다 (2026-12-12)
    expect(within(plan).queryByRole('link', { name: /^빠른 메뉴/ })).toBeNull();
    expect(
      within(plan).getByRole('link', { name: /여행 준비\s*4개 중 0개 켜짐/ }),
    ).toBeInTheDocument();
    const back = () => user.click(screen.getByRole('button', { name: '뒤로' }));
    const openPrep = async () => {
      await user.click(await screen.findByRole('link', { name: /^여행 준비/ }));
      return screen.findByRole('region', { name: '여행 준비' });
    };
    // 항공편 지연 켜고 기본값으로 저장 → 끈 뒤 되돌리기 → 다시 켜짐
    let prep = await openPrep();
    await user.click(within(prep).getByRole('switch', { name: '항공편 지연' }));
    await back();
    expect(await screen.findByRole('link', { name: /4개 중 1개 켜짐/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '지금 설정을 내 기본으로 저장' }));
    prep = await openPrep();
    await user.click(within(prep).getByRole('switch', { name: '항공편 지연' }));
    expect(useSettings.getState().flightDelay).toBe(false);
    await user.click(within(prep).getByRole('button', { name: '기본값으로 되돌리기' }));
    expect(useSettings.getState().flightDelay).toBe(true);
    // 저장 시각과 [되돌리기]: 설정 전체를 저장한 값으로 (2026-12-19, [내 기본 지우기]는 없어짐)
    await user.click(within(prep).getByRole('switch', { name: '항공편 지연' }));
    expect(useSettings.getState().flightDelay).toBe(false);
    await back();
    expect(await screen.findByText(/^\d\d\.\d\d\.\d\d .+ 저장$/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '내 기본 지우기' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '되돌리기' }));
    expect(useSettings.getState().flightDelay).toBe(true);
  });

  it('내 기본 되돌리기: 저장 뒤 새로 생긴 설정은 그대로, 없어진 설정은 무시 (2026-12-19)', async () => {
    const { saveUserDefaults, restoreUserDefaults } = await import('../../data/settingsStore');
    updateSettings({ flightDelay: true, haptics: true });
    saveUserDefaults();
    // 저장 때는 없던 설정(haptics)과, 지금은 없어진 설정(oldThing)을 흉내
    const raw = JSON.parse(localStorage.getItem('tp-settings-defaults')!) as Record<
      string,
      unknown
    >;
    delete raw.haptics;
    raw.oldThing = true;
    localStorage.setItem('tp-settings-defaults', JSON.stringify(raw));
    updateSettings({ flightDelay: false, haptics: false });
    expect(restoreUserDefaults()).toBe(1);
    expect(useSettings.getState().flightDelay).toBe(true);
    expect(useSettings.getState().haptics).toBe(false);
    expect('oldThing' in useSettings.getState()).toBe(false);
  });
});

describe('설정 검색 (2026-11-14)', () => {
  it('항목 이름으로 찾고, 누르면 그 묶음 화면에서 그 항목을 강조', async () => {
    const user = userEvent.setup();
    render(
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/settings'] })} />,
    );
    const box = await screen.findByRole('searchbox', { name: '설정 검색' });
    await user.type(box, '걷기');
    const found = screen.getByRole('list', { name: '설정 검색' });
    const hit = within(found).getByRole('link', { name: /걷기 좋은 시간.*날씨·현지 정보/ });
    expect(screen.queryByRole('region', { name: '기본' })).toBeNull();
    await user.click(hit);
    const group = await screen.findByRole('region', { name: '날씨·현지 정보' });
    await waitFor(() => expect(group.querySelector('.setting-found')).not.toBeNull());

    // 없으면 알려 준다
    await user.click(screen.getByRole('button', { name: '뒤로' }));
    await user.type(await screen.findByRole('searchbox', { name: '설정 검색' }), '없는설정');
    expect(screen.getByRole('status')).toHaveTextContent('찾는 설정이 없어요');
  });

  it('없는 묶음 주소는 설정 첫 화면으로', async () => {
    render(
      <RouterProvider
        router={createMemoryRouter(routes, { initialEntries: ['/settings/nope'] })}
      />,
    );
    expect(await screen.findByRole('searchbox', { name: '설정 검색' })).toBeInTheDocument();
  });
});
