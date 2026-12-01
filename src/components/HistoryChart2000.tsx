'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

interface HistoryPoint {
  date: string;
  currency_code?: string | null;
  close_price_local?: number | null;
  fx_local_per_usd?: number | null;
  close_price_usd?: number | null;
  shares_outstanding?: number | null;
  market_cap_local?: number | null;
  market_cap_usd?: number | null;
}

interface HistoryApiResponse {
  ticker: string;
  name?: string;
  currency?: string | null;
  count?: number;
  data?: HistoryPoint[];
}

type RangeKey = '1Y' | '5Y' | '10Y' | 'ALL';
type MetricMode = 'auto' | 'market_cap' | 'price';
type CurrencyMode = 'USD' | 'LOCAL';

const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: '1Y', label: '1년' },
  { key: '5Y', label: '5년' },
  { key: '10Y', label: '10년' },
  { key: 'ALL', label: '전체(2011~)' },
];

function getCutoffDate(range: RangeKey): string {
  if (range === 'ALL') return '2011-01-01';
  const now = new Date();
  const yearsBack = range === '1Y' ? 1 : range === '5Y' ? 5 : 10;
  now.setFullYear(now.getFullYear() - yearsBack);
  return now.toISOString().slice(0, 10);
}

function formatCompactValue(
  val: number,
  isMarketCap: boolean,
  currencyCode: string
): string {
  if (!Number.isFinite(val)) return '-';
  const prefix = currencyCode === 'USD' ? '$' : `${currencyCode} `;

  if (isMarketCap) {
    if (currencyCode === 'KRW') {
      if (Math.abs(val) >= 1e12) return `₩${(val / 1e12).toFixed(2)}조`;
      if (Math.abs(val) >= 1e8) return `₩${(val / 1e8).toFixed(0)}억`;
    }
    if (Math.abs(val) >= 1e12) return `${prefix}${(val / 1e12).toFixed(2)}T`;
    if (Math.abs(val) >= 1e9) return `${prefix}${(val / 1e9).toFixed(1)}B`;
    if (Math.abs(val) >= 1e6) return `${prefix}${(val / 1e6).toFixed(1)}M`;
  }

  return `${prefix}${val.toLocaleString('en-US', {
    minimumFractionDigits: Math.abs(val) < 1 ? 4 : 2,
    maximumFractionDigits: Math.abs(val) < 1 ? 4 : 2,
  })}`;
}

export default function HistoryChart2000({ ticker }: { ticker: string }) {
  const [points, setPoints] = useState<HistoryPoint[]>([]);
  const [companyCurrency, setCompanyCurrency] = useState<string>('USD');
  const [range, setRange] = useState<RangeKey>('ALL');
  const [metricMode, setMetricMode] = useState<MetricMode>('auto');
  const [currencyMode, setCurrencyMode] = useState<CurrencyMode>('USD');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const safeTicker = encodeURIComponent(ticker.trim().toUpperCase());
  const apiUrl = `/api/history/${safeTicker}`;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch(apiUrl, { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json()) as HistoryApiResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || `HTTP ${res.status}`);
        }
        return json;
      })
      .then((json) => {
        if (!active) return;
        setPoints(Array.isArray(json.data) ? json.data : []);
        const detectedCurr =
          (json.currency || json.data?.[0]?.currency_code || 'USD').toUpperCase();
        setCompanyCurrency(detectedCurr);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message || 'DB 히스토리 데이터를 불러오지 못했습니다.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [apiUrl]);

  const effectiveCurrency =
    currencyMode === 'LOCAL' && companyCurrency ? companyCurrency : 'USD';

  const { chartData, summary, activeMetric, fallbackNotice } = useMemo(() => {
    const cutoff = getCutoffDate(range);
    const inRange = points.filter(
      (p) => typeof p.date === 'string' && p.date >= cutoff
    );

    const isLocal = currencyMode === 'LOCAL';

    const mcapSeries = inRange
      .map((p) => {
        let val: number | null = null;
        if (isLocal) {
          if (typeof p.market_cap_local === 'number' && p.market_cap_local > 0) {
            val = p.market_cap_local;
          } else if (
            typeof p.market_cap_usd === 'number' &&
            p.market_cap_usd > 0 &&
            typeof p.fx_local_per_usd === 'number' &&
            p.fx_local_per_usd > 0
          ) {
            val = p.market_cap_usd * p.fx_local_per_usd;
          } else if (
            typeof p.close_price_local === 'number' &&
            p.close_price_local > 0 &&
            typeof p.shares_outstanding === 'number' &&
            p.shares_outstanding > 0
          ) {
            val = p.close_price_local * p.shares_outstanding;
          }
        } else if (typeof p.market_cap_usd === 'number' && p.market_cap_usd > 0) {
          val = p.market_cap_usd;
        }
        return { date: p.date, value: val };
      })
      .filter(
        (item): item is { date: string; value: number } =>
          typeof item.value === 'number' && Number.isFinite(item.value) && item.value > 0
      );

    const priceSeries = inRange
      .map((p) => {
        let val: number | null = null;
        if (isLocal) {
          if (typeof p.close_price_local === 'number' && p.close_price_local > 0) {
            val = p.close_price_local;
          } else if (
            typeof p.close_price_usd === 'number' &&
            p.close_price_usd > 0 &&
            typeof p.fx_local_per_usd === 'number' &&
            p.fx_local_per_usd > 0
          ) {
            val = p.close_price_usd * p.fx_local_per_usd;
          }
        } else if (typeof p.close_price_usd === 'number' && p.close_price_usd > 0) {
          val = p.close_price_usd;
        }
        return { date: p.date, value: val };
      })
      .filter(
        (item): item is { date: string; value: number } =>
          typeof item.value === 'number' && Number.isFinite(item.value) && item.value > 0
      );

    let chosenMetric: 'market_cap' | 'price' = 'market_cap';
    let valid = mcapSeries;
    let notice: string | null = null;

    if (metricMode === 'price') {
      chosenMetric = 'price';
      valid = priceSeries;
    } else if (metricMode === 'market_cap') {
      chosenMetric = 'market_cap';
      valid = mcapSeries;
    } else if (mcapSeries.length > 0) {
      chosenMetric = 'market_cap';
      valid = mcapSeries;
    } else if (priceSeries.length > 0) {
      chosenMetric = 'price';
      valid = priceSeries;
      notice = '시가총액(market_cap) 값이 없어 종가(close_price) 추이로 표시 중입니다.';
    }

    if (valid.length === 0) {
      return {
        chartData: [],
        summary: null,
        activeMetric: chosenMetric,
        fallbackNotice: notice,
      };
    }

    const firstVal = valid[0].value;
    const lastVal = valid[valid.length - 1].value;
    const changePct = firstVal > 0 ? ((lastVal - firstVal) / firstVal) * 100 : 0;
    let highVal = valid[0].value;
    let lowVal = valid[0].value;

    for (const item of valid) {
      if (item.value > highVal) highVal = item.value;
      if (item.value < lowVal) lowVal = item.value;
    }

    const step =
      range === 'ALL' && valid.length > 2500 ? Math.ceil(valid.length / 2000) : 1;
    const sampled =
      step === 1
        ? valid
        : valid.filter((_, idx) => idx % step === 0 || idx === valid.length - 1);

    return {
      chartData: sampled,
      summary: {
        latest: lastVal,
        changePct,
        high: highVal,
        low: lowVal,
      },
      activeMetric: chosenMetric,
      fallbackNotice: notice,
    };
  }, [points, range, metricMode, currencyMode]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-700 bg-slate-900 p-6 text-sm text-slate-300">
        {ticker} DB 히스토리 차트 로딩 중...
      </div>
    );
  }

  if (error || chartData.length === 0 || !summary) {
    return (
      <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-6 text-sm text-amber-200 space-y-2">
        <div>
          {error
            ? `${ticker} DB 조회 실패 (${error})`
            : `${ticker}의 선택 기간 DB 데이터가 아직 없습니다.`}
        </div>
        <div className="text-xs text-amber-300/80 break-all">
          API 경로: {apiUrl} · DB 조회 행 수: {points.length}개
        </div>
      </div>
    );
  }

  const isMarketCap = activeMetric === 'market_cap';
  const isPositive = summary.changePct >= 0;

  return (
    <div className="w-full rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-slate-500">
            {isMarketCap ? '시가총액 추이' : '종가 추이'} ({effectiveCurrency}) · Supabase DB
          </div>
          <div className="mt-0.5 flex items-baseline gap-2.5">
            <span className="text-2xl font-bold text-slate-900">
              {formatCompactValue(summary.latest, isMarketCap, effectiveCurrency)}
            </span>
            <span
              className={`text-sm font-semibold ${
                isPositive ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {isPositive ? '▲' : '▼'} {Math.abs(summary.changePct).toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {companyCurrency !== 'USD' && (
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setCurrencyMode('USD')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                  currencyMode === 'USD'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                USD
              </button>
              <button
                type="button"
                onClick={() => setCurrencyMode('LOCAL')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                  currencyMode === 'LOCAL'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {companyCurrency}
              </button>
            </div>
          )}

          <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMetricMode('auto')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                metricMode === 'auto'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              자동
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('market_cap')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                metricMode === 'market_cap'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              시가총액
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('price')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                metricMode === 'price'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              주가
            </button>
          </div>

          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setRange(opt.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  range === opt.key
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {fallbackNotice && (
        <div className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
          {fallbackNotice}
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-4 border-y border-slate-100 py-2 text-xs text-slate-500">
        <span>
          기간 최고:{' '}
          <strong className="text-slate-700">
            {formatCompactValue(summary.high, isMarketCap, effectiveCurrency)}
          </strong>
        </span>
        <span>
          기간 최저:{' '}
          <strong className="text-slate-700">
            {formatCompactValue(summary.low, isMarketCap, effectiveCurrency)}
          </strong>
        </span>
      </div>

      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={48} />
            <YAxis
              tick={{ fontSize: 11 }}
              domain={['auto', 'auto']}
              tickFormatter={(v) =>
                formatCompactValue(Number(v), isMarketCap, effectiveCurrency)
              }
              width={86}
            />
            <Tooltip
              formatter={(val: unknown) => [
                formatCompactValue(Number(val), isMarketCap, effectiveCurrency),
                isMarketCap ? '시가총액' : '종가',
              ]}
              labelFormatter={(label) => `날짜: ${label}`}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke={isPositive ? '#059669' : '#e11d48'}
              fill={isPositive ? '#6ee7b7' : '#fda4af'}
              fillOpacity={0.22}
              strokeWidth={2}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
