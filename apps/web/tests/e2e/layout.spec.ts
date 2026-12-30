import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { box, openSampleTrip, setLargestText, turnOnTripMode } from './helpers';

/**
 * 레이아웃 안정성 (사용자 요청 2026-10-22):
 * - 휴대폰 폭에서 가로로 넘치는 화면이 없어야 한다
 * - 같은 버튼은 화면 전환·입력 중에도 위치가 바뀌지 않아야 한다
 */

async function noHorizontalOverflow(page: Page, label: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `${label}: 가로로 넘침`).toBeLessThanOrEqual(clientWidth);
}

for (const width of [320, 360, 412]) {
  test(`${width}px: 주요 화면에 가로 넘침이 없다`, async ({ page }) => {
    test.slow(); // 화면을 많이 돌아 기본 30초에 걸린다
    await page.setViewportSize({ width, height: 760 });
    const trip = await openSampleTrip(page);
    const pages = [
      '/',
      '/trips',
      '/saved',
      '/me',
      '/settings',
      '/settings/view',
      '/trips/new',
      `${trip}/plan`,
      `${trip}/places`,
      `${trip}/bookings`,
      `${trip}/checklist`,
      `${trip}/settings`,
    ];
    for (const path of pages) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await noHorizontalOverflow(page, path);
    }
  });
}

// 여행 중(첫날·중간·마지막 날) + 긴 이름 일정으로 주요 화면 가로 넘침 검사 (버그 줄이기 ③, 2026-11-17).
// 출발 전 샘플만 보던 검사가 "오늘" 칩의 화면 읽기용 글자가 칩 줄 밖으로 삐져나가 휴대폰이 화면을 축소하던 문제를 놓쳤다 (docs/bugs.md B1)
const LONG_TITLE = 'Repos Gentleman 瑞波士訂製西服 新北 Banqiao Branch Shopping District';
for (const width of [320, 360]) {
  test(`${width}px 여행 중: 주요 화면에 가로 넘침이 없다`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height: 760 });
    const trip = await openSampleTrip(page);
    // 긴 외국어 이름·주소 일정 (2일차)
    await page
      .getByRole('region', { name: /^2일차/ })
      .getByRole('button', { name: '일정 추가' })
      .click();
    const form = page.getByRole('dialog');
    await form.getByRole('textbox', { name: '이름' }).fill(LONG_TITLE);
    await form
      .getByRole('textbox', { name: '주소' })
      .fill(`No. 8號, Lane 286, Section 1, ${LONG_TITLE}`);
    await form.getByRole('button', { name: '일정에 추가' }).click();
    await expect(page.getByRole('region', { name: /^2일차/ })).toContainText('Repos Gentleman');
    await turnOnTripMode(page);
    // 샘플 여행은 3일 뒤 출발 4박 5일 → 3·5·7일 뒤 = 첫날·중간·마지막 날
    await page.clock.install({ time: new Date(Date.now() + 3 * 86_400_000) });
    for (const offset of [0, 2, 4]) {
      if (offset) await page.clock.fastForward(2 * 86_400_000);
      for (const path of [
        '/',
        'plan',
        'places',
        'bookings',
        'checklist',
        'go',
        'weather',
        'essentials',
      ]) {
        const url = path.startsWith('/') ? path : `${trip}/${path}`;
        await page.goto(url);
        await page.waitForLoadState('networkidle');
        await noHorizontalOverflow(page, `여행 ${offset + 1}일차 ${url}`);
      }
    }
  });
}

test('⚡ 버튼과 하단 탭은 탭을 바꿔도 같은 자리에 있다', async ({ page }) => {
  const trip = await openSampleTrip(page);

  const appTabs = ['/', '/records', '/saved', '/me'];
  const quick = page.getByRole('button', { name: '빠른 메뉴' });
  const nav = page.getByRole('navigation', { name: '주요 메뉴' });
  await page.goto(appTabs[0] as string);
  const quickRef = await box(quick);
  const navRef = await box(nav);
  for (const path of appTabs.slice(1)) {
    await page.goto(path);
    expect(await box(quick), `${path} ⚡ 위치`).toEqual(quickRef);
    expect(await box(nav), `${path} 하단 탭 위치`).toEqual(navRef);
  }

  const tripTabs = ['plan', 'places', 'bookings', 'checklist'];
  const tripNav = page.getByRole('navigation', { name: '여행 메뉴' });
  await page.goto(`${trip}/plan`);
  const tQuick = await box(quick);
  const tNav = await box(tripNav);
  const tMore = await box(page.getByRole('button', { name: '더보기' }));
  for (const tab of tripTabs.slice(1)) {
    await tripNav
      .getByRole('link', {
        name: { places: '장소', bookings: '예약', checklist: '준비' }[tab] as string,
      })
      .click();
    await expect(page).toHaveURL(new RegExp(`/${tab}$`));
    expect(await box(quick), `${tab} ⚡ 위치`).toEqual(tQuick);
    expect(await box(tripNav), `${tab} 여행 탭 위치`).toEqual(tNav);
    expect(await box(page.getByRole('button', { name: '더보기' })), `${tab} ⋯ 위치`).toEqual(tMore);
  }
});

test('여행 만들기: 도시를 검색해도 검색창·[다음] 버튼이 움직이지 않는다', async ({ page }) => {
  await page.goto('/trips/new');
  const search = page.getByLabel('도시 검색');
  const next = page.getByRole('button', { name: '다음' });
  // 검색창은 문서 기준 자리 — 결과가 길면 결과를 보이려고 화면이 내려갈 수 있다 (useAutoReveal A2)
  const inPage = async () => {
    const b = await box(search);
    // 자리와 스크롤을 한 번에 읽는다 — 따로 읽으면 그 사이 내려간 만큼 어긋난다
    const y = await search.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    return { ...b, y: Math.round(y) };
  };
  const searchRef = await inPage();
  const nextRef = await box(next);

  for (const text of ['ㄷ', '도', '도쿄', 'tokyo', 'a', '']) {
    await search.fill(text);
    expect(await inPage(), `"${text}" 입력 후 검색창`).toEqual(searchRef);
    expect(await box(next), `"${text}" 입력 후 [다음]`).toEqual(nextRef);
  }
  await search.fill('tokyo');
  await page.getByRole('list', { name: '검색 결과' }).getByRole('button').first().click();
  expect(await box(next), '도시 선택 후 [다음]').toEqual(nextRef);
});

// ⚡ 플로팅 버튼이 내용을 가리지 않는다 (docs/16 A1): 처음 자리는 하단 탭 바로 위,
// 화면 끝까지 스크롤했을 때 버튼 밑에 깔린 누를 수 있는 요소가 없다
test('⚡ 버튼은 하단 탭 위에 있고, 화면 끝에서 누를 것을 가리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const base = await openSampleTrip(page);
  for (const path of [`${base}/plan?day=all`, `${base}/checklist`, '/me', '/trips']) {
    await page.goto(path);
    const fab = page.getByRole('button', { name: '빠른 메뉴' });
    await expect(fab).toBeVisible();
    // 내용이 다 불러와져 높이가 멈출 때까지 맨 아래로 (바쁠 때 늦게 그려지는 목록이 있음)
    let height = -1;
    for (let i = 0; i < 6; i++) {
      const h = await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        return document.documentElement.scrollHeight;
      });
      if (h === height) break;
      height = h;
      await page.waitForTimeout(400);
    }
    await page.waitForTimeout(1200); // 스크롤 뒤 원래 크기로
    const hidden = await page.evaluate(() => {
      const f = document.querySelector('button[aria-label="빠른 메뉴"]')!.getBoundingClientRect();
      const tab = document.querySelector('nav')?.getBoundingClientRect();
      const under = [...document.querySelectorAll('main a, main button, main [role="checkbox"]')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.width > 0 &&
            r.left < f.right &&
            r.right > f.left &&
            r.top < f.bottom &&
            r.bottom > f.top
          );
        })
        .map((el) => el.getAttribute('aria-label') ?? el.textContent?.trim());
      return { under, aboveTab: !tab || f.bottom <= tab.top };
    });
    expect(hidden.aboveTab, `${path}: 탭 위`).toBe(true);
    expect(hidden.under, `${path}: 버튼 밑에 깔린 요소`).toEqual([]);
  }
});

// 전체 보기에서 아래로 내리면 지금 보는 날의 칩이 표시된다 (docs/16 C2)
test('전체 보기: 스크롤하면 보고 있는 날의 칩이 따라온다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const base = await openSampleTrip(page);
  await page.goto(`${base}/plan?day=all`);
  const chips = page.getByRole('toolbar', { name: '날짜 선택' });
  await expect(chips.locator('[aria-current="location"]')).toHaveCount(1);
  const first = await chips.locator('[aria-current="location"]').getAttribute('data-chip');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect
    .poll(() => chips.locator('[aria-current="location"]').getAttribute('data-chip'))
    .not.toBe(first);
});

// 탭을 오가도 보던 위치로 (docs/20 U6)
test('일정 → 예약 탭 → 일정으로 돌아오면 보던 위치 그대로', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const base = await openSampleTrip(page);
  await page.goto(`${base}/plan?day=all`);
  await expect(page.getByRole('region', { name: /1일차/ })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.waitForTimeout(200);
  await page
    .getByRole('navigation', { name: '여행 메뉴' })
    .getByRole('link', { name: '예약' })
    .click();
  await expect(page).toHaveURL(/\/bookings$/);
  await page
    .getByRole('navigation', { name: '여행 메뉴' })
    .getByRole('link', { name: '일정' })
    .click();
  await expect(page).toHaveURL(/\/plan/);
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBeGreaterThan(300);
});

// 큰 글씨(99%)에서도 가로 넘침·잘린 탭 글자가 없다 (docs/20 U9)
test('글자 크기 가장 크게(99%): 주요 화면 가로 넘침 없음, 탭 이름이 잘리지 않음', async ({
  page,
}) => {
  // 화면 10개를 차례로 돈다 — 한 화면 30초가 아니라 테스트 전체에 넉넉히 (2026-11-13, 느린 PC에서 시간 초과)
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 360, height: 760 });
  const trip = await openSampleTrip(page);
  // 설정 → 글자 크기 가장 크게 (99%)
  await setLargestText(page);
  for (const path of [
    '/',
    '/records',
    '/saved',
    '/me',
    '/settings',
    `${trip}/plan?day=all`,
    `${trip}/places`,
    `${trip}/bookings`,
    `${trip}/checklist`,
    `${trip}/essentials`,
  ]) {
    await page.goto(path);
    // networkidle은 지도·날씨 요청이 이어지면 끝나지 않는다 — 제목이 그려진 뒤 최대 3초만 더 기다리고 잰다
    await page.locator('h1, h2').first().waitFor();
    await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
    expect(
      await page.evaluate(() => document.documentElement.style.getPropertyValue('--tp-font')),
      path,
    ).toBe('0.99');
    await noHorizontalOverflow(page, `${path} (99%)`);
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll('nav a')]
        .filter((a) => a.scrollWidth > a.clientWidth + 1 || a.scrollHeight > a.clientHeight + 1)
        .map((a) => a.textContent),
    );
    expect(clipped, `${path} 탭 글자`).toEqual([]);
  }
});

// 여행 모드의 [홈] 버튼은 일정표 머리의 [홈으로] 버튼과 같은 자리 (사용자 요청 2026-11-04)
test('여행 모드 [홈] 버튼은 일정표 [홈으로] 버튼과 같은 자리', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const base = await openSampleTrip(page);
  // 머리 버튼이 그려지기 전에 재면 위치가 없다 (B4, 가끔 실패하던 원인)
  const homeBtn = page.getByRole('button', { name: '홈으로' }).first();
  await expect(homeBtn).toBeVisible();
  const planHome = await box(homeBtn);
  await turnOnTripMode(page);
  await page.goto(`${base}/go`);
  // 화면이 다 그려질 때까지 기다렸다가 잰다
  await expect(page.getByRole('navigation', { name: '자주 쓰는 버튼' })).toBeVisible();
  await expect
    .poll(() => box(page.getByRole('button', { name: '여행 모드 끄기' })))
    .toEqual(planHome);
});

// 아이폰 폭: 홈 로고는 늘 가운데, 여행 모드 버튼은 잘리지 않고 로고와 겹치지 않는다 (사용자 요청 2026-11-06)
for (const width of [320, 375, 390]) {
  test(`${width}px 홈 머리: 로고 가운데, 여행 모드 버튼이 다 보인다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await openSampleTrip(page);
    await page.goto('/');
    const logo = page.getByRole('heading', { name: '트립포켓' });
    const center = async () => {
      const b = await box(logo);
      return b.x + b.w / 2;
    };
    // 실험실을 끈 상태(버튼 없음)에도 가운데
    expect(Math.abs((await center()) - width / 2)).toBeLessThanOrEqual(2);
    await turnOnTripMode(page);
    await page.reload();
    const btn = page.getByRole('button', { name: '여행 모드' });
    const b = await box(btn);
    const l = await box(logo);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(l.x);
    expect(await btn.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(Math.abs((await center()) - width / 2)).toBeLessThanOrEqual(2);
  });
}

// 여행 모드 환율 탭: 숫자 버튼·환율 흐름이 아래 탭에 가리지 않는다 (사용자 요청 2026-12-15)
for (const size of [
  { width: 360, height: 640 },
  { width: 388, height: 762 },
]) {
  test(`여행 모드 환율 탭은 아래 탭 위에 다 보인다 ${size.width}x${size.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const base = await openSampleTrip(page);
    await turnOnTripMode(page);
    await page.goto(`${base}/go`);
    const nav = page.getByRole('navigation', { name: '자주 쓰는 버튼' });
    await nav.getByRole('button', { name: '환율' }).click();
    const zero = page.getByRole('button', { name: '0', exact: true });
    await expect(zero).toBeVisible();
    const navTop = (await box(nav)).y;
    const keyBox = await box(zero);
    const keyBottom = keyBox.y + keyBox.h;
    expect(keyBottom).toBeLessThanOrEqual(navTop);
    // 문서 자체는 스크롤되지 않는다 (아래 탭 위에 딱 맞음)
    const over = await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    );
    expect(over).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: `C:/Users/wlsgk/AppData/Local/Temp/claude/s/315667440612/scratchpad/shots/fx-${size.height}.png`,
    });
  });
}

// 홈 로고 = 배경만 보기 토글 (사용자 요청 2026-12-15): 화면이 숨고, 다시 누르면 원래대로
test('홈 로고를 누르면 배경만, 한 번 더 누르면 원래대로', async ({ page }) => {
  await page.goto('/');
  const logo = page.getByRole('button', { name: '배경만 보기' });
  const help = page.getByRole('link', { name: '도움말' });
  await expect(help).toBeVisible();
  await logo.click();
  await expect(logo).toHaveAttribute('aria-pressed', 'true');
  await expect(help).toBeHidden();
  await expect(logo).toBeVisible();
  await logo.click();
  await expect(logo).toHaveAttribute('aria-pressed', 'false');
  await expect(help).toBeVisible();
});
