import { expect, type Locator, type Page } from '@playwright/test';

/** 오늘부터 offset일 뒤의 달력 라벨 "10.24 (토)" (브라우저와 같은 기기 시간대) */
export function dayLabel(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${m}.${day} (${'일월화수목금토'.charAt(d.getDay())})`;
}

/**
 * 여행 만들기 달력의 날짜 버튼. 날씨·공휴일이 도착하면 이름 뒤에 붙으므로("01.03 (일) · 맑음 2°/9°") 앞부분으로 찾는다.
 * 아이폰(WebKit)은 서비스 워커가 맡은 화면의 요청을 page.route로 막지 못해 실제 날씨가 붙는다 (CI 실패 2026-12-24~29)
 */
export function dayButton(page: Page, offset: number): Locator {
  const label = dayLabel(offset).replace(/[.()]/g, '\\$&');
  return page.getByRole('button', { name: new RegExp(`^${label}( · |$)`) });
}

/** 도쿄 3박 4일(3일 뒤 출발) 여행을 만들고 그 일정 화면에서 끝난다 */
export async function createTrip(page: Page, title: string) {
  await page.goto('/trips/new');
  await page.getByRole('button', { name: /도쿄/ }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await dayButton(page, 3).click();
  await dayButton(page, 6).click();
  await expect(page.getByText(/3박 4일/)).toBeVisible();
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('여행 이름').fill(title);
  await page.getByRole('button', { name: '여행 만들기' }).click();
  await expect(page.getByRole('heading', { name: `🇯🇵 ${title}` })).toBeVisible();
}

/** 지금 화면의 여행 주소 (".../trips/<id>") — 일정 화면 주소에서 /plan 뒤를 뗀다 */
export const tripBase = (page: Page) => page.url().replace(/\/plan.*$/, '');

/** 개발용 화면으로 샘플 여행("도쿄 가을여행", 3일 뒤 출발 4박 5일)을 만든다 */
export async function seedSample(page: Page) {
  await page.goto('/dev/db');
  await page.getByRole('button', { name: '샘플 여행 만들기' }).click();
  await expect(page.getByText('샘플 여행을 만들었어요')).toBeVisible({ timeout: 15_000 }); // 샘플 4개 — 느린 CI에서 5초를 넘길 때가 있다
}

/** 샘플 여행을 만들어 그 일정 화면을 열고, 여행 주소를 돌려준다 */
export async function openSampleTrip(page: Page): Promise<string> {
  await seedSample(page);
  await page.goto('/trips');
  await page.getByText('도쿄 가을여행').click();
  await expect(page).toHaveURL(/\/plan/);
  return tripBase(page);
}

/** 개발용 화면에서 기기 저장소를 비운다 (끝났다는 알림까지 기다려 다음 이동이 지우기를 끊지 않게) */
export async function clearLocalData(page: Page) {
  await page.goto('/dev/db');
  await page.getByRole('button', { name: '모두 지우기' }).click();
  await expect(page.getByText('저장소를 비웠어요')).toBeVisible();
}

/**
 * 여행 모드 켜기: 실험실 저장(tp-labs)에 옛 값을 넣으면 다음 실행 때 설정 "여행 모드"(tripMode)로 옮겨진다
 * (settingsStore.migrateGraduatedLabs). 설정은 기기 DB에 있어 시험에서 바로 넣기 어려워 이 길을 쓴다
 */
export async function turnOnTripMode(page: Page) {
  await page.evaluate(() => {
    localStorage.setItem('tp-labs-reset', '2026-11-03');
    localStorage.setItem('tp-labs', JSON.stringify({ travelMode: true }));
  });
}

/** 설정 → 글자 크기를 가장 크게(99%) */
export async function setLargestText(page: Page) {
  await page.goto('/settings/display');
  await page.getByRole('slider', { name: '글자 크기' }).focus();
  await page.keyboard.press('End');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--tp-font')))
    .toBe('0.99');
}

/** 서비스 워커가 앱 파일을 다 저장하고 화면을 맡을 때까지 (= 홈 화면에 설치한 상태, 배포 빌드 시험용) */
export async function installApp(page: Page) {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
}

/** 요소의 자리·크기 (반올림 — 위치가 그대로인지 비교용) */
export async function box(locator: Locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error('요소가 화면에 없어요');
  return {
    x: Math.round(b.x),
    y: Math.round(b.y),
    w: Math.round(b.width),
    h: Math.round(b.height),
  };
}

/** 손잡이를 잡고 target 가운데(+offsetY) 위로 천천히 끌어 놓는다 (dnd-kit 포인터 센서) */
export async function drag(page: Page, handle: Locator, target: Locator, offsetY = 0) {
  // 화면 끝에서 끌면 자동 스크롤이 돌아 놓을 자리가 어긋난다(느릴수록 많이) — 가운데로 옮긴 뒤 끈다.
  // hover는 늦게 온 카드 등으로 화면이 움직이는 동안 기다린다
  await handle.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await handle.hover();
  const s = await handle.boundingBox();
  const t = await target.boundingBox();
  if (!s || !t) throw new Error('끌 대상이 화면에 없어요');
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
  await page.mouse.down();
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2 + 8, { steps: 4 });
  await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2 + offsetY, { steps: 20 });
  // 느린 기기: 끌어 온 자리를 화면이 따라잡은 뒤 놓는다 (두 프레임)
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  await page.mouse.up();
}
