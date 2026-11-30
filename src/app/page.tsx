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

const DEFAULT_R2_BASE_URL =
  'https://pub-abab619513474306a997568b43202499.r2.dev';

const R2_BASE_URL = (
  process.env.NEXT_PUBLIC_R2_BASE_URL || DEFAULT_R2_BASE_URL
).replace(/\/+$/, '');

const CURRENCY_BUTTONS: CurrencyCode[] = ['USD', 'KRW', 'EUR', 'JPY', 'CNY'];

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

function normalizeFxRate(
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): number {
  if (currency === 'USD') return 1;
  const raw = Number(fxRates?.[currency]);
  if (!Number.isFinite(raw) || raw <= 0) {
    return DEFAULT_FX_RATES[currency];
  }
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
  return safeUsd * normalizeFxRate(currency, fxRates);
}

/**
 * 시가총액 및 금액 포맷터:
 * - bil 단위 고정 (tril 미사용)
 * - 10 bil 이하: 소수점 둘째 자리 반올림 -> 소수점 첫째 자리까지 표시
 * - 10 bil 초과: 소수점 이하 반올림 -> 정수 표시
 */
function formatBilValue(amount: number, symbol: string): string {
  const bil = Number(amount || 0) / 1e9;
  if (!Number.isFinite(bil)) return `${symbol}0.0 bil`;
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
  if (amountUsd === null || amountUsd === undefined || !Number.isFinite(Number(amountUsd))) {
    return '-';
  }
  const numUsd = Number(amountUsd);
  const converted = convertUsdToCurrency(numUsd, currency, fxRates);

  if (currency === 'USD') {
    return formatBilValue(converted, '$');
  }
  if (currency === 'KRW') {
    return formatBilValue(converted, '₩');
  }
  if (currency === 'EUR') {
    return formatBilValue(converted, '€');
  }
  return formatBilValue(converted, '¥');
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
  if (currency === 'JPY') {
    return `¥${Math.round(val).toLocaleString('en-US')}`;
  }
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '¥';
  return `${symbol}${val.toLocaleString('en-US', {
    minimumFractionDigits: val < 1 ? 4 : 2,
    maximumFractionDigits: val < 1 ? 4 : 2,
  })}`;
}

function formatMetricCell(
  item: RankingItem,
  metric: MetricOption,
  currency: CurrencyCode,
  fxRates: Record<string, number> | undefined
): string {
  const raw = item[metric.key];
  if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) {
    return '-';
  }
  const num = Number(raw);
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
