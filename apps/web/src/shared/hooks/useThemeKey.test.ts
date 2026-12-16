import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useThemeKey } from './useThemeKey';

describe('useThemeKey', () => {
  it('직접 고른 테마가 바뀌면 값이 바뀐다', async () => {
    const { result } = renderHook(() => useThemeKey());
    const before = result.current;
    await act(async () => {
      document.documentElement.dataset.theme = 'dark';
      await Promise.resolve();
    });
    expect(result.current).not.toBe(before);
    expect(result.current.startsWith('dark|')).toBe(true);
    delete document.documentElement.dataset.theme;
  });
});
