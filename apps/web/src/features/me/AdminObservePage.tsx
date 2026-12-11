import { ChevronRight, Lock, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  observeApi,
  type ObserveFlag,
  type ObserveReport,
  type ObservedUser,
  type StatRow,
} from '../../data/api/admin';
import { useAuth } from '../../data/authStore';
import { useTranslation, type TKey } from '../../i18n';
import { Button, EmptyState, SegmentedControl, Spinner, TopBar, toast } from '../../shared/ui';
import { isoLocalDate } from '../common/isoDate';
import { statLabel } from './statLabels';

type Range = '1' | '7' | '30' | '90';

const minutes = (ms: number) => Math.round(ms / 60_000);
const date = (iso: string) => isoLocalDate(iso).replaceAll('-', '.');
/** 한국 시각 "12.11 23:05" */
const when = (iso: string) => {
  const k = new Date(Date.parse(iso) + 9 * 3_600_000).toISOString();
  return `${k.slice(5, 10).replace('-', '.')} ${k.slice(11, 16)}`;
};

/**
 * 관찰 기록 (관리자만, ADR-0015): 관리자가 [관찰]을 켠 사람의 접속·화면·버튼·기능·서버 요청.
 * ?u= 없으면 관찰 중인 사람 목록, 있으면 그 사람 요약
 */
export function AdminObservePage() {
  const { t } = useTranslation();
  const isAdmin = useAuth((s) => s.me?.isAdmin === true);
  const [params] = useSearchParams();
  const userId = params.get('u');
  const [range, setRange] = useState<Range>('7');
  const [list, setList] = useState<ObservedUser[] | null | undefined>(undefined);
  // 받은 사람·기간과 함께 둔다 → 다른 사람·기간으로 바뀌면 받을 때까지 로딩 표시
  const [loaded, setLoaded] = useState<{ key: string; data: ObserveReport | null } | null>(null);
  const reportKey = `${userId ?? ''}|${range}`;
  const report = loaded?.key === reportKey ? loaded.data : undefined;
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    if (userId) {
      void observeApi.report(userId, Number(range)).then((r) => {
        if (alive) setLoaded({ key: `${userId}|${range}`, data: r.ok ? r.data : null });
      });
    } else {
      void observeApi.list().then((r) => {
        if (alive) setList(r.ok ? r.data.users : null);
      });
    }
    return () => {
      alive = false;
    };
  }, [isAdmin, userId, range]);

  const shell = (body: ReactNode, title = t('observe.title')) => (
    <div className="mx-auto min-h-dvh max-w-[560px] pb-10">
      <TopBar title={title} backTo={userId ? '/admin/observe' : '/me'} />
      <div className="flex flex-col gap-7 px-5 pt-2">{body}</div>
    </div>
  );
  if (!isAdmin) return shell(<EmptyState icon={Lock} title={t('admin.onlyAdmin')} />);

  const flagText = (f: ObserveFlag) => t(`observe.flag.${f.code}` as TKey, { n: f.value });
  const tapLabel = (key: string) =>
    key === 'other' ? t('observe.otherTap') : t(key as TKey) || key;
  const screenLabel = (path: string) => statLabel(`screen:${path}`);

  if (!userId) {
    return shell(
      <>
        <p className="rounded-card bg-bg-subtle p-3 text-caption whitespace-pre-line text-fg-sub">
          {t('observe.guide')}
        </p>
        {list === undefined ? (
          <Spinner />
        ) : list === null ? (
          <p className="text-body-2 text-fg-sub">{t('admin.offline')}</p>
        ) : list.length === 0 ? (
          <p className="text-body-2 whitespace-pre-line text-fg-sub">{t('observe.empty')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line">
            {list.map((u) => (
              <li key={u.id}>
                <Link
                  to={`/admin/observe?u=${encodeURIComponent(u.id)}`}
                  className="flex min-h-14 items-center gap-2 bg-surface px-4 py-2"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body-2 font-medium">{u.nickname}</span>
                    <span className="truncate text-caption text-fg-muted">
                      {t('observe.since', { date: date(u.observedAt) })}
                    </span>
                    <span className="tabular truncate text-caption text-fg-muted">
                      {t('observe.summary', {
                        visits: u.visits,
                        min: minutes(u.activeMs),
                        api: u.api,
                      })}
                    </span>
                    {u.flags.map((f) => (
                      <span
                        key={f.code}
                        className="flex items-center gap-1 text-caption text-danger"
                      >
                        <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
                        {flagText(f)}
                      </span>
                    ))}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </>,
    );
  }

  async function exportAll() {
    if (!userId) return;
    setExporting(true);
    const r = await observeApi.export(userId, Number(range));
    setExporting(false);
    if (!r.ok) {
      toast(t('admin.failed'));
      return;
    }
    const blob = new Blob([JSON.stringify(r.data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `observe-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast(t('observe.exported'));
  }

  const d = report;
  return shell(
    <>
      <SegmentedControl
        label={t('observe.range')}
        value={range}
        onChange={setRange}
        options={(['1', '7', '30', '90'] as const).map((v) => ({
          value: v,
          label: t(`observe.d${v}`),
        }))}
      />
      {d === undefined ? (
        <Spinner />
      ) : d === null ? (
        <p className="text-body-2 text-fg-sub">{t('admin.offline')}</p>
      ) : (
        <>
          <p className="text-caption text-fg-muted">
            {t('observe.since', { date: date(d.user.observedAt) })}
          </p>
          <dl className="grid grid-cols-2 gap-2">
            {(
              [
                ['observe.visits', d.totals.visits],
                ['observe.active', minutes(d.totals.activeMs)],
                ['observe.screens', d.totals.screens],
                ['observe.taps', d.totals.taps],
                ['observe.api', d.totals.api],
                ['observe.failed', d.totals.apiFailed],
              ] as const
            ).map(([label, n]) => (
              <div key={label} className="flex flex-col rounded-card bg-bg-subtle p-3">
                <dt className="text-caption text-fg-muted">{t(label)}</dt>
                <dd className="tabular text-title-2">{n.toLocaleString()}</dd>
              </div>
            ))}
          </dl>

          <Section title={t('observe.flags')}>
            {d.flags.length === 0 ? (
              <p className="text-caption text-fg-muted">{t('observe.noFlags')}</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {d.flags.map((f) => (
                  <li key={f.code} className="flex items-center gap-1.5 text-body-2 text-danger">
                    <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
                    {flagText(f)}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Bars
            title={t('observe.daily')}
            rows={d.daily.map((r) => ({ name: r.date.slice(5), n: minutes(r.activeMs) }))}
          />
          <Bars
            title={t('observe.hours')}
            rows={d.hours
              .filter((r) => r.n > 0)
              .map((r) => ({ name: t('stats.hour', { h: r.name }), n: r.n }))}
            limit={24}
          />
          <Bars
            title={t('observe.topScreens')}
            rows={d.screens.map((r) => ({ name: screenLabel(r.name), n: r.n }))}
          />
          <Bars
            title={t('observe.topSheets')}
            rows={d.sheets.map((r) => ({ name: statLabel(`sheet:${r.name}`), n: r.n }))}
          />
          <Bars
            title={t('observe.topTaps')}
            rows={d.taps.map((r) => {
              const [screen = '', key = ''] = r.name.split('|');
              return { name: `${tapLabel(key)} · ${screenLabel(screen)}`, n: r.n };
            })}
          />
          <Bars
            title={t('observe.topUses')}
            rows={d.uses.map((r) => ({ name: statLabel(r.name), n: r.n }))}
          />

          <Section title={t('observe.topApi')}>
            <ul className="flex flex-col gap-1.5">
              {d.api.slice(0, 20).map((r) => (
                <li key={r.name} className="flex flex-col text-caption">
                  <span className="flex justify-between gap-2">
                    <span className="min-w-0 break-all">{r.name}</span>
                    <span className="tabular shrink-0 text-fg-sub">{r.n.toLocaleString()}</span>
                  </span>
                  <span className="tabular text-fg-muted">
                    {t('observe.apiRow', { ms: r.ms, e: r.e4 + r.e5, l: r.limit })}
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          <Section title={t('observe.visitList')}>
            <ul className="flex flex-col gap-1">
              {d.visits.map((v) => (
                <li key={v.visit} className="flex justify-between gap-2 text-caption">
                  <span className="tabular">
                    {when(v.start)} ~ {when(v.end).slice(6)}
                  </span>
                  <span className="tabular shrink-0 text-fg-sub">
                    {t('observe.visitRow', { min: minutes(v.activeMs), n: v.events })}
                    {v.offline ? ` · ${t('observe.offline')}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          <Section title={t('observe.recent')}>
            <ul className="flex flex-col gap-1">
              {d.recent.slice(0, 100).map((e, i) => (
                <li key={i} className="flex gap-2 text-caption">
                  <span className="tabular shrink-0 text-fg-muted">{when(e.at)}</span>
                  <span className="shrink-0 text-fg-sub">
                    {t(`observe.kind.${e.kind}` as TKey)}
                  </span>
                  <span className="min-w-0 break-all">
                    {e.kind === 'tap'
                      ? tapLabel(e.name)
                      : e.kind === 'screen' || e.kind === 'show' || e.kind === 'hide'
                        ? screenLabel(e.name)
                        : e.kind === 'sheet'
                          ? statLabel(`sheet:${e.name}`)
                          : e.kind === 'use'
                            ? statLabel(e.name)
                            : e.kind === 'api'
                              ? `${e.name} ${e.status ?? ''}`
                              : e.name}
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          <Button variant="secondary" loading={exporting} onClick={() => void exportAll()}>
            {t('observe.export')}
          </Button>
        </>
      )}
    </>,
    d ? d.user.nickname : t('observe.title'),
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-body-1 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Bars({ title, rows, limit = 15 }: { title: string; rows: StatRow[]; limit?: number }) {
  const { t } = useTranslation();
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <Section title={title}>
      {rows.length === 0 ? (
        <p className="text-caption text-fg-muted">{t('stats.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {rows.slice(0, limit).map((r, i) => (
            <li key={`${r.name}-${i}`} className="flex flex-col gap-0.5">
              <span className="flex items-baseline justify-between gap-2 text-caption">
                <span className="min-w-0 break-all">{r.name}</span>
                <span className="tabular shrink-0 text-fg-sub">{r.n.toLocaleString()}</span>
              </span>
              <span
                aria-hidden="true"
                className="h-1.5 rounded-full bg-primary"
                style={{ width: `${Math.max(2, (r.n / max) * 100)}%` }}
              />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
