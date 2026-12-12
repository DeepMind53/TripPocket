import { render, screen } from '@testing-library/react';
import { todayIn } from '@trippocket/shared';
import { resetTransportMemo } from '../../data/api/transport';
import { setLab } from '../../data/labsStore';
import { TransportStatusLine } from './TransportStatusLine';

/** 실험실 "열차 운행 정보"·"여객선 운항 상태" (2026-12-12) — 서버 응답은 가짜 */
const today = todayIn('Asia/Seoul');
let urls: string[] = [];

beforeEach(() => {
  resetTransportMemo();
  urls = [];
  vi.stubGlobal('fetch', (url: string) => {
    urls.push(url);
    if (url.startsWith('/api/transport/train/'))
      return Promise.resolve(
        Response.json({
          run: {
            trainNo: '101',
            plan: { from: '행신', to: '부산', dep: '07:46', arr: '11:16' },
            stops: [
              { station: '행신', dep: '07:46' },
              { station: '서울', arr: '08:09', dep: '08:15' },
              { station: '부산', arr: '11:25' },
            ],
          },
        }),
      );
    if (url.startsWith('/api/transport/ferry'))
      return Promise.resolve(
        Response.json({
          sailings: [
            {
              ship: '썬라이즈호',
              route: '포항-울릉',
              from: '포항',
              to: '울릉',
              sailTm: '08:30',
              status: '출항중',
              at: '08:31',
            },
          ],
        }),
      );
    return Promise.resolve(Response.json({}));
  });
});
afterEach(() => {
  setLab('trainRun', false, { silent: true });
  setLab('ferryStatus', false, { silent: true });
  vi.unstubAllGlobals();
});

describe('국내 교통 운행 상태', () => {
  it('꺼져 있으면 부르지 않는다', async () => {
    render(<TransportStatusLine target={{ kind: 'train', no: '101', date: today }} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(urls).toEqual([]);
  });

  it('열차: 번호와 날짜만 보내고 받은 시각과 출처만', async () => {
    setLab('trainRun', true, { silent: true });
    render(
      <TransportStatusLine
        target={{ kind: 'train', no: '101', date: today, from: '서울', to: '부산' }}
      />,
    );
    expect(
      await screen.findByText(/운행 기록 · 서울 출발 08:15 · 부산 도착 11:25 \(계획 11:16\)/),
    ).toBeInTheDocument();
    expect(screen.getByText('한국철도공사')).toBeInTheDocument();
    expect(urls).toEqual([`/api/transport/train/101?date=${today}`]);
  });

  it('여객선: 오늘 운항 상태를 받은 그대로', async () => {
    setLab('ferryStatus', true, { silent: true });
    render(
      <TransportStatusLine
        target={{ kind: 'ferry', date: today, text: '울릉도 여객선 포항', time: '08:30' }}
      />,
    );
    expect(await screen.findByText(/출항중 · 08:30 포항 → 울릉/)).toBeInTheDocument();
    expect(screen.getByText('썬라이즈호 · 08:31 기록')).toBeInTheDocument();
    expect(screen.getByText('한국해양교통안전공단')).toBeInTheDocument();
    expect(urls[0]).toContain('/api/transport/ferry?');
  });

  it('여객선은 오늘이 아니면 부르지 않는다', async () => {
    setLab('ferryStatus', true, { silent: true });
    render(<TransportStatusLine target={{ kind: 'ferry', date: '2020-01-01', text: '여객선' }} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(urls).toEqual([]);
  });
});
