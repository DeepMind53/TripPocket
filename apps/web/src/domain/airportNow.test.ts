import { groupGates } from './airportNow';

it('출국장 번호마다: 대기 시간은 긴 쪽, 인원은 합, 번호 순', () => {
  expect(
    groupGates([
      { gate: '5', side: 'E', waitMin: 4, waitPeople: 20 },
      { gate: '3', side: 'E', waitMin: 29, waitPeople: 124 },
      { gate: '3', side: 'W', waitMin: 31, waitPeople: 131 },
    ]),
  ).toEqual([
    { gate: '3', waitMin: 31, waitPeople: 255 },
    { gate: '5', waitMin: 4, waitPeople: 20 },
  ]);
  expect(groupGates([])).toEqual([]);
});
