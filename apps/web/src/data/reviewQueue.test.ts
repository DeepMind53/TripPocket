import type { ReviewInput } from '@trippocket/shared';
import { clearReviewQueue, flushReviewQueue, queuedReviews, queueReview } from './reviewQueue';

const review = (itemId: string) => ({ itemId }) as unknown as ReviewInput;

afterEach(() => {
  vi.unstubAllGlobals();
  clearReviewQueue();
});

describe('오프라인 후기 올리기', () => {
  it('로그인 만료·서버 오류면 남겨 두고, 받을 수 없다는 답(400·404 JSON)이면 버린다', async () => {
    queueReview(review('a'));
    queueReview(review('b'));
    queueReview(review('c'));
    queueReview(review('d'));
    const reply: Record<string, Response> = {
      a: Response.json({ error: 'unauthorized' }, { status: 401 }),
      b: Response.json({ error: 'oops' }, { status: 500 }),
      c: Response.json({ error: 'bad' }, { status: 400 }),
      d: Response.json({ error: 'not_found' }, { status: 404 }),
    };
    vi.stubGlobal('fetch', async (_u: string, init?: RequestInit) => {
      const { itemId } = JSON.parse(String(init?.body)) as { itemId: string };
      return reply[itemId]!;
    });
    await flushReviewQueue();
    expect(queuedReviews().map((r) => r.itemId)).toEqual(['a', 'b']);
  });

  it('올리는 동안 새로 쓰거나 고친 후기는 지우지 않는다 (2026-12-28)', async () => {
    queueReview(review('a'));
    queueReview(review('b'));
    vi.stubGlobal('fetch', async (_u: string, init?: RequestInit) => {
      if (String(init?.body).includes('"a"')) {
        queueReview({ ...review('a'), note: '고침' });
        queueReview(review('new'));
      }
      return Response.json({ pointsAwarded: 0 });
    });
    await flushReviewQueue();
    expect(queuedReviews().map((r) => [r.itemId, r.note])).toEqual([
      ['a', '고침'],
      ['new', undefined],
    ]);
  });

  it('서버가 없을 때의 HTML 404는 오프라인으로 보고 남긴다', async () => {
    queueReview(review('a'));
    vi.stubGlobal('fetch', async () => new Response('<html>', { status: 404 }));
    await flushReviewQueue();
    expect(queuedReviews()).toHaveLength(1);
  });
});
