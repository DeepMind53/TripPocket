import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 2026-12-29: 시트 파일을 막 받은 직후 화면이 다시 그려지면 시트가 새로 만들어져 입력하던 내용이 사라졌다 (아이폰 E2E) */
it('미리 받기 전에 연 시트: 뒤에서 화면이 다시 그려져도 입력하던 내용이 남는다', async () => {
  vi.resetModules(); // setup.ts가 미리 받아 둔 것을 없앤다 — 앱을 막 켠 상태
  const { BottomSheet } = await import('./BottomSheet');
  const sheet = (title: string) => (
    <BottomSheet open onOpenChange={() => {}} title={title}>
      <input aria-label="이름" />
    </BottomSheet>
  );
  const { rerender } = render(sheet('처음'));
  const input = await screen.findByRole('textbox', { name: '이름' });
  await userEvent.type(input, '센소지');
  await act(async () => rerender(sheet('다시 그림')));
  expect(screen.getByText('다시 그림')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: '이름' })).toHaveValue('센소지');
});
