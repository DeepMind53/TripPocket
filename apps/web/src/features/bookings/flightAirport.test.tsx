import { todayIn, type Booking } from '@trippocket/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSettings } from '../../data/settingsStore';
import { FlightAirportInfo } from './FlightAirportInfo';

/** 항공 예약 카드의 공항 정보 (사용자 요청 2026-11-02) */
const flight = (o: Partial<Booking>) =>
  ({
    id: 'b1',
    tripId: 't',
    kind: 'flight',
    title: 'KE703',
    start: { date: '2026-11-03', place: 'ICN' },
    end: { date: '2026-11-03', place: 'NRT' },
    details: { flightNo: 'KE703' },
    ...o,
  }) as Booking;

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.removeItem('tp-flight-airport');
});

it('인천 출발편: 터미널·체크인 카운터·게이트와 확인 시각, 전날 다시 확인 안내', async () => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(url);
    return Response.json({
      checkedAt: '2026-11-02T10:00:00.000Z',
      dep: { info: { airport: 'ICN', terminal: 'T2', counter: 'A B C D', gate: '267' } },
      arr: null,
    });
  });
  const user = userEvent.setup();
  render(<FlightAirportInfo booking={flight({})} />);
  await user.click(screen.getByRole('button', { name: '확인하기' }));
  expect(await screen.findByText(/T2 · 체크인 A B C D · 게이트 267/)).toBeInTheDocument();
  expect(screen.getByText(/\d{2}:\d{2} 업데이트\s+출발 전 재확인 필요/)).toBeInTheDocument();
  // 해외 도착 공항은 묻지 않는다
  expect(urls[0]).toBe('/api/flights/KE703/airport?date=2026-11-03&from=ICN&arrDate=2026-11-03');
});

it('청주 전날: 게이트가 아직 없으면 예정 시각과 "게이트 미정" (2026-12-28 사용자 제보)', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json({
      checkedAt: '2026-12-28T11:47:00.000Z',
      dep: {
        info: { airport: 'CJJ', terminal: '국제선', scheduled: '08:45', estimated: '08:45' },
      },
      arr: null,
    }),
  );
  render(<FlightAirportInfo booking={flight({ start: { date: '2026-12-29', place: 'CJJ' } })} />);
  await userEvent.click(screen.getByRole('button', { name: '확인하기' }));
  expect(await screen.findByText('예정 08:45 · 국제선 · 게이트 미정')).toBeInTheDocument();
});

it('국내 공항이 없거나 편명이 없으면 보이지 않는다', () => {
  const { container, rerender } = render(
    <FlightAirportInfo
      booking={flight({
        start: { date: '2026-11-03', place: 'NRT' },
        end: { date: '2026-11-03', place: 'HND' },
      })}
    />,
  );
  expect(container).toBeEmptyDOMElement();
  rerender(<FlightAirportInfo booking={flight({ details: {} })} />);
  expect(container).toBeEmptyDOMElement();
});

describe('실험실 "출발 날 공항 지금" (docs/33 §2.1 K1)', () => {
  const today = todayIn('Asia/Seoul');
  afterEach(() => useSettings.setState({ airportNow: false }));

  it('켜면 출발 날에만 출국장 대기와 출처를 보여 준다 (공항 코드·편명만 보냄)', async () => {
    useSettings.setState({ airportNow: true });
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      return Response.json({
        airport: 'ICN',
        desk: { terminal: 'T2', counter: 'D', gate: '230' },
        terminals: [
          {
            terminal: 'T2',
            at: '08:41',
            gates: [
              { gate: '1', side: 'A', waitMin: 7, waitPeople: 80 },
              { gate: '1', side: 'B', waitMin: 9, waitPeople: 40 },
            ],
          },
        ],
      });
    });
    render(<FlightAirportInfo booking={flight({ start: { date: today, place: 'ICN' } })} />);
    expect(await screen.findByText('T2 출국장 대기 (08:41)')).toBeInTheDocument();
    expect(screen.getByText('1번 9분 120명')).toBeInTheDocument();
    expect(screen.getByText('오늘 T2 · 체크인 D · 게이트 230')).toBeInTheDocument();
    expect(screen.getByText('인천국제공항공사 공공데이터')).toBeInTheDocument();
    expect(urls).toEqual(['/api/flights/airport-now?airport=ICN&flight=KE703']);
  });

  it('김포: 소요시간과 공사 혼잡도 단계 말 그대로', async () => {
    useSettings.setState({ airportNow: true });
    vi.stubGlobal('fetch', async () =>
      Response.json({
        airport: 'GMP',
        processTime: { totalMin: 15, segmentsMin: [9, 2, 3], at: '20:45' },
        congestion: { level: 2, at: '20:45' },
      }),
    );
    render(
      <FlightAirportInfo
        booking={flight({
          start: { date: today, place: 'GMP' },
          end: { date: today, place: 'CJU' },
        })}
      />,
    );
    expect(await screen.findByText('체크인→탑승 평균 15분 · 20:45 기준')).toBeInTheDocument();
    expect(screen.getByText('혼잡도 보통 · 20:45 기준')).toBeInTheDocument();
    expect(screen.getByText('한국공항공사 공공데이터')).toBeInTheDocument();
  });

  it('꺼져 있거나 출발 날이 아니거나 오프라인이면 부르지 않는다', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      return Response.json({});
    });
    const { rerender } = render(
      <FlightAirportInfo booking={flight({ start: { date: today, place: 'ICN' } })} />,
    );
    useSettings.setState({ airportNow: true });
    rerender(
      <FlightAirportInfo booking={flight({ start: { date: '2020-01-01', place: 'ICN' } })} />,
    );
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    rerender(<FlightAirportInfo booking={flight({ start: { date: today, place: 'ICN' } })} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(urls).toEqual([]);
    vi.restoreAllMocks();
  });
});
