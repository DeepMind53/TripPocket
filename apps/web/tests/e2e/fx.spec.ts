import { expect, test } from './fixtures';
import { openSampleTrip } from './helpers';

test('빠른 메뉴 → 환율 계산기: 여행 나라 통화로 바로 계산', async ({ page }) => {
  await openSampleTrip(page);
  await page.getByRole('button', { name: '빠른 메뉴' }).click();
  await page.getByRole('link', { name: /환율/ }).click();
  await expect(page.getByRole('heading', { name: '환율 계산기' })).toBeVisible();
  await expect(page.getByText('일본 엔 JPY')).toBeVisible();
  await page.getByRole('button', { name: '¥1,000 더하기', exact: true }).click();
  await expect(page.getByText('₩ 10,000')).toBeVisible();
});
