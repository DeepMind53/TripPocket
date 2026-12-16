import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { shouldAutoReload } from './autoReload';
import { RouteError } from './RouteError';

function memory(): Pick<Storage, 'getItem' | 'setItem'> {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

describe('오류 화면 (2026-12-16 점검 Q3)', () => {
  it('저절로 새로고침은 1분에 한 번만', () => {
    const s = memory();
    expect(shouldAutoReload(1_000_000, s)).toBe(true);
    expect(shouldAutoReload(1_030_000, s)).toBe(false);
    expect(shouldAutoReload(1_061_000, s)).toBe(true);
  });

  it('방금 새로고침했으면 흰 화면 대신 [다시 시도]·[홈으로]', async () => {
    sessionStorage.setItem('tp-error-reload', String(Date.now()));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function Broken(): never {
      throw new Error('boom');
    }
    const router = createMemoryRouter([
      { path: '/', element: <Broken />, errorElement: <RouteError /> },
    ]);
    render(<RouterProvider router={router} />);
    expect(
      await screen.findByRole('heading', { name: '화면을 열지 못했어요' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '홈으로' })).toBeInTheDocument();
  });
});
