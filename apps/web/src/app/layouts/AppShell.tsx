import { Heart, House, BookOpen, UserRound } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { lazy, Suspense } from 'react';
import { Outlet } from 'react-router';
import { hasFxTargets } from '../../data/fxTargets';
import { useLab } from '../../data/labsStore';
import { useBottomInset } from '../../shared/hooks/useBottomInset';
import { TabBar } from '../../shared/ui';
import { QuickMenuButton } from '../../features/common/QuickMenu';
import { WeatherBackdrop } from '../../features/common/WeatherBackdrop';

export const TAB_BAR_HEIGHT = 56;

/** 실험실 "환율 목표 알림": 목표가 있을 때만 받아 앱을 열 때 한 번 확인 (2026-12-14) */
const FxTargetCheck = lazy(() => import('../../features/fx/FxTargetCheck'));

/** 앱 하단 탭 4개 (docs/11 §6, 2026-10-24 변경): 홈(여행 목록) · 기록 · 저장 · 마이 + ⚡ 플로팅 빠른 메뉴 */
export function AppShell() {
  const { t } = useTranslation();
  useBottomInset(TAB_BAR_HEIGHT);
  const fxCheck = useLab('fxTarget') && hasFxTargets();
  return (
    <div className="mx-auto min-h-dvh max-w-[560px]">
      <main className="pb-[calc(56px+env(safe-area-inset-bottom)+88px)]">
        <Outlet />
      </main>
      <WeatherBackdrop />
      <QuickMenuButton />
      {fxCheck && (
        <Suspense fallback={null}>
          <FxTargetCheck />
        </Suspense>
      )}
      <TabBar
        viewTransition
        label={t('nav.label')}
        items={[
          { to: '/', label: t('nav.home'), icon: House, end: true },
          { to: '/records', label: t('nav.records'), icon: BookOpen },
          { to: '/saved', label: t('nav.saved'), icon: Heart },
          { to: '/me', label: t('nav.me'), icon: UserRound },
        ]}
      />
    </div>
  );
}
