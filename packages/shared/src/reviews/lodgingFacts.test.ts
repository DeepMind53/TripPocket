import { describe, expect, it } from 'vitest';
import { cycleFact, LODGING_FACTS, summarizeFacts } from './lodgingFacts';
import { ReviewInputSchema } from './reviews';

describe('숙소 후기 세부 항목', () => {
  it('누를 때마다 있음 → 없음 → 모름, 항목 이름은 겹치지 않는다', () => {
    const a = cycleFact({}, 'usbC');
    expect(a).toEqual({ usbC: true });
    const b = cycleFact(a, 'usbC');
    expect(b).toEqual({ usbC: false });
    expect(cycleFact(b, 'usbC')).toEqual({});
    expect(new Set(LODGING_FACTS).size).toBe(LODGING_FACTS.length);
  });

  it('있음·없음 수와 마지막 확인 날, 많이 답한 것부터', () => {
    expect(
      summarizeFacts([
        { facts: { usbA: true, usbC: true }, visitedOn: '2025-03-01', createdAt: '2026-01-01T00Z' },
        { facts: { usbC: false }, visitedOn: null, createdAt: '2025-08-02T00:00:00Z' },
        { visitedOn: '2026-05-01' },
      ]),
    ).toEqual([
      { id: 'usbC', yes: 1, no: 1, lastOn: '2025-08-02' },
      { id: 'usbA', yes: 1, no: 0, lastOn: '2025-03-01' },
    ]);
  });

  it('숙소 후기에만, 목록에 있는 항목만 받는다', () => {
    const ok = (o: object) =>
      ReviewInputSchema.safeParse({
        tripId: 't',
        itemId: 'i',
        kind: 'lodging',
        placeKey: null,
        placeName: '호텔',
        ratings: { overall: 5 },
        ...o,
      }).success;
    expect(ok({})).toBe(true);
    expect(ok({ facts: { usbC: true, bidet: false } })).toBe(true);
    expect(ok({ facts: { pool: true } })).toBe(false);
    expect(ok({ facts: { usbC: 'yes' } })).toBe(false);
    expect(ok({ kind: 'food', facts: { usbC: true } })).toBe(false);
  });
});
