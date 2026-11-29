'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

interface RankingAsset {
  ticker?: string;
  name?: string;
  asset_type?: string;
  country_code?: string | null;
}

interface LatestSnapshot {
  date?: string;
  rankings?: RankingAsset[];
}

interface FxPoint {
  date: string;
  rate: number; // 1 USD = rate local currency
}

type RangeKey = 'ALL' | '10Y' | '5Y' | '1Y';

interface CurrencyGroupMeta {
  currency: string;
  label: string;
  pair: string;
  countries: string[];
  fallbackRate: number;
}

const R2_BASE_URL = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
  process.env.NEXT_PUBLIC_LATEST_SNAPSHOT_URL?.replace(/\/snapshots\/rankings\/latest\.json$/, '') ||
  ''
).replace(/\/$/, '');

const COUNTRY_TO_CURRENCY: Record<string, string> = {
  US: 'USD',
  CN: 'CNY',
  JP: 'JPY',
  IN: 'INR',
  CA: 'CAD',
  KR: 'KRW',
  GB: 'GBP',
  UK: 'GBP',
  TW: 'TWD',
  CH: 'CHF',
  FR: 'EUR',
  DE: 'EUR',
  IT: 'EUR',
  ES: 'EUR',
  IE: 'EUR',
  NL: 'EUR',
  BE: 'EUR',
  FI: 'EUR',
  PT: 'EUR',
  AT: 'EUR',
  GR: 'EUR',
  HK: 'HKD',
  AU: 'AUD',
  SE: 'SEK',
  SA: 'SAR',
  MY: 'MYR',
  DK: 'DKK',
  BR: 'BRL',
  IL: 'ILS',
  SG: 'SGD',
  ZA: 'ZAR',
  TH: 'THB',
  MX: 'MXN',
  NO: 'NOK',
  PL: 'PLN',
};

const COUNTRY_DISPLAY_NAMES: Record<string, string> = {
  US: 'United States',
  CN: 'China',
  JP: 'Japan',
  IN: 'India',
  CA: 'Canada',
  KR: 'South Korea',
  GB: 'United Kingdom',
  UK: 'United Kingdom',
  TW: 'Taiwan',
  CH: 'Switzerland',
  FR: 'France',
  DE: 'Germany',
  IT: 'Italy',
  ES: 'Spain',
  IE: 'Ireland',
  NL: 'Netherlands',
  BE: 'Belgium',
  FI: 'Finland',
  PT: 'Portugal',
  AT: 'Austria',
  GR: 'Greece',
  HK: 'Hong Kong',
  AU: 'Australia',
  SE: 'Sweden',
  SA: 'Saudi Arabia',
  MY: 'Malaysia',
  DK: 'Denmark',
  BR: 'Brazil',
  IL: 'Israel',
  SG: 'Singapore',
  ZA: 'South Africa',
  TH: 'Thailand',
  MX: 'Mexico',
  NO: 'Norway',
  PL: 'Poland',
};

const CURRENCY_META: Record<string, { label: string; fallbackRate: number }> = {
  USD: { label: 'United States', fallbackRate: 1.0 },
  EUR: { label: 'Eurozone (France, Germany, Italy, Spain 등)', fallbackRate: 0.92 },
  CNY: { label: 'China', fallbackRate: 7.2 },
  JPY: { label: 'Japan', fallbackRate: 155.0 },
  INR: { label: 'India', fallbackRate: 84.5 },
  CAD: { label: 'Canada', fallbackRate: 1.4 },
  KRW: { label: 'South Korea', fallbackRate: 1400.0 },
  GBP: { label: 'United Kingdom', fallbackRate: 0.79 },
  TWD: { label: 'Taiwan', fallbackRate: 32.5 },
  CHF: { label: 'Switzerland', fallbackRate: 0.88 },
  HKD: { label: 'Hong Kong', fallbackRate: 7.8 },
  AUD: { label: 'Australia', fallbackRate: 1.53 },
  SEK: { label: 'Sweden', fallbackRate: 10.8 },
  SAR: { label: 'Saudi Arabia', fallbackRate: 3.75 },
  MYR: { label: 'Malaysia', fallbackRate: 4.45 },
  DKK: { label: 'Denmark', fallbackRate: 6.88 },
  BRL: { label: 'Brazil', fallbackRate: 5.8 },
  ILS: { label: 'Israel', fallbackRate: 3.7 },
  SGD: { label: 'Singapore', fallbackRate: 1.34 },
  ZAR: { label: 'South Africa', fallbackRate: 18.0 },
  THB: { label: 'Thailand', fallbackRate: 34.0 },
  MXN: { label: 'Mexico', fallbackRate: 19.65 },
  NOK: { label: 'Norway', fallbackRate: 11.0 },
  PLN: { label: 'Poland', fallbackRate: 4.0 },
};

function FxLineChart({ points }: { points: FxPoint[] }) {
  if (!points.length) {
    return (
      <div className="flex h-80 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/40 text-sm text-slate-400">
        표시할 환율 데이터가 없습니다.
      </div>
    );
  }

  const width = 960;
  const height = 340;
  const padLeft = 72;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 42;

  const values = points.map((p) => p.rate);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal || 1;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const coords = points.map((p, i) => {
    const x = padLeft + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
    const y = padTop + plotH - ((p.rate - minVal) / span) * plotH;
    return { x, y, ...p };
  });

  const pathD = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaD = `${pathD} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = minVal + span * t;
    const y = padTop + plotH - t * plotH;
    return { val, y };
  });

  const firstDate = coords[0]?.date || '2000-01-01';
  const midDate = coords[Math.floor(coords.length / 2)]?.date || '';
  const lastDate = coords[coords.length - 1]?.date || '';

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-80 w-full min-w-[640px]">
        <defs>
          <linearGradient id="fxAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((tick, idx) => (
          <g key={idx}>
            <line
              x1={padLeft}
              y1={tick.y}
              x2={width - padRight}
              y2={tick.y}
              stroke="#1e293b"
              strokeDasharray="4 4"
            />
            <text
              x={padLeft - 10}
              y={tick.y + 4}
              textAnchor="end"
              fill="#94a3b8"
              fontSize="11"
            >
              {tick.val >= 100 ? tick.val.toFixed(0) : tick.val.toFixed(3)}
            </text>
          </g>
        ))}

        <path d={areaD} fill="url(#fxAreaGrad)" />
        <path
          d={pathD}
          fill="none"
          stroke="#818cf8"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <text x={padLeft} y={height - 12} fill="#94a3b8" fontSize="11">
          {firstDate}
        </text>
        <text x={padLeft + plotW / 2} y={height - 12} textAnchor="middle" fill="#94a3b8" fontSize="11">
          {midDate}
        </text>
        <text x={width - padRight} y={height - 12} textAnchor="end" fill="#94a3b8" fontSize="11">
          {lastDate}
        </text>
      </svg>
    </div>
  );
}

export default function FxRatesPage() {
  const [snapshot, setSnapshot] = useState<LatestSnapshot | null>(null);
  const [selectedCurrency, setSelectedCurrency] = useState<string>('EUR');
  const [range, setRange] = useState<RangeKey>('ALL');
  const [fxSeries, setFxSeries] = useState<FxPoint[]>([]);
  const [loadingSeries, setLoadingSeries] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const base = R2_BASE_URL || '';
    fetch(`${base}/snapshots/rankings/latest.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: LatestSnapshot | null) => {
        if (active && data) setSnapshot(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // 같은 통화(특히 EUR: France, Germany, Italy, Spain 등)를 쓰는 국가를 하나로 그룹핑
  const currencyGroups = useMemo(() => {
    const assetCountsByCurrency: Record<string, number> = {};
    const countriesByCurrency: Record<string, Set<string>> = {};

    for (const row of snapshot?.rankings || []) {
      const rawCode = String(row.country_code || '').trim().toUpperCase();
      if (!rawCode || rawCode === 'GLOBAL') continue;
      const mappedCurr = COUNTRY_TO_CURRENCY[rawCode];
      if (!mappedCurr) continue;

      assetCountsByCurrency[mappedCurr] = (assetCountsByCurrency[mappedCurr] || 0) + 1;
      if (!countriesByCurrency[mappedCurr]) {
        countriesByCurrency[mappedCurr] = new Set<string>();
      }
      countriesByCurrency[mappedCurr].add(COUNTRY_DISPLAY_NAMES[rawCode] || rawCode);
    }

    const keys = Array.from(
      new Set([
        ...Object.keys(CURRENCY_META),
        ...Object.keys(assetCountsByCurrency),
      ])
    ).filter((curr) => curr !== 'USD');

    const groups: (CurrencyGroupMeta & { assetCount: number })[] = keys.map((curr) => {
      const meta = CURRENCY_META[curr] || { label: curr, fallbackRate: 1 };
      const countryNames = Array.from(countriesByCurrency[curr] || []);
      return {
        currency: curr,
        label: curr === 'EUR' ? 'Eurozone (EUR)' : `${meta.label} (${curr})`,
        pair: `USD/${curr}`,
        countries: countryNames,
        fallbackRate: meta.fallbackRate,
        assetCount: assetCountsByCurrency[curr] || 0,
      };
    });

    return groups.sort((a, b) => {
      if (a.currency === 'EUR') return -1;
      if (b.currency === 'EUR') return 1;
      return b.assetCount - a.assetCount || a.label.localeCompare(b.label);
    });
  }, [snapshot]);

  const activeGroup = useMemo(() => {
    return (
      currencyGroups.find((g) => g.currency === selectedCurrency) || {
        currency: selectedCurrency,
        label:
          selectedCurrency === 'EUR'
            ? 'Eurozone (EUR)'
            : `${CURRENCY_META[selectedCurrency]?.label || selectedCurrency} (${selectedCurrency})`,
        pair: `USD/${selectedCurrency}`,
        countries: [],
        fallbackRate: CURRENCY_META[selectedCurrency]?.fallbackRate || 1,
        assetCount: 0,
      }
    );
  }, [currencyGroups, selectedCurrency]);

  useEffect(() => {
    let active = true;
    setLoadingSeries(true);
    setFxSeries([]);
    const base = R2_BASE_URL || '';

    fetch(`${base}/snapshots/fx/${activeGroup.currency}_2000.json?t=${Date.now()}`, {
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data && Array.isArray(data.series)) {
          const parsed = data.series
            .filter(
              (item: { date?: string; rate?: number }) =>
                item.date &&
                String(item.date) >= '2000-01-01' &&
                Number.isFinite(Number(item.rate)) &&
                Number(item.rate) > 0
            )
            .map((item: { date: string; rate: number }) => ({
              date: String(item.date),
              rate: Number(item.rate),
            }))
            .sort((a: FxPoint, b: FxPoint) => a.date.localeCompare(b.date));
          setFxSeries(parsed);
        } else {
          setFxSeries([]);
        }
      })
      .catch(() => {
        if (active) setFxSeries([]);
      })
      .finally(() => {
        if (active) setLoadingSeries(false);
      });

    return () => {
      active = false;
    };
  }, [activeGroup.currency]);

  const filteredSeries = useMemo(() => {
    if (range === 'ALL') return fxSeries;
    const years = range === '10Y' ? 10 : range === '5Y' ? 5 : 1;
    const cutoff = new Date();
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - years);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    return fxSeries.filter((p) => p.date >= cutoffStr);
  }, [fxSeries, range]);

  const latestPoint = filteredSeries[filteredSeries.length - 1];
  const firstPoint = filteredSeries[0];
  const changePct =
    firstPoint && latestPoint && firstPoint.rate > 0
      ? ((latestPoint.rate - firstPoint.rate) / firstPoint.rate) * 100
      : 0;

  return (
    <main className="min-h-screen bg-[#070b14] text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-3 text-xs text-indigo-400">
              <Link href="/" className="hover:underline">
                ← 글로벌 시총 랭킹으로 돌아가기
              </Link>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              국가별 환율 추이 (2000-01-01 ~ 현재)
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              통화 기준 시계열 차트 (EUR 사용 국가는 하나의 그래프로 통합 표시)
            </p>
          </div>

          <div className="flex items-center gap-2">
            {(['ALL', '10Y', '5Y', '1Y'] as RangeKey[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  range === r
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {r === 'ALL' ? '2000~현재' : r}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-6 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            통화 선택 (EUR 국가 통합)
          </div>
          <div className="flex flex-wrap gap-2">
            {currencyGroups.map((group) => {
              const active = group.currency === selectedCurrency;
              return (
                <button
                  key={group.currency}
                  type="button"
                  onClick={() => setSelectedCurrency(group.currency)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-white font-semibold text-slate-950'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {group.label}
                  {group.assetCount > 0 ? ` · ${group.assetCount}` : ''}
                </button>
              );
            })}
          </div>

          {activeGroup.currency === 'EUR' && activeGroup.countries.length > 0 && (
            <p className="mt-3 text-xs text-slate-400">
              통합 대상 EUR 국가: {activeGroup.countries.join(', ')}
            </p>
          )}
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="text-xs text-slate-400">선택 통화 / 페어</div>
            <div className="mt-1 text-lg font-bold text-white">
              {activeGroup.label} · {activeGroup.pair}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="text-xs text-slate-400">최근 환율 ({latestPoint?.date || '-'})</div>
            <div className="mt-1 text-lg font-bold text-indigo-300">
              {latestPoint
                ? `${latestPoint.rate.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${activeGroup.currency}`
                : '-'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="text-xs text-slate-400">선택 구간 변동률</div>
            <div
              className={`mt-1 text-lg font-bold ${
                changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {`${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%`}
            </div>
          </div>
        </div>

        {loadingSeries ? (
          <div className="flex h-80 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/40 text-sm text-slate-400">
            환율 시계열 데이터를 불러오는 중입니다...
          </div>
        ) : (
          <FxLineChart points={filteredSeries} />
        )}
      </div>
    </main>
  );
}
