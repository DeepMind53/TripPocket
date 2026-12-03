import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { useAutoReveal } from './useAutoReveal';

/**
 * 입력칸·펼치기 버튼이 가려지지 않게 (사용자 요청 2026-12-03): 자판이 떠 있는 동안 탭 바 숨김(kb-open),
 * 입력 뒤 아래에 생긴 [장소 검색]·펼친 목록이 화면 밖이면 그만큼 올린다
 */
function rect(top: number, height: number): DOMRect {
  return {
    top,
    bottom: top + height,
    height,
    left: 0,
    right: 300,
    width: 300,
    x: 0,
    y: top,
    toJSON: () => ({}),
  };
}

function Form() {
  useAutoReveal();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  return (
    <div>
      <input aria-label="숙소 이름" value={q} onChange={(e) => setQ(e.target.value)} />
      {q && <button type="button">‘{q}’ 장소 검색</button>}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        저장한 장소
      </button>
      {open && (
        <ul aria-label="목록">
          <li>블루보틀</li>
        </ul>
      )}
    </div>
  );
}

/** 변화 감지(마이크로태스크)가 돈 뒤 시계를 돌린다 */
async function settle() {
  await act(async () => {});
  act(() => vi.advanceTimersByTime(200));
}

let scrollBy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.useFakeTimers();
  scrollBy = vi.fn();
  window.scrollBy = scrollBy as unknown as typeof window.scrollBy;
  // 화면 높이 700, 입력칸·버튼은 600 근처, 새로 생기는 것은 그 아래(화면 밖)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this instanceof HTMLInputElement) return rect(600, 44);
    if (this.getAttribute('aria-expanded') !== null) return rect(600, 40);
    if (this.tagName === 'BUTTON' || this.tagName === 'UL' || this.tagName === 'LI')
      return rect(660, 120);
    return rect(0, 0);
  });
  vi.stubGlobal('innerHeight', 700);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.classList.remove('kb-open');
});

it('입력한 뒤 아래에 생긴 [장소 검색] 버튼까지 보이게 올린다', async () => {
  render(<Form />);
  const input = screen.getByLabelText('숙소 이름');
  act(() => input.focus());
  fireEvent.change(input, { target: { value: '신주쿠' } });
  await settle();
  // 버튼 아래 끝 780 + 12 − 700 = 92
  expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ top: 92 }));
});

it('펼치기 버튼으로 연 목록이 화면 밖이면 보이게, 닫을 때는 그대로', async () => {
  render(<Form />);
  const btn = screen.getByRole('button', { name: '저장한 장소' });
  fireEvent.click(btn);
  await settle();
  expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ top: 92 }));
  scrollBy.mockClear();
  fireEvent.click(btn);
  await settle();
  expect(scrollBy).not.toHaveBeenCalled();
});

it('휴대폰에서 입력하는 동안 아래 탭 바·빠른 메뉴를 숨긴다 (kb-open)', async () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)', media: q }));
  render(<Form />);
  const input = screen.getByLabelText('숙소 이름');
  act(() => input.focus());
  expect(document.documentElement).toHaveClass('kb-open');
  act(() => input.blur());
  await settle();
  expect(document.documentElement).not.toHaveClass('kb-open');
});

it('화면에 붙은 줄(알림·저장 줄)이 새로 떠도 그것을 보이려고 화면을 밀지 않는다 (2026-12-03)', async () => {
  function WithToast() {
    useAutoReveal();
    const [q, setQ] = useState('');
    return (
      <div>
        <input aria-label="물품" value={q} onChange={(e) => setQ(e.target.value)} />
        {q && (
          <ul aria-label="저장 줄" style={{ position: 'fixed', bottom: 0 }}>
            <li>저장 안 됨</li>
          </ul>
        )}
      </div>
    );
  }
  render(<WithToast />);
  const input = screen.getByLabelText('물품');
  act(() => input.focus());
  fireEvent.change(input, { target: { value: '여권' } });
  await settle();
  // 입력칸(600~644)은 보이고, 붙은 줄(660~780)은 따라 내릴 대상이 아니다
  expect(scrollBy).not.toHaveBeenCalled();
});
