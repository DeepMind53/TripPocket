import { compareBackup } from './backupPreview';

it('합치기: 지운 여행은 빼고, 파일 것이 더 최근이면 들어온다. 서버에 있는 여행은 사라지는 수에 넣지 않는다 (2026-12-30)', () => {
  const file = [
    { id: 'a', title: '도쿄', updatedAt: '2026-01-02' },
    { id: 'b', title: '제주', updatedAt: '2026-01-02' },
  ];
  const device = [
    { id: 'a', title: '도쿄', updatedAt: '2026-01-03', deletedAt: '2026-01-03' },
    { id: 'b', title: '제주', updatedAt: '2026-01-01', deletedAt: '2026-01-01' },
    { id: 'c', title: '오사카', onServer: true },
  ];
  const r = compareBackup(file, device);
  expect(r.added.map((t) => t.id)).toEqual(['b']);
  expect(r.deleted.map((t) => t.id)).toEqual(['a']);
  expect(r.onlyHere).toEqual([]);
  // 다른 계정 파일은 모두 사본으로
  expect(compareBackup(file, device, true).added).toHaveLength(2);
});

it('파일 여행 목록(날짜순), 이 기기에만 있는 여행, 새로 들어올 여행 (docs/35 B12)', () => {
  const file = [
    { id: 'b', title: '제주', startDate: '2026-11-15', endDate: '2026-11-17' },
    { id: 'a', title: '도쿄', startDate: '2026-10-24', endDate: '2026-10-28' },
    { id: 'x', title: '지운 여행', startDate: '2026-01-01', endDate: '2026-01-02', deletedAt: 'z' },
  ];
  const device = [
    { id: 'a', title: '도쿄', startDate: '2026-10-24', endDate: '2026-10-28' },
    { id: 'c', title: '오사카', startDate: '2026-12-20', endDate: '2026-12-22' },
  ];
  const r = compareBackup(file, device);
  expect(r.inFile.map((t) => t.title)).toEqual(['도쿄', '제주']);
  expect(r.onlyHere.map((t) => t.title)).toEqual(['오사카']);
  expect(r.added.map((t) => t.title)).toEqual(['제주']);
});
