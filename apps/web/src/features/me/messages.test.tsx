import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { useAuth } from '../../data/authStore';
import { resetLocalDb } from '../../data/dev';
import { Toaster } from '../../shared/ui';
import { InboxMessageSheet } from './InboxMessageSheet';

/** 관리자 메시지 (2026-12-12): 사용자 관리에서 보내고, 받은 사람은 앱을 열 때 창으로 */
const admin = { id: 'a1', nickname: '관리자', createdAt: '', providers: ['kakao'], isAdmin: true };

beforeEach(async () => {
  await resetLocalDb();
  useAuth.setState({ status: 'unknown', me: null });
});
afterEach(() => vi.unstubAllGlobals());

it('관리자: 사용자 옆 메시지 버튼 → 보내면 아래 목록에 (읽음·답장 표시)', async () => {
  const calls: { m: string; url: string; body: string | undefined }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push({ m: init?.method ?? 'GET', url, body: init?.body as string | undefined });
    if (url === '/api/me') return Response.json(admin);
    if (url === '/api/admin/users')
      return Response.json({
        requests: [],
        users: [
          { ...admin, status: 'active', lastSeenAt: null },
          {
            id: 'u2',
            nickname: '손님',
            status: 'active',
            isAdmin: false,
            createdAt: '',
            providers: ['kakao'],
            lastSeenAt: null,
          },
        ],
      });
    if (url === '/api/admin/users/u2/messages' && init?.method === 'POST')
      return Response.json({
        message: {
          id: 'm2',
          body: '안녕하세요',
          createdAt: '2026-12-12T01:00:00Z',
          readAt: null,
          reply: null,
          repliedAt: null,
        },
      });
    if (url === '/api/admin/users/u2/messages')
      return Response.json({
        messages: [
          {
            id: 'm1',
            body: '지난 글',
            createdAt: '2026-12-10T01:00:00Z',
            readAt: '2026-12-10T02:00:00Z',
            reply: '고마워요',
            repliedAt: '2026-12-10T02:00:00Z',
          },
        ],
      });
    return Response.json({ error: 'not_found' }, { status: 404 });
  });
  const user = userEvent.setup();
  render(
    <>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/me'] })} />
      <Toaster />
    </>,
  );
  await user.click(await screen.findByRole('link', { name: '사용자 관리' }));
  await user.click(await screen.findByRole('button', { name: '손님에게 메시지' }));
  const sheet = await screen.findByRole('dialog', { name: '손님에게 메시지' });
  expect(await within(sheet).findByText('고마워요')).toBeInTheDocument();
  await user.type(within(sheet).getByRole('textbox', { name: '보낼 메시지' }), '안녕하세요');
  await user.click(within(sheet).getByRole('button', { name: '보내기' }));
  await waitFor(() =>
    expect(calls).toContainEqual({
      m: 'POST',
      url: '/api/admin/users/u2/messages',
      body: JSON.stringify({ body: '안녕하세요' }),
    }),
  );
  expect(await within(sheet).findByText('안녕하세요')).toBeInTheDocument();
  // 관리자 자신에게는 메시지 버튼이 없다
  expect(screen.queryByRole('button', { name: '관리자에게 메시지' })).toBeNull();
});

it('받은 사람: 창으로 하나씩 → 답장 한 번 보내면 다음, [확인]으로 끝', async () => {
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    if (url === '/api/me/messages')
      return Response.json({
        messages: [
          { id: 'm1', body: '첫 메시지', createdAt: '2026-12-11T01:00:00Z' },
          { id: 'm2', body: '두 번째', createdAt: '2026-12-12T01:00:00Z' },
        ],
      });
    return Response.json({ ok: true });
  });
  useAuth.setState({
    status: 'user',
    me: { id: 'u2', nickname: '손님', createdAt: '', providers: [], messages: 2 },
  });
  const user = userEvent.setup();
  render(
    <>
      <InboxMessageSheet />
      <Toaster />
    </>,
  );
  const sheet = await screen.findByRole('dialog', { name: '관리자 메시지' });
  expect(within(sheet).getByText('첫 메시지')).toBeInTheDocument();
  await user.type(within(sheet).getByRole('textbox'), '네 알겠어요');
  await user.click(within(sheet).getByRole('button', { name: '답장 보내기' }));
  await waitFor(() => expect(calls).toContain('POST /api/me/messages/m1/reply'));
  expect(await screen.findByText('두 번째')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '확인' }));
  await waitFor(() => expect(calls).toContain('POST /api/me/messages/m2/read'));
  await waitFor(() => expect(useAuth.getState().me?.messages).toBe(0));
});
