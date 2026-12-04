'use client';

import { useEffect, useMemo, useState } from 'react';

interface RankingItem {
  rank: number;
  ticker: string;
  name: string;
  asset_type: 'STOCK' | 'ETF' | 'CRYPTO' | string;
  country_code: string;
  logo_path?: string | null;
  market_cap_usd: number;
  price_usd: number;
  change_pct: number;
  sparkline_30d?: number[];
}

interface DailySnapshot {
  date: string;
  total_assets: number;
  total_market_cap_usd: number;
  fx_rates?: Record<string, number>;
  rankings: RankingItem[];
}

type CurrencyCode = 'USD' | 'KRW' | 'EUR' | 'JPY' | 'CNY';

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  KRW: '₩',
  EUR: '€',
  JPY: '¥',
  CNY: '¥',
};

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
  AR: 'Argentina',
  GR: 'Greece',
  AT: 'Austria',
  PL: 'Poland',
  TW: 'Taiwan',
  HK: 'Hong Kong',
  SA: 'Saudi Arabia',
  ID: 'Indonesia',
  MX: 'Mexico',
  ES: 'Spain',
  IT: 'Italy',
  KY: 'Cayman Islands',
  AE: 'United Arab Emirates',
  BE: 'Belgium',
  FI: 'Finland',
  TH: 'Thailand',
  VN: 'Vietnam',
  NZ: 'New Zealand',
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
    keywords: ['retail', 'store', 'walmart', 'costco', 'home depot', 'amazon', 'alibaba', 'pdd', 'jd.com', 'mercado libre', 'ikea', 'fast retailing', 'inditex'],
  },
  {
    label: 'Oil & Gas',
    keywords: ['oil', 'gas', 'energy', 'petroleum', 'exxon', 'chevron', 'shell', 'totalenergies', 'conocophillips', 'petrochina', 'sinopec', 'aramco', 'equinor'],
  },
];

const CATEGORIES = ['All Categories', ...CATEGORY_RULES.map((r) => r.label)];

const DEFAULT_R2_PUBLIC_URL =
  'https://pub-abab619513474306a997568b43202499.r2.dev';

function getCountryLabel(code?: string | null): string {
  const norm = String(code || '').trim().toUpperCase();
  if (!norm) return 'Unknown';
  return COUNTRY_NAMES[norm] || norm;
}

function matchCategory(item: RankingItem, selectedCategory: string): boolean {
  if (!selectedCategory || selectedCategory === 'All Categories') return true;
  const rule = CATEGORY_RULES.find((r) => r.label === selectedCategory);
  if (!rule) return true;

  const atype = String(item.asset_type || '').toUpperCase();
  if (rule.assetTypes && rule.assetTypes.includes(atype)) return true;

  const haystack = `${String(item.name || '')} ${String(item.ticker || '')}`.toLowerCase();
  return rule.keywords.some((kw) => haystack.includes(kw));
}

function getR2BaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_R2_BASE_URL ||
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
    process.env.NEXT_PUBLIC_R2_URL ||
    DEFAULT_R2_PUBLIC_URL;
  return raw.trim().replace(/\/$/, '') || DEFAULT_R2_PUBLIC_URL;
}

function getLatestSnapshotUrl(): string {
  return `${getR2BaseUrl()}/snapshots/rankings/latest.json?t=${Date.now()}`;
}

function getDateSnapshotUrl(dateStr: string): string {
  return `${getR2BaseUrl()}/snapshots/rankings/${encodeURIComponent(dateStr)}.json?t=${Date.now()}`;
}

function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function convertFromUsd(
  amountUsd: number,
  currency: CurrencyCode,
  fxRates: Record<string, number>
): number {
  if (currency === 'USD') return amountUsd;
  const usdPerUnit = fxRates?.[currency];
  if (!usdPerUnit || usdPerUnit <= 0) return amountUsd;
  return amountUsd / usdPerUnit;
}

function formatMarketCap(
  amountUsd: number,
  currency: CurrencyCode,
  fxRates: Record<string, number>
): string {
  const val = convertFromUsd(amountUsd, currency, fxRates);
  const sym = CURRENCY_SYMBOLS[currency];

  if (currency === 'KRW') {
    const jo = val / 1e12;
    if (jo >= 1) return `${sym}${jo.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}조`;
    const eok = val / 1e8;
    return `${sym}${eok.toLocaleString('ko-KR', { maximumFractionDigits: 0 })}억`;
  }

  if (val >= 1e12) return `${sym}${(val / 1e12).toFixed(3)} T`;
  if (val >= 1e9) return `${sym}${(val / 1e9).toFixed(2)} B`;
  if (val >= 1e6) return `${sym}${(val / 1e6).toFixed(2)} M`;
  return `${sym}${val.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function formatPrice(
  priceUsd: number,
  currency: CurrencyCode,
  fxRates: Record<string, number>
): string {
  const val = convertFromUsd(priceUsd, currency, fxRates);
  const sym = CURRENCY_SYMBOLS[currency];

  if (currency === 'KRW' || currency === 'JPY') {
    return `${sym}${Math.round(val).toLocaleString('en-US')}`;
  }
  return `${sym}${val.toLocaleString('en-US', {
    minimumFractionDigits: val < 1 ? 4 : 2,
    maximumFractionDigits: val < 1 ? 4 : 2,
  })}`;
}

function Sparkline({ data, positive }: { data?: number[]; positive: boolean }) {
  if (!data || data.length < 2) {
    return <span className="text-xs text-slate-400">-</span>;
  }

  const width = 108;
  const height = 32;
  const padding = 2;

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const points = data
    .map((val, idx) => {
      const x = padding + (idx / (data.length - 1)) * (width - padding * 2);
      const y = height - padding - ((val - min) / range) * (height - padding * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} className="overflow-visible inline-block">
      <polyline
        fill="none"
        stroke={positive ? '#10b981' : '#ef4444'}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export default function HomePage() {
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [snapshot, setSnapshot] = useState<DailySnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [assetFilter, setAssetFilter] = useState<'ALL' | 'STOCK' | 'ETF' | 'CRYPTO'>('ALL');
  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('All Categories');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const pageSize = 100;

  useEffect(() => {
    let cancelled = false;
    async function loadSnapshot() {
      setLoading(true);
      setError(null);
      try {
        const url = selectedDate ? getDateSnapshotUrl(selectedDate) : getLatestSnapshotUrl();
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) {
          throw new Error(
            selectedDate
              ? `해당 날짜(${selectedDate})의 스냅샷 데이터가 없습니다.`
              : `최신 스냅샷 데이터를 불러오지 못했습니다 (${res.status}).`
          );
        }
        const data: DailySnapshot = await res.json();
        if (!cancelled) {
          setSnapshot(data);
          if (!selectedDate && data.date) {
            setSelectedDate(data.date);
          }
          setPage(1);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '데이터를 불러오지 못했습니다.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadSnapshot();
    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  const rankings = snapshot?.rankings ?? [];
  const fxRates = snapshot?.fx_rates || { USD: 1 };

  // 국가별 종목 수 및 시가총액 합계 단일 집계
  const countryOptions = useMemo(() => {
    const map = new Map<string, { code: string; label: string; count: number; marketCapUsd: number }>();

    for (const item of rankings) {
      if (assetFilter !== 'ALL' && item.asset_type !== assetFilter) continue;
      if (!matchCategory(item, selectedCategory)) continue;

      const code = String(item.country_code || '').trim().toUpperCase();
      if (!code || code === 'GLOBAL') continue;

      const prev = map.get(code) || {
        code,
        label: getCountryLabel(code),
        count: 0,
        marketCapUsd: 0,
      };
      prev.count += 1;
      prev.marketCapUsd += Number(item.market_cap_usd || 0);
      map.set(code, prev);
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (b.marketCapUsd !== a.marketCapUsd) return b.marketCapUsd - a.marketCapUsd;
      return a.label.localeCompare(b.label);
    });
  }, [rankings, assetFilter, selectedCategory]);

  const filteredRankings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const targetCountry = String(selectedCountry || '').trim().toUpperCase();

    return rankings.filter((item) => {
      if (assetFilter !== 'ALL' && item.asset_type !== assetFilter) return false;
      if (!matchCategory(item, selectedCategory)) return false;

      if (targetCountry && targetCountry !== 'ALL') {
        const cCode = String(item.country_code || '').trim().toUpperCase();
        if (cCode !== targetCountry) return false;
      }

      if (!q) return true;
      return (
        String(item.ticker || '').toLowerCase().includes(q) ||
        String(item.name || '').toLowerCase().includes(q) ||
        getCountryLabel(item.country_code).toLowerCase().includes(q)
      );
    });
  }, [rankings, assetFilter, selectedCategory, selectedCountry, searchQuery]);

  const displayedMarketCapUsd = useMemo(() => {
    return filteredRankings.reduce((acc, cur) => acc + Number(cur.market_cap_usd || 0), 0);
  }, [filteredRankings]);

  const totalPages = Math.max(1, Math.ceil(filteredRankings.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRankings.slice(start, start + pageSize);
  }, [filteredRankings, page]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <span>🌍 Global MarketCap Tracker</span>
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                LIVE
              </span>
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              글로벌 주식 · ETF · 암호화폐 통합 시가총액 순위 및 히스토리
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-slate-800 p-1 border border-slate-700">
              {(['USD', 'KRW', 'EUR', 'JPY', 'CNY'] as CurrencyCode[]).map((curr) => (
                <button
                  key={curr}
                  onClick={() => setCurrency(curr)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                    currency === curr
                      ? 'bg-indigo-600 text-white shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {curr}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1">
              <span className="text-xs text-slate-400">📅 기준일</span>
              <input
                type="date"
                value={selectedDate || getTodayUtcDate()}
                max={getTodayUtcDate()}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-medium text-white focus:outline-none"
              />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
            <div className="text-xs text-slate-400">
              {selectedCountry !== 'ALL'
                ? `${getCountryLabel(selectedCountry)} 합산 시가총액 (${currency})`
                : `필터 적용 시가총액 합계 (${currency})`}
            </div>
            <div className="text-2xl font-bold text-white mt-1">
              {snapshot
                ? formatMarketCap(displayedMarketCapUsd, currency, fxRates)
                : loading
                ? '계산 중...'
                : '-'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
            <div className="text-xs text-slate-400">표시 자산 수</div>
            <div className="text-2xl font-bold text-white mt-1">
              {snapshot ? `${filteredRankings.length.toLocaleString()} 개` : '-'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
            <div className="text-xs text-slate-400">스냅샷 기준일자 (UTC)</div>
            <div className="text-2xl font-bold text-indigo-400 mt-1">
              {snapshot?.date || selectedDate || '-'}
            </div>
          </div>
        </section>

        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'ALL', label: '전체 자산' },
                { id: 'STOCK', label: '주식 (Stocks)' },
                { id: 'ETF', label: 'ETF' },
                { id: 'CRYPTO', label: '암호화폐 (Crypto)' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setAssetFilter(tab.id as typeof assetFilter);
                    setSelectedCountry('ALL');
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    assetFilter === tab.id
                      ? 'bg-slate-100 text-slate-900 border-slate-100'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              aria-label="By country"
              value={selectedCountry}
              onChange={(e) => {
                setSelectedCountry(e.target.value);
                setPage(1);
              }}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="ALL">
                By country ({rankings.length.toLocaleString()} ·{' '}
                {formatMarketCap(
                  rankings.reduce((acc, cur) => acc + Number(cur.market_cap_usd || 0), 0),
                  currency,
                  fxRates
                )}
                )
              </option>
              {countryOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label} ({c.count.toLocaleString()} ·{' '}
                  {formatMarketCap(c.marketCapUsd, currency, fxRates)})
                </option>
              ))}
            </select>

            <select
              aria-label="By category"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-indigo-500"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full lg:w-72">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="종목명, 티커(AAPL, BTC), 국가 검색..."
              className="w-full rounded-lg bg-slate-900 border border-slate-800 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-2 text-xs text-slate-400 hover:text-white"
              >
                ✕
              </button>
            )}
          </div>
        </section>

        <section className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden shadow-xl">
          {loading ? (
            <div className="py-20 text-center text-sm text-slate-400">
              스냅샷 데이터를 불러오는 중입니다...
            </div>
          ) : error ? (
            <div className="py-16 text-center space-y-3 px-4">
              <p className="text-sm text-rose-400">{error}</p>
              <button
                onClick={() => setSelectedDate('')}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                최신 스냅샷으로 돌아가기
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/90 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-3.5 px-4 w-16 text-center">순위</th>
                    <th className="py-3.5 px-4">자산명 / 티커</th>
                    <th className="py-3.5 px-4 text-right">시가총액 ({currency})</th>
                    <th className="py-3.5 px-4 text-right">현재가 ({currency})</th>
                    <th className="py-3.5 px-4 text-right">24h 등락</th>
                    <th className="py-3.5 px-4 text-center hidden md:table-cell">국가</th>
                    <th className="py-3.5 px-4 text-right hidden sm:table-cell">최근 30일 추이</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-sm">
                  {paginatedRows.map((item, idx) => {
                    const chg = Number(item.change_pct || 0);
                    const isPos = chg >= 0;
                    const displayRank = (page - 1) * pageSize + idx + 1;
                    return (
                      <tr
                        key={`${item.asset_type}-${item.ticker}-${displayRank}`}
                        className="hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 px-4 text-center font-semibold text-slate-300">
                          {displayRank}
                        </td>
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
                              <div className="font-semibold text-white leading-tight">
                                {item.name}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-xs font-mono text-slate-400">
                                  {item.ticker}
                                </span>
                                <span
                                  className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                                    item.asset_type === 'CRYPTO'
                                      ? 'bg-amber-500/15 text-amber-400'
                                      : item.asset_type === 'ETF'
                                      ? 'bg-sky-500/15 text-sky-400'
                                      : 'bg-slate-800 text-slate-400'
                                  }`}
                                >
                                  {item.asset_type}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-semibold text-white tabular-nums">
                          {formatMarketCap(item.market_cap_usd, currency, fxRates)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-slate-200 tabular-nums">
                          {formatPrice(item.price_usd, currency, fxRates)}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-medium tabular-nums ${
                            isPos ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isPos ? `+${chg.toFixed(2)}%` : `${chg.toFixed(2)}%`}
                        </td>
                        <td className="py-3.5 px-4 text-center text-xs text-slate-300 hidden md:table-cell">
                          {getCountryLabel(item.country_code)}
                        </td>
                        <td className="py-3.5 px-4 text-right hidden sm:table-cell">
                          <Sparkline data={item.sparkline_30d} positive={isPos} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {!loading && !error && filteredRankings.length > 0 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800 bg-slate-900/60 text-xs text-slate-400">
              <span>
                총 {filteredRankings.length.toLocaleString()}개 중{' '}
                {(page - 1) * pageSize + 1}–
                {Math.min(page * pageSize, filteredRankings.length)}위 표시
              </span>
              <div className="flex items-center gap-2">
                <button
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
      </main>
    </div>
  );
}
