import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Booking } from '@trippocket/shared';
import { useSettings } from '../../data/settingsStore';
import { busAirportsOf, fareText, filterBusRoutes, type BusRoute } from '../../domain/airportBus';
import { AirportBus } from './AirportBus';

const routes: BusRoute[] = [
  {
    no: '6019',
    kind: '리무진버스',
    fare: '18000',
    times: [{ first: '05:50', last: '22:40' }],
    stop: '국내선: 5번',
    route: '김포공항-잠실역',
  },
  { no: '601', kind: '시내버스', times: [], route: '김포공항-영등포역' },
];

const flight = (from: string, to: string) =>
  ({
    id: 'b1',
    kind: 'flight',
    title: '항공',
    start: { date: '2026-12-20', place: from },
    end: { date: '2026-12-20', place: to },
  }) as unknown as Booking;

describe('공항 버스 (15095045·15158690)', () => {
  it('국내 공항만, 글자로 찾기, 요금 쉼표', () => {
    expect(busAirportsOf(flight('GMP', 'CJU'))).toEqual(['GMP', 'CJU']);
    expect(busAirportsOf(flight('icn', 'NRT'))).toEqual(['ICN']);
    expect(busAirportsOf({ ...flight('GMP', 'CJU'), kind: 'train' })).toEqual([]);
    expect(filterBusRoutes(routes, '잠실').map((r) => r.no)).toEqual(['6019']);
    expect(filterBusRoutes(routes, '김포 영등포').map((r) => r.no)).toEqual(['601']);
    expect(filterBusRoutes(routes, ' ')).toHaveLength(2);
    expect(fareText('18000')).toBe('18,000');
    expect(fareText('3,000')).toBe('3,000');
  });

  describe('카드 버튼과 시트', () => {
    let urls: string[] = [];
    beforeEach(() => {
      localStorage.clear();
      urls = [];
      vi.stubGlobal('fetch', (url: string) => {
        urls.push(url);
        return Promise.resolve(Response.json({ routes }));
      });
    });
    afterEach(() => {
      useSettings.setState({ airportBus: false });
      vi.unstubAllGlobals();
    });

    it('꺼져 있으면 버튼 없음', () => {
      render(<AirportBus booking={flight('GMP', 'NRT')} />);
      expect(screen.queryByRole('button')).toBeNull();
    });

    it('켜면 공항 코드만 묻고, 찾고, 다시 열면 기기에 둔 것을 쓴다', async () => {
      useSettings.setState({ airportBus: true });
      const user = userEvent.setup();
      const { unmount } = render(<AirportBus booking={flight('GMP', 'NRT')} />);
      await user.click(screen.getByRole('button', { name: '김포국제공항 버스' }));
      expect(await screen.findByText('첫차 05:50 · 막차 22:40')).toBeInTheDocument();
      expect(screen.getByText('요금 18,000원')).toBeInTheDocument();
      expect(urls).toEqual(['/api/info/airport-bus/GMP']);
      await user.type(screen.getByRole('searchbox'), '영등포');
      expect(screen.queryByText('요금 18,000원')).toBeNull();
      expect(screen.getByText('김포공항-영등포역')).toBeInTheDocument();
      unmount();
      render(<AirportBus booking={flight('GMP', 'NRT')} />);
      await user.click(screen.getByRole('button', { name: '김포국제공항 버스' }));
      expect(await screen.findByText('요금 18,000원')).toBeInTheDocument();
      expect(urls).toHaveLength(1);
    });
  });
});
