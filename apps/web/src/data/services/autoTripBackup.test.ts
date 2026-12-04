import { resetLocalDb } from '../dev';
import { tripRepo } from '../repositories/tripRepo';
import { autoBackupEndedTrips, AUTO_BACKUP_KEY } from './autoTripBackup';

const saved: string[] = [];
vi.mock('./localBackups', () => ({
  localBackupName: (at: string) => `b-${at}.json`,
  saveLocalBackup: async (name: string) => {
    saved.push(name);
    return true;
  },
}));

beforeEach(async () => {
  await resetLocalDb();
  localStorage.clear();
  saved.length = 0;
});

const base = { destinations: [], timezone: 'Asia/Seoul', cover: {} };
const NOW = new Date('2026-12-04T03:00:00Z'); // 한국 12-04

it('귀국 다음 날부터 7일 안에 한 번만 기기에 백업 (docs/35 B20)', async () => {
  await tripRepo.create({ ...base, title: '제주', startDate: '2026-11-30', endDate: '2026-12-02' });
  await tripRepo.create({
    ...base,
    title: '옛 여행',
    startDate: '2026-11-01',
    endDate: '2026-11-03',
  });
  await tripRepo.create({
    ...base,
    title: '진행 중',
    startDate: '2026-12-03',
    endDate: '2026-12-05',
  });
  expect(await autoBackupEndedTrips(NOW)).toBe('제주');
  expect(saved).toHaveLength(1);
  // 같은 여행은 다시 남기지 않는다
  expect(await autoBackupEndedTrips(NOW)).toBeNull();
  expect(saved).toHaveLength(1);
});

it('백업 화면에서 끄면 남기지 않는다', async () => {
  await tripRepo.create({ ...base, title: '제주', startDate: '2026-11-30', endDate: '2026-12-02' });
  localStorage.setItem(AUTO_BACKUP_KEY, '0');
  expect(await autoBackupEndedTrips(NOW)).toBeNull();
  expect(saved).toEqual([]);
});
