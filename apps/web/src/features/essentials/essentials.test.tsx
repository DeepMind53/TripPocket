import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { setPassportExpiry } from '../../data/passportExpiry';
import { checklistRepo } from '../../data/repositories/checklistRepo';
import { useAuth } from '../../data/authStore';
import { db } from '../../data/db';
import { ChecklistItemSchema } from '@trippocket/shared';
import { tripRepo } from '../../data/repositories/tripRepo';

let tripId = '';
beforeEach(async () => {
  await resetLocalDb();
  setPassportExpiry(null);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-30T03:00:00Z'));
  tripId = (
    await tripRepo.create({
      title: '방콕',
      destinations: [{ name: '방콕', kind: 'city', countryCode: 'TH' }],
      startDate: '2026-11-01',
      endDate: '2026-11-04',
      timezone: 'Asia/Bangkok',
      cover: {},
    })
  ).id;
});
afterEach(() => vi.useRealTimers());

const renderAt = (path: string) =>
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);

it('필수 항목: 태국 TDAC·비자(자동)·공식 링크, 체크하면 저장, 여권 만료일로 자동 판단', async () => {
  const user = userEvent.setup();
  renderAt(`/trips/${tripId}/essentials`);
  const th = await screen.findByRole('region', { name: '태국' });
  expect(within(th).getByRole('checkbox', { name: '비자' })).toBeChecked();
  expect(within(th).getByRole('checkbox', { name: '비자' })).toBeDisabled(); // 자동
  const tdac = within(th).getByRole('checkbox', { name: '디지털 입국카드 (TDAC)' });
  expect(within(th).getByText('지금 할 수 있어요')).toBeInTheDocument();
  expect(within(th).getAllByRole('link', { name: /공식 사이트 열기/ })[0]).toHaveAttribute(
    'href',
    'https://tdac.immigration.go.th/',
  );
  await user.click(tdac);
  await waitFor(async () =>
    expect(
      (await checklistRepo.list(tripId, 'essentials')).map((i) => [i.text, i.checked]),
    ).toEqual([['TH:arrival', true]]),
  );
  // 저장 → 화면 갱신은 비동기 (CPU가 바쁠 때 늦음) — 다시 찾아 기다린다
  await waitFor(() =>
    expect(within(th).getByRole('checkbox', { name: '디지털 입국카드 (TDAC)' })).toBeChecked(),
  );

  // 여권: 귀국일 + 6개월보다 짧으면 경고
  await user.click(within(th).getByRole('button', { name: /여권 만료일 넣고/ }));
  await user.type(within(th).getByLabelText('여권 만료일'), '2027-01-01');
  expect(await within(th).findByText(/2027-05-04까지는 남아야/)).toBeInTheDocument();
});

it('홈 준비 현황에 필수 항목 칸 (완료 수·다음 할 일)', async () => {
  renderAt('/');
  const prep = await screen.findByRole('region', { name: '준비 현황' });
  const summary = within(prep).getByRole('button', { name: /준비 현황/ });
  await waitFor(() => expect(summary).toHaveTextContent(/\d+\/\d+/));
  // 출발 7일 안에 할 일이 남으면 이미 펼쳐져 있다 (docs/31 E1)
  if (summary.getAttribute('aria-expanded') === 'false') fireEvent.click(summary);
  expect(await screen.findByRole('link', { name: /필수 항목 체크리스트/ })).toHaveTextContent(
    '다음: 디지털 입국카드 (TDAC)',
  );
});

it('필수 항목: 대만 여행이면 지원금 추첨 이벤트와 공식 링크 (끝나면 안 보임)', async () => {
  const tw = await tripRepo.create({
    title: '타이베이',
    destinations: [{ name: '타이베이', kind: 'city', countryCode: 'TW' }],
    startDate: '2026-11-10',
    endDate: '2026-11-13',
    timezone: 'Asia/Taipei',
    cover: {},
  });
  renderAt(`/trips/${tw.id}/essentials`);
  const ev = await screen.findByRole('region', { name: '이벤트·혜택' });
  expect(ev).toHaveTextContent('대만 여행 지원금 추첨');
  expect(within(ev).getByRole('link', { name: /공식 안내/ })).toHaveAttribute(
    'href',
    'https://5000.taiwan.net.tw/campaign_rules_kr.html',
  );
});

describe('직접 추가한 필수 항목 (2026-12-03)', () => {
  afterEach(() => useAuth.setState({ status: 'unknown', me: null }));
  const actAs = (id: string) =>
    useAuth.setState({ status: 'user', me: { id, nickname: 'n', createdAt: '', providers: [] } });

  it('추가·체크·공유: 내 목록에만 있다가 [공유]를 켜면 공유 표시', async () => {
    actAs('u-me');
    const user = userEvent.setup();
    renderAt(`/trips/${tripId}/essentials`);
    const box = await screen.findByRole('region', { name: '직접 추가한 항목' });
    await user.type(within(box).getByLabelText('필수 항목 추가'), '여행자 보험 가입');
    await user.click(within(box).getByRole('button', { name: '추가' }));
    const check = await within(box).findByRole('checkbox', { name: '여행자 보험 가입' });
    await user.click(check);
    await waitFor(() => expect(check).toBeChecked());
    // 진행 수에도 들어간다
    expect(screen.getByText(/개 중 \d+개 완료/)).toBeInTheDocument();
    const share = within(box).getByRole('button', { name: '여행자 보험 가입 일행과 공유' });
    expect(share).toHaveAttribute('aria-pressed', 'false');
    await user.click(share);
    await waitFor(() => expect(share).toHaveAttribute('aria-pressed', 'true'));
    const [row] = await checklistRepo.listCustomEssentials(tripId);
    expect(row).toMatchObject({ shared: true, checked: true, category: 'custom' });
    expect(row?.sharedAt).toBeTruthy();
  });

  it('이름 고치기: Esc는 취소 — 칸이 사라질 때 blur가 와도 저장하지 않는다', async () => {
    actAs('u-me');
    const user = userEvent.setup();
    renderAt(`/trips/${tripId}/essentials`);
    const box = await screen.findByRole('region', { name: '직접 추가한 항목' });
    await user.type(within(box).getByLabelText('필수 항목 추가'), '유심{Enter}');
    await user.click(await within(box).findByRole('button', { name: '유심 이름 고치기' }));
    const input = within(box).getByRole('textbox', { name: '유심 이름 고치기' });
    await user.clear(input);
    await user.type(input, '이심');
    // 칸이 사라지며 blur가 같은 차례에 오는 브라우저를 흉내 (그리기 전에 둘 다)
    act(() => {
      fireEvent.keyDown(input, { key: 'Escape' });
      fireEvent.blur(input);
    });
    expect(await within(box).findByRole('checkbox', { name: '유심' })).toBeInTheDocument();
    const [row] = await checklistRepo.listCustomEssentials(tripId);
    expect(row?.text).toBe('유심');
  });

  it('일행이 공유한 항목은 내 목록에 한 부 받고, 체크·이름·삭제는 내 것에만', async () => {
    actAs('u-me');
    // 일행(u-friend)이 공유한 항목 — 일행은 이미 체크했다
    await db.checklistItems.add({
      id: '0190f2a4-0000-7000-8000-00000000f001',
      tripId,
      list: 'essentials',
      category: 'custom',
      text: '국제운전면허증',
      checked: true,
      order: 'a0',
      ownerId: 'u-friend',
      shared: true,
      sharedAt: '2026-10-29T00:00:00.000Z',
      createdAt: '2026-10-29T00:00:00.000Z',
      updatedAt: '2026-10-29T00:00:00.000Z',
      dirty: 0,
    });
    const user = userEvent.setup();
    renderAt(`/trips/${tripId}/essentials`);
    const box = await screen.findByRole('region', { name: '직접 추가한 항목' });
    const check = await within(box).findByRole('checkbox', { name: '국제운전면허증' });
    // 일행의 체크는 따라오지 않는다
    expect(check).not.toBeChecked();
    expect(within(box).getByText('일행이 공유한 항목')).toBeInTheDocument();
    await user.click(check);
    await waitFor(() => expect(check).toBeChecked());

    // 이름 고치기 — 내 것만
    await user.click(within(box).getByRole('button', { name: '국제운전면허증 이름 고치기' }));
    const input = within(box).getByRole('textbox', { name: '국제운전면허증 이름 고치기' });
    await user.clear(input);
    await user.type(input, '국제면허{Enter}');
    expect(await within(box).findByRole('checkbox', { name: '국제면허' })).toBeChecked();
    const friend = await db.checklistItems.get('0190f2a4-0000-7000-8000-00000000f001');
    expect(friend).toMatchObject({ text: '국제운전면허증', checked: true });

    // 지워도 다시 받지 않는다 (지운 기록이 남음)
    await user.click(within(box).getByRole('button', { name: '국제면허 지우기' }));
    await waitFor(() =>
      expect(within(box).queryByRole('checkbox', { name: '국제면허' })).not.toBeInTheDocument(),
    );
    expect(await checklistRepo.adoptSharedEssentials(tripId)).toBe(0);
    expect(await checklistRepo.listCustomEssentials(tripId)).toEqual([]);
    expect(await db.checklistItems.get('0190f2a4-0000-7000-8000-00000000f001')).toMatchObject({
      text: '국제운전면허증',
    });
  });

  it('받은 항목 id는 (원본, 나)로 정해져 여러 번 받아도 한 개, 내 원본은 받지 않는다', async () => {
    actAs('u-me');
    const mine = await checklistRepo.addCustomEssential(tripId, '내 항목');
    await checklistRepo.shareEssential(mine.id, true);
    await db.checklistItems.add({
      id: '0190f2a4-0000-7000-8000-00000000f002',
      tripId,
      list: 'essentials',
      category: 'custom',
      text: '환전',
      checked: false,
      order: 'a0',
      ownerId: 'u-friend',
      shared: true,
      sharedAt: '2026-10-29T00:00:00.000Z',
      createdAt: '2026-10-29T00:00:00.000Z',
      updatedAt: '2026-10-29T00:00:00.000Z',
      dirty: 0,
    });
    // 일행이 받은 내 항목을 다시 공유해도 나는 받지 않는다
    await db.checklistItems.add({
      id: '0190f2a4-0000-7000-8000-00000000f003',
      tripId,
      list: 'essentials',
      category: 'custom',
      text: '내 항목',
      checked: false,
      order: 'a1',
      ownerId: 'u-friend',
      sourceId: mine.id,
      shared: true,
      sharedAt: '2026-10-29T00:00:00.000Z',
      createdAt: '2026-10-29T00:00:00.000Z',
      updatedAt: '2026-10-29T00:00:00.000Z',
      dirty: 0,
    });
    expect(await checklistRepo.adoptSharedEssentials(tripId)).toBe(1);
    expect(await checklistRepo.adoptSharedEssentials(tripId)).toBe(0);
    const rows = await checklistRepo.listCustomEssentials(tripId);
    expect(rows.map((r) => r.text)).toEqual(['내 항목', '환전']);
    expect(ChecklistItemSchema.safeParse(rows[1]).success).toBe(true);
    // 나라 항목 체크는 같은 글자의 직접 추가 항목과 섞이지 않는다
    await checklistRepo.setEssential(tripId, 'TH:arrival', true);
    expect((await checklistRepo.listCustomEssentials(tripId)).length).toBe(2);
  });
});
