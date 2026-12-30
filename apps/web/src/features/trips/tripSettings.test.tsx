import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { itemRepo } from '../../data/repositories/itemRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { Toaster } from '../../shared/ui';
import { acceptDelete } from '../../test/confirm';
import { setTripRoles } from '../../data/tripRoles';
import { updateSettings } from '../../data/settingsStore';

let tripId = '';

beforeEach(async () => {
  await resetLocalDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
  const trip = await tripRepo.create({
    title: '도쿄 가을여행',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2026-10-24',
    endDate: '2026-10-26',
    timezone: 'Asia/Tokyo',
    cover: { emoji: '🗼' },
  });
  tripId = trip.id;
  await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '1일차 일정' });
  await itemRepo.create({ tripId, date: '2026-10-26', kind: 'place', title: '3일차 일정' });
});

afterEach(() => {
  vi.useRealTimers();
});

function renderAt(entries: string[]) {
  const router = createMemoryRouter(routes, { initialEntries: entries });
  render(
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>,
  );
  return router;
}

const settingsEntries = () => [`/trips/${tripId}/plan`, `/trips/${tripId}/settings`];

async function pickPeriod(user: ReturnType<typeof userEvent.setup>, start: string, end: string) {
  await user.click(await screen.findByRole('button', { name: /변경/ }));
  const sheet = screen.getByRole('dialog', { name: '기간' });
  await user.click(within(sheet).getByRole('button', { name: start }));
  await user.click(within(sheet).getByRole('button', { name: end }));
  await user.click(within(sheet).getByRole('button', { name: '선택 완료' }));
}

describe('여행 설정', () => {
  it('출발을 미루면 일차 유지로 일정 날짜가 함께 밀린다', async () => {
    const user = userEvent.setup();
    const router = renderAt(settingsEntries());
    await pickPeriod(user, '10.25 (일)', '10.27 (화)');
    expect(await screen.findByText('일정 2개의 날짜가 함께 옮겨져요')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('저장했어요')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe(`/trips/${tripId}/plan`));
    const items = await itemRepo.listByTrip(tripId);
    expect(items.map((i) => [i.title, i.date])).toEqual([
      ['1일차 일정', '2026-10-25'],
      ['3일차 일정', '2026-10-27'],
    ]);
  });

  it('날짜 유지를 고르면 기간 밖 일정은 가고 싶은 곳으로', async () => {
    const user = userEvent.setup();
    renderAt(settingsEntries());
    await pickPeriod(user, '10.25 (일)', '10.27 (화)');
    await user.click(screen.getByRole('radio', { name: '날짜 유지' }));
    expect(await screen.findByText(/일정 1개가 .가고 싶은 곳.으로 가요/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '저장' }));
    await screen.findByText('저장했어요');
    const wish = await itemRepo.listByDay(tripId, null);
    expect(wish.map((i) => i.title)).toEqual(['1일차 일정']);
  });

  it('이름을 바꾸고 저장하면 헤더에 반영된다', async () => {
    const user = userEvent.setup();
    renderAt(settingsEntries());
    const name = await screen.findByLabelText('여행 이름');
    await user.clear(name);
    await user.type(name, '도쿄 3박');
    await user.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByRole('heading', { name: '🗼 도쿄 3박' })).toBeInTheDocument();
  });

  it('실험실 여행 아이콘·도장: 고르면 저장되고, 이모지를 다시 고르면 지워진다 (2026-12-03)', async () => {
    updateSettings({ tripMark: true });
    try {
      const user = userEvent.setup();
      renderAt(settingsEntries());
      await user.click(await screen.findByRole('button', { name: '도쿄 도장' }));
      await user.click(screen.getByRole('button', { name: '저장' }));
      await waitFor(async () =>
        expect((await tripRepo.get(tripId))?.cover.mark).toBe('stamp:도쿄'),
      );

      renderAt(settingsEntries());
      const stamps = await screen.findAllByRole('button', { name: '도쿄 도장' });
      expect(stamps.at(-1)).toHaveAttribute('aria-pressed', 'true');
      await user.click(screen.getAllByRole('button', { name: '비행기' }).at(-1)!);
      await user.click(screen.getAllByRole('button', { name: '저장' }).at(-1)!);
      await waitFor(async () =>
        expect((await tripRepo.get(tripId))?.cover.mark).toBe('icon:plane'),
      );
    } finally {
      updateSettings({ tripMark: false });
    }
  });

  it('여행 이름을 비우고 저장하면 이름 칸으로 옮겨 바로 입력하게 (2026-12-03)', async () => {
    const user = userEvent.setup();
    renderAt(settingsEntries());
    const name = await screen.findByLabelText('여행 이름');
    await user.clear(name);
    await user.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('여행 이름을 입력해 주세요')).toBeInTheDocument();
    expect(name).toHaveFocus();
  });

  it('여행 메뉴 → 여행 설정·삭제 → 삭제하면 목록으로 가고 실행 취소할 수 있다', async () => {
    const user = userEvent.setup();
    const router = renderAt(['/trips', `/trips/${tripId}/plan`]);
    await user.click(await screen.findByRole('button', { name: '더보기' }));
    await user.click(screen.getByRole('button', { name: '여행 설정·삭제' }));
    await user.click(await screen.findByRole('button', { name: '여행 삭제' }));
    await acceptDelete(user);
    expect(await screen.findByText('여행을 삭제했어요')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/trips');
    await user.click(screen.getByRole('button', { name: '실행 취소' }));
    expect(await screen.findByText('도쿄 가을여행')).toBeInTheDocument();
  });

  it('고친 것이 있으면 저장하지 않고 나갈 때 묻는다 (2026-12-30)', async () => {
    const user = userEvent.setup();
    const router = renderAt(settingsEntries());
    await user.type(await screen.findByDisplayValue('도쿄 가을여행'), '!');
    await user.click(screen.getByRole('button', { name: '취소' }));
    await user.click(await screen.findByRole('button', { name: '계속 입력' }));
    expect(router.state.location.pathname).toBe(`/trips/${tripId}/settings`);
    await user.click(screen.getByRole('button', { name: '취소' }));
    await user.click(await screen.findByRole('button', { name: '버리기' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/trips/${tripId}/plan`));
    expect((await tripRepo.get(tripId))?.title).toBe('도쿄 가을여행');
  });

  it('편집 멤버에게는 삭제 대신 [나가기] (2026-12-30)', async () => {
    setTripRoles({ [tripId]: 'editor' });
    try {
      renderAt(settingsEntries());
      expect(await screen.findByRole('button', { name: '나가기' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();
    } finally {
      setTripRoles({});
    }
  });
});
