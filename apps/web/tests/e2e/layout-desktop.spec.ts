import { expect, test } from './fixtures';
import { box, createTrip } from './helpers';

// 실제 PC처럼 스크롤바를 보이게 띄운다 (Playwright 기본값은 스크롤바 숨김이라 화면 밀림을 재현 못 함)
test.use({
  viewport: { width: 1280, height: 720 },
  isMobile: false,
  hasTouch: false,
  launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] },
});

test('PC 화면: 도시 검색 결과가 길어져도(스크롤바 생김) 검색창이 옆으로 밀리지 않는다', async ({
  page,
}) => {
  await page.goto('/trips/new');
  const search = page.getByLabel('도시 검색');
  const before = await box(search);
  await search.fill('a');
  await expect(page.getByRole('list', { name: '검색 결과' })).toBeVisible();
  // 결과가 보이게 위아래로는 스크롤될 수 있다 — 옆으로만 본다
  const after = await box(search);
  expect([after.x, after.w]).toEqual([before.x, before.w]);
});

test('PC 화면: 내용 길이가 달라도(스크롤바 생김) 화면이 옆으로 밀리지 않는다', async ({
  browser,
}) => {
  // 템플릿 불러오기·저장까지 해서 느린 CI(2코어)에서는 30초를 넘기기도 한다 (실행 399·402는 90초도 넘김)
  test.setTimeout(150_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  // 새 창은 공통 준비(fixtures)를 거치지 않으므로 직접 "로그인한 적 있는 기기"로
  await context.addInitScript(() => {
    localStorage.setItem('tp-signed-in', '1');
    localStorage.setItem('tp-quick-hint', '1');
  });
  const page = await context.newPage();
  await createTrip(page, '스크롤 확인');
  const tripUrl = page.url();
  // 짧은 화면
  await page.goto('/saved');
  const quickShort = await box(page.getByRole('button', { name: '빠른 메뉴' }));
  // 긴 화면 (템플릿으로 준비물 잔뜩)
  await page.goto(tripUrl.replace(/\/plan.*$/, '/checklist'));
  await page.getByRole('button', { name: '템플릿 불러오기·관리' }).click();
  await page.getByRole('button', { name: '해외 기본 불러오기' }).click();
  // 알림(2초)이 아니라 화면 상태를 기다린다: 템플릿 창이 다 닫혀야 [저장]을 누를 수 있다
  // (느린 CI에서 알림을 놓치거나, 닫히는 창이 [저장]을 가린 채 눌러 멈췄다 — 실행 378·381)
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const unsaved = page.getByRole('region', { name: '저장하지 않은 변경' });
  await unsaved.getByRole('button', { name: '저장' }).click();
  await expect(unsaved).toBeHidden();
  await page.goto('/me');
  const quickMe = await box(page.getByRole('button', { name: '빠른 메뉴' }));
  expect(quickMe).toEqual(quickShort);
  // 시트가 열려도 뒤 화면이 옆으로 밀리지 않는다
  await page.goto(tripUrl.replace(/\/plan.*$/, '/checklist'));
  const tabsBefore = await box(page.getByRole('navigation', { name: '여행 메뉴' }));
  const quick = page.getByRole('button', { name: '빠른 메뉴' });
  const quickBefore = await box(quick);
  await quick.click();
  await expect(page.getByRole('dialog', { name: '빠른 메뉴' })).toBeVisible();
  // 시트가 열리면 뒤 화면은 접근성 트리에서 숨겨지므로 태그로 찾는다
  expect(await box(page.locator('nav[aria-label="여행 메뉴"]'))).toEqual(tabsBefore);
  await page.keyboard.press('Escape');
  expect(await box(quick)).toEqual(quickBefore);
});

// 태블릿·PC처럼 넓은 화면: ⚡ 버튼은 화면 끝이 아니라 앱 영역(560px) 안쪽 가장자리에 (사용자 요청 2026-10-26)
test('넓은 화면에서 ⚡ 버튼은 앱 영역 안쪽에 붙는다', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  const fab = page.getByRole('button', { name: '빠른 메뉴' });
  await expect(fab).toBeVisible();
  const b = await box(fab);
  const appRight = (1024 + 560) / 2;
  expect(b.x + b.w).toBeLessThanOrEqual(appRight);
  expect(b.x + b.w).toBeGreaterThan(appRight - 40);
});
