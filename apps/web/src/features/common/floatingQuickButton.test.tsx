import { act, fireEvent, render, screen } from '@testing-library/react';
import { FloatingQuickButton } from './FloatingQuickButton';

beforeEach(() => localStorage.removeItem('tp-quick-fab'));

describe('빠른 메뉴 플로팅 버튼', () => {
  it('처음엔 오른쪽 가운데보다 아래, 누르면 메뉴를 연다', () => {
    const onOpen = vi.fn();
    render(<FloatingQuickButton label="빠른 메뉴" onOpen={onOpen} />);
    const btn = screen.getByRole('button', { name: '빠른 메뉴' });
    expect(btn.style.right).not.toBe('');
    expect(parseFloat(btn.style.top)).toBeGreaterThan(window.innerHeight / 2);
    fireEvent.click(btn);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('누른 채 끌어 놓으면 가까운 옆(왼쪽)에 붙고 저장, 메뉴는 열지 않는다', () => {
    const onOpen = vi.fn();
    render(<FloatingQuickButton label="빠른 메뉴" onOpen={onOpen} />);
    const btn = screen.getByRole('button', { name: '빠른 메뉴' });
    fireEvent.pointerDown(btn, { clientX: 300, clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(btn, { clientX: 200, clientY: 400, pointerId: 1 });
    fireEvent.pointerMove(btn, { clientX: 40, clientY: 300, pointerId: 1 });
    fireEvent.pointerUp(btn, { clientX: 40, clientY: 300, pointerId: 1 });
    fireEvent.click(btn);
    expect(onOpen).not.toHaveBeenCalled();
    expect(btn.style.left).not.toBe('');
    expect(JSON.parse(localStorage.getItem('tp-quick-fab')!)).toMatchObject({ side: 'left' });
  });

  it('2초 꾹 눌렀다 놓으면 사진 찍기, 짧게 누르면 메뉴 (2026-12-23)', () => {
    vi.useFakeTimers();
    const onOpen = vi.fn();
    const onLongPress = vi.fn();
    render(
      <FloatingQuickButton
        label="빠른 메뉴"
        onOpen={onOpen}
        onLongPress={onLongPress}
        holdText="놓으면 사진 찍기"
      />,
    );
    const btn = screen.getByRole('button', { name: '빠른 메뉴' });
    // 짧게: 메뉴
    fireEvent.pointerDown(btn, { clientX: 300, clientY: 500, pointerId: 1 });
    act(() => void vi.advanceTimersByTime(500));
    fireEvent.pointerUp(btn, { clientX: 300, clientY: 500, pointerId: 1 });
    fireEvent.click(btn);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onLongPress).not.toHaveBeenCalled();
    // 2초: 안내가 뜨고 놓으면 사진
    fireEvent.pointerDown(btn, { clientX: 300, clientY: 500, pointerId: 1 });
    act(() => void vi.advanceTimersByTime(2000));
    expect(screen.getByRole('status')).toHaveTextContent('놓으면 사진 찍기');
    fireEvent.pointerUp(btn, { clientX: 300, clientY: 500, pointerId: 1 });
    fireEvent.click(btn);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('꾹 누르기가 꺼져 있으면 2초 눌러도 메뉴', () => {
    vi.useFakeTimers();
    const onOpen = vi.fn();
    render(<FloatingQuickButton label="빠른 메뉴" onOpen={onOpen} />);
    const btn = screen.getByRole('button', { name: '빠른 메뉴' });
    fireEvent.pointerDown(btn, { clientX: 300, clientY: 500, pointerId: 1 });
    act(() => void vi.advanceTimersByTime(2500));
    fireEvent.pointerUp(btn, { clientX: 300, clientY: 500, pointerId: 1 });
    fireEvent.click(btn);
    expect(onOpen).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
