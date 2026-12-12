import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { todayIn, type ItineraryItem } from '@trippocket/shared';
import { CrowdNote } from './CrowdNote';
import { resetKrCrowdMemo, useKrCrowd } from './useKrCrowd';

const item = (id: string, kind: string, name: string, address?: string) =>
  ({
    id,
    kind,
    title: name,
    place: { name, ...(address ? { address } : {}) },
  }) as unknown as ItineraryItem;

let urls: string[] = [];
const today = todayIn('Asia/Seoul');
beforeEach(() => {
  resetKrCrowdMemo();
  urls = [];
  vi.stubGlobal('fetch', (url: string) => {
    urls.push(url);
    return Promise.resolve(
      Response.json({
        crowd: { days: [today], spots: [{ name: '경복궁', rates: [98] }] },
      }),
    );
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('관광지 방문 집중률 (한국관광공사 15128555)', () => {
  it('주소로 시군구를 찾아 코드만 보내고, 이름이 맞는 관광지만 값 (식당은 뺌)', async () => {
    const items = [
      item('a', 'place', '경복궁', '서울특별시 종로구 사직로 161'),
      item('b', 'food', '경복궁 앞 식당', '서울특별시 종로구 사직로 1'),
      item('c', 'place', '창덕궁', '서울특별시 종로구 율곡로 99'),
    ];
    const { result } = renderHook(() => useKrCrowd(items, today, '서울', true));
    await waitFor(() => expect(result.current.size).toBe(1));
    expect(result.current.get('a')).toBe(98);
    expect(urls).toEqual(['/api/info/crowd-kr?signgu=11110']);
  });

  it('주소가 없으면 여행지 이름으로, 해외·꺼짐이면 부르지 않는다', async () => {
    const items = [item('a', 'place', '경복궁')];
    const { result } = renderHook(() => useKrCrowd(items, today, '강릉', true));
    await waitFor(() => expect(result.current.size).toBe(1));
    expect(urls).toEqual(['/api/info/crowd-kr?signgu=51150']);
    urls = [];
    resetKrCrowdMemo();
    renderHook(() => useKrCrowd(items, today, null, true));
    renderHook(() => useKrCrowd(items, today, '강릉', false));
    await new Promise((r) => setTimeout(r, 20));
    expect(urls).toEqual([]);
  });

  it('줄: 예측값과 출처만', () => {
    render(<CrowdNote rate={98} />);
    expect(screen.getByText('방문 집중률 예측 98%', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('(한국관광공사)')).toBeInTheDocument();
  });
});
