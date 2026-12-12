import type { Booking } from '@trippocket/shared';
import { CarTaxiFront, TrainFront } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { attachableBookings } from '../../domain/bookingAttach';
import { KIND_ICON, TRANSFER_ICON } from './itemKinds';

describe('공항 픽업·드랍 (2026-12-13 사용자 요청)', () => {
  it('일정 그림은 택시, 다른 이동은 그대로', () => {
    expect(TRANSFER_ICON).toBe(CarTaxiFront);
    expect(KIND_ICON.transport).toBe(TrainFront);
  });

  it('티켓처럼 일정에 연결할 수 있다', () => {
    const b = (id: string, kind: Booking['kind'], attachedItemId?: string) =>
      ({ id, kind, ...(attachedItemId ? { attachedItemId } : {}) }) as Booking;
    const list = [
      b('p', 'transfer'),
      b('t', 'ticket'),
      b('f', 'flight'),
      b('d', 'transfer', 'other'),
    ];
    expect(attachableBookings(list, 'me').map((x) => x.id)).toEqual(['p', 't']);
  });
});
