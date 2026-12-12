import { render, screen } from '@testing-library/react';
import { resetLocalDb } from '../../data/dev';
import { setLab } from '../../data/labsStore';
import { getQuarantine } from '../../data/services/quarantineInfo';
import { QuarantineNotice } from './QuarantineNotice';

/** 검역감염병 지정 나라 (실험실, 질병관리청 검역관리지역 2026-12-12) */
let urls: string[] = [];
let online = true;
beforeEach(async () => {
  await resetLocalDb();
  urls = [];
  online = true;
  vi.stubGlobal('fetch', async (u: string) => {
    urls.push(String(u));
    if (!online) throw new TypeError('offline');
    return Response.json({
      diseases: String(u).endsWith('/TH')
        ? [
            { name: '뎅기열', since: '2024-04-15' },
            { name: '홍역', since: '2024-01-01' },
          ]
        : [],
    });
  });
});
afterEach(() => {
  setLab('quarantineRegion', false, { silent: true });
  vi.unstubAllGlobals();
});

it('꺼져 있으면 아무것도 부르지 않는다', async () => {
  render(<QuarantineNotice countries={['TH']} />);
  await new Promise((r) => setTimeout(r, 20));
  expect(urls).toEqual([]);
  expect(screen.queryByText(/뎅기열/)).toBeNull();
});

it('켜면 여행 나라(한국 빼고)마다 지정 감염병과 출처만, 목록이 빈 나라는 안 보인다', async () => {
  setLab('quarantineRegion', true, { silent: true });
  render(<QuarantineNotice countries={['TH', 'JP', 'KR']} />);
  expect(await screen.findByText('뎅기열, 홍역', { exact: false })).toBeInTheDocument();
  expect(screen.getByText('태국')).toBeInTheDocument();
  expect(screen.queryByText('일본')).toBeNull();
  expect(screen.getByRole('link', { name: '출처: 질병관리청' })).toHaveAttribute(
    'href',
    'https://www.kdca.go.kr',
  );
  expect(urls.sort()).toEqual(['/api/info/quarantine/JP', '/api/info/quarantine/TH']);
});

it('받은 값은 기기에 저장해 하루 동안은 서버 없이 보여 준다', async () => {
  expect(await getQuarantine('TH')).toHaveLength(2);
  online = false;
  expect((await getQuarantine('TH')).map((d) => d.name)).toEqual(['뎅기열', '홍역']);
  expect(urls).toEqual(['/api/info/quarantine/TH']);
});
