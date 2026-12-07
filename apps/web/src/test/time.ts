/** 시·분 두 칸 시간 입력(TimeInput, 2026-12-07)의 값 "HH:mm" — 시 칸(라벨이 가리키는 칸)을 넘긴다 */
export function timeOf(hour: HTMLElement): string {
  const minute = hour.parentElement?.querySelector<HTMLInputElement>('[data-time-minute]');
  const h = (hour as HTMLInputElement).value;
  return h || minute?.value ? `${h}:${minute?.value ?? ''}` : '';
}

/** 시 칸·분 칸에 따로 친다 ("09:05" → 시 "09", 분 "05") — 실제 기기처럼 */
export async function typeTime(
  user: {
    clear: (el: Element) => Promise<void>;
    type: (el: Element, text: string) => Promise<void>;
  },
  hour: HTMLElement,
  time: string,
): Promise<void> {
  const d = time.replace(/\D/g, '').padStart(4, '0');
  const minute = hour.parentElement!.querySelector<HTMLInputElement>('[data-time-minute]')!;
  await user.clear(hour);
  await user.type(hour, d.slice(0, 2));
  await user.clear(minute);
  await user.type(minute, d.slice(2, 4));
}
