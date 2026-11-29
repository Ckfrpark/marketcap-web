'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

type AssetType = 'STOCK' | 'ETF' | 'CRYPTO';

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

interface RankingItem {
  rank: number;
  ticker: string;
  name: string;
  asset_type: AssetType;
  country_code?: string | null;
  logo_path?: string | null;
  market_cap_usd: number;
  price_usd: number;
  change_pct: number;
  sparkline_30d?: number[];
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
  sector?: string | null;
  industry?: string | null;
}

interface DailySnapshot {
  date: string;
  total_assets: number;
  total_market_cap_usd: number;
  fx_rates?: Record<string, number>;
  rates_per_usd?: Record<string, number>;
  rankings: RankingItem[];
}

const R2_BASE_URL = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
  process.env.NEXT_PUBLIC_LATEST_SNAPSHOT_URL?.replace(/\/snapshots\/rankings\/latest\.json$/, '') ||
  ''
).replace(/\/$/, '');

const RANK_METRICS: { key: RankMetricKey; label: string }[] = [
  { key: 'market_cap_usd', label: 'Market Cap' },
  { key: 'earnings_usd', label: 'Earnings' },
  { key: 'revenue_usd', label: 'Revenue' },
  { key: 'employees', label: 'Employees' },
  { key: 'pe_ratio', label: 'P/E Ratio' },
  { key: 'dividend_yield', label: 'Dividend Yield' },
  { key: 'operating_margin', label: 'Operating Margin' },
  { key: 'total_assets_usd', label: 'Total Assets' },
  { key: 'net_assets_usd', label: 'Net Assets' },
  { key: 'total_liabilities_usd', label: 'Total Liabilities' },
  { key: 'total_debt_usd', label: 'Total Debt' },
  { key: 'total_cash_usd', label: 'Total Cash' },
  { key: 'pb_ratio', label: 'P/B Ratio' },
];

const CATEGORY_RULES: { label: string; keywords: string[] }[] = [
  { label: 'All Categories', keywords: [] },
  { label: 'Technology & Software', keywords: ['tech', 'software', 'semiconductor', 'cloud', 'ai', 'computer', 'apple', 'microsoft', 'nvidia'] },
  { label: 'Financials & Banking', keywords: ['bank', 'financial', 'insurance', 'capital', 'credit', 'berkshire', 'jpmorgan', 'visa', 'mastercard'] },
  { label: 'Healthcare & Pharma', keywords: ['health', 'pharma', 'biotech', 'medical', 'drug', 'hospital', 'eli lilly', 'johnson'] },
  { label: 'Energy & Oil/Gas', keywords: ['energy', 'oil', 'gas', 'petroleum', 'equinor', 'exxon', 'chevron', 'saudi aramco'] },
  { label: 'Consumer & Retail', keywords: ['consumer', 'retail', 'food', 'beverage', 'apparel', 'amazon', 'walmart', 'costco', 'coca-cola'] },
  { label: 'Industrials & Aerospace', keywords: ['industrial', 'aerospace', 'defense', 'machinery', 'transport', 'logistics', 'ge ', 'honeywell'] },
  { label: 'Crypto & Digital Assets', keywords: ['crypto', 'bitcoin', 'ethereum', 'blockchain', 'coin', 'solana'] },
];

const COUNTRY_NAMES: Record<string, string> = {
  US: 'United States',
  GB: 'United Kingdom',
  UK: 'United Kingdom',
  JP: 'Japan',
  CN: 'China',
  DE: 'Germany',
  FR: 'France',
  CA: 'Canada',
  KR: 'South Korea',
  IN: 'India',
  AU: 'Australia',
  CH: 'Switzerland',
  NL: 'Netherlands',
  SE: 'Sweden',
  DK: 'Denmark',
  NO: 'Norway',
  IL: 'Israel',
  SG: 'Singapore',
  BM: 'Bermuda',
  IE: 'Ireland',
  MY: 'Malaysia',
  ZA: 'South Africa',
  CL: 'Chile',
  TR: 'Turkey',
  BR: 'Brazil',
  TW: 'Taiwan',
  HK: 'Hong Kong',
  SA: 'Saudi Arabia',
  ID: 'Indonesia',
  MX: 'Mexico',
  ES: 'Spain',
  IT: 'Italy',
  AE: 'United Arab Emirates',
  BE: 'Belgium',
  FI: 'Finland',
  NZ: 'New Zealand',
  TH: 'Thailand',
  VN: 'Vietnam',
  PL: 'Poland',
  RU: 'Russia',
  GR: 'Greece',
  AT: 'Austria',
  KY: 'Cayman Islands',
  PT: 'Portugal',
  LU: 'Luxembourg',
  CZ: 'Czech Republic',
  HU: 'Hungary',
  RO: 'Romania',
  PH: 'Philippines',
  CO: 'Colombia',
  PE: 'Peru',
  AR: 'Argentina',
  QA: 'Qatar',
  KW: 'Kuwait',
};

const COUNTRY_CURRENCY_MAP: Record<string, string> = {
  US: 'USD',
  KR: 'KRW',
  JP: 'JPY',
  CN: 'CNY',
  GB: 'GBP',
  UK: 'GBP',
  DE: 'EUR',
  FR: 'EUR',
  NL: 'EUR',
  ES: 'EUR',
  IT: 'EUR',
  IE: 'EUR',
  BE: 'EUR',
  FI: 'EUR',
  GR: 'EUR',
  AT: 'EUR',
  PT: 'EUR',
  LU: 'EUR',
  CA: 'CAD',
  AU: 'AUD',
  CH: 'CHF',
  SE: 'SEK',
  DK: 'DKK',
  NO: 'NOK',
  IL: 'ILS',
  SG: 'SGD',
  MY: 'MYR',
  ZA: 'ZAR',
  CL: 'CLP',
  TR: 'TRY',
  BR: 'BRL',
  TW: 'TWD',
  HK: 'HKD',
  SA: 'SAR',
  ID: 'IDR',
  MX: 'MXN',
  TH: 'THB',
  VN: 'VND',
  PL: 'PLN',
  KY: 'KYD',
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  KRW: '₩',
  EUR: '€',
  JPY: '¥',
  CNY: 'CN¥',
  GBP: '£',
  CAD: 'C$',
  AUD: 'A$',
  CHF: 'CHF ',
  SEK: 'kr ',
  DKK: 'kr ',
  NOK: 'kr ',
  ILS: '₪',
  SGD: 'S$',
  MYR: 'RM',
  ZAR: 'R',
  CLP: 'CLP$',
  TRY: '₺',
  BRL: 'R$',
  TWD: 'NT$',
  HKD: 'HK$',
  SAR: 'SAR ',
  IDR: 'Rp ',
  MXN: 'MX$',
  THB: '฿',
  VND: '₫',
  PLN: 'zł',
  KYD: 'CI$',
};

function getCountryLabel(code?: string | null): string {
  if (!code) return '-';
  const normalized = String(code).trim().toUpperCase();
  if (!normalized) return '-';
  return COUNTRY_NAMES[normalized] || normalized;
}

function getCurrencyForCountry(countryCode: string): string {
  if (!countryCode || countryCode === 'ALL') return 'USD';
  const normalized = countryCode.trim().toUpperCase();
  return COUNTRY_CURRENCY_MAP[normalized] || 'USD';
}

function resolveLocalPerUsdRate(
  currency: string,
  snapshot?: DailySnapshot | null
): number {
  const code = (currency || 'USD').trim().toUpperCase();
  if (code === 'USD') return 1;

  const perUsd = Number(snapshot?.rates_per_usd?.[code]);
  if (Number.isFinite(perUsd) && perUsd > 0) {
    return perUsd;
  }

  const usdPerLocal = Number(snapshot?.fx_rates?.[code]);
  if (Number.isFinite(usdPerLocal) && usdPerLocal > 0) {
    return usdPerLocal < 0.25 ? 1 / usdPerLocal : usdPerLocal;
  }

  return 1;
}

function matchCategory(item: RankingItem, category: string): boolean {
  if (!category || category === 'All Categories') return true;
  const rule = CATEGORY_RULES.find((r) => r.label === category);
  if (!rule || rule.keywords.length === 0) return true;
  if (category === 'Crypto & Digital Assets' && item.asset_type === 'CRYPTO') {
    return true;
  }
  const haystack = `${item.sector || ''} ${item.industry || ''} ${item.name || ''} ${item.ticker || ''}`.toLowerCase();
  return rule.keywords.some((kw) => haystack.includes(kw.toLowerCase()));
}

function formatBillionsTotal(
  usdValue: number | null | undefined,
  currency: string,
  snapshot?: DailySnapshot | null
): string {
  if (usdValue === null || usdValue === undefined || !Number.isFinite(Number(usdValue))) {
    return '-';
  }
  const rate = resolveLocalPerUsdRate(currency, snapshot);
  const converted = Number(usdValue) * rate;
  const billions = converted / 1e9;
  const sym = CURRENCY_SYMBOLS[currency] || `${currency} `;
  return `${sym}${billions.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} bil`;
}

function formatCompactMoney(
  usdValue: number | null | undefined,
  currency: string,
  snapshot?: DailySnapshot | null
): string {
  if (usdValue === null || usdValue === undefined || !Number.isFinite(Number(usdValue))) {
    return '-';
  }
  const rate = resolveLocalPerUsdRate(currency, snapshot);
  const converted = Number(usdValue) * rate;
  const sign = converted < 0 ? '-' : '';
  const abs = Math.abs(converted);
  const sym = CURRENCY_SYMBOLS[currency] || `${currency} `;

  if (abs >= 1e12) {
    return `${sign}${sym}${(abs / 1e12).toFixed(2)} tril`;
  }
  if (abs >= 1e9) {
    const billions = abs / 1e9;
    const formattedBillions =
      billions >= 100
        ? billions.toLocaleString(undefined, { maximumFractionDigits: 0 })
        : billions.toLocaleString(undefined, { maximumFractionDigits: 1 });
    return `${sign}${sym}${formattedBillions} bil`;
  }
  if (abs >= 1e6) {
    const millions = abs / 1e6;
    return `${sign}${sym}${millions.toLocaleString(undefined, { maximumFractionDigits: 1 })} mil`;
  }
  return `${sign}${sym}${abs.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function formatPrice(
  usdValue: number | null | undefined,
  currency: string,
  snapshot?: DailySnapshot | null
): string {
  if (usdValue === null || usdValue === undefined || !Number.isFinite(Number(usdValue))) {
    return '-';
  }
  const rate = resolveLocalPerUsdRate(currency, snapshot);
  const converted = Number(usdValue) * rate;
  const sym = CURRENCY_SYMBOLS[currency] || `${currency} `;
  const decimals = currency === 'KRW' || currency === 'JPY' || currency === 'IDR' || currency === 'VND' ? 0 : 2;
  return `${sym}${converted.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function formatMetricValue(
  item: RankingItem,
  metric: RankMetricKey,
  currency: string,
  snapshot?: DailySnapshot | null
): string {
  const raw = item[metric];
  if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) {
    return '-';
  }
  const num = Number(raw);
  if (
    metric === 'market_cap_usd' ||
    metric === 'earnings_usd' ||
    metric === 'revenue_usd' ||
    metric === 'total_assets_usd' ||
    metric === 'net_assets_usd' ||
    metric === 'total_liabilities_usd' ||
    metric === 'total_debt_usd' ||
    metric === 'total_cash_usd'
  ) {
    return formatCompactMoney(num, currency, snapshot);
  }
  if (metric === 'employees') {
    return Math.round(num).toLocaleString();
  }
  if (metric === 'dividend_yield' || metric === 'operating_margin') {
    return `${num.toFixed(2)}%`;
  }
  return num.toFixed(2);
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
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [currency, setCurrency] = useState<string>('USD');
  const [assetFilter, setAssetFilter] = useState<'ALL' | AssetType>('ALL');
  const [rankBy, setRankBy] = useState<RankMetricKey>('market_cap_usd');
  const [category, setCategory] = useState<string>('All Categories');
  const [country, setCountry] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [selectedItem, setSelectedItem] = useState<RankingItem | null>(null);

  useEffect(() => {
    let active = true;
    async function loadLatest() {
      setLoading(true);
      setErrorMsg('');
      try {
        const base = R2_BASE_URL || '';
        const url = `${base}/snapshots/rankings/latest.json?t=${Date.now()}`;
        const res = await fetch(url, { cache: 'no-store' });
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
    if (!selectedItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedItem]);

  const handleCountryChange = (nextCountry: string) => {
    setCountry(nextCountry);
    if (nextCountry === 'ALL') {
      setCurrency('USD');
      return;
    }
    const localCurr = getCurrencyForCountry(nextCountry);
    if (currency !== 'USD' && currency !== localCurr) {
      setCurrency('USD');
    }
  };

  const availableCurrencies = useMemo(() => {
    if (country === 'ALL') return ['USD'];
    const countryCurr = getCurrencyForCountry(country);
    if (!countryCurr || countryCurr === 'USD') return ['USD'];
    return ['USD', countryCurr];
  }, [country]);

  const countryOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of snapshot?.rankings || []) {
      const code = String(item.country_code || '').trim().toUpperCase();
      if (code) {
        counts[code] = (counts[code] || 0) + 1;
      }
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([code, count]) => ({
        code,
        count,
        label: getCountryLabel(code),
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
        const nameMatch = (item.name || '').toLowerCase().includes(q);
        const tickerMatch = (item.ticker || '').toLowerCase().includes(q);
        const countryMatch = getCountryLabel(item.country_code).toLowerCase().includes(q);
        if (!nameMatch && !tickerMatch && !countryMatch) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const valA = Number(a[rankBy]);
      const valB = Number(b[rankBy]);
      const validA = Number.isFinite(valA);
      const validB = Number.isFinite(valB);
      if (validA && validB) return valB - valA;
      if (validA) return -1;
      if (validB) return 1;
      return (a.rank || 999999) - (b.rank || 999999);
    });
  }, [snapshot, assetFilter, country, category, search, rankBy]);

  const totalAssetsCount = snapshot?.total_assets ?? snapshot?.rankings?.length ?? 0;

  const filteredMarketCapUsd = useMemo(() => {
    const isUnfiltered =
      assetFilter === 'ALL' &&
      country === 'ALL' &&
      category === 'All Categories' &&
      !search.trim();

    if (
      isUnfiltered &&
      typeof snapshot?.total_market_cap_usd === 'number' &&
      Number.isFinite(snapshot.total_market_cap_usd) &&
      snapshot.total_market_cap_usd > 0
    ) {
      return snapshot.total_market_cap_usd;
    }

    return filteredAndSortedItems.reduce((acc, item) => {
      const cap = Number(item.market_cap_usd);
      return Number.isFinite(cap) && cap > 0 ? acc + cap : acc;
    }, 0);
  }, [snapshot, filteredAndSortedItems, assetFilter, country, category, search]);

  const activeMetric = RANK_METRICS.find((m) => m.key === rankBy) || RANK_METRICS[0];

  return (
    <main className="min-h-screen bg-[#070b14] text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-[280px] flex-1">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Global Market Cap Rankings
            </h1>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 sm:text-sm">
              <p>
                기준일: {snapshot?.date || '-'} · 총 자산:{' '}
                {totalAssetsCount.toLocaleString()}개
              </p>
              <p className="font-semibold text-indigo-300">
                자산총액 합계:{' '}
                <span className="text-white">
                  {formatBillionsTotal(filteredMarketCapUsd, currency, snapshot)}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {availableCurrencies.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCurrency(c)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  currency === c
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {c}
              </button>
            ))}

            <Link
              href="/fx"
              className="rounded-lg border border-indigo-500/40 bg-indigo-600/20 px-3 py-1.5 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-600/35"
            >
              환율차트
            </Link>
          </div>
        </div>

        <div className="mb-6 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'ALL', label: '전체 자산' },
                { key: 'STOCK', label: '주식 (Stocks)' },
                { key: 'ETF', label: 'ETF' },
                { key: 'CRYPTO', label: '암호화폐 (Crypto)' },
              ] as { key: 'ALL' | AssetType; label: string }[]
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setAssetFilter(tab.key)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  assetFilter === tab.key
                    ? 'bg-white text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={country}
              onChange={(e) => handleCountryChange(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">By country</option>
              {countryOptions.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label} ({opt.count})
                </option>
              ))}
            </select>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              {CATEGORY_RULES.map((rule) => (
                <option key={rule.label} value={rule.label}>
                  {rule.label}
                </option>
              ))}
            </select>

            <select
              value={rankBy}
              onChange={(e) => setRankBy(e.target.value as RankMetricKey)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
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
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-10 text-center text-sm text-slate-400">
            랭킹 스냅샷을 불러오는 중입니다...
          </div>
        ) : errorMsg ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-6 text-sm text-rose-300">
            {errorMsg}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/40">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/90 text-xs text-slate-400">
                  <th className="px-4 py-3 font-semibold">#</th>
                  <th className="px-4 py-3 font-semibold">자산명</th>
                  <th className="px-4 py-3 font-semibold">국가</th>
                  <th className="px-4 py-3 text-right font-semibold">주가</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    {activeMetric.label} ({currency})
                  </th>
                  <th className="px-4 py-3 text-right font-semibold">24H</th>
                  <th className="px-4 py-3 text-right font-semibold">30D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredAndSortedItems.slice(0, 200).map((item, idx) => {
                  const positive = (item.change_pct || 0) >= 0;
                  return (
                    <tr
                      key={`${item.ticker}-${idx}`}
                      onClick={() => setSelectedItem(item)}
                      className="cursor-pointer transition hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 text-xs text-slate-400">{idx + 1}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">{item.name}</div>
                        <div className="text-xs text-slate-400">{item.ticker}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300">
                        {getCountryLabel(item.country_code)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-200">
                        {formatPrice(item.price_usd, currency, snapshot)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-white">
                        {formatMetricValue(item, rankBy, currency, snapshot)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right text-xs font-semibold ${
                          positive ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {`${positive ? '+' : ''}${(item.change_pct || 0).toFixed(2)}%`}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Sparkline data={item.sparkline_30d} positive={positive} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedItem && (
        <div
          onClick={() => setSelectedItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">{selectedItem.name}</h2>
                <p className="text-xs text-slate-400">
                  {selectedItem.ticker} · {getCountryLabel(selectedItem.country_code)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                닫기 (ESC)
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="text-xs text-slate-400">주가 ({currency})</div>
                <div className="mt-1 font-semibold text-white">
                  {formatPrice(selectedItem.price_usd, currency, snapshot)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="text-xs text-slate-400">시가총액 ({currency})</div>
                <div className="mt-1 font-semibold text-white">
                  {formatCompactMoney(selectedItem.market_cap_usd, currency, snapshot)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
