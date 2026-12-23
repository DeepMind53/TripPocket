import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, todayIn, type Trip } from '@trippocket/shared';
import { MemoryRouter } from 'react-router';
import { useAuth } from '../../data/authStore';
import { db } from '../../data/db';
import { resetLocalDb } from '../../data/dev';
import { markTripSaved } from '../../data/photoSaved';
import { itemRepo } from '../../data/repositories/itemRepo';
import { photoRepo } from '../../data/repositories/photoRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { ConfirmHost, Toaster } from '../../shared/ui';
import { PhotoAlbum } from '../records/PhotoAlbum';
import { PhotoKeepReminder } from './PhotoKeepReminder';
import { forgetRemotePhotos } from './useRemotePhotos';

// 끝난 지 며칠 안 된 여행 (공유 사진은 끝나고 30일까지만 서버에 있다)
const D1 = addDays(todayIn('Asia/Tokyo'), -3);
const D2 = addDays(D1, 1);
let trip: Trip;
let a = '';
let b = '';
const calls: string[] = [];
let remote: object[] = [];
let keep: object[] = [];

beforeEach(async () => {
  await resetLocalDb();
  forgetRemotePhotos();
  calls.length = 0;
  remote = [];
  keep = [];
  localStorage.clear();
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }),
  );
  useAuth.setState({
    status: 'user',
    me: { id: 'me', nickname: '나', createdAt: '', providers: [], publicNo: 1, points: 0 },
  });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const m = init?.method ?? 'GET';
    calls.push(`${m} ${url}`);
    if (url.endsWith('/photos') && m === 'GET')
      return Response.json({ photos: remote, keepUntil: '2026-11-26' });
    if (url === '/api/me/photo-keep') return Response.json({ trips: keep });
    return Response.json({ ok: true, id: 'x' });
  });
  trip = await tripRepo.create({
    title: '도쿄',
    destinations: [
      { name: '도쿄', kind: 'city', countryCode: 'JP', coords: { lat: 35.6, lng: 139.7 } },
    ],
    startDate: D1,
    endDate: D2,
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  a = (
    await itemRepo.create({
      tripId: trip.id,
      date: D1,
      kind: 'place',
      title: '센소지',
      startTime: '10:00',
    })
  ).id;
  b = (await itemRepo.create({ tripId: trip.id, date: D2, kind: 'place', title: '츠키지' })).id;
});
afterEach(() => {
  vi.unstubAllGlobals();
  useAuth.setState({ status: 'unknown', me: null });
});

const album = () =>
  render(
    <MemoryRouter>
      <PhotoAlbum />
      <ConfirmHost />
      <Toaster />
    </MemoryRouter>,
  );

it('여행별로 묶어 보고, 멤버가 공유한 사진도 이름과 함께 (2026-12-23)', async () => {
  await photoRepo.add({ tripId: trip.id, itemId: a, kind: 'photo', blob: new Blob(['1']) });
  remote = [
    {
      id: 'r1',
      tripId: trip.id,
      itemId: b,
      mine: false,
      owner: '하늘',
      size: 3,
      createdAt: '2026-10-25T01:00:00Z',
    },
  ];
  album();
  const tokyo = await screen.findByRole('region', { name: '도쿄' });
  expect(await within(tokyo).findByText('1일차')).toBeInTheDocument();
  expect(within(tokyo).getByText('센소지')).toBeInTheDocument();
  expect(await within(tokyo).findByText('하늘')).toBeInTheDocument();
  expect(within(tokyo).getByText('츠키지')).toBeInTheDocument();
  expect(within(tokyo).getByText(/11\.26.*까지 받을 수 있어요/)).toBeInTheDocument();
});

it('여러 장 골라 영수증으로 바꾸고 지운다', async () => {
  for (const n of [1, 2, 3])
    await photoRepo.add({ tripId: trip.id, itemId: a, kind: 'photo', blob: new Blob([`${n}`]) });
  const user = userEvent.setup();
  album();
  // 일정까지 읽은 뒤 (그 전엔 "일정 없음" 묶음이라 버튼이 바뀐다)
  await screen.findByText('센소지');
  await user.click(await screen.findByRole('button', { name: '선택' }));
  await user.click(screen.getByRole('button', { name: '그날 전부' }));
  expect(await screen.findByRole('heading', { name: '3장 고름' })).toBeInTheDocument();
  const bar = screen.getByRole('toolbar', { name: '3장 고름' });
  await user.click(within(bar).getByRole('button', { name: '영수증으로' }));
  await waitFor(async () =>
    expect((await db.photos.toArray()).every((p) => p.kind === 'receipt')).toBe(true),
  );
  await user.click(screen.getByRole('button', { name: '선택' }));
  await user.click(screen.getByRole('button', { name: '그날 전부' }));
  await user.click(within(screen.getByRole('toolbar')).getByRole('button', { name: '지우기' }));
  await user.click(await screen.findByRole('button', { name: '삭제' }));
  await waitFor(async () => expect(await db.photos.count()).toBe(0));
});

it('사진 창: 붙은 일정이 위에, 멤버와 공유를 켜면 서버에 올리고 옆으로 넘긴다', async () => {
  await photoRepo.add({ tripId: trip.id, itemId: a, kind: 'photo', blob: new Blob(['1']) });
  await photoRepo.add({ tripId: trip.id, itemId: b, kind: 'photo', blob: new Blob(['2']) });
  const user = userEvent.setup();
  album();
  const tokyo = await screen.findByRole('region', { name: '도쿄' });
  await within(tokyo).findByText('츠키지');
  await user.click(within(tokyo).getAllByRole('button', { name: /사진 1 크게 보기/ })[0]!);
  const sheet = await screen.findByRole('dialog', { name: '사진' });
  expect(within(sheet).getByText('1 / 2')).toBeInTheDocument();
  expect(await within(sheet).findByText('센소지')).toBeInTheDocument();
  expect(within(sheet).getByText('1일차 · 10:00')).toBeInTheDocument();
  await user.click(within(sheet).getByRole('switch', { name: '멤버와 공유' }));
  await waitFor(async () => expect((await db.photos.toArray()).some((p) => p.sharedAt)).toBe(true));
  expect(calls.some((c) => /^PUT \/api\/trips\/.+\/photos\//.test(c))).toBe(true);
  await user.click(within(sheet).getByRole('button', { name: '다음 사진' }));
  expect(within(sheet).getByText('2 / 2')).toBeInTheDocument();
  expect(await within(sheet).findByText('츠키지')).toBeInTheDocument();
});

it('받기 안내: 여행이 끝났고 받은 적 없으면 한 번 띄우고, 받았으면 안 띄운다', async () => {
  keep = [{ tripId: trip.id, endDate: '2026-10-25', keepUntil: '2099-01-01', count: 4 }];
  const { unmount } = render(<PhotoKeepReminder onGoRecords={() => undefined} />);
  expect(
    await screen.findByRole('dialog', { name: '도쿄 사진을 받아 두세요' }),
  ).toBeInTheDocument();
  expect(screen.getByText(/공유한 사진 4장이 서버에 있어요/)).toBeInTheDocument();
  unmount();
  // 같은 단계는 다시 안 띄운다
  render(<PhotoKeepReminder onGoRecords={() => undefined} />);
  await waitFor(() => expect(calls.filter((c) => c.includes('photo-keep'))).toHaveLength(2));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('받기 안내: 이미 받은 여행은 띄우지 않는다', async () => {
  keep = [{ tripId: trip.id, endDate: '2026-10-25', keepUntil: '2099-01-01', count: 4 }];
  markTripSaved(trip.id);
  render(<PhotoKeepReminder onGoRecords={() => undefined} />);
  await waitFor(() => expect(calls).toContain('GET /api/me/photo-keep'));
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByRole('dialog')).toBeNull();
});
