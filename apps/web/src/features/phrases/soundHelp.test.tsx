import { fireEvent, render, screen } from '@testing-library/react';
import { SoundHelp } from './SoundHelp';

it('[소리가 안 들려요]를 누르면 이 브라우저 기준 푸는 방법이 펼쳐진다', () => {
  const ua = vi
    .spyOn(navigator, 'userAgent', 'get')
    .mockReturnValue(
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36',
    );
  render(<SoundHelp />);
  const btn = screen.getByRole('button', { name: /소리가 안 들려요/ });
  expect(btn).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('list')).toBeNull();
  fireEvent.click(btn);
  expect(btn).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText(/안드로이드 크롬 기준/)).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')).toHaveLength(5);
  expect(screen.getByText(/사이트 설정/)).toBeInTheDocument();
  ua.mockRestore();
});
