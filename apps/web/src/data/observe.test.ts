import { countUse } from './usageStats';
import { flush, startObserve, stopObserve } from './observe';

/** 관찰 기록 (ADR-0015): 버튼은 문구 키 또는 other만, 서버가 대상이 아니라고 하면 멈추고 버린다 */
const queue = () =>
  JSON.parse(localStorage.getItem('tp-observe') ?? '[]') as { k: string; n: string; s?: string }[];

/** 시작할 때 보낸 요청이 끝날 때까지 */
const settle = () => new Promise((r) => setTimeout(r, 10));

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '';
  // 시작할 때 바로 보내지 않게 (보내기는 아래에서 직접)
  vi.stubGlobal('fetch', async () => Response.json({}, { status: 500 }));
});
afterEach(() => {
  stopObserve();
  vi.unstubAllGlobals();
});

it('열기·화면·기능을 모으고, 기기 환경은 뺀다', () => {
  startObserve();
  countUse('screen:/trips/:id');
  countUse('sheet:install');
  countUse('map.open.app');
  countUse('env.os.android');
  const kinds = queue().map((e) => `${e.k}:${e.n}`);
  expect(kinds).toContain('open:online');
  expect(kinds).toContain('screen:/trips/:id');
  expect(kinds).toContain('sheet:install');
  expect(kinds).toContain('use:map.open.app');
  expect(kinds.some((k) => k.includes('env.'))).toBe(false);
});

it('버튼 글자가 앱 문구가 아니면(여행 이름 등) other로만 남긴다', () => {
  startObserve();
  const b = document.createElement('button');
  b.textContent = '홍길동의 도쿄 여행';
  document.body.append(b);
  b.click();
  const tap = queue().find((e) => e.k === 'tap');
  expect(tap?.n).toBe('other');
  expect(JSON.stringify(queue())).not.toContain('홍길동');
});

it('서버가 관찰 대상이 아니라고 하면 멈추고 모은 것을 버린다', async () => {
  startObserve();
  await settle();
  vi.stubGlobal('fetch', async () => Response.json({ ok: true, observed: false }));
  await flush();
  expect(localStorage.getItem('tp-observe')).toBeNull();
  countUse('map.open.app');
  expect(localStorage.getItem('tp-observe')).toBeNull();
});

it('보내고 나면 보낸 만큼 지운다', async () => {
  startObserve();
  await settle();
  vi.stubGlobal('fetch', async () => Response.json({ ok: true, observed: true }));
  await flush();
  expect(queue()).toEqual([]);
});
