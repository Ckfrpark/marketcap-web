'use client';

import React, { useEffect, useMemo, useState } from 'react';
import HistoryChart2000 from '@/components/HistoryChart2000';

type AssetType = 'STOCK' | 'ETF' | 'CRYPTO';
type CurrencyCode = 'USD' | 'KRW' | 'EUR' | 'JPY' | 'CNY';

type RankMetricKey =
  | 'market_cap_usd'
  | 'earnings_usd'
  | 'revenue_usd'
  | 'employees'
  | 'pe_ratio'
  | 'dividend_yield'
  | 'operating_margin'
  | 'total_assets_usd'
  | 'net_assets_usd'
  | 'total_liabilities_usd'
  | 'total_debt_usd'
  | 'total_cash_usd'
  | 'pb_ratio';

interface MetricOption {
  key: RankMetricKey;
  label: string;
  columnTitle: string;
  kind: 'money' | 'integer' | 'ratio' | 'percent';
}

interface RankingItem {
  rank: number;
  ticker: string;
  name: string;
  asset_type: AssetType;
  country_code: string;
  logo_path: string | null;
  market_cap_usd: number;
  price_usd: number;
  change_pct: number;
  sparkline_30d: number[];
  sector?: string;
  industry?: string;
  revenue_usd?: number | null;
  earnings_usd?: number | null;
  employees?: number | null;
  pe_ratio?: number | null;
  dividend_yield?: number | null;
  operating_margin?: number | null;
  total_assets_usd?: number | null;
  total_liabilities_usd?: number | null;
  net_assets_usd?: number | null;
  total_debt_usd?: number | null;
  total_cash_usd?: number | null;
  pb_ratio?: number | null;
}

interface DailySnapshot {
  date: string;
  total_assets: number;
  total_market_cap_usd: number;
  fx_rates: Record<string, number>;
  rankings: RankingItem[];
}

const PAGE_SIZE = 200;

const DEFAULT_R2_BASE_URL =
  'https://pub-abab619513474306a997568b43202499.r2.dev';

const R2_BASE_URL = (
  process.env.NEXT_PUBLIC_R2_BASE_URL || DEFAULT_R2_BASE_URL
).replace(/\/+$/, '');

const CURRENCY_BUTTONS: CurrencyCode[] = ['USD', 'KRW', 'EUR', 'JPY', 'CNY'];

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  KRW: '₩',
  EUR: '€',
  JPY: '¥',
  CNY: 'CN¥',
};

const DEFAULT_FX_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  KRW: 1350,
  EUR: 0.92,
  JPY: 150,
  CNY: 7.2,
};

const COUNTRY_NAMES: Record<string, string> = {
  US: 'United States',
  KR: 'South Korea',
  JP: 'Japan',
  CN: 'China',
  TW: 'Taiwan',
  GB: 'United Kingdom',
  UK: 'United Kingdom',
  DE: 'Germany',
  FR: 'France',
  CH: 'Switzerland',
  CA: 'Canada',
  AU: 'Australia',
  IN: 'India',
  SA: 'Saudi Arabia',
  HK: 'Hong Kong',
  NL: 'Netherlands',
  DK: 'Denmark',
  SE: 'Sweden',
  ES: 'Spain',
  IT: 'Italy',
  BR: 'Brazil',
  IE: 'Ireland',
  MY: 'Malaysia',
  BM: 'Bermuda',
  SG: 'Singapore',
  IL: 'Israel',
  NO: 'Norway',
  ZA: 'South Africa',
  CL: 'Chile',
  TR: 'Turkey',
  MX: 'Mexico',
  AE: 'United Arab Emirates',
  BE: 'Belgium',
  FI: 'Finland',
  PL: 'Poland',
  TH: 'Thailand',
  ID: 'Indonesia',
};

const RANK_METRICS: MetricOption[] = [
  { key: 'market_cap_usd', label: 'Market Cap', columnTitle: 'Market Cap', kind: 'money' },
  { key: 'earnings_usd', label: 'Earnings', columnTitle: 'Earnings (TTM)', kind: 'money' },
  { key: 'revenue_usd', label: 'Revenue', columnTitle: 'Revenue (TTM)', kind: 'money' },
  { key: 'employees', label: 'Employees', columnTitle: 'Employees', kind: 'integer' },
  { key: 'pe_ratio', label: 'P/E ratio', columnTitle: 'P/E ratio', kind: 'ratio' },
  { key: 'dividend_yield', label: 'Dividend %', columnTitle: 'Dividend %', kind: 'percent' },
  { key: 'operating_margin', label: 'Operating Margin', columnTitle: 'Operating Margin', kind: 'percent' },
  { key: 'total_assets_usd', label: 'Total assets', columnTitle: 'Total assets', kind: 'money' },
  { key: 'net_assets_usd', label: 'Net assets', columnTitle: 'Net assets', kind: 'money' },
  { key: 'total_liabilities_usd', label: 'Total liabilities', columnTitle: 'Total liabilities', kind: 'money' },
  { key: 'total_debt_usd', label: 'Total debt', columnTitle: 'Total debt', kind: 'money' },
  { key: 'total_cash_usd', label: 'Cash on hand', columnTitle: 'Cash on hand', kind: 'money' },
  { key: 'pb_ratio', label: 'Price to Book', columnTitle: 'Price to Book', kind: 'ratio' },
];

const CATEGORIES = [
  'All Categories',
  'Technology',
  'Semiconductors',
  'Financials',
  'Healthcare',
  'Consumer',
  'Energy',
  'Industrials',
  'Exchange Traded Fund',
  'Cryptocurrency',
];

function safeNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim());
  return Number.isFinite(num) ? num : null;
}

function normalizeFxMultiplier(
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): number {
  if (currency === 'USD') return 1;
  const fallback = DEFAULT_FX_RATES[currency];
  const raw = safeNumber(fxRates?.[currency]);
  if (raw === null || raw <= 0) {
    return fallback;
  }

  // 스냅샷의 fx_rates가 "1현지통화 = X USD" (예: KRW ~0.00075, JPY ~0.0067)로 저장된 경우 역산
  if (currency === 'KRW' || currency === 'JPY') {
    if (raw < 0.1) return 1 / raw;
    if (raw > 10) return raw;
    return fallback;
  }

  if (currency === 'EUR') {
    if (raw > 0.3 && raw < 3) return raw;
    if (raw >= 3) return 1 / raw;
    return fallback;
  }

  if (currency === 'CNY') {
    if (raw < 0.5) return 1 / raw;
    if (raw >= 2) return raw;
    return fallback;
  }

  return raw < 1 ? 1 / raw : raw;
}

function convertUsdToCurrency(
  amountUsd: number,
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): number {
  const safeUsd = safeNumber(amountUsd) ?? 0;
  if (safeUsd === 0) return 0;
  if (currency === 'USD') return safeUsd;
  return safeUsd * normalizeFxMultiplier(currency, fxRates);
}

function formatBilValue(amount: number, symbol: string): string {
  const safeAmt = safeNumber(amount) ?? 0;
  const bil = safeAmt / 1e9;
  const sign = bil < 0 ? '-' : '';
  const absBil = Math.abs(bil);

  if (absBil <= 10) {
    return `${sign}${symbol}${absBil.toFixed(1)} bil`;
  }
  return `${sign}${symbol}${Math.round(absBil).toLocaleString('en-US')} bil`;
}

function formatMoneyMetric(
  amountUsd: number | null | undefined,
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): string {
  const numUsd = safeNumber(amountUsd);
  if (numUsd === null) {
    return '-';
  }
  const converted = convertUsdToCurrency(numUsd, currency, fxRates);
  const symbol = CURRENCY_SYMBOLS[currency] || '$';
  return formatBilValue(converted, symbol);
}

function formatPrice(
  priceUsd: number,
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): string {
  const safeUsd = safeNumber(priceUsd);
  if (safeUsd === null) return '-';
  const val = convertUsdToCurrency(safeUsd, currency, fxRates);
  const symbol = CURRENCY_SYMBOLS[currency] || '$';

  if (currency === 'KRW' || currency === 'JPY') {
    return `${symbol}${Math.round(val).toLocaleString('en-US')}`;
  }
  return `${symbol}${val.toLocaleString('en-US', {
    minimumFractionDigits: Math.abs(val) < 1 ? 4 : 2,
    maximumFractionDigits: Math.abs(val) < 1 ? 4 : 2,
  })}`;
}

function formatMetricCell(
  item: RankingItem,
  metric: MetricOption,
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): string {
  const num = safeNumber(item[metric.key]);
  if (num === null) {
    return '-';
  }
  if (metric.kind === 'money') {
    return formatMoneyMetric(num, currency, fxRates);
  }
  if (metric.kind === 'integer') {
    return Math.round(num).toLocaleString('en-US');
  }
  if (metric.kind === 'percent') {
    return `${num.toFixed(2)}%`;
  }
  return num.toFixed(2);
}

function getCountryLabel(countryCode: string | undefined): string {
  const code = String(countryCode || '').trim().toUpperCase();
  if (!code || code === 'GLOBAL') return '-';
  return COUNTRY_NAMES[code] || code;
}

function matchCategory(item: RankingItem, selectedCategory: string): boolean {
  if (!selectedCategory || selectedCategory === 'All Categories') return true;
  const atype = String(item.asset_type || '').toUpperCase();
  if (selectedCategory === 'Exchange Traded Fund') return atype === 'ETF';
  if (selectedCategory === 'Cryptocurrency') return atype === 'CRYPTO';

  const text = `${item.sector || ''} ${item.industry || ''} ${item.name || ''} ${item.ticker || ''}`.toLowerCase();
  const key = selectedCategory.toLowerCase();
  if (key === 'financials') {
    return text.includes('financ') || text.includes('bank') || text.includes('insurance');
  }
  if (key === 'consumer') {
    return (
      text.includes('consumer') ||
      text.includes('retail') ||
      text.includes('auto') ||
      text.includes('beverage') ||
      text.includes('food')
    );
  }
  return text.includes(key);
}

function Sparkline({ data, positive }: { data: number[]; positive: boolean }) {
  const cleanData = (data || [])
    .map((v) => safeNumber(v))
    .filter((v): v is number => v !== null && v > 0);

  if (cleanData.length < 2) {
    return <span className="text-xs text-slate-500">-</span>;
  }
  const width = 104;
  const height = 28;
  const pad = 2;
  const min = Math.min(...cleanData);
  const max = Math.max(...cleanData);
  const range = max - min || 1;
  const pts = cleanData
    .map((v, i) => {
      const x = pad + (i / (cleanData.length - 1)) * (width - pad * 2);
      const y = height - pad - ((v - min) / range) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={width} height={height} className="inline-block overflow-visible">
      <polyline
        fill="none"
        stroke={positive ? '#10b981' : '#f43f5e'}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

export default function HomePage() {
  const [snapshot, setSnapshot] = useState<DailySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [assetFilter, setAssetFilter] = useState<'ALL' | AssetType>('ALL');
  const [rankBy, setRankBy] = useState<RankMetricKey>('market_cap_usd');
  const [category, setCategory] = useState<string>('All Categories');
  const [country, setCountry] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [chartModalTarget, setChartModalTarget] = useState<{
    ticker: string;
    name: string;
    marketCapUsd: number;
  } | null>(null);

  const activeMetric = useMemo(
    () => RANK_METRICS.find((m) => m.key === rankBy) || RANK_METRICS[0],
    [rankBy]
  );

  useEffect(() => {
    setPageIndex(0);
  }, [assetFilter, country, category, search, rankBy]);

  useEffect(() => {
    let active = true;
    async function loadLatest() {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await fetch(
          `${R2_BASE_URL}/snapshots/rankings/latest.json?t=${Date.now()}`,
          { cache: 'no-store' }
        );
        if (!res.ok) {
          throw new Error(`스냅샷을 불러오지 못했습니다 (HTTP ${res.status})`);
        }
        const data: DailySnapshot = await res.json();
        if (active) {
          setSnapshot(data);
        }
      } catch (err: unknown) {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : '데이터 로딩 중 오류가 발생했습니다.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadLatest();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!chartModalTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChartModalTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chartModalTarget]);

  const countryOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of snapshot?.rankings || []) {
      const code = String(item.country_code || '').trim().toUpperCase();
      if (code && code !== 'GLOBAL') {
        counts[code] = (counts[code] || 0) + 1;
      }
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([code, count]) => ({
        code,
        count,
        label: COUNTRY_NAMES[code] || code,
      }));
  }, [snapshot]);

  const filteredAndSortedItems = useMemo(() => {
    const list = snapshot?.rankings || [];
    const q = search.trim().toLowerCase();

    const filtered = list.filter((item) => {
      if (assetFilter !== 'ALL' && item.asset_type !== assetFilter) {
        return false;
      }
      if (country !== 'ALL') {
        const itemCountry = String(item.country_code || '').trim().toUpperCase();
        if (itemCountry !== country) return false;
      }
      if (!matchCategory(item, category)) {
        return false;
      }
      if (q) {
        const nameMatch = String(item.name || '').toLowerCase().includes(q);
        const tickerMatch = String(item.ticker || '').toLowerCase().includes(q);
        if (!nameMatch && !tickerMatch) return false;
      }
      return true;
    });

    if (rankBy === 'market_cap_usd') {
      return [...filtered].sort(
        (a, b) => (safeNumber(b.market_cap_usd) ?? 0) - (safeNumber(a.market_cap_usd) ?? 0)
      );
    }

    return [...filtered].sort((a, b) => {
      const av = safeNumber(a[rankBy]);
      const bv = safeNumber(b[rankBy]);
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      return bv - av;
    });
  }, [snapshot, assetFilter, country, category, search, rankBy]);

  const totalCount = filteredAndSortedItems.length;
  const startOffset = pageIndex * PAGE_SIZE;
  const pagedItems = useMemo(
    () => filteredAndSortedItems.slice(startOffset, startOffset + PAGE_SIZE),
    [filteredAndSortedItems, startOffset]
  );
  const hasPrev = pageIndex > 0;
  const hasNext = startOffset + PAGE_SIZE < totalCount;

  const totalMarketCapDisplay = useMemo(() => {
    const sumUsd = filteredAndSortedItems.reduce(
      (acc, cur) => acc + (safeNumber(cur.market_cap_usd) ?? 0),
      0
    );
    return formatMoneyMetric(sumUsd, currency, snapshot?.fx_rates);
  }, [filteredAndSortedItems, currency, snapshot?.fx_rates]);

  const colSpanCount = activeMetric.key !== 'market_cap_usd' ? 8 : 7;

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 px-4 py-6 md:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white">
                Global Market Cap Rankings
              </h1>
            </div>
            <p className="text-xs text-slate-400">
              기준일: {snapshot?.date || '-'} · 총 자산:{' '}
              {(snapshot?.total_assets ?? totalCount).toLocaleString('en-US')}개
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-slate-800 bg-slate-900 p-1">
              {CURRENCY_BUTTONS.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    currency === code
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <a
              href="/fx"
              className="rounded-lg border border-indigo-500/40 bg-indigo-950/50 px-3 py-1.5 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-900/60 hover:text-white"
            >
              환율차트
            </a>
          </div>
        </header>

        <div className="flex justify-end text-sm font-semibold text-white">
          자산총액 합계: {totalMarketCapDisplay}
        </div>

        <section className="rounded-2xl border border-slate-800/90 bg-slate-900/50 p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['ALL', '전체 자산'],
                ['STOCK', '주식 (Stocks)'],
                ['ETF', 'ETF'],
                ['CRYPTO', '암호화폐 (Crypto)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setAssetFilter(key)}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                  assetFilter === key
                    ? 'bg-white text-slate-950 font-semibold'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select
              aria-label="By country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">By country</option>
              {countryOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label} ({c.count})
                </option>
              ))}
            </select>

            <select
              aria-label="All Categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Rank by"
              value={rankBy}
              onChange={(e) => setRankBy(e.target.value as RankMetricKey)}
              className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {RANK_METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="종목명 또는 티커 검색..."
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </section>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-300">
            {errorMsg}
          </div>
        )}

        <section className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/50">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-3.5 px-4 w-14">#</th>
                <th className="py-3.5 px-4">자산명</th>
                <th className="py-3.5 px-4">국가</th>
                <th className="py-3.5 px-4 text-right">주가</th>
                <th className="py-3.5 px-4 text-right">
                  {activeMetric.columnTitle}
                  {activeMetric.kind === 'money' ? ` (${currency})` : ''}
                </th>
                {activeMetric.key !== 'market_cap_usd' && (
                  <th className="py-3.5 px-4 text-right">Market Cap ({currency})</th>
                )}
                <th className="py-3.5 px-4 text-right">24H</th>
                <th className="py-3.5 px-4 text-right">30D</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={colSpanCount} className="py-10 text-center text-slate-400">
                    데이터를 불러오는 중입니다...
                  </td>
                </tr>
              ) : pagedItems.length === 0 ? (
                <tr>
                  <td colSpan={colSpanCount} className="py-10 text-center text-slate-400">
                    조건에 맞는 자산이 없습니다.
                  </td>
                </tr>
              ) : (
                pagedItems.map((item, idx) => {
                  const absoluteRank = startOffset + idx + 1;
                  const pos = (safeNumber(item.change_pct) ?? 0) >= 0;
                  return (
                    <tr
                      key={`${item.asset_type}-${item.ticker}-${absoluteRank}`}
                      className="hover:bg-slate-800/40 transition"
                    >
                      <td className="py-3.5 px-4 text-slate-400">{absoluteRank}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-white">{item.name}</div>
                        <div className="text-xs text-slate-400">{item.ticker}</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300">
                        {getCountryLabel(item.country_code)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-slate-200 tabular-nums">
                        {formatPrice(item.price_usd, currency, snapshot?.fx_rates)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-white tabular-nums">
                        {formatMetricCell(item, activeMetric, currency, snapshot?.fx_rates)}
                      </td>
                      {activeMetric.key !== 'market_cap_usd' && (
                        <td className="py-3.5 px-4 text-right text-slate-300 tabular-nums">
                          {formatMoneyMetric(
                            item.market_cap_usd,
                            currency,
                            snapshot?.fx_rates
                          )}
                        </td>
                      )}
                      <td
                        className={`py-3.5 px-4 text-right font-medium tabular-nums ${
                          pos ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {pos ? '+' : ''}
                        {(safeNumber(item.change_pct) ?? 0).toFixed(2)}%
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          title={`${item.name} (${item.ticker}) 전체 그래프 보기`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setChartModalTarget({
                              ticker: item.ticker,
                              name: item.name,
                              marketCapUsd: safeNumber(item.market_cap_usd) ?? 0,
                            });
                          }}
                          className="inline-flex items-center rounded-md px-1.5 py-1 transition hover:bg-slate-800 hover:ring-1 hover:ring-indigo-500/50 cursor-pointer"
                        >
                          <Sparkline data={item.sparkline_30d || []} positive={pos} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>

        {!loading && totalCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-400">
              {(startOffset + 1).toLocaleString('en-US')} –{' '}
              {Math.min(startOffset + PAGE_SIZE, totalCount).toLocaleString('en-US')} /{' '}
              {totalCount.toLocaleString('en-US')}개
            </span>

            <div className="flex items-center gap-2">
              {hasPrev && (
                <button
                  type="button"
                  onClick={() => {
                    setPageIndex((p) => Math.max(0, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 cursor-pointer"
                >
                  Prev 200
                </button>
              )}

              {hasNext && (
                <button
                  type="button"
                  onClick={() => {
                    setPageIndex((p) => p + 1);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 cursor-pointer"
                >
                  Next 200
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {chartModalTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setChartModalTarget(null)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-lg font-bold text-white">
                  {chartModalTarget.name}
                </span>
                <span className="ml-2 text-xs font-semibold text-indigo-400">
                  {chartModalTarget.ticker}
                </span>
                <span className="ml-2 text-xs text-slate-400">
                  · 전체 추이 그래프
                </span>
                {chartModalTarget.marketCapUsd > 0 && (
                  <span className="ml-3 text-xs font-semibold text-emerald-400 tabular-nums">
                    현재 시총 ({currency}):{' '}
                    {formatMoneyMetric(
                      chartModalTarget.marketCapUsd,
                      currency,
                      snapshot?.fx_rates
                    )}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setChartModalTarget(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 hover:text-white"
              >
                닫기 ✕
              </button>
            </div>

            <HistoryChart2000 ticker={chartModalTarget.ticker} />
          </div>
        </div>
      )}
    </main>
  );
}
