import {
  todayIn,
  upcomingTripCurrencies,
  fromKrw,
  HUNDRED_UNIT,
  POPULAR_CURRENCIES,
  toKrw,
} from '@trippocket/shared';
import { ArrowUpDown, ChevronDown, Delete, ExternalLink } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTrip, useTrips } from '../../data/hooks';
import { cachedFx, getFx, type FxResult } from '../../data/services/fxService';
import { useSettings } from '../../data/settingsStore';
import { splitShare } from '../../domain/labTools';
import { t, useTranslation, type TKey } from '../../i18n';
import { copyText } from '../../shared/lib/clipboard';
import { cn } from '../../shared/lib/cn';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import { BottomSheet, Chip, TopBar } from '../../shared/ui';
import { FxTargetButton } from './FxTargetSection';
import { FxTrend } from './FxTrend';
import { FxYearRangeLine } from './FxYearRange';
import { addAmount, quickSteps } from '../../domain/fxQuick';

/**
 * 통화 한국어 이름 (2026-10-28): 문구 파일의 이름표 → 없으면 브라우저 이름. 기기에 따라 브라우저가 약어만 돌려줘
 * "TWD TWD"처럼 보이거나 "신 타이완 달러"처럼 낯선 이름이 나와 이름표를 먼저 쓴다. 이름이 없으면 ''
 */
/**
 * 같은 코드는 한 번만 계산해 둔다 — 통화 고르기 시트가 글자를 칠 때마다 통화 160여 개의 이름을 다시 찾고,
 * 계산기는 키를 누를 때마다 기호·자릿수를 Intl로 새로 만들었다
 */
const memo = <T,>(fn: (code: string) => T) => {
  const cache = new Map<string, T>();
  return (code: string): T => {
    if (!cache.has(code)) cache.set(code, fn(code));
    return cache.get(code)!;
  };
};
let currencyNames: Intl.DisplayNames | null | undefined;
const currencyName = memo((code: string): string => {
  const key = `currencyName.${code}` as TKey;
  const named = t(key);
  if (named !== key) return named;
  try {
    currencyNames ??= new Intl.DisplayNames(['ko'], { type: 'currency' });
    const intl = currencyNames.of(code);
    return intl && intl !== code ? intl : '';
  } catch {
    return '';
  }
});
/** "대만 달러 TWD" — 이름이 없으면 약어 한 번만 */
const currencyLabel = (code: string) => {
  const name = currencyName(code);
  return name ? `${name} ${code}` : code;
};
/**
 * 네이버 환율 검색어: 네이버 환율 계산기가 있는 통화는 "TWD 환율"처럼 약어로 (2026-10-28 47개 통화 확인 —
 * 칠레 페소만 약어로는 안 떠 이름으로). 계산기에 없는 통화는 이름으로 검색
 */
const NAVER_FX = new Set(
  'AED AUD BDT BHD BND BRL CAD CHF CNY CZK DKK EGP EUR GBP HKD HUF IDR ILS INR JOD JPY KWD KZT MNT MOP MXN MYR NOK NPR NZD OMR PHP PKR PLN QAR RUB SAR SEK SGD THB TRY TWD USD VND ZAR'.split(
    ' ',
  ),
);
const naverQuery = (code: string) =>
  `${NAVER_FX.has(code) ? code : currencyName(code) || code} 환율`;
/** 이보다 오래된 환율이면 그 통화를 고를 때 바로 새로 받는다 (주말 고시 공백은 넘김) */
const OLD_MS = 3 * 24 * 3600 * 1000;
const symbol = memo(
  (code: string) =>
    new Intl.NumberFormat('ko', {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol',
    })
      .formatToParts(0)
      .find((p) => p.type === 'currency')?.value ?? code,
);
const digits = memo(
  (code: string) =>
    new Intl.NumberFormat('ko', { style: 'currency', currency: code }).resolvedOptions()
      .maximumFractionDigits ?? 2,
);
const numberFormat = memo(
  (max: string) => new Intl.NumberFormat('ko', { maximumFractionDigits: Number(max) }),
);
const fmt = (n: number, max: number) => numberFormat(String(max)).format(n);

/** S-51 환율 계산기 (docs/12 §2.4) — 조회·계산만, 금액은 저장하지 않는다 */
export function FxPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const trip = useTrip(params.get('trip') ?? '');
  const trips = useTrips();
  // 여행 화면에서 열면 그 여행 나라, 아니면 진행 중·다가오는 여행 나라(가까운 순)
  const tripCurrencies = useMemo(
    () =>
      trip
        ? upcomingTripCurrencies([{ ...trip, endDate: '9999-12-31' }], '')
        : upcomingTripCurrencies(
            trips ?? [],
            todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone),
          ),
    [trip, trips],
  );
  // 고른 통화 > 주소의 통화 > 여행 나라 통화 > 엔화
  const [picked, setCurrency] = useState<string | null>(params.get('currency'));
  const currency = picked ?? tripCurrencies[0] ?? 'JPY';
  const [fx, setFx] = useState<FxResult | null>(null);
  /** 처음 받아 오기가 끝났나 (그 전엔 저장해 둔 값이라 오래됐어도 다시 받지 않는다) */
  const [loaded, setLoaded] = useState(false);
  const [input, setInput] = useState('');
  const [krwFirst, setKrwFirst] = useState(false);
  const [pickerOpen, setPickerOpen] = useRouteSheet('currency');
  // 수수료 설정만 본다 (다른 설정이 바뀌어도 계산기를 다시 그리지 않게)
  const fee = useSettings((s) => (s.fxFeeEnabled ? s.fxFeePercent : 0));

  useEffect(() => {
    void cachedFx().then((c) => c && setFx((cur) => cur ?? { ...c, stale: true }));
    void getFx().then((r) => {
      setFx(r);
      setLoaded(true);
    });
  }, []);

  // 고른 통화 환율이 오래됐으면(예: 국제 시세가 며칠 전 값) 그 자리에서 한 번 새로 받는다 (사용자 요청 2026-10-28)
  const refreshed = useRef(new Set<string>());
  useEffect(() => {
    if (!loaded || !fx || refreshed.current.has(currency)) return;
    const date =
      fx.source === 'koreaexim' && fx.fallback?.codes.includes(currency)
        ? fx.fallback.date
        : fx.date;
    if (!fx.stale && Date.now() - Date.parse(date) < OLD_MS) return;
    refreshed.current.add(currency);
    void getFx({ force: true }).then((r) => r && setFx(r));
  }, [currency, fx, loaded]);

  const rate = fx?.rates[currency];
  // 실험실 "나눠 내기" (2026-11-13): 고른 인원으로 1명당 금액 (저장하지 않는 계산만)
  // 나눠 내기: 인원을 적고 [계산]을 누르면 1명당 금액 (2026-12-15 사용자 요청, 칩 대신 입력)
  const [peopleInput, setPeopleInput] = useState('');
  const [people, setPeople] = useState<number | null>(null);
  const typedPeople = Number(peopleInput);
  const peopleOk = Number.isInteger(typedPeople) && typedPeople >= 2 && typedPeople <= 99;
  const amount = Number(input || '0');
  const topCode = krwFirst ? 'KRW' : currency;
  const bottomCode = krwFirst ? currency : 'KRW';
  const result = rate ? (krwFirst ? fromKrw(amount, rate, fee) : toKrw(amount, rate, fee)) : null;
  const unit = HUNDRED_UNIT.has(currency) ? 100 : 1;
  // [+금액]: 누르면 지금 입력에 더한다, 통화 가치에 맞게 4개 (2026-12-14 사용자 요청)
  const quick = quickSteps(krwFirst ? 1 : rate);

  const press = (key: string) => {
    if (key === 'del') return setInput((v) => v.slice(0, -1));
    if (key === '.' && (input.includes('.') || digits(topCode) === 0)) return;
    setInput((v) => (v + key).replace(/^0+(?=\d)/, '').slice(0, 12));
  };
  const keys = [
    '1',
    '2',
    '3',
    '4',
    '5',
    '6',
    '7',
    '8',
    '9',
    digits(topCode) > 0 ? '.' : '00',
    '0',
    'del',
  ];

  // 네이버 환율 링크 — 시세 설명 묶음 안
  const naverLink = (
    <a
      href={`https://search.naver.com/search.naver?query=${encodeURIComponent(naverQuery(currency))}`}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-1 inline-flex items-center gap-1 self-start font-semibold whitespace-nowrap text-primary"
    >
      {t('fx.naver')}
      <ExternalLink aria-hidden="true" className="size-3.5" />
    </a>
  );
  return (
    // 화면 높이에 맞춘다 (2026-12-15 사용자 요청 "작은 폰에서 한 화면에"): 숫자 버튼이 남는 높이만큼만 커지고
    // 모자라면 작아진다 (한 칸 32~64px). 그래도 넘치면 아래 묶음만 스크롤.
    // 여행 모드는 아래 탭 높이(--tp-panel-bottom)만큼 뺀다 (2026-12-15 사용자 요청 "아랫부분이 잘림")
    <div className="mx-auto flex h-[calc(100dvh-var(--tp-panel-bottom,0px))] max-w-[560px] flex-col">
      {/* 목표 환율 알림은 제목 줄 오른쪽 종 버튼 → 팝업 (2026-12-15 사용자 요청) */}
      <TopBar
        title={t('fx.title')}
        backTo="/"
        actions={<FxTargetButton currency={currency} rate={rate} />}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-5 pt-1 pb-3 short:gap-1.5 short:pb-1.5">
        {tripCurrencies.length > 1 && (
          <div className="flex gap-2">
            {tripCurrencies.map((c) => (
              <Chip key={c} selected={c === currency} onClick={() => setCurrency(c)}>
                {c}
              </Chip>
            ))}
          </div>
        )}
        {/* 설명은 왼쪽, 금액 칸은 오른쪽 절반 (2026-11-13 사용자 요청).
            360px 이하·큰 글자는 설명을 위 한 묶음으로 올리고 금액 칸은 전체 폭 (docs/31 N3) */}
        <div className="flex items-start gap-3 tight:flex-col tight:items-stretch max-[360px]:flex-col max-[360px]:items-stretch">
          <div
            aria-live="polite"
            className="flex min-w-0 flex-1 flex-col gap-0.5 self-center text-caption break-keep text-fg-sub tight:self-stretch max-[360px]:self-stretch"
          >
            {rate ? (
              <span className="tabular text-body-2 font-semibold text-fg">
                {symbol(currency)}
                {unit} = {fmt(toKrw(unit, rate, fee), 2)}
                {t('fx.won')}
              </span>
            ) : (
              <span>{fx ? t('fx.noRate', { code: currency }) : t('fx.loading')}</span>
            )}
            {fx && (
              // 한 줄 "국제 시세 (26.12.15)" (2026-12-15 사용자 요청)
              <span className={cn(fx.stale && 'text-fg-muted')}>
                {fx.source === 'koreaexim' && fx.fallback?.codes.includes(currency)
                  ? t('fx.sourceDated', {
                      source: t('fx.sourceFallback'),
                      date: shortDate(fx.fallback.date),
                    })
                  : t('fx.sourceDated', {
                      source: t(fx.source === 'koreaexim' ? 'fx.sourceExim' : 'fx.sourceFallback'),
                      date: shortDate(fx.date),
                    })}
                {fx.stale && ` · ${t('fx.stale')}`}
              </span>
            )}
            {fee > 0 && <span>{t('fx.feeApplied', { fee })}</span>}
            <span className="text-fg-muted">{t('fx.notRealtime')}</span>
            {naverLink}
            {/* [+금액] 2×2 — 네이버 환율 아래 (2026-12-14 사용자 요청) */}
            <div className="mt-2 grid grid-cols-2 gap-2 short:mt-1 short:gap-1.5">
              {quick.map((q) => (
                <button
                  key={q}
                  type="button"
                  aria-label={t('fx.addAmount', { amount: `${symbol(topCode)}${fmt(q, 0)}` })}
                  onClick={() => setInput((v) => addAmount(v, q, digits(topCode)))}
                  className="tabular h-10 rounded-full border border-line bg-surface px-2 text-body-2 text-fg-sub whitespace-nowrap active:bg-bg-subtle max-[400px]:px-1 max-[400px]:text-caption short:h-8"
                >
                  +{fmt(q, 0)}
                </button>
              ))}
            </div>
          </div>
          <div className="flex w-1/2 shrink-0 flex-col gap-1 tight:w-full max-[360px]:w-full">
            <AmountRow
              label={topCode === 'KRW' ? t('fx.krw') : currencyLabel(currency)}
              value={`${symbol(topCode)} ${input ? fmt(Number(input), digits(topCode)) : '0'}`}
              active
              onPick={topCode === 'KRW' ? undefined : () => setPickerOpen(true)}
            />
            <button
              type="button"
              aria-label={t('fx.swap')}
              onClick={() => {
                setKrwFirst((v) => !v);
                setInput(result ? String(Math.round(result * 100) / 100) : '');
              }}
              className="mx-auto grid size-10 place-items-center rounded-full bg-bg-subtle text-primary short:size-8"
            >
              <ArrowUpDown aria-hidden="true" className="size-5" />
            </button>
            <AmountRow
              label={bottomCode === 'KRW' ? t('fx.krw') : currencyLabel(currency)}
              value={
                result === null ? '—' : `${symbol(bottomCode)} ${fmt(result, digits(bottomCode))}`
              }
              onCopy={
                result === null
                  ? undefined
                  : () => void copyText(fmt(result, digits(bottomCode)), t('fx.copied'))
              }
              onPick={bottomCode === 'KRW' ? undefined : () => setPickerOpen(true)}
            />
          </div>
        </div>

        {result !== null && amount > 0 && (
          <section
            aria-label={t('tool.splitLabel')}
            className="flex flex-col gap-2 rounded-card border border-line px-3 py-2"
          >
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (peopleOk) setPeople(typedPeople);
              }}
            >
              <label htmlFor="fx-split" className="text-caption font-medium text-fg-sub">
                {t('tool.splitLabel')}
              </label>
              <input
                id="fx-split"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={2}
                placeholder="2"
                aria-label={t('tool.splitPeopleInput')}
                value={peopleInput}
                onChange={(e) => setPeopleInput(e.target.value.replace(/\D/g, ''))}
                className="tabular h-9 w-12 rounded-btn bg-bg-subtle px-2 text-center text-body-1 outline-none"
              />
              <span className="text-body-2 text-fg-sub">{t('tool.splitPeopleUnit')}</span>
              <button
                type="submit"
                disabled={!peopleOk}
                className="h-9 rounded-btn bg-bg-subtle px-3 text-body-2 font-medium text-primary disabled:text-fg-muted"
              >
                {t('tool.splitCalc')}
              </button>
            </form>
            {people !== null && (
              <p aria-live="polite" className="tabular text-body-1 font-semibold">
                {t('tool.splitEach', {
                  foreign: `${symbol(currency)}${fmt(
                    splitShare(krwFirst ? result : amount, people, digits(currency)),
                    digits(currency),
                  )}`,
                  krw: fmt(splitShare(krwFirst ? amount : result, people, 0), 0),
                })}
              </p>
            )}
          </section>
        )}
        <Keypad keys={keys} onKey={press} onClear={() => setInput('')} />
        {/* 실험실 "환율 2주 흐름" (2026-12-14) */}
        <FxTrend currency={currency} />
        {/* 실험실 "1년 중 지금 환율" (2026-12-15) */}
        <FxYearRangeLine currency={currency} />
      </div>

      <CurrencyPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        rates={fx?.rates ?? {}}
        first={tripCurrencies}
        onPick={(c) => {
          setCurrency(c);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}

/** "2026-12-15" → "26.12.15" */
const shortDate = (d: string) => d.slice(2).replaceAll('-', '.');

function AmountRow(props: {
  label: string;
  value: string;
  active?: boolean;
  onPick?: (() => void) | undefined;
  onCopy?: (() => void) | undefined;
}) {
  return (
    <div className="flex flex-col gap-1">
      {props.onPick ? (
        <button
          type="button"
          onClick={props.onPick}
          className="flex items-center gap-1 self-start text-left text-caption font-medium text-fg-sub"
        >
          {props.label}
          <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
        </button>
      ) : (
        <span className="text-caption font-medium text-fg-sub">{props.label}</span>
      )}
      <button
        type="button"
        onClick={props.onCopy}
        disabled={!props.onCopy && !props.active}
        aria-live={props.active ? undefined : 'polite'}
        className={cn(
          'tabular flex h-14 items-center justify-end rounded-card border px-3 text-title-2 short:h-11',
          props.active ? 'border-primary' : 'border-line bg-bg-subtle',
        )}
      >
        <span className="truncate">{props.value}</span>
      </button>
    </div>
  );
}

function Keypad({
  keys,
  onKey,
  onClear,
}: {
  keys: string[];
  onKey: (k: string) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const hold = useRef<number | undefined>(undefined);
  // ⌫를 누른 채 화면을 떠나면 남은 길게 누르기 타이머를 지운다
  useEffect(() => () => window.clearTimeout(hold.current), []);
  return (
    <div className="mt-auto grid max-h-[280px] min-h-[146px] flex-1 grid-cols-3 grid-rows-4 gap-2 short:max-h-[240px] short:gap-1.5">
      {keys.map((k) => (
        <button
          key={k}
          type="button"
          aria-label={k === 'del' ? t('fx.delete') : k}
          onClick={() => onKey(k)}
          // ⌫ 길게 누르면 전부 지우기
          onPointerDown={() => {
            if (k === 'del') hold.current = window.setTimeout(onClear, 600);
          }}
          onPointerUp={() => window.clearTimeout(hold.current)}
          onPointerLeave={() => window.clearTimeout(hold.current)}
          className="tabular grid h-full min-h-8 place-items-center rounded-card bg-bg-subtle text-title-2 active:bg-line"
        >
          {k === 'del' ? <Delete aria-hidden="true" className="size-6" /> : k}
        </button>
      ))}
    </div>
  );
}

function CurrencyPicker(props: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  rates: Record<string, number>;
  first: string[];
  onPick: (code: string) => void;
}) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const all = Object.keys(props.rates).filter((c) => c !== 'KRW');
  // 이름 없는 코드(가상화폐 등)는 빼고
  const ordered = [...new Set([...props.first, ...POPULAR_CURRENCIES, ...all.sort()])].filter(
    (c) => c in props.rates && !!currencyName(c),
  );
  const list = ordered.filter(
    (c) => !q || c.toLowerCase().includes(q.toLowerCase()) || currencyName(c).includes(q),
  );
  return (
    <BottomSheet open={props.open} onOpenChange={props.onOpenChange} title={t('fx.pick')}>
      <input
        type="search"
        aria-label={t('fx.search')}
        placeholder={t('fx.search')}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="mb-2 h-11 w-full rounded-btn bg-bg-subtle px-3 text-body-1 outline-none"
      />
      <ul className="flex flex-col divide-y divide-line">
        {list.slice(0, 60).map((c) => (
          <li key={c}>
            <button
              type="button"
              onClick={() => props.onPick(c)}
              className="flex min-h-12 w-full items-center gap-3 text-left"
            >
              <span className="tabular w-12 font-semibold">{c}</span>
              <span className="flex-1 text-body-2">{currencyName(c)}</span>
            </button>
          </li>
        ))}
      </ul>
    </BottomSheet>
  );
}
