import {
  Eye,
  ArchiveRestore,
  CalendarCheck,
  ChartColumn,
  ChevronRight,
  CircleHelp,
  Database,
  DatabaseBackup,
  FileText,
  FlaskConical,
  Gauge,
  Hotel,
  IdCard,
  Inbox,
  MessageSquarePlus,
  Palette,
  Scale,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  SquarePen,
  Stamp,
  Users,
} from 'lucide-react';
import { useAuth } from '../../data/authStore';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import { AccountCard } from './AccountCard';
import { InstallSheet } from './InstallSheet';
import { MonthlyUpdateSheet } from './MonthlyUpdateSheet';
import { SyncStatus } from './SyncStatus';
import { todayIn } from '@trippocket/shared';
import type { ReactNode } from 'react';
import { useTranslation } from '../../i18n';
import { Link, useNavigate } from 'react-router';
import { BottomSheet, Button, TopBar } from '../../shared/ui';

/** S-05 마이 — 계정(로그인), 설정, 백업, 앱 설치 */
export function MePage() {
  const { t } = useTranslation();
  const isAdmin = useAuth((s) => s.status === 'user' && s.me?.isAdmin === true);
  const [installOpen, setInstallOpen] = useRouteSheet('install');
  const [monthlyOpen, setMonthlyOpen] = useRouteSheet('monthly-update');
  const [recordsOpen, setRecordsOpen] = useRouteSheet('me-records');
  const navigate = useNavigate();
  return (
    <>
      {/* 앱 설치는 제목 줄 오른쪽 (2026-12-15 사용자 요청). 설치한 뒤에도 늘 보인다 (다른 기기·아이콘을 지운 경우, 2026-10-24) */}
      <TopBar
        title={t('me.title')}
        center={<SyncStatus />}
        actions={
          <Button
            size="sm"
            variant="ghost"
            leading={<Smartphone aria-hidden="true" className="size-4" />}
            onClick={() => setInstallOpen(true)}
          >
            {t('me.installShort')}
          </Button>
        }
      />
      <div className="flex flex-col gap-4 px-5 pt-2">
        <AccountCard />
        {/* 묶음: 여행 도구 · 관리자(관리자만) · 앱 정보 (docs/16 H1) */}
        <MenuGroup title={t('me.groupTools')}>
          {/* 개인정보·내 후기·삭제 기록 복원은 한 메뉴 → 시트에서 고름 (사용자 요청 2026-12-15) */}
          <MenuRow
            icon={<IdCard />}
            label={t('me.groupRecords')}
            onClick={() => setRecordsOpen(true)}
          />
          <MenuRow to="/settings" icon={<Settings />} label={t('me.settings')} />
          <MenuRow to="/backup" icon={<DatabaseBackup />} label={t('me.backup')} />
          <MenuRow to="/labs" icon={<FlaskConical />} label={t('me.labs')} />
        </MenuGroup>
        {isAdmin && (
          <MenuGroup title={t('me.groupAdmin')}>
            <MenuRow to="/admin/users" icon={<Users />} label={t('admin.title')} />
            <MenuRow to="/admin/observe" icon={<Eye />} label={t('observe.title')} />
            <MenuRow to="/admin/stats" icon={<ChartColumn />} label={t('me.stats')} />
            <MenuRow to="/admin/api-usage" icon={<Gauge />} label={t('apiUsage.title')} />
            <MenuRow to="/admin/entry-check" icon={<Stamp />} label={t('entryCheck.title')} />
            <MenuRow to="/admin/lodging" icon={<Hotel />} label={t('lodgingAdmin.title')} />
            <MenuRow to="/admin/ai" icon={<Sparkles />} label={t('me.devAi')} />
            <MenuRow to="/admin/suggestions" icon={<Inbox />} label={t('suggest.adminTitle')} />
            <MenuRow to="/legal/licenses" icon={<Scale />} label={t('legal.licenses')} />
            <MenuRow
              icon={<CalendarCheck />}
              label={t('monthly.title')}
              onClick={() => setMonthlyOpen(true)}
            />
          </MenuGroup>
        )}
        <MenuGroup title={t('me.groupInfo')}>
          <MenuRow to="/me/suggestions" icon={<MessageSquarePlus />} label={t('suggest.title')} />
          <MenuRow to="/help" icon={<CircleHelp />} label={t('me.help')} />
          <MenuRow to="/legal/privacy" icon={<ShieldCheck />} label={t('legal.privacy')} />
          <MenuRow to="/legal/terms" icon={<FileText />} label={t('legal.terms')} />
          {import.meta.env.DEV && (
            <>
              <MenuRow to="/dev/ui" icon={<Palette />} label={t('me.devUi')} />
              <MenuRow to="/dev/db" icon={<Database />} label={t('me.devDb')} />
            </>
          )}
        </MenuGroup>
        {/* 마지막 업데이트 = git에 올린 시각 (vite.config.ts buildVersion) */}
        <p className="tabular pt-2 pb-4 text-center text-caption text-fg-muted">
          {t('me.version', { v: import.meta.env.VITE_APP_VERSION as string })}
        </p>
      </div>
      <InstallSheet open={installOpen} onOpenChange={setInstallOpen} />
      <BottomSheet open={recordsOpen} onOpenChange={setRecordsOpen} title={t('me.groupRecords')}>
        <div className="grid grid-cols-3 gap-2 pb-2">
          {(
            [
              ['/me/profile', IdCard, t('profile.title')],
              ['/me/reviews', SquarePen, t('review.myTitle')],
              ['/me/trash', ArchiveRestore, t('me.recordsRestore')],
            ] as const
          ).map(([to, Icon, label]) => (
            <button
              key={to}
              type="button"
              onClick={() => void navigate(to, { replace: true })}
              className="flex flex-col items-center gap-1.5 rounded-card bg-bg-subtle py-3 text-caption font-medium"
            >
              <Icon aria-hidden="true" className="size-6 text-primary" />
              {label}
            </button>
          ))}
        </div>
      </BottomSheet>
      {isAdmin && monthlyOpen && (
        <MonthlyUpdateSheet
          open={monthlyOpen}
          onOpenChange={setMonthlyOpen}
          month={todayIn('Asia/Seoul').slice(0, 7)}
        />
      )}
    </>
  );
}

function MenuGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-1.5">
      <h2 className="px-1 text-caption font-medium text-fg-muted">{title}</h2>
      <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line">
        {children}
      </ul>
    </section>
  );
}

/** 화면으로 가는 줄(to) 또는 시트를 여는 줄(onClick) */
type MenuRowProps = { icon: ReactNode; label: string } & (
  { to: string; onClick?: never } | { to?: never; onClick: () => void }
);

function MenuRow({ to, icon, label, onClick }: MenuRowProps) {
  const inner = (
    <>
      <span aria-hidden="true" className="text-fg-sub [&>svg]:size-5">
        {icon}
      </span>
      <span className="flex-1 text-body-1 font-medium">{label}</span>
      <ChevronRight aria-hidden="true" className="size-5 text-fg-muted" />
    </>
  );
  const cls = 'flex min-h-14 w-full items-center gap-3 bg-surface px-4 text-left';
  return (
    <li>
      {to ? (
        <Link to={to} className={cls}>
          {inner}
        </Link>
      ) : (
        <button type="button" className={cls} onClick={onClick}>
          {inner}
        </button>
      )}
    </li>
  );
}
