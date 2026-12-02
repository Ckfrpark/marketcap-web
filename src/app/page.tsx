"use client";

import React, { useEffect, useMemo, useState } from "react";

type AssetType = "ALL" | "STOCK" | "ETF" | "CRYPTO";

interface RankingItem {
  rank?: number;
  ticker: string;
  name: string;
  asset_type?: string;
  country_code?: string | null;
  currency?: string;
  logo_path?: string | null;
  price_usd?: number | null;
  market_cap_usd?: number | null;
  change_pct?: number | null;
  sparkline_30d?: number[] | null;
}

interface SnapshotPayload {
  date?: string;
  updated_at?: string;
  total_assets?: number;
  total_market_cap_usd?: number;
  fx_rates?: Record<string, number>;
  rankings?: RankingItem[];
  items?: RankingItem[];
}

// 제외할 국가 코드 목록 (KY는 Cayman Islands로 표시하기 위해 제외하지 않음)
const EXCLUDED_COUNTRY_CODES = new Set<string>([]);

const COUNTRY_NAMES: Record<string, string> = {
  US: "United States",
  GB: "United Kingdom",
  UK: "United Kingdom",
  JP: "Japan",
  CN: "China",
  DE: "Germany",
  FR: "France",
  CA: "Canada",
  KR: "South Korea",
  IN: "India",
  AU: "Australia",
  CH: "Switzerland",
  NL: "Netherlands",
  SE: "Sweden",
  DK: "Denmark",
  NO: "Norway",
  IL: "Israel",
  SG: "Singapore",
  BM: "Bermuda",
  KY: "Cayman Islands",
  IE: "Ireland",
  MY: "Malaysia",
  ZA: "South Africa",
  CL: "Chile",
  TR: "Turkey",
  BR: "Brazil",
  AR: "Argentina",
  GR: "Greece",
  TW: "Taiwan",
  HK: "Hong Kong",
  SA: "Saudi Arabia",
  ID: "Indonesia",
  MX: "Mexico",
  ES: "Spain",
  IT: "Italy",
  AE: "United Arab Emirates",
  BE: "Belgium",
  FI: "Finland",
  NZ: "New Zealand",
  TH: "Thailand",
  VN: "Vietnam",
};

function getCountryLabel(code?: string | null): string {
  const norm = String(code || "").trim().toUpperCase();
  if (!norm) return "-";
  return COUNTRY_NAMES[norm] || norm;
}

function formatMarketCapUsd(val?: number | null): string {
  if (val == null || !Number.isFinite(val) || val <= 0) return "-";
  if (val >= 1e12) return `$${(val / 1e12).toFixed(2)} tril`;
  if (val >= 1e9) return `$${Math.round(val / 1e9).toLocaleString()} bil`;
  if (val >= 1e6) return `$${Math.round(val / 1e6).toLocaleString()} mil`;
  return `$${val.toLocaleString()}`;
}

function formatPriceUsd(val?: number | null): string {
  if (val == null || !Number.isFinite(val) || val <= 0) return "-";
  if (val >= 100) return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (val >= 1) return `$${val.toFixed(2)}`;
  return `$${val.toFixed(4)}`;
}

function Sparkline({ points }: { points?: number[] | null }) {
  if (!points || points.length < 2) {
    return <span className="text-slate-500 text-xs">-</span>;
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const width = 96;
  const height = 28;

  const coords = points
    .map((p, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const y = height - ((p - min) / span) * (height - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const isUp = points[points.length - 1] >= points[0];

  return (
    <svg width={width} height={height} className="inline-block overflow-visible">
      <polyline
        fill="none"
        stroke={isUp ? "#10b981" : "#f43f5e"}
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

  const [assetType, setAssetType] = useState<AssetType>("ALL");
  const [selectedCountry, setSelectedCountry] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"market_cap" | "price" | "change">("market_cap");
  const [query, setQuery] = useState<string>("");

  useEffect(() => {
    let active = true;
    async function loadSnapshot() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const snapshotUrl =
          process.env.NEXT_PUBLIC_SNAPSHOT_URL ||
          "https://pub-480b3722f98f4f72b19a5da3c6e2f879.r2.dev/snapshots/rankings/latest.json";
        const res = await fetch(`${snapshotUrl}?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) {
          throw new Error(`스냅샷 응답 오류 (${res.status})`);
        }
        const json: SnapshotPayload = await res.json();
        if (active) {
          setData(json);
        }
      } catch (err: unknown) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : "데이터를 불러오지 못했습니다.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    loadSnapshot();
    return () => {
      active = false;
    };
  }, []);

  const rawItems = useMemo(() => {
    const list = data?.rankings || data?.items || [];
    return list.filter((item) => {
      const code = String(item.country_code || "").trim().toUpperCase();
      return !EXCLUDED_COUNTRY_CODES.has(code);
    });
  }, [data]);

  const countryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of rawItems) {
      const code = String(item.country_code || "").trim().toUpperCase();
      if (!code || EXCLUDED_COUNTRY_CODES.has(code)) continue;
      counts.set(code, (counts.get(code) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([code, count]) => ({
        code,
        count,
        label: getCountryLabel(code),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [rawItems]);

  useEffect(() => {
    if (EXCLUDED_COUNTRY_CODES.has(String(selectedCountry || "").trim().toUpperCase())) {
      setSelectedCountry("ALL");
    }
  }, [selectedCountry]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rawItems.filter((item) => {
      const typeNorm = String(item.asset_type || "STOCK").toUpperCase();
      if (assetType !== "ALL" && typeNorm !== assetType) return false;

      const countryNorm = String(item.country_code || "").trim().toUpperCase();
      if (selectedCountry !== "ALL" && countryNorm !== selectedCountry) return false;

      if (q) {
        const nameMatch = String(item.name || "").toLowerCase().includes(q);
        const tickerMatch = String(item.ticker || "").toLowerCase().includes(q);
        const countryMatch = getCountryLabel(countryNorm).toLowerCase().includes(q);
        if (!nameMatch && !tickerMatch && !countryMatch) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === "market_cap") {
      sorted.sort((a, b) => (b.market_cap_usd || 0) - (a.market_cap_usd || 0));
    } else if (sortBy === "price") {
      sorted.sort((a, b) => (b.price_usd || 0) - (a.price_usd || 0));
    } else if (sortBy === "change") {
      sorted.sort((a, b) => (b.change_pct || 0) - (a.change_pct || 0));
    }
    return sorted;
  }, [rawItems, assetType, selectedCountry, sortBy, query]);

  return (
    <main className="min-h-screen bg-[#070b14] text-slate-100 px-4 py-8 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["ALL", "전체 자산"],
                ["STOCK", "주식 (Stocks)"],
                ["ETF", "ETF"],
                ["CRYPTO", "암호화폐 (Crypto)"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setAssetType(key)}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                  assetType === key
                    ? "bg-white text-slate-950"
                    : "bg-slate-900/80 text-slate-300 border border-slate-800 hover:bg-slate-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {data?.date && (
            <div className="text-xs text-slate-400">기준일: {data.date}</div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <select
            aria-label="국가 선택"
            value={selectedCountry}
            onChange={(e) => setSelectedCountry(e.target.value)}
            className="rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-slate-600"
          >
            <option value="ALL">All Countries ({rawItems.length})</option>
            {countryOptions.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label} ({c.count})
              </option>
            ))}
          </select>

          <select
            aria-label="정렬 기준"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "market_cap" | "price" | "change")
            }
            className="rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-slate-600"
          >
            <option value="market_cap">Market Cap</option>
            <option value="price">Price (USD)</option>
            <option value="change">24H Change (%)</option>
          </select>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="종목명 또는 티커 검색..."
            className="md:col-span-2 rounded-lg border border-slate-800 bg-slate-900/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-slate-600"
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
          <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-slate-900/40">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="px-4 py-3.5 font-medium">#</th>
                  <th className="px-4 py-3.5 font-medium">자산명</th>
                  <th className="px-4 py-3.5 font-medium">국가</th>
                  <th className="px-4 py-3.5 font-medium">주가</th>
                  <th className="px-4 py-3.5 font-medium text-right">Market Cap (USD)</th>
                  <th className="px-4 py-3.5 font-medium text-right">24H</th>
                  <th className="px-4 py-3.5 font-medium text-right">30D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredItems.map((item, idx) => {
                  const chg = item.change_pct ?? 0;
                  return (
                    <tr
                      key={`${item.ticker}-${idx}`}
                      className="hover:bg-slate-800/30 transition"
                    >
                      <td className="px-4 py-3.5 text-slate-400">{idx + 1}</td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-white">{item.name}</div>
                        <div className="text-xs text-slate-400">{item.ticker}</div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">
                        {getCountryLabel(item.country_code)}
                      </td>
                      <td className="px-4 py-3.5 text-slate-200">
                        {formatPriceUsd(item.price_usd)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-white">
                        {formatMarketCapUsd(item.market_cap_usd)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-medium ${
                          chg >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {chg >= 0 ? `+${chg.toFixed(2)}%` : `${chg.toFixed(2)}%`}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Sparkline points={item.sparkline_30d} />
                      </td>
                    </tr>
                  );
                })}
                {filteredItems.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      조건에 맞는 자산이 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
