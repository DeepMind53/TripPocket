import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { setLab } from '../../data/labsStore';

const asked: string[] = [];
beforeEach(async () => {
  await resetLocalDb();
  asked.length = 0;
  vi.stubGlobal('fetch', async (url: string) => {
    const u = String(url);
    asked.push(u);
    if (u.includes('/api/info/summary'))
      return Response.json({
        summary: {
          title: '오사카',
          extract: '오사카는 일본 간사이 지방의 도시이다.',
          url: 'https://ko.m.wikipedia.org/wiki/오사카',
        },
      });
    return new Response('{}', { status: 404 });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  setLab('cityWiki', false, { silent: true });
});

async function pickOsaka() {
  const user = userEvent.setup();
  render(
    <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/trips/new'] })} />,
  );
  await user.type(await screen.findByLabelText('도시 검색'), '오사카');
  await user.click(screen.getAllByRole('button', { name: /오사카/ })[0] as HTMLElement);
  return user;
}

it('실험실 도시 소개: 고른 도시 이름만 보내고, 접힌 소개를 펼치면 출처·원문 링크', async () => {
  setLab('cityWiki', true, { silent: true });
  const user = await pickOsaka();
  const head = await screen.findByRole('button', { name: '오사카 소개' });
  expect(head).toHaveAttribute('aria-expanded', 'false');
  expect(asked.find((u) => u.includes('/api/info/summary'))).toContain(
    `title=${encodeURIComponent('오사카')}`,
  );
  await user.click(head);
  expect(screen.getByText('오사카는 일본 간사이 지방의 도시이다.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /위키백과에서 더 보기/ })).toHaveAttribute(
    'href',
    'https://ko.m.wikipedia.org/wiki/오사카',
  );
});

it('실험실을 끄면 소개를 부르지 않는다', async () => {
  await pickOsaka();
  expect(await screen.findByRole('button', { name: '오사카 빼기' })).toBeInTheDocument();
  expect(asked.some((u) => u.includes('/api/info/summary'))).toBe(false);
});
