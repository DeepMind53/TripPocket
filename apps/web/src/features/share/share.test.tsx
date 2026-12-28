import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { useAuth } from '../../data/authStore';
import { db } from '../../data/db';
import { resetLocalDb, seedSampleTrip } from '../../data/dev';
import { Toaster } from '../../shared/ui';

const renderAt = (path: string) =>
  render(
    <>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
      <Toaster />
    </>,
  );

let copied: string[];
beforeEach(async () => {
  await resetLocalDb();
  copied = [];
});
afterEach(() => {
  vi.unstubAllGlobals();
  useAuth.setState({ status: 'unknown', me: null });
});

async function openShare(menu: '공유·내보내기' | '초대' = '공유·내보내기') {
  const tripId = await seedSampleTrip();
  const user = userEvent.setup();
  // userEvent가 클립보드를 바꿔 끼우므로 그 뒤에 흉내 낸다
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (s: string) => void copied.push(s) },
  });
  renderAt(`/trips/${tripId}/plan`);
  await user.click(await screen.findByRole('button', { name: '더보기' }));
  await user.click(await screen.findByRole('button', { name: menu }));
  return { user, tripId, sheet: await screen.findByRole('dialog', { name: menu }) };
}

describe('공유', () => {
  it('서버에 닿지 않을 때(로그인했던 기기): 텍스트로 복사(예약번호 없이), 링크는 연결 안 됨 안내', async () => {
    useAuth.setState({ status: 'offline', me: null });
    const { user, sheet } = await openShare();
    await user.click(within(sheet).getByRole('button', { name: '텍스트 복사' }));
    // 복사는 기기 DB를 읽은 뒤라 비동기 — 끝날 때까지 기다린다
    await waitFor(() => expect(copied[0]).toMatch(/^🗼 도쿄 가을여행\n/));
    expect(copied[0]).toContain('[1일차');
    expect(within(sheet).getByText(/서버에 연결할 수 없어 링크/)).toBeInTheDocument();
  });

  it('로그인: 보기 전용 링크를 만들면 주소가 복사되고, 소유자는 초대 링크를 만든다', async () => {
    useAuth.setState({
      status: 'user',
      me: { id: 'u1', nickname: '나', createdAt: '', providers: [] },
    });
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url} ${String(init?.body ?? '')}`);
      if (url.endsWith('/share') && init?.method === 'POST')
        return Response.json({ share: { id: 'abc123def456ghi789jk', includeSensitive: false } });
      if (url.endsWith('/share')) return Response.json({ share: null });
      if (url.endsWith('/members'))
        return Response.json({
          members: [{ userId: 'u1', nickname: '나', role: 'owner', me: true }],
        });
      if (url.endsWith('/invites')) return Response.json({ token: 'TOKEN', expiresAt: '' });
      return Response.json({}, { status: 404 });
    });
    const { user, sheet } = await openShare();
    await user.click(within(sheet).getByRole('button', { name: '링크 만들고 복사' }));
    expect(
      await within(sheet).findByText(/예약번호·연락처·메모는 보이지 않아요/),
    ).toBeInTheDocument();
    expect(copied).toContain(`${window.location.origin}/s/abc123def456ghi789jk`);
    expect(calls.some((c) => c.includes('POST') && c.includes('"includeSensitive":false'))).toBe(
      true,
    );

    // 초대는 여행 메뉴의 [초대]로 따로 (2026-12-15) — 공유 시트에는 없다
    expect(within(sheet).queryByRole('button', { name: '초대 링크 만들고 복사' })).toBeNull();
    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: '더보기' }));
    await user.click(await screen.findByRole('button', { name: '초대' }));
    const invite = await screen.findByRole('dialog', { name: '초대' });
    await user.click(await within(invite).findByRole('radio', { name: '보기' }));
    await user.click(within(invite).getByRole('button', { name: '초대 링크 만들고 복사' }));
    expect(copied).toContain(`${window.location.origin}/invite/TOKEN`);
    expect(calls.some((c) => c.includes('/invites') && c.includes('"role":"viewer"'))).toBe(true);
  });

  it('링크 기한 (docs/35 B11): 고른 기한으로 만들고, 바꾸면 서버에 보낸다', async () => {
    useAuth.setState({
      status: 'user',
      me: { id: 'u1', nickname: '나', createdAt: '', providers: [] },
    });
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url} ${String(init?.body ?? '')}`);
      const share = (expiry: string, until: string | null) => ({
        share: { id: 'abc123def456ghi789jk', includeSensitive: false, expiry, until },
      });
      if (url.endsWith('/share') && init?.method === 'POST')
        return Response.json(share('d7', '2099-01-08'));
      if (url.endsWith('/share') && init?.method === 'PATCH')
        return Response.json(share('none', null));
      if (url.endsWith('/share')) return Response.json({ share: null });
      if (url.endsWith('/members')) return Response.json({ members: [] });
      return Response.json({}, { status: 404 });
    });
    const { user, sheet } = await openShare();
    await user.click(within(sheet).getByRole('radio', { name: '7일' }));
    await user.click(within(sheet).getByRole('button', { name: '링크 만들고 복사' }));
    expect(await within(sheet).findByText(/까지 열려요/)).toBeInTheDocument();
    expect(calls.some((c) => c.startsWith('POST') && c.includes('"expiry":"d7"'))).toBe(true);
    await user.click(within(sheet).getByRole('radio', { name: '기한 없음' }));
    expect(await within(sheet).findByText('기한 없이 열려 있어요')).toBeInTheDocument();
    expect(calls.some((c) => c.startsWith('PATCH') && c.includes('"expiry":"none"'))).toBe(true);
  });

  it('기한이 지난 링크는 따로 안내 (410)', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ error: 'expired' }, { status: 410 }));
    renderAt('/s/old');
    expect(await screen.findByText('기한이 지난 링크예요')).toBeInTheDocument();
  });

  it('보기 전용 일정: 로그인 없이, 꺼진 링크는 안내', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      url.endsWith('/ok')
        ? Response.json({
            trip: {
              id: 't',
              title: '오사카',
              destinations: [],
              startDate: '2026-11-01',
              endDate: '2026-11-01',
              timezone: 'Asia/Tokyo',
              cover: { emoji: '🏯' },
              createdAt: '',
              updatedAt: '',
            },
            items: [
              {
                id: 'i',
                tripId: 't',
                date: '2026-11-01',
                order: 'a',
                kind: 'place',
                title: '오사카성',
                startTime: '10:00',
                createdAt: '',
                updatedAt: '',
              },
            ],
            bookings: [],
            includeSensitive: false,
          })
        : Response.json({ error: 'not_found' }, { status: 404 }),
    );
    renderAt('/s/ok');
    expect(await screen.findByRole('heading', { name: /오사카/ })).toBeInTheDocument();
    expect(screen.getByText('오사카성')).toBeInTheDocument();
  });

  it('?day=로 받은 링크는 그날만, 일차는 여행 기준 (docs/27 E1 오늘 일정 보내기)', async () => {
    const item = (id: string, date: string, title: string) => ({
      id,
      tripId: 't',
      date,
      order: 'a',
      kind: 'place',
      title,
      createdAt: '',
      updatedAt: '',
    });
    vi.stubGlobal('fetch', async () =>
      Response.json({
        trip: {
          id: 't',
          title: '오사카',
          destinations: [],
          startDate: '2026-11-01',
          endDate: '2026-11-02',
          timezone: 'Asia/Tokyo',
          cover: {},
          createdAt: '',
          updatedAt: '',
        },
        items: [item('a', '2026-11-01', '오사카성'), item('b', '2026-11-02', '유니버설')],
        bookings: [],
        includeSensitive: false,
      }),
    );
    renderAt('/s/ok?day=2026-11-02');
    expect(await screen.findByText('유니버설')).toBeInTheDocument();
    expect(screen.queryByText('오사카성')).not.toBeInTheDocument();
    expect(screen.getByText('2일차')).toBeInTheDocument();
  });
});

describe('초대 승인제', () => {
  const asUser = () =>
    useAuth.setState({
      status: 'user',
      me: { id: 'u1', nickname: '나', createdAt: '', providers: [] },
    });

  it('초대 링크를 열면 바로 들어가지 않고 "참여를 요청했어요"', async () => {
    asUser();
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('/accept')
        ? Response.json({ tripId: 't1', status: 'pending', role: 'editor' })
        : Response.json({}, { status: 404 }),
    );
    renderAt('/invite/TOKEN');
    expect(await screen.findByRole('heading', { name: '참여를 요청했어요' })).toBeInTheDocument();
  });

  it('소유자는 공유 시트에서 요청을 보고 허용한다 → 멤버 목록에 추가', async () => {
    asUser();
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url} ${String(init?.body ?? '')}`);
      if (url.endsWith('/share')) return Response.json({ share: null });
      if (url.endsWith('/members'))
        return Response.json({
          members: [{ userId: 'u1', nickname: '나', role: 'owner', me: true }],
          requests: [{ userId: 'u2', nickname: '친구', role: 'editor', requestedAt: '' }],
        });
      if (url.includes('/requests/u2/approve')) return Response.json({ ok: true, role: 'editor' });
      return Response.json({}, { status: 404 });
    });
    const { user, sheet } = await openShare('초대');
    const box = await within(sheet).findByRole('region', { name: '참여 요청' });
    expect(box).toHaveTextContent('친구');
    await user.click(within(box).getByRole('button', { name: '허용' }));
    expect(await screen.findByText('친구 님을 허용했어요')).toBeInTheDocument();
    expect(calls.some((c) => c.startsWith('POST') && c.includes('/requests/u2/approve'))).toBe(
      true,
    );
    expect(within(sheet).queryByRole('region', { name: '참여 요청' })).not.toBeInTheDocument();
    expect(within(sheet).getByText('친구')).toBeInTheDocument();
  });
  it('멤버 내보내기는 한 번 묻고, 실패하면 안내 (2026-12-16 점검 Q8)', async () => {
    asUser();
    const calls: string[] = [];
    let fail = true;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.endsWith('/share')) return Response.json({ share: null });
      if (url.endsWith('/members'))
        return Response.json({
          members: [
            { userId: 'u1', nickname: '나', role: 'owner', me: true },
            { userId: 'u2', nickname: '친구', role: 'editor', me: false },
          ],
        });
      if (url.endsWith('/members/u2'))
        return fail ? Response.json({}, { status: 500 }) : Response.json({ ok: true });
      return Response.json({}, { status: 404 });
    });
    const { user, sheet } = await openShare('초대');
    await user.click(await within(sheet).findByRole('button', { name: '내보내기' }));
    const ask = await screen.findByRole('dialog', { name: '내보내기' });
    expect(ask).toHaveTextContent('친구 님을 내보낼까요?');
    await user.click(within(ask).getByRole('button', { name: '취소' }));
    expect(calls.some((c) => c.startsWith('DELETE'))).toBe(false);

    await user.click(within(sheet).getByRole('button', { name: '내보내기' }));
    await user.click(
      within(await screen.findByRole('dialog', { name: '내보내기' })).getByRole('button', {
        name: '내보내기',
      }),
    );
    expect(await screen.findByText(/내보내지 못했어요/)).toBeInTheDocument();
    expect(within(sheet).getByText('친구')).toBeInTheDocument();

    fail = false;
    await user.click(within(sheet).getByRole('button', { name: '내보내기' }));
    await user.click(
      within(await screen.findByRole('dialog', { name: '내보내기' })).getByRole('button', {
        name: '내보내기',
      }),
    );
    await waitFor(() => expect(within(sheet).queryByText('친구')).not.toBeInTheDocument());
  });
  it('일행은 [나가기]로 스스로 나가고, 이 기기에서도 여행이 지워진다 (2026-12-16 점검 Q2)', async () => {
    asUser();
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.endsWith('/share')) return Response.json({ share: null });
      if (url.endsWith('/members'))
        return Response.json({
          members: [
            { userId: 'u0', nickname: '주인', role: 'owner', me: false },
            { userId: 'u1', nickname: '나', role: 'editor', me: true },
          ],
        });
      if (url.endsWith('/members/u1')) return Response.json({ ok: true });
      return Response.json({}, { status: 404 });
    });
    const { user, sheet, tripId } = await openShare('초대');
    expect(within(sheet).queryByRole('button', { name: '내보내기' })).not.toBeInTheDocument();
    await user.click(await within(sheet).findByRole('button', { name: '나가기' }));
    const ask = await screen.findByRole('dialog', { name: '나가기' });
    await user.click(within(ask).getByRole('button', { name: '나가기' }));
    expect(await screen.findByText(/여행에서 나갔어요/)).toBeInTheDocument();
    expect(calls.some((c) => c.startsWith('DELETE') && c.endsWith('/members/u1'))).toBe(true);
    await waitFor(async () => expect(await db.trips.get(tripId)).toBeUndefined());
  });
});

describe('서버에 닿지 않을 때 받은 링크 (2026-12-28)', () => {
  it('꺼진 링크가 아니라 연결 안내, [다시 시도]하면 다시 물어 본다', async () => {
    let up = false;
    vi.stubGlobal('fetch', async (url: string) => {
      if (!url.startsWith('/api/public/shares/')) return Response.json({}, { status: 404 });
      if (!up) throw new TypeError('offline');
      return Response.json({ error: 'not_found' }, { status: 404 });
    });
    const user = userEvent.setup();
    renderAt('/s/abc123def456ghi789jk');
    expect(await screen.findByText('지금 연결할 수 없어요')).toBeInTheDocument();
    up = true;
    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(await screen.findByText('링크가 꺼졌거나 없는 일정이에요')).toBeInTheDocument();
  });
});
