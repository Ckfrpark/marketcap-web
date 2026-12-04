'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

type AssetType = 'STOCK' | 'ETF' | 'CRYPTO';
type CurrencyCode = 'USD' | 'KRW';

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
}

interface DailySnapshot {
  date: string;
  total_assets: number;
  total_market_cap_usd: number;
  fx_rates?: Record<string, number>;
  rankings: RankingItem[];
}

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
  TH: 'Thailand',
  MY: 'Malaysia',
  SG: 'Singapore',
};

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

function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getKrwMultiplier(fxRates: Record<string, number> | undefined): number {
  const raw = Number(fxRates?.KRW);
  if (!Number.isFinite(raw) || raw <= 0) {
    return DEFAULT_KRW_PER_USD;
  }
  // fx_rates["KRW"]가 1 KRW당 USD(예: ~0.00071)인 경우 역산해 1 USD당 KRW로 변환
  if (raw < 1) {
    return 1 / raw;
  }
  return raw;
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

function formatMarketCap(
  amountUsd: number,
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): string {
  const converted = convertUsdToCurrency(amountUsd, currency, fxRates);

  if (currency === 'KRW') {
    const jo = converted / 1_000_000_000_000;
    if (Math.abs(jo) >= 1) {
      return `₩${jo.toLocaleString('ko-KR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })}조`;
    }
    const eok = converted / 100_000_000;
    return `₩${Math.round(eok).toLocaleString('ko-KR')}억`;
  }

  const bil = converted / 1e9;
  if (!Number.isFinite(bil)) return '$0.0 bil';
  if (Math.abs(bil) >= 1000) {
    return `$${(bil / 1000).toFixed(2)} tril`;
  }
  if (Math.abs(bil) >= 10) {
    return `$${Math.round(bil).toLocaleString('en-US')} bil`;
  }
  return `$${bil.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} bil`;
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

function getCountryLabel(code?: string): string {
  const norm = String(code || '').trim().toUpperCase();
  if (!norm || norm === 'GLOBAL') return '-';
  return COUNTRY_NAMES[norm] || norm;
}

function matchCategory(item: RankingItem, selectedCategory: string): boolean {
  if (!selectedCategory || selectedCategory === 'All Categories') return true;
  const atype = String(item.asset_type || '').toUpperCase();
  if (selectedCategory === 'Exchange Traded Fund') return atype === 'ETF';
  if (selectedCategory === 'Cryptocurrency') return atype === 'CRYPTO';

  const text = `${item.sector || ''} ${item.industry || ''} ${item.name || ''}`.toLowerCase();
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
  const [category, setCategory] = useState<string>('All Categories');
  const [country, setCountry] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');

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

  const countryOptions = useMemo(() => {
    const map = new Map<string, { code: string; label: string; count: number; mcapUsd: number }>();
    for (const item of snapshot?.rankings || []) {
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
  }, [snapshot]);

  const filteredItems = useMemo(() => {
    const list = snapshot?.rankings || [];
    const q = search.trim().toLowerCase();
    return list.filter((item) => {
      if (assetFilter !== 'ALL' && item.asset_type !== assetFilter) {
        return false;
      }
      if (!matchCategory(item, category)) {
        return false;
      }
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
  }, [snapshot, assetFilter, category, country, search]);

  const totalMarketCapDisplay = useMemo(() => {
    const sumUsd = filteredItems.reduce(
      (acc, cur) => acc + Number(cur.market_cap_usd || 0),
      0
    );
    return formatMarketCap(sumUsd, currency, snapshot?.fx_rates);
  }, [filteredItems, currency, snapshot?.fx_rates]);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 px-4 py-6 md:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white">
              Global MarketCap
            </h1>
            <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs font-semibold text-emerald-400">
              LIVE
            </span>
            <select
              aria-label="Ranking by categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All Categories' ? 'Ranking by categories' : cat}
                </option>
              ))}
            </select>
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
            <p className="text-xs text-slate-400">합산 시가총액 ({currency})</p>
            <p className="mt-2 text-2xl md:text-3xl font-bold text-white">
              {totalMarketCapDisplay}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <p className="text-xs text-slate-400">집계 자산 수</p>
            <p className="mt-2 text-2xl md:text-3xl font-bold text-white">
              {filteredItems.length.toLocaleString('en-US')} 개
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <p className="text-xs text-slate-400">스냅샷 기준일자 (UTC)</p>
            <p className="mt-2 text-2xl md:text-3xl font-bold text-indigo-400">
              {snapshot?.date || selectedDate || '-'}
            </p>
          </div>
        </section>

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

            <select
              aria-label="By country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">
                By country ({(snapshot?.rankings || []).length.toLocaleString('en-US')})
              </option>
              {countryOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label} ({c.count.toLocaleString('en-US')} ·{' '}
                  {formatMarketCap(c.mcapUsd, currency, snapshot?.fx_rates)})
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="종목명 또는 티커 검색..."
            className="w-full sm:w-64 rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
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
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <th className="py-3.5 px-4 w-14">#</th>
                <th className="py-3.5 px-4">자산명</th>
                <th className="py-3.5 px-4">국가</th>
                <th className="py-3.5 px-4 text-right">주가</th>
                <th className="py-3.5 px-4 text-right">시가총액 ({currency})</th>
                <th className="py-3.5 px-4 text-right">24h</th>
                <th className="py-3.5 px-4 text-right">30d</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    데이터를 불러오는 중입니다...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    조건에 맞는 자산이 없습니다.
                  </td>
                </tr>
              ) : (
                filteredItems.slice(0, 200).map((item, idx) => {
                  const pos = Number(item.change_pct || 0) >= 0;
                  return (
                    <tr
                      key={`${item.asset_type}-${item.ticker}-${idx}`}
                      className="hover:bg-slate-800/40 transition"
                    >
                      <td className="py-3.5 px-4 text-slate-400">{idx + 1}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-white">{item.name}</div>
                        <div className="text-xs text-slate-400">{item.ticker}</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300">
                        {getCountryLabel(item.country_code)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-slate-200">
                        {formatPrice(item.price_usd, currency, snapshot?.fx_rates)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-white">
                        {formatMarketCap(
                          item.market_cap_usd,
                          currency,
                          snapshot?.fx_rates
                        )}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-medium ${
                          pos ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {pos ? '+' : ''}
                        {Number(item.change_pct || 0).toFixed(2)}%
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Sparkline data={item.sparkline_30d || []} positive={pos} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
