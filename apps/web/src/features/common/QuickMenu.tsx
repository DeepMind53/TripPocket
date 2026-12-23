import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { useTranslation } from '../../i18n';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import { FloatingQuickButton } from './FloatingQuickButton';
import { useSettings } from '../../data/settingsStore';
import type { QuickMenuSheets as Sheets } from './QuickMenuSheets';

const SHEET_KEY = 'quick-menu';

// 메뉴 내용(바로가기·빠른 설정·길찾기 시트)은 첫 화면에 넣지 않는다:
// 화면이 한가해지면 미리 받아 두고, 그 전에 누르면 그때 받는다
type SheetsProps = Parameters<typeof Sheets>[0];
let Loaded: ComponentType<SheetsProps> | null = null;
// eslint-disable-next-line react-refresh/only-export-components -- 미리 받기 함수(시험 준비에서도 씀), 개발 중 새로고침 방식에만 영향
export const preloadQuickMenu = () =>
  import('./QuickMenuSheets').then((m) => (Loaded = m.QuickMenuSheets));
const Lazy = lazy(async () => ({ default: await preloadQuickMenu() }));
// 꾹 눌러 찍은 사진을 붙이는 시트 — 찍었을 때만 불러온다
const QuickShotAttach = lazy(() =>
  import('../photos/QuickShotAttach').then((m) => ({ default: m.QuickShotAttach })),
);

/** ⚡ 플로팅 버튼(끌어서 옮김) + 빠른 메뉴 시트 (docs/12 §1). 화면마다 같은 자리에 뜬다 */
export function QuickMenuButton({
  inTrip = false,
  travel = false,
}: {
  inTrip?: boolean;
  /** 여행 모드: 위치 저장·저장한 위치·현지 생활 정보만 (사용자 요청 2026-11-10) */
  travel?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useRouteSheet(SHEET_KEY);
  const [used, setUsed] = useState(open);
  if (open && !used) setUsed(true);
  useEffect(() => {
    if (Loaded) return;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 2000));
    idle(() => void preloadQuickMenu());
  }, []);
  const props = { inTrip, travel, open, setOpen };
  // 설정에서 ⚡ 버튼을 끌 수 있다 (빠른 메뉴는 설정 화면의 "빠른 메뉴 열기"로)
  const visible = useSettings((s) => s.quickButton);
  // ⚡ 2초 꾹 누르기 → 카메라 (설정에서 끌 수 있다, 2026-12-23 사용자 요청)
  const holdPhoto = useSettings((s) => s.quickHoldPhoto);
  const shootRef = useRef<HTMLInputElement>(null);
  const [shot, setShot] = useState<File[] | null>(null);
  return (
    <>
      {visible && (
        <FloatingQuickButton
          label={t('quickMenu.title')}
          hintText={t('quickMenu.hint')}
          onOpen={() => setOpen(true)}
          {...(holdPhoto && {
            // 놓는 순간(사용자 동작 안)에 눌러야 아이폰에서도 카메라가 열린다
            onLongPress: () => shootRef.current?.click(),
            holdText: t('quickMenu.holdPhoto'),
          })}
        />
      )}
      {visible && holdPhoto && (
        <input
          ref={shootRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          aria-hidden="true"
          tabIndex={-1}
          data-testid="quick-shot-input"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            if (files.length) setShot(files);
          }}
        />
      )}
      {shot && (
        <Suspense fallback={null}>
          <QuickShotAttach files={shot} />
        </Suspense>
      )}
      {used &&
        (Loaded ? (
          <Loaded {...props} />
        ) : (
          <Suspense fallback={null}>
            <Lazy {...props} />
          </Suspense>
        ))}
    </>
  );
}
