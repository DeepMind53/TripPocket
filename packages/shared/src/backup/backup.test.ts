import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, parseBackup } from './backup';

describe('예전 백업 가져오기', () => {
  it('여행 dayNotes에 같은 날짜가 두 번 있어도 내 기록은 한 줄', () => {
    const file = {
      format: BACKUP_FORMAT,
      schemaVersion: 1,
      exportedAt: '2026-11-01T00:00:00.000Z',
      data: {
        trips: [
          {
            id: '01900000-0000-7000-8000-000000000001',
            createdAt: '2026-11-01T00:00:00.000Z',
            updatedAt: '2026-11-01T00:00:00.000Z',
            title: '도쿄',
            destinations: [],
            startDate: '2026-12-01',
            endDate: '2026-12-03',
            timezone: 'Asia/Tokyo',
            cover: {},
            dayNotes: [
              { date: '2026-12-01', text: '첫째' },
              { date: '2026-12-01', text: '둘째' },
            ],
          },
        ],
      },
    };
    const r = parseBackup(JSON.stringify(file));
    if (!r.ok) throw new Error(r.reason);
    expect(r.data.dayNotes).toHaveLength(1);
    expect(r.data.trips[0]).not.toHaveProperty('dayNotes');
  });

  it('영수증 줄이 300개를 넘어도 파일은 열리고 앞 300줄만 남는다', () => {
    const rows = Array.from({ length: 301 }, (_, n) => ({ text: `줄 ${n}` }));
    const photo = {
      id: 'p',
      tripId: 't',
      itemId: 'i',
      kind: 'receipt',
      createdAt: '2026-11-01T00:00:00.000Z',
      image: 'data:image/png;base64,AA==',
      rows,
    };
    const r = parseBackup(
      JSON.stringify({
        format: BACKUP_FORMAT,
        schemaVersion: 1,
        exportedAt: '2026-11-01T00:00:00.000Z',
        data: { photos: [photo] },
      }),
    );
    if (!r.ok) throw new Error(r.reason);
    expect(r.photos[0]?.rows).toHaveLength(300);
  });
});
