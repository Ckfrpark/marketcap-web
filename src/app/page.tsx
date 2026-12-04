'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import HistoryChart2000 from '@/components/HistoryChart2000';

type AssetType = 'STOCK' | 'ETF' | 'CRYPTO';
type CurrencyCode = 'USD' | 'KRW';

type RankMetricKey =
  | 'market_cap_usd'
  | 'earnings_usd'
  | 'revenue_usd'
  | 'pe_ratio'
  | 'pb_ratio'
  | 'dividend_yield'
  | 'operating_margin'
  | 'total_assets_usd'
  | 'net_assets_usd'
  | 'total_liabilities_usd'
  | 'total_debt_usd'
  | 'total_cash_usd'
  | 'employees';

interface RankingItem {
  rank: number;
  ticker: string;
  name: string;
  asset_type: AssetType;
  country_code: string;
  logo_path?: string | null;
  market_cap_usd: number;
  price_usd: number;
  change_pct: number;
  sparkline_30d?: number[];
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
  fx_rates?: Record<string, number>;
  rankings: RankingItem[];
}

interface RankMetricConfig {
  key: RankMetricKey;
  label: string;
  shortLabel: string;
  kind: 'money' | 'ratio' | 'percent' | 'count';
}

const RANK_METRICS: RankMetricConfig[] = [
  { key: 'market_cap_usd', label: 'Rank by: Market Cap', shortLabel: 'Market Cap', kind: 'money' },
  { key: 'earnings_usd', label: 'Rank by: Earnings (TTM)', shortLabel: 'Earnings', kind: 'money' },
  { key: 'revenue_usd', label: 'Rank by: Revenue (TTM)', shortLabel: 'Revenue', kind: 'money' },
  { key: 'pe_ratio', label: 'Rank by: P/E Ratio', shortLabel: 'P/E', kind: 'ratio' },
  { key: 'pb_ratio', label: 'Rank by: P/B Ratio', shortLabel: 'P/B', kind: 'ratio' },
  { key: 'dividend_yield', label: 'Rank by: Dividend Yield (%)', shortLabel: 'Dividend %', kind: 'percent' },
  { key: 'operating_margin', label: 'Rank by: Operating Margin (%)', shortLabel: 'Op. Margin', kind: 'percent' },
  { key: 'total_assets_usd', label: 'Rank by: Total Assets', shortLabel: 'Total Assets', kind: 'money' },
  { key: 'net_assets_usd', label: 'Rank by: Net Assets', shortLabel: 'Net Assets', kind: 'money' },
  { key: 'total_liabilities_usd', label: 'Rank by: Total Liabilities', shortLabel: 'Liabilities', kind: 'money' },
  { key: 'total_debt_usd', label: 'Rank by: Total Debt', shortLabel: 'Total Debt', kind: 'money' },
  { key: 'total_cash_usd', label: 'Rank by: Cash on Hand', shortLabel: 'Cash', kind: 'money' },
  { key: 'employees', label: 'Rank by: Employees', shortLabel: 'Employees', kind: 'count' },
];

const DEFAULT_R2_BASE_URL =
  'https://pub-abab619513474306a997568b43202499.r2.dev';

const R2_BASE_URL = (
  process.env.NEXT_PUBLIC_R2_BASE_URL ||
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
  DEFAULT_R2_BASE_URL
).replace(/\/+$/, '');

const CURRENCY_BUTTONS: CurrencyCode[] = ['USD', 'KRW'];
const DEFAULT_KRW_PER_USD = 1400;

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
  NO: 'Norway',
  ES: 'Spain',
  IT: 'Italy',
  BR: 'Brazil',
  TH: 'Thailand',
  MY: 'Malaysia',
  SG: 'Singapore',
  IE: 'Ireland',
  IL: 'Israel',
  BM: 'Bermuda',
  ZA: 'South Africa',
  CL: 'Chile',
  TR: 'Turkey',
  AR: 'Argentina',
  GR: 'Greece',
  AT: 'Austria',
  PL: 'Poland',
  ID: 'Indonesia',
  MX: 'Mexico',
  AE: 'United Arab Emirates',
  BE: 'Belgium',
  FI: 'Finland',
  VN: 'Vietnam',
  NZ: 'New Zealand',
  KY: 'Cayman Islands',
};

const CATEGORY_RULES: { label: string; keywords: string[]; assetTypes?: string[] }[] = [
  { label: 'ETF', keywords: ['etf', 'ishares', 'vanguard', 'spdr', 'invesco', 'qqq', 'spy'], assetTypes: ['ETF'] },
  { label: 'Crypto', keywords: ['bitcoin', 'ethereum', 'crypto', 'coin', 'solana', 'ripple'], assetTypes: ['CRYPTO'] },
  {
    label: 'Semiconductors',
    keywords: ['semiconductor', 'chip', 'nvidia', 'nvda', 'tsmc', 'tsm', 'broadcom', 'asml', 'amd', 'intel', 'micron', 'qualcomm', 'applied materials', 'lam research', 'arm'],
  },
  {
    label: 'AI & Cloud',
    keywords: ['ai', 'artificial intelligence', 'cloud', 'microsoft', 'msft', 'alphabet', 'googl', 'amazon', 'amzn', 'oracle', 'palantir', 'salesforce', 'servicenow', 'snowflake'],
  },
  {
    label: 'Software',
    keywords: ['software', 'saas', 'adobe', 'sap', 'intuit', 'servicenow', 'crowdstrike', 'datadog', 'atlassian', 'shopify', 'uber'],
  },
  {
    label: 'Automakers',
    keywords: ['auto', 'motor', 'motors', 'tesla', 'tsla', 'toyota', 'tm', 'byd', 'ferrari', 'porsche', 'volkswagen', 'bmw', 'mercedes', 'hyundai', 'general motors', 'ford', 'rivian'],
  },
  {
    label: 'Banks',
    keywords: ['bank', 'bancorp', 'jpmorgan', 'bank of america', 'wells fargo', 'citigroup', 'hsbc', 'icbc', 'mitsubishi ufj', 'sumitomo mitsui', 'ubs', 'barclays', 'bnp paribas'],
  },
  {
    label: 'Pharmaceuticals',
    keywords: ['pharma', 'pharmaceutical', 'biotech', 'lilly', 'novo nordisk', 'johnson & johnson', 'abbvie', 'merck', 'astrazeneca', 'novartis', 'roche', 'pfizer', 'sanofi'],
  },
  {
    label: 'E-Commerce & Retail',
    keywords: ['retail', 'store', 'walmart', 'costco', 'home depot', 'amazon', 'alibaba', 'pdd', 'jd.com', 'mercado libre', 'fast retailing', 'inditex'],
  },
  {
    label: 'Oil & Gas',
    keywords: ['oil', 'gas', 'energy', 'petroleum', 'exxon', 'chevron', 'shell', 'totalenergies', 'conocophillips', 'petrochina', 'sinopec', 'aramco', 'equinor'],
  },
];

const CATEGORIES = ['All Categories', ...CATEGORY_RULES.map((r) => r.label)];

function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getKrwMultiplier(fxRates: Record<string, number> | undefined): number {
  const raw = Number(fxRates?.KRW);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_KRW_PER_USD;
  return raw < 1 ? 1 / raw : raw;
}

function convertUsdToCurrency(
  amountUsd: number,
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): number {
  const safeUsd = Number(amountUsd || 0);
  if (!Number.isFinite(safeUsd) || safeUsd === 0) return 0;
  if (currency === 'USD') return safeUsd;
  return safeUsd * getKrwMultiplier(fxRates);
}

function formatMoneyMetric(
  amountUsd: number | null | undefined,
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): string {
  if (amountUsd === null || amountUsd === undefined) return '-';
  const num = Number(amountUsd);
  if (!Number.isFinite(num)) return '-';

  const converted = convertUsdToCurrency(num, currency, fxRates);
  const sign = converted < 0 ? '-' : '';
  const absVal = Math.abs(converted);

  if (currency === 'KRW') {
    const jo = absVal / 1_000_000_000_000;
    if (jo >= 1) {
      return `${sign}₩${jo.toLocaleString('ko-KR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })}조`;
    }
    const eok = absVal / 100_000_000;
    return `${sign}₩${Math.round(eok).toLocaleString('ko-KR')}억`;
  }

  const bil = absVal / 1e9;
  if (bil >= 1000) {
    return `${sign}$${(bil / 1000).toFixed(2)} tril`;
  }
  if (bil >= 10) {
    return `${sign}$${Math.round(bil).toLocaleString('en-US')} bil`;
  }
  if (bil >= 0.1) {
    return `${sign}$${bil.toLocaleString('en-US', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })} bil`;
  }
  const mil = absVal / 1e6;
  return `${sign}$${mil.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} mil`;
}

function formatPrice(
  priceUsd: number,
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): string {
  const val = convertUsdToCurrency(priceUsd, currency, fxRates);
  if (currency === 'KRW') {
    return `₩${Math.round(val).toLocaleString('ko-KR')}`;
  }
  return `$${val.toLocaleString('en-US', {
    minimumFractionDigits: val < 1 ? 4 : 2,
    maximumFractionDigits: val < 1 ? 4 : 2,
  })}`;
}

function formatMetricCell(
  item: RankingItem,
  metric: RankMetricConfig,
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): string {
  const raw = item[metric.key];
  if (raw === null || raw === undefined) return '-';
  const val = Number(raw);
  if (!Number.isFinite(val)) return '-';

  if (metric.kind === 'money') {
    return formatMoneyMetric(val, currency, fxRates);
  }
  if (metric.kind === 'ratio') {
    return val.toFixed(2);
  }
  if (metric.kind === 'percent') {
    return `${val.toFixed(2)}%`;
  }
  return Math.round(val).toLocaleString('en-US');
}

function getCountryLabel(code?: string): string {
  const norm = String(code || '').trim().toUpperCase();
  if (!norm || norm === 'GLOBAL') return '-';
  return COUNTRY_NAMES[norm] || norm;
}

function matchCategory(item: RankingItem, selectedCategory: string): boolean {
  if (!selectedCategory || selectedCategory === 'All Categories') return true;
  const rule = CATEGORY_RULES.find((r) => r.label === selectedCategory);
  if (!rule) return true;

  const atype = String(item.asset_type || '').toUpperCase();
  if (rule.assetTypes && rule.assetTypes.includes(atype)) return true;

  const haystack = `${item.sector || ''} ${item.industry || ''} ${item.name || ''} ${item.ticker || ''}`.toLowerCase();
  return rule.keywords.some((kw) => haystack.includes(kw));
}

function Sparkline({ data, positive }: { data?: number[]; positive: boolean }) {
  if (!data || data.length < 2) {
    return <span className="text-xs text-slate-500">-</span>;
  }
  const width = 104;
  const height = 28;
  const pad = 2;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pts = data
    .map((v, i) => {
      const x = pad + (i / (data.length - 1)) * (width - pad * 2);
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
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [assetFilter, setAssetFilter] = useState<'ALL' | AssetType>('ALL');
  const [rankBy, setRankBy] = useState<RankMetricKey>('market_cap_usd');
  const [category, setCategory] = useState<string>('All Categories');
  const [country, setCountry] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const pageSize = 100;

  const [chartModalTarget, setChartModalTarget] = useState<{
    ticker: string;
    name: string;
  } | null>(null);

  const activeMetric = useMemo(
    () => RANK_METRICS.find((m) => m.key === rankBy) || RANK_METRICS[0],
    [rankBy]
  );

  useEffect(() => {
    let active = true;
    async function loadSnapshot() {
      setLoading(true);
      setErrorMsg('');
      try {
        const fileName = selectedDate ? `${selectedDate}.json` : 'latest.json';
        const res = await fetch(
          `${R2_BASE_URL}/snapshots/rankings/${fileName}?t=${Date.now()}`,
          { cache: 'no-store' }
        );
        if (!res.ok) {
          throw new Error(`스냅샷을 불러오지 못했습니다 (HTTP ${res.status})`);
        }
        const data: DailySnapshot = await res.json();
        if (active) {
          setSnapshot(data);
          if (!selectedDate && data.date) {
            setSelectedDate(data.date);
          }
          setPage(1);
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
    loadSnapshot();
    return () => {
      active = false;
    };
  }, [selectedDate]);

  useEffect(() => {
    if (!chartModalTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChartModalTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chartModalTarget]);

  const countryOptions = useMemo(() => {
    const map = new Map<string, { code: string; label: string; count: number; mcapUsd: number }>();
    for (const item of snapshot?.rankings || []) {
      if (assetFilter !== 'ALL' && item.asset_type !== assetFilter) continue;
      if (!matchCategory(item, category)) continue;

      const code = String(item.country_code || '').trim().toUpperCase();
      if (!code || code === 'GLOBAL') continue;
      const prev = map.get(code) || {
        code,
        label: getCountryLabel(code),
        count: 0,
        mcapUsd: 0,
      };
      prev.count += 1;
      prev.mcapUsd += Number(item.market_cap_usd || 0);
      map.set(code, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || b.mcapUsd - a.mcapUsd);
  }, [snapshot, assetFilter, category]);

  const filteredAndSortedItems = useMemo(() => {
    const list = snapshot?.rankings || [];
    const q = search.trim().toLowerCase();

    const filtered = list.filter((item) => {
      if (assetFilter !== 'ALL' && item.asset_type !== assetFilter) return false;
      if (!matchCategory(item, category)) return false;
      if (country !== 'ALL') {
        const cCode = String(item.country_code || '').trim().toUpperCase();
        if (cCode !== country) return false;
      }
      if (q) {
        const nameMatch = String(item.name || '').toLowerCase().includes(q);
        const tickerMatch = String(item.ticker || '').toLowerCase().includes(q);
        const countryMatch = getCountryLabel(item.country_code).toLowerCase().includes(q);
        if (!nameMatch && !tickerMatch && !countryMatch) return false;
      }
      return true;
    });

    if (rankBy === 'market_cap_usd') {
      return [...filtered].sort(
        (a, b) => Number(b.market_cap_usd || 0) - Number(a.market_cap_usd || 0)
      );
    }

    return [...filtered].sort((a, b) => {
      const av = a[rankBy];
      const bv = b[rankBy];
      const aValid = av !== null && av !== undefined && Number.isFinite(Number(av));
      const bValid = bv !== null && bv !== undefined && Number.isFinite(Number(bv));
      if (!aValid && !bValid) return 0;
      if (!aValid) return 1;
      if (!bValid) return -1;
      return Number(bv) - Number(av);
    });
  }, [snapshot, assetFilter, category, country, search, rankBy]);

  const totalMarketCapDisplay = useMemo(() => {
    const sumUsd = filteredAndSortedItems.reduce(
      (acc, cur) => acc + Number(cur.market_cap_usd || 0),
      0
    );
    return formatMoneyMetric(sumUsd, currency, snapshot?.fx_rates);
  }, [filteredAndSortedItems, currency, snapshot?.fx_rates]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedItems.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredAndSortedItems.slice(start, start + pageSize);
  }, [filteredAndSortedItems, page]);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 px-4 py-6 md:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white">
                Global MarketCap Tracker
              </h1>
              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-xs font-semibold text-emerald-400">
                LIVE
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              글로벌 주식 · ETF · 암호화폐 통합 시가총액 및 재무 지표 순위
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* USD / KRW 전용 통화 전환 버튼 */}
            <div className="flex rounded-lg border border-slate-800 bg-slate-900 p-1">
              {CURRENCY_BUTTONS.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                    currency === code
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            <Link
              href="/fx"
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-slate-800 transition"
            >
              환율차트
            </Link>

            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-300">
              <span>기준일</span>
              <input
                type="date"
                value={selectedDate || getTodayUtcDate()}
                max={getTodayUtcDate()}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-medium text-white focus:outline-none"
              />
            </div>
          </div>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <p className="text-xs text-slate-400">필터 적용 시가총액 합계 ({currency})</p>
            <p className="mt-2 text-2xl md:text-3xl font-bold text-white">
              {totalMarketCapDisplay}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <p className="text-xs text-slate-400">표시 자산 수</p>
            <p className="mt-2 text-2xl md:text-3xl font-bold text-white">
              {filteredAndSortedItems.length.toLocaleString('en-US')} 개
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <p className="text-xs text-slate-400">스냅샷 기준일자 (UTC)</p>
            <p className="mt-2 text-2xl md:text-3xl font-bold text-indigo-400">
              {snapshot?.date || selectedDate || '-'}
            </p>
          </div>
        </section>

        {/* 통합 필터 바: 자산군 + 국가 드롭다운 + 카테고리 드롭다운 + 재무데이터 드롭다운 + 검색 */}
        <section className="flex flex-wrap items-center justify-between gap-3">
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
                onClick={() => {
                  setAssetFilter(key);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  assetFilter === key
                    ? 'bg-white text-slate-950 font-semibold'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}

            {/* 1. 국가 선택 드롭다운 (종목 수 + 시가총액 합계 표시) */}
            <select
              aria-label="By country"
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">
                By country ({(snapshot?.rankings || []).length.toLocaleString('en-US')} ·{' '}
                {formatMoneyMetric(
                  (snapshot?.rankings || []).reduce(
                    (acc, cur) => acc + Number(cur.market_cap_usd || 0),
                    0
                  ),
                  currency,
                  snapshot?.fx_rates
                )}
                )
              </option>
              {countryOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label} ({c.count.toLocaleString('en-US')} ·{' '}
                  {formatMoneyMetric(c.mcapUsd, currency, snapshot?.fx_rates)})
                </option>
              ))}
            </select>

            {/* 2. 카테고리 선택 드롭다운 */}
            <select
              aria-label="By category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {/* 3. 재무데이터 정렬 드롭다운 */}
            <select
              aria-label="Rank by financial metric"
              value={rankBy}
              onChange={(e) => {
                setRankBy(e.target.value as RankMetricKey);
                setPage(1);
              }}
              className="rounded-lg border border-indigo-500/60 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-indigo-200 focus:border-indigo-400 focus:outline-none"
            >
              {RANK_METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="종목명, 티커(AAPL, BTC), 국가 검색..."
            className="w-full sm:w-64 rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </section>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-300">
            {errorMsg}
          </div>
        )}

        <section className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/50">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                <th className="py-3.5 px-4 w-14">#</th>
                <th className="py-3.5 px-4">자산명 / 티커</th>
                <th className="py-3.5 px-4 text-right">시가총액 ({currency})</th>
                {rankBy !== 'market_cap_usd' && (
                  <th className="py-3.5 px-4 text-right text-indigo-300">
                    {activeMetric.shortLabel}
                  </th>
                )}
                <th className="py-3.5 px-4 text-right">현재가 ({currency})</th>
                <th className="py-3.5 px-4 text-right">24h 등락</th>
                <th className="py-3.5 px-4 text-center hidden md:table-cell">국가</th>
                <th className="py-3.5 px-4 text-right hidden sm:table-cell">최근 30일 추이</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={rankBy !== 'market_cap_usd' ? 8 : 7} className="py-10 text-center text-slate-400">
                    데이터를 불러오는 중입니다...
                  </td>
                </tr>
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={rankBy !== 'market_cap_usd' ? 8 : 7} className="py-10 text-center text-slate-400">
                    조건에 맞는 자산이 없습니다.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((item, idx) => {
                  const pos = Number(item.change_pct || 0) >= 0;
                  const displayRank = (page - 1) * pageSize + idx + 1;
                  return (
                    <tr
                      key={`${item.asset_type}-${item.ticker}-${displayRank}`}
                      className="hover:bg-slate-800/40 transition"
                    >
                      <td className="py-3.5 px-4 text-slate-400">{displayRank}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          {item.logo_path ? (
                            <img
                              src={item.logo_path}
                              alt={item.ticker}
                              className="w-7 h-7 rounded-full bg-slate-800 object-contain p-0.5 shrink-0"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-300 shrink-0">
                              {String(item.ticker || '').slice(0, 2)}
                            </div>
                          )}
                          <div>
                            <Link
                              href={`/asset/${String(item.asset_type || 'stock').toLowerCase()}/${encodeURIComponent(item.ticker)}`}
                              className="font-semibold text-white hover:text-indigo-300 transition"
                            >
                              {item.name}
                            </Link>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-xs font-mono text-slate-400">
                                {item.ticker}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400">
                                {item.asset_type}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-white tabular-nums">
                        {formatMoneyMetric(item.market_cap_usd, currency, snapshot?.fx_rates)}
                      </td>
                      {rankBy !== 'market_cap_usd' && (
                        <td className="py-3.5 px-4 text-right font-semibold text-indigo-300 tabular-nums">
                          {formatMetricCell(item, activeMetric, currency, snapshot?.fx_rates)}
                        </td>
                      )}
                      <td className="py-3.5 px-4 text-right text-slate-200 tabular-nums">
                        {formatPrice(item.price_usd, currency, snapshot?.fx_rates)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-medium tabular-nums ${
                          pos ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {pos ? '+' : ''}
                        {Number(item.change_pct || 0).toFixed(2)}%
                      </td>
                      <td className="py-3.5 px-4 text-center text-xs text-slate-300 hidden md:table-cell">
                        {getCountryLabel(item.country_code)}
                      </td>
                      <td className="py-3.5 px-4 text-right hidden sm:table-cell">
                        <button
                          type="button"
                          title="전체 추이 그래프 보기"
                          onClick={() =>
                            setChartModalTarget({ ticker: item.ticker, name: item.name })
                          }
                          className="cursor-pointer hover:opacity-80 transition"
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

          {!loading && filteredAndSortedItems.length > 0 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800 bg-slate-900/60 text-xs text-slate-400">
              <span>
                총 {filteredAndSortedItems.length.toLocaleString()}개 중{' '}
                {(page - 1) * pageSize + 1}–
                {Math.min(page * pageSize, filteredAndSortedItems.length)}위 표시
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded bg-slate-800 text-slate-200 disabled:opacity-40 hover:bg-slate-700"
                >
                  이전
                </button>
                <span className="text-slate-300 font-medium">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded bg-slate-800 text-slate-200 disabled:opacity-40 hover:bg-slate-700"
                >
                  다음
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* 30일 추이 그래프 클릭 시 장기 추이 차트 모달 */}
      {chartModalTarget && (
        <div
          onClick={() => setChartModalTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-white">{chartModalTarget.name}</span>
                <span className="text-xs font-mono text-indigo-400">
                  {chartModalTarget.ticker}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setChartModalTarget(null)}
                className="rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:bg-slate-800"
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
