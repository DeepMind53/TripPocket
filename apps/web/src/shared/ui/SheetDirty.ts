import { useSheetDirty } from './sheetGuard';

/** 시트를 그리는 컴포넌트가 자기 시트에 "바뀐 내용 있음"을 알릴 때 — 시트 안에 놓는다 */
export function SheetDirty({ dirty }: { dirty: boolean }): null {
  useSheetDirty(dirty);
  return null;
}
