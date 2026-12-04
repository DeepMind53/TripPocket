import { useToastStore as useToast } from '../ui/toastStore';
import { runWithToast } from './runWithToast';

const messages = () => useToast.getState().items.map((i) => i.message);

beforeEach(() => useToast.setState({ items: [] }));

it('성공이면 안내 없이 결과, 예외·ok:false면 실패 안내 (docs/35 A5)', async () => {
  expect(await runWithToast(async () => 3, '실패')).toBe(3);
  expect(messages()).toEqual([]);
  expect(await runWithToast(async () => ({ ok: false as const }), '실패')).toEqual({ ok: false });
  expect(messages()).toEqual(['실패']);
  useToast.setState({ items: [] });
  expect(
    await runWithToast(async () => {
      throw new Error('x');
    }, '실패 2'),
  ).toBeUndefined();
  expect(messages()).toEqual(['실패 2']);
});
