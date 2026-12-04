import { compareBackup } from './backupPreview';

it('파일 여행 목록(날짜순), 이 기기에만 있는 여행, 되살아나는 여행 (docs/35 B12)', () => {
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
  expect(r.comeBack.map((t) => t.title)).toEqual(['제주']);
});
