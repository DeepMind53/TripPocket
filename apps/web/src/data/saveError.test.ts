import Dexie from 'dexie';
import { isSaveError } from './saveError';

it('기기 DB 오류만 저장 실패로 본다 (DB를 닫아 끊긴 것·다른 오류는 아님)', () => {
  expect(isSaveError(new Dexie.QuotaExceededError('x'))).toBe(true);
  expect(isSaveError(new Dexie.AbortError('x'))).toBe(true);
  expect(isSaveError(new Dexie.DatabaseClosedError('x'))).toBe(false);
  expect(isSaveError(new DOMException('x', 'AbortError'))).toBe(false);
  expect(isSaveError(new Error('x'))).toBe(false);
  expect(isSaveError(undefined)).toBe(false);
});
