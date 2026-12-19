import { ChevronRight, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../data/authStore';
import {
  restoreUserDefaults,
  saveUserDefaults,
  userDefaultsSavedAt,
  userDefaults,
  useSettings,
} from '../../data/settingsStore';
import { useTimeText } from '../common/useTimeText';
import { useTranslation } from '../../i18n';
import { isChosungQuery, matchesChosung } from '../../domain/chosung';
import { Button, toast, TopBar } from '../../shared/ui';
import {
  SECTION_HEADS,
  SETTINGS_SECTIONS,
  searchSettings,
  type SettingsSection,
} from './settingsSections';

/**
 * S-23 설정 첫 화면 (docs/12 §3, 사용자 요청 2026-11-14 "설정이 너무 길다"):
 * 위에 설정 검색, 아래에 묶음 목록 — 누르면 `/settings/:section`에서 그 묶음만.
 * 검색은 기기 안에서만, 결과를 누르면 그 항목으로 가서 잠깐 강조
 */
export function SettingsPage() {
  const { t } = useTranslation();
  const s = useSettings();
  const signedIn = !!useAuth((a) => a.me);
  const [q, setQ] = useState('');
  const sections = SETTINGS_SECTIONS.filter((x) => !x.signedIn || signedIn);
  const label = (key: string) => t(key as 'settings.title');
  // 실험실 "초성으로 찾기" (2026-12-14): 초성만 쳤으면 항목·묶음 이름의 초성으로
  const results = isChosungQuery(q)
    ? sections.flatMap((x) => {
        const hits = x.items.map(label).filter((l) => matchesChosung(q, l));
        return hits.length
          ? hits.map((l) => ({ section: x, label: l as string | null }))
          : matchesChosung(q, label(x.title))
            ? [{ section: x, label: null }]
            : [];
      })
    : searchSettings(q, sections, label);

  const row = (x: SettingsSection, item: string | null, i: number) => {
    const on = x.plan?.filter((k) => s[k]).length ?? 0;
    return (
      <li key={`${x.id}-${item ?? ''}-${i}`}>
        <Link
          to={`/settings/${x.id}`}
          state={item ? { find: item } : undefined}
          className="flex min-h-12 items-center gap-2 px-4 py-2"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-body-1 font-medium break-keep">{item ?? label(x.title)}</span>
            {item && <span className="text-caption text-fg-muted">{label(x.title)}</span>}
          </span>
          {!item && x.plan && (
            <span className="tabular shrink-0 text-caption text-fg-muted">
              {t('settings.onCount', { total: x.plan.length, on })}
            </span>
          )}
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
        </Link>
      </li>
    );
  };
  const list = 'divide-y divide-line overflow-hidden rounded-card border border-line bg-surface';

  return (
    <div className="mx-auto min-h-dvh max-w-[560px] pb-10">
      <TopBar title={t('settings.title')} backTo="/me" />
      <div className="flex flex-col gap-6 px-5 pt-2">
        <div className="flex flex-col gap-2">
          <p className="px-1 text-caption text-fg-muted">{t('settings.synced')}</p>
          <label className="flex h-12 items-center gap-2 rounded-btn bg-bg-subtle px-3">
            <Search aria-hidden="true" className="size-[18px] shrink-0 text-fg-muted" />
            <input
              type="search"
              aria-label={t('settings.search')}
              placeholder={t('settings.search')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-full min-w-0 flex-1 bg-transparent text-body-1 outline-none"
            />
          </label>
        </div>

        {q.trim() ? (
          results.length ? (
            <ul aria-label={t('settings.search')} className={list}>
              {results.map((r, i) => row(r.section, r.label, i))}
            </ul>
          ) : (
            <p role="status" className="py-6 text-center text-body-2 text-fg-muted">
              {t('settings.searchNone')}
            </p>
          )
        ) : (
          <>
            {SECTION_HEADS.map((head) => (
              <section
                key={head}
                aria-label={t(`settings.head.${head}`)}
                className="flex flex-col gap-2"
              >
                <h2 className="px-1 text-caption font-medium text-fg-muted">
                  {t(`settings.head.${head}`)}
                </h2>
                <ul className={list}>
                  {sections.filter((x) => x.head === head).map((x, i) => row(x, null, i))}
                </ul>
              </section>
            ))}
            <DefaultsBox />
          </>
        )}
      </div>
    </div>
  );
}

/** 지금 설정을 내 기본으로 저장 → 섹션별 [기본값으로 되돌리기]가 이 값으로 (사용자 요청 2026-11-03) */
function DefaultsBox() {
  const { t } = useTranslation();
  const { time } = useTimeText();
  const [saved, setSaved] = useState(() => userDefaults() !== null);
  const [at, setAt] = useState(userDefaultsSavedAt);
  // 저장 시각 "26.12.19 14:30" (설정의 12/24시간 따름)
  const atText = (ms: number) => {
    const d = new Date(ms);
    const two = (n: number) => String(n).padStart(2, '0');
    return `${two(d.getFullYear() % 100)}.${two(d.getMonth() + 1)}.${two(d.getDate())} ${time(`${two(d.getHours())}:${two(d.getMinutes())}`) ?? ''}`;
  };
  return (
    <section
      aria-label={t('settings.saveDefaults')}
      className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4"
    >
      <Button
        fullWidth
        variant="secondary"
        onClick={() => {
          saveUserDefaults();
          setSaved(true);
          setAt(userDefaultsSavedAt());
          toast(t('settings.savedDefaults'));
        }}
      >
        {t('settings.saveDefaults')}
      </Button>
      <p className="text-caption whitespace-pre-line text-fg-muted">
        {t('settings.saveDefaultsDesc')}
      </p>
      {/* 저장 시점과 [되돌리기] — 설정 전체를 그때 값으로 (2026-12-19 사용자 요청, [내 기본 지우기] 대신) */}
      {saved && (
        <div className="flex items-center justify-between gap-2">
          <span className="tabular text-caption text-fg-sub">
            {at ? t('settings.defaultsSavedAt', { at: atText(at) }) : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              const n = restoreUserDefaults();
              toast(n ? t('settings.restoredDefaults', { n }) : t('settings.restoredNone'));
            }}
            className="min-h-11 px-2 text-body-2 font-medium text-primary"
          >
            {t('settings.restoreDefaults')}
          </button>
        </div>
      )}
    </section>
  );
}
