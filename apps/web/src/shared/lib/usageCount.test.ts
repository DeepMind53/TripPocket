import { screenName } from './usageCount';

it('공유 링크·초대 토큰은 통계 이름에 넣지 않는다', () => {
  expect(screenName('/s/AbCdEf12')).toBe('screen:/s/:id');
  expect(screenName('/invite/xYz-123_token')).toBe('screen:/invite/:id');
  // 다른 화면 이름은 그대로
  expect(screenName('/settings/data')).toBe('screen:/settings/data');
  expect(screenName('/legal/privacy')).toBe('screen:/legal/privacy');
});
