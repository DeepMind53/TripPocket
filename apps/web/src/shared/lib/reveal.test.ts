import { focusDelta, revealDelta } from './reveal';

/** 화면 이동 계산 (사용자 요청 2026-12-03) — 보이는 칸 100~700 */
const view = { viewTop: 100, viewBottom: 700 };

describe('누른 칸 아래 생긴 것까지 보이게', () => {
  it('아래 끝이 가려지면 그만큼 올린다 (여유 12)', () => {
    expect(revealDelta({ ...view, anchorTop: 400, anchorBottom: 450, bottom: 760 })).toBe(72);
  });
  it('누른 칸은 화면 위로 밀어내지 않는다', () => {
    // 아래가 아주 길어도 누른 칸이 맨 위(100 + 12)까지만
    expect(revealDelta({ ...view, anchorTop: 400, anchorBottom: 450, bottom: 2000 })).toBe(288);
  });
  it('이미 보이면 그대로, 누른 칸이 위로 가려졌으면 내려 보인다', () => {
    expect(revealDelta({ ...view, anchorTop: 200, anchorBottom: 250, bottom: 600 })).toBe(0);
    expect(revealDelta({ ...view, anchorTop: 50, anchorBottom: 90, bottom: 90 })).toBe(-62);
  });
});

describe('입력칸을 누르면', () => {
  it('보이는 칸 위쪽 45% 안이면 그대로', () => {
    expect(focusDelta({ ...view, anchorTop: 150, anchorBottom: 190 })).toBe(0);
  });
  it('아래쪽이면 위로 올려 검색 결과·버튼 자리를 만든다', () => {
    expect(focusDelta({ ...view, anchorTop: 600, anchorBottom: 640 })).toBe(488);
  });
});
