'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import HistoryChart2000 from '@/components/HistoryChart2000';

type AssetType = 'ALL' | 'STOCK' | 'ETF' | 'CRYPTO';
type DisplayCurrency = 'USD' | 'KRW' | 'EUR' | 'JPY' | 'CNY';
type SortMetric = 'market_cap' | 'price' | 'change';

interface RankingItem {
  rank?: number;
  global_rank?: number;
  ticker: string;
  name: string;
  asset_type?: string;
  country_code?: string | null;
  category?: string | null;
  sector?: string | null;
  currency?: string;
  logo_path?: string | null;
  price?: number | null;
  price_usd?: number | null;
  market_cap?: number | null;
  market_cap_usd?: number | null;
  change_24h?: number | null;
  change_pct?: number | null;
  history_30d?: number[] | null;
  sparkline_30d?: number[] | null;
}

interface SnapshotPayload {
  date?: string;
  updated_at?: string;
  total_assets?: number;
  total_market_cap_usd?: number;
  usd_krw_rate?: number;
  fx_rates?: Record<string, number>;
  rankings?: RankingItem[];
  items?: RankingItem[];
}

const R2_BASE_URL = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
  process.env.NEXT_PUBLIC_R2_BASE_URL ||
  'https://pub-abab619513474306a997568b43202499.r2.dev'
).replace(/\/+$/, '');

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
  KY: 'Cayman Islands',
  IE: 'Ireland',
  MY: 'Malaysia',
  ZA: 'South Africa',
  CL: 'Chile',
  TR: 'Turkey',
  BR: 'Brazil',
  AR: 'Argentina',
  GR: 'Greece',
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
};

const CURRENCY_SYMBOLS: Record<DisplayCurrency, string> = {
  USD: '$',
  KRW: '₩',
  EUR: '€',
  JPY: '¥',
  CNY: '¥',
};

function getCountryLabel(code?: string | null): string {
  const norm = String(code || '').trim().toUpperCase();
  if (!norm || norm === 'GLOBAL') return '-';
  return COUNTRY_NAMES[norm] || norm;
}

function getUsdMultiplier(
  displayCurrency: DisplayCurrency,
  fxRates?: Record<string, number>,
  usdKrwRate?: number
): number {
  if (displayCurrency === 'USD') return 1;
  const r = fxRates?.[displayCurrency];
  if (r && Number.isFinite(r) && r > 0) {
    return 1 / r;
  }
  if (displayCurrency === 'KRW') return usdKrwRate || 1400;
  if (displayCurrency === 'EUR') return 0.92;
  if (displayCurrency === 'JPY') return 155;
  if (displayCurrency === 'CNY') return 7.2;
  return 1;
}

function formatMarketCap(
  valUsd: number | null | undefined,
  currency: DisplayCurrency,
  mult: number
): string {
  if (valUsd == null || !Number.isFinite(valUsd) || valUsd <= 0) return '-';
  const val = valUsd * mult;
  if (currency === 'KRW') {
    const jo = val / 1e12;
    if (jo >= 1) return `₩${Math.round(jo).toLocaleString()}조`;
    const eok = val / 1e8;
    return `₩${Math.round(eok).toLocaleString()}억`;
  }
  const sym = CURRENCY_SYMBOLS[currency];
  const bil = val / 1e9;
  if (bil >= 10) return `${sym}${Math.round(bil).toLocaleString()} bil`;
  if (bil >= 0.1) return `${sym}${bil.toFixed(1)} bil`;
  const mil = val / 1e6;
  return `${sym}${Math.round(mil).toLocaleString()} mil`;
}

function formatPrice(
  valUsd: number | null | undefined,
  currency: DisplayCurrency,
  mult: number
): string {
  if (valUsd == null || !Number.isFinite(valUsd) || valUsd <= 0) return '-';
  const val = valUsd * mult;
  const sym = CURRENCY_SYMBOLS[currency];
  if (currency === 'KRW' || currency === 'JPY') {
    return `${sym}${Math.round(val).toLocaleString()}`;
  }
  if (val >= 100) {
    return `${sym}${val.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (val >= 1) return `${sym}${val.toFixed(2)}`;
  return `${sym}${val.toFixed(4)}`;
}

function Sparkline({ points }: { points?: number[] | null }) {
  if (!points || points.length < 2) {
    return <span className="text-xs text-slate-500">-</span>;
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const width = 92;
  const height = 28;

  const coords = points
    .map((p, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const y = height - ((p - min) / span) * (height - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const isUp = points[points.length - 1] >= points[0];

  return (
    <svg width={width} height={height} className="inline-block overflow-visible">
      <polyline
        fill="none"
        stroke={isUp ? '#10b981' : '#f43f5e'}
        strokeWidth="1.8"
        points={coords}
      />
    </svg>
  );
}

export default function HomePage() {
  const [data, setData] = useState<SnapshotPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [displayCurrency, setDisplayCurrency] = useState<DisplayCurrency>('USD');
  const [assetType, setAssetType] = useState<AssetType>('ALL');
  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortMetric>('market_cap');
  const [query, setQuery] = useState<string>('');
  const [pageSize, setPageSize] = useState<number>(200);
  const [page, setPage] = useState<number>(1);

  const [chartModalTarget, setChartModalTarget] = useState<{
    ticker: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function loadSnapshot() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `${R2_BASE_URL}/snapshots/rankings/latest.json?t=${Date.now()}`,
          { cache: 'no-store' }
        );
        if (!res.ok) {
          throw new Error(`스냅샷 응답 오류 (${res.status})`);
        }
        const json: SnapshotPayload = await res.json();
        if (active) setData(json);
      } catch (err: unknown) {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : '데이터를 불러오지 못했습니다.'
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
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChartModalTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const rawItems = useMemo(() => {
    return data?.rankings || data?.items || [];
  }, [data]);

  const usdMultiplier = useMemo(
    () => getUsdMultiplier(displayCurrency, data?.fx_rates, data?.usd_krw_rate),
    [displayCurrency, data]
  );

  // 국가별 종목 수 + 시가총액 합계 집계 (종목 수 많은 순 정렬)
  const countryOptions = useMemo(() => {
    const stats: Record<string, { count: number; mcapUsd: number }> = {};
    for (const item of rawItems) {
      const typeNorm = String(item.asset_type || 'STOCK').toUpperCase();
      if (assetType !== 'ALL' && typeNorm !== assetType) continue;

      const code = String(item.country_code || '').trim().toUpperCase();
      if (!code || code === 'GLOBAL') continue;
      if (!stats[code]) {
        stats[code] = { count: 0, mcapUsd: 0 };
      }
      stats[code].count += 1;
      stats[code].mcapUsd += Number(item.market_cap_usd ?? item.market_cap ?? 0);
    }

    return Object.entries(stats)
      .sort((a, b) => {
        if (b[1].count !== a[1].count) return b[1].count - a[1].count;
        const labelA = getCountryLabel(a[0]);
        const labelB = getCountryLabel(b[0]);
        return labelA.localeCompare(labelB);
      })
      .map(([code, info]) => ({
        code,
        count: info.count,
        mcapUsd: info.mcapUsd,
        label: getCountryLabel(code),
      }));
  }, [rawItems, assetType]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of rawItems) {
      const cat = String(item.category || item.sector || '').trim();
      if (cat) set.add(cat);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rawItems]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rawItems.filter((item) => {
      const typeNorm = String(item.asset_type || 'STOCK').toUpperCase();
      if (assetType !== 'ALL' && typeNorm !== assetType) return false;

      const countryNorm = String(item.country_code || '').trim().toUpperCase();
      if (selectedCountry !== 'ALL' && countryNorm !== selectedCountry) return false;

      const catNorm = String(item.category || item.sector || '').trim();
      if (selectedCategory !== 'ALL' && catNorm !== selectedCategory) return false;

      if (q) {
        const nameMatch = String(item.name || '').toLowerCase().includes(q);
        const tickerMatch = String(item.ticker || '').toLowerCase().includes(q);
        const countryMatch = getCountryLabel(countryNorm).toLowerCase().includes(q);
        if (!nameMatch && !tickerMatch && !countryMatch) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'market_cap') {
      sorted.sort(
        (a, b) =>
          (b.market_cap_usd ?? b.market_cap ?? 0) -
          (a.market_cap_usd ?? a.market_cap ?? 0)
      );
    } else if (sortBy === 'price') {
      sorted.sort(
        (a, b) => (b.price_usd ?? b.price ?? 0) - (a.price_usd ?? a.price ?? 0)
      );
    } else if (sortBy === 'change') {
      sorted.sort(
        (a, b) =>
          (b.change_pct ?? b.change_24h ?? 0) -
          (a.change_pct ?? a.change_24h ?? 0)
      );
    }
    return sorted;
  }, [rawItems, assetType, selectedCountry, selectedCategory, sortBy, query]);

  // 현재 선택된 국가(또는 필터 조건)의 시가총액 합계 (USD)
  const filteredMcapUsd = useMemo(() => {
    return filteredItems.reduce(
      (acc, cur) => acc + Number(cur.market_cap_usd ?? cur.market_cap ?? 0),
      0
    );
  }, [filteredItems]);

  useEffect(() => {
    setPage(1);
  }, [assetType, selectedCountry, selectedCategory, sortBy, query, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const pagedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, page, pageSize]);

  const totalMcapUsd = useMemo(() => {
    if (data?.total_market_cap_usd && data.total_market_cap_usd > 0) {
      return data.total_market_cap_usd;
    }
    return rawItems.reduce(
      (acc, cur) => acc + Number(cur.market_cap_usd ?? cur.market_cap ?? 0),
      0
    );
  }, [data, rawItems]);

  const activeScopeTitle = useMemo(() => {
    if (selectedCountry !== 'ALL') {
      return `${getCountryLabel(selectedCountry)} 시가총액 합계`;
    }
    if (assetType !== 'ALL') {
      return `${assetType} 시가총액 합계`;
    }
    return '선택 범위 시가총액 합계';
  }, [selectedCountry, assetType]);

  return (
    <main className="min-h-screen bg-[#070b14] px-4 py-7 text-slate-100 md:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Global MarketCap Ranking
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              기준일: {data?.date || '-'} · 전체 집계 자산 {rawItems.length.toLocaleString()}개 · 전체 합산 시가총액{' '}
              {formatMarketCap(totalMcapUsd, displayCurrency, usdMultiplier)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/fx"
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-indigo-300 transition hover:bg-slate-800"
            >
              환율 차트 (FX)
            </Link>
            <div className="flex rounded-lg border border-slate-800 bg-slate-900 p-0.5">
              {(['USD', 'KRW', 'EUR', 'JPY', 'CNY'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setDisplayCurrency(cur)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    displayCurrency === cur
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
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
                  setAssetType(key);
                  setSelectedCountry('ALL');
                }}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                  assetType === key
                    ? 'bg-white text-slate-950'
                    : 'border border-slate-800 bg-slate-900/80 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-indigo-500/30 bg-indigo-950/30 px-3.5 py-2 text-xs">
            <span className="text-slate-300">
              {activeScopeTitle} ({filteredItems.length.toLocaleString()}개):
            </span>
            <span className="text-sm font-bold text-white">
              {formatMarketCap(filteredMcapUsd, displayCurrency, usdMultiplier)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <select
            aria-label="국가 선택"
            value={selectedCountry}
            onChange={(e) => setSelectedCountry(e.target.value)}
            className="rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-slate-600"
          >
            <option value="ALL">
              All Countries ({rawItems.length.toLocaleString()} ·{' '}
              {formatMarketCap(totalMcapUsd, displayCurrency, usdMultiplier)})
            </option>
            {countryOptions.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label} ({c.count.toLocaleString()} ·{' '}
                {formatMarketCap(c.mcapUsd, displayCurrency, usdMultiplier)})
              </option>
            ))}
          </select>

          <select
            aria-label="카테고리 선택"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-slate-600"
          >
            <option value="ALL">All Categories</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="정렬 기준"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMetric)}
            className="rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-slate-600"
          >
            <option value="market_cap">Market Cap</option>
            <option value="price">Price</option>
            <option value="change">24H Change (%)</option>
          </select>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="종목명 또는 티커 검색..."
            className="rounded-lg border border-slate-800 bg-slate-900/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-slate-600"
          />
        </div>

        {loading && (
          <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
            랭킹 데이터를 불러오는 중입니다...
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-900/60 bg-rose-950/30 p-6 text-sm text-rose-300">
            {errorMsg}
          </div>
        )}

        {!loading && !errorMsg && (
          <>
            <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-slate-900/40">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400">
                    <th className="px-4 py-3.5 font-medium">#</th>
                    <th className="px-4 py-3.5 font-medium">자산명</th>
                    <th className="px-4 py-3.5 font-medium">국가</th>
                    <th className="px-4 py-3.5 font-medium">주가</th>
                    <th className="px-4 py-3.5 text-right font-medium">
                      Market Cap ({displayCurrency})
                    </th>
                    <th className="px-4 py-3.5 text-right font-medium">24H</th>
                    <th className="px-4 py-3.5 text-right font-medium">30D</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {pagedItems.map((item, idx) => {
                    const rowRank = (page - 1) * pageSize + idx + 1;
                    const priceUsd = item.price_usd ?? item.price ?? 0;
                    const mcapUsd = item.market_cap_usd ?? item.market_cap ?? 0;
                    const chg = item.change_pct ?? item.change_24h ?? 0;
                    const typeSlug = String(item.asset_type || 'stock').toLowerCase();
                    const spark = item.sparkline_30d || item.history_30d || [];

                    return (
                      <tr
                        key={`${item.ticker}-${rowRank}`}
                        className="transition hover:bg-slate-800/30"
                      >
                        <td className="px-4 py-3.5 text-slate-400">{rowRank}</td>
                        <td className="px-4 py-3.5">
                          <Link
                            href={`/asset/${typeSlug}/${encodeURIComponent(item.ticker)}`}
                            className="group inline-block"
                          >
                            <div className="font-semibold text-white group-hover:text-indigo-400">
                              {item.name}
                            </div>
                            <div className="text-xs text-slate-400">{item.ticker}</div>
                          </Link>
                        </td>
                        <td className="px-4 py-3.5 text-slate-300">
                          {getCountryLabel(item.country_code)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-200">
                          {formatPrice(priceUsd, displayCurrency, usdMultiplier)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-white">
                          {formatMarketCap(mcapUsd, displayCurrency, usdMultiplier)}
                        </td>
                        <td
                          className={`px-4 py-3.5 text-right font-medium ${
                            chg >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {chg >= 0 ? `+${chg.toFixed(2)}%` : `${chg.toFixed(2)}%`}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            title={`${item.name} (${item.ticker}) 전체 그래프 보기`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setChartModalTarget({
                                ticker: item.ticker,
                                name: item.name,
                              });
                            }}
                            className="inline-flex cursor-pointer items-center rounded-md px-1.5 py-1 transition hover:bg-slate-800 hover:ring-1 hover:ring-indigo-500/50"
                          >
                            <Sparkline points={spark} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {pagedItems.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        조건에 맞는 자산이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
              <div>
                총 {filteredItems.length.toLocaleString()}개 중{' '}
                {filteredItems.length === 0 ? 0 : (page - 1) * pageSize + 1} -{' '}
                {Math.min(page * pageSize, filteredItems.length)}개 표시
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="페이지당 표시 개수"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-slate-200"
                >
                  <option value={100}>100개씩</option>
                  <option value={200}>200개씩</option>
                  <option value={500}>500개씩</option>
                </select>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-slate-800 bg-slate-900 px-3 py-1.5 text-slate-200 disabled:opacity-40"
                >
                  이전
                </button>
                <span>
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-md border border-slate-800 bg-slate-900 px-3 py-1.5 text-slate-200 disabled:opacity-40"
                >
                  다음
                </button>
              </div>
            </div>
          </>
        )}

        {chartModalTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
            onClick={() => setChartModalTarget(null)}
          >
            <div
              className="w-full max-w-4xl rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between gap-3">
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
      </div>
    </main>
  );
}
