import { expect, test } from './fixtures';
import { drag, openSampleTrip } from './helpers';

test('편집 모드: 끌어서 같은 날 순서 바꾸기, 다른 날로 옮기기', async ({ page }) => {
  // 샘플 여행: 2일차에 센소지 · 이치란 라멘 · 긴자 쇼핑
  await openSampleTrip(page);

  await page.getByRole('button', { name: '편집' }).click();
  const day2 = page.getByRole('region', { name: /^2일차/ });
  const row = (title: string) => day2.getByRole('listitem').filter({ hasText: title });

  // 같은 날: 긴자 쇼핑을 맨 위로
  await drag(page, page.getByRole('button', { name: '긴자 쇼핑 옮기기' }), row('센소지'), -10);
  await expect(day2.getByRole('listitem').first()).toContainText('긴자 쇼핑');

  // 다른 날: 이치란 라멘을 1일차로
  const day1 = page.getByRole('region', { name: /^1일차/ });
  await drag(
    page,
    page.getByRole('button', { name: '이치란 라멘 옮기기' }),
    day1.getByRole('list'),
    -4,
  );
  await expect(day1).toContainText('이치란 라멘');

  // 완료 후 새로고침해도 유지
  await page.getByRole('button', { name: '완료' }).click();
  // 편집 모드는 주소에 남는다 — 닫힌 걸 보고 새로고침해야 편집 모드로 되돌아가지 않는다 (느린 실행에서 실패)
  await expect(page.getByRole('button', { name: '편집' })).toBeVisible();
  await page.reload();
  await expect(
    page
      .getByRole('region', { name: /^2일차/ })
      .getByRole('button', { name: '1번째 일정, 긴자 쇼핑' }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: /^1일차/ })).toContainText('이치란 라멘');
});
