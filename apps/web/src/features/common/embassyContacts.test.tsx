import type { KoreanMission } from '@trippocket/shared';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetLocalDb } from '../../data/dev';
import { useSettings } from '../../data/settingsStore';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { sortMissionsByNear } from '../../domain/missions';
import { EmergencySheet } from './EmergencySheet';

/** 실험실 "재외공관 연락처" (docs/34 §4.4 K6) */
const mission = (name: string, lat: number, lng: number, urgentTel = ''): KoreanMission => ({
  name,
  type: name.includes('대사관') ? '대사관' : '총영사관',
  address: `${name} 주소`,
  tel: '+81-3-3452-7611',
  urgentTel,
  lat,
  lng,
});
const MISSIONS = [
  mission('주 일본 대한민국 대사관', 35.65, 139.74, '+81-70-2153-5454'),
  mission('주 후쿠오카 대한민국 총영사관', 33.59, 130.36),
  mission('주 나고야 대한민국 총영사관', 35.17, 136.88),
  mission('주 오사카 대한민국 총영사관', 34.67, 135.5),
];
const OSAKA = { lat: 34.69, lng: 135.5 };
const CONTACTS = '주재국 신고\nㅇ 경찰 : 110\nㅇ 화재 : 119';

let urls: string[];
beforeEach(async () => {
  await resetLocalDb();
  urls = [];
  vi.stubGlobal('fetch', async (u: string) => {
    urls.push(String(u));
    return Response.json({ missions: MISSIONS, contacts: CONTACTS });
  });
});
afterEach(() => {
  useSettings.setState({ embassyContacts: false });
  vi.unstubAllGlobals();
});

const sheet = (countries: string[]) => (
  <EmergencySheet open onOpenChange={() => {}} countries={countries} near={[OSAKA]} />
);

it('가까운 공관 먼저, 여행지 좌표가 없으면 받은 순서', () => {
  expect(sortMissionsByNear(MISSIONS, [OSAKA]).map((m) => m.name)[0]).toBe(
    '주 오사카 대한민국 총영사관',
  );
  expect(sortMissionsByNear(MISSIONS, [])).toEqual(MISSIONS);
});

it('끄면 공관을 부르지 않는다', async () => {
  render(sheet(['JP']));
  await screen.findByRole('dialog', { name: '긴급 연락처' });
  expect(screen.queryByText('한국 대사관·영사관')).toBeNull();
  expect(urls.filter((u) => u.includes('missions'))).toEqual([]);
});

it('켜면 나라 코드만 보내 공관을 받고, 가까운 3곳 + 더 보기, 전화는 tel: 링크', async () => {
  useSettings.setState({ embassyContacts: true });
  const user = userEvent.setup();
  render(sheet(['JP', 'KR']));
  const dialog = await screen.findByRole('dialog', { name: '긴급 연락처' });
  expect(await within(dialog).findByText('주 오사카 대한민국 총영사관')).toBeInTheDocument();
  // 한국은 부르지 않는다
  expect(urls).toEqual(['/api/info/missions?country=JP']);
  expect(within(dialog).getByText('주 오사카 대한민국 총영사관 주소')).toBeInTheDocument();
  expect(within(dialog).getByRole('link', { name: /긴급\s*\+81-70-2153-5454/ })).toHaveAttribute(
    'href',
    'tel:+817021535454',
  );
  expect(within(dialog).queryByText('주 후쿠오카 대한민국 총영사관')).toBeNull();
  await user.click(within(dialog).getByRole('button', { name: '1곳 더 보기' }));
  expect(within(dialog).getByText('주 후쿠오카 대한민국 총영사관')).toBeInTheDocument();
  // 기기에 저장 (오프라인에서도)
  // 현지 연락처는 접혀 있다가 누르면 글자로 (HTML 아님)
  await user.click(within(dialog).getByText('현지 연락처 (경찰·구급·병원)'));
  expect(within(dialog).getByText(/ㅇ 경찰 : 110/)).toBeVisible();
  expect(await settingsRepo.get('missions:JP', null)).toMatchObject({
    value: { missions: MISSIONS, contacts: CONTACTS },
  });
});

it('한 번 받은 공관은 서버가 안 돼도 기기에 남은 것으로 보여 준다 (현지 연락처 붙이기 전 저장 모양도)', async () => {
  useSettings.setState({ embassyContacts: true });
  await settingsRepo.set('missions:JP', { fetchedAt: Date.now(), value: MISSIONS });
  vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
  render(sheet(['JP']));
  expect(await screen.findByText('주 오사카 대한민국 총영사관')).toBeInTheDocument();
  cleanup();
});
