"use client";

import React, { useEffect, useMemo, useState } from "react";

export type RankingAssetItem = {
  rank?: number | null;
  ticker?: string;
  name?: string;
  asset_type?: string;
  country_code?: string | null;
  market_cap_usd?: number | null;
  price_usd?: number | null;
  change_pct?: number | null;
  revenue_usd?: number | null;
  earnings_usd?: number | null;
  pe_ratio?: number | null;
  pb_ratio?: number | null;
  dividend_yield?: number | null;
  operating_margin?: number | null;
};

export type SnapshotPayload = {
  date?: string;
  total_assets?: number;
  total_market_cap_usd?: number;
  fx_rates?: Record<string, number>;
  rankings?: RankingAssetItem[];
};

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
  IE: "Ireland",
  MY: "Malaysia",
  ZA: "South Africa",
  CL: "Chile",
  TR: "Turkey",
  BR: "Brazil",
  AR: "Argentina",
  GR: "Greece",
  AT: "Austria",
  PL: "Poland",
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
  KY: "Cayman Islands",
};

const EU_MEMBER_CODES = ["DE", "FR", "ES", "NL", "SE", "IT", "PL", "FI", "IE", "AT"];

function normalizeCountryCode(code?: string | null): string {
  return String(code || "").trim().toUpperCase();
}

function getCountryLabel(code?: string | null): string {
  const norm = normalizeCountryCode(code);
  if (!norm) return "Unknown";
  if (norm === "EU") return "European Union";
  return COUNTRY_NAMES[norm] || norm;
}

function formatCompactUsd(amountUsd: number): string {
  const val = Number(amountUsd || 0);
  if (!Number.isFinite(val) || val <= 0) return "$0";
  if (val >= 1_000_000_000_000) {
    return `$${(val / 1_000_000_000_000).toFixed(2)}T`;
  }
  if (val >= 1_000_000_000) {
    return `$${Math.round(val / 1_000_000_000).toLocaleString()} bil`;
  }
  if (val >= 1_000_000) {
    return `$${Math.round(val / 1_000_000).toLocaleString()}M`;
  }
  return `$${Math.round(val).toLocaleString()}`;
}

export default function HomePage() {
  const [snapshot, setSnapshot] = useState<SnapshotPayload | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<string>("ALL");
  const [assetFilter, setAssetFilter] = useState<"ALL" | "STOCK" | "ETF" | "CRYPTO">("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    const r2Base = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || "").trim().replace(/\/$/, "");
    const latestUrl = r2Base
      ? `${r2Base}/snapshots/rankings/latest.json`
      : "/snapshots/rankings/latest.json";

    fetch(latestUrl, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SnapshotPayload | null) => {
        if (data) setSnapshot(data);
      })
      .catch(() => {});
  }, []);

  const rankings = snapshot?.rankings ?? [];

  // 단일 진실 공급원: 국가별 주식 수 및 시가총액 합계 동시 집계
  const countryStatsMap = useMemo(() => {
    const map = new Map<string, { code: string; label: string; count: number; marketCapUsd: number }>();

    for (const item of rankings) {
      if (assetFilter !== "ALL" && (item.asset_type || "STOCK").toUpperCase() !== assetFilter) {
        continue;
      }
      const code = normalizeCountryCode(item.country_code);
      if (!code || code === "GLOBAL") continue;

      const mcap = Number(item.market_cap_usd || 0);
      const prev = map.get(code) || {
        code,
        label: getCountryLabel(code),
        count: 0,
        marketCapUsd: 0,
      };
      prev.count += 1;
      if (Number.isFinite(mcap) && mcap > 0) {
        prev.marketCapUsd += mcap;
      }
      map.set(code, prev);
    }

    // EU 묶음 집계 추가
    let euCount = 0;
    let euMcap = 0;
    for (const member of EU_MEMBER_CODES) {
      const mStat = map.get(member);
      if (mStat) {
        euCount += mStat.count;
        euMcap += mStat.marketCapUsd;
      }
    }
    if (euCount > 0) {
      map.set("EU", {
        code: "EU",
        label: getCountryLabel("EU"),
        count: euCount,
        marketCapUsd: euMcap,
      });
    }

    return map;
  }, [rankings, assetFilter]);

  const countryOptions = useMemo(() => {
    return Array.from(countryStatsMap.values())
      .filter((c) => c.count > 0)
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        if (b.marketCapUsd !== a.marketCapUsd) return b.marketCapUsd - a.marketCapUsd;
        return a.label.localeCompare(b.label);
      });
  }, [countryStatsMap]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const targetCountry = normalizeCountryCode(selectedCountry);

    return rankings.filter((item) => {
      const aType = String(item.asset_type || "STOCK").toUpperCase();
      if (assetFilter !== "ALL" && aType !== assetFilter) return false;

      if (targetCountry && targetCountry !== "ALL") {
        const cCode = normalizeCountryCode(item.country_code);
        if (targetCountry === "EU") {
          if (!EU_MEMBER_CODES.includes(cCode)) return false;
        } else if (cCode !== targetCountry) {
          return false;
        }
      }

      if (q) {
        const nameMatch = String(item.name || "").toLowerCase().includes(q);
        const tickerMatch = String(item.ticker || "").toLowerCase().includes(q);
        if (!nameMatch && !tickerMatch) return false;
      }

      return true;
    });
  }, [rankings, assetFilter, selectedCountry, searchQuery]);

  const selectedCountryStat = useMemo(() => {
    const code = normalizeCountryCode(selectedCountry);
    if (!code || code === "ALL") return null;
    return countryStatsMap.get(code) || null;
  }, [selectedCountry, countryStatsMap]);

  const displayedMarketCapUsd = useMemo(() => {
    if (selectedCountryStat && !searchQuery.trim()) {
      return selectedCountryStat.marketCapUsd;
    }
    return filteredItems.reduce((acc, cur) => acc + Number(cur.market_cap_usd || 0), 0);
  }, [selectedCountryStat, searchQuery, filteredItems]);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 px-4 py-6 md:px-8">
      <div className="max-w-7xl mx-auto space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Global Market Cap Rankings</h1>
            <p className="text-sm text-slate-400 mt-1">
              기준일: {snapshot?.date || "-"} · 표시 자산: {filteredItems.length.toLocaleString()}개 ·
              합산 시가총액: {formatCompactUsd(displayedMarketCapUsd)}
              {selectedCountryStat
                ? ` (${selectedCountryStat.label} · ${selectedCountryStat.count.toLocaleString()}개 · ${formatCompactUsd(selectedCountryStat.marketCapUsd)})`
                : ""}
            </p>
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="By country"
            value={selectedCountry}
            onChange={(e) => setSelectedCountry(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
          >
            <option value="ALL">
              By country ({rankings.length.toLocaleString()} ·{" "}
              {formatCompactUsd(
                rankings.reduce((acc, cur) => acc + Number(cur.market_cap_usd || 0), 0)
              )}
              )
            </option>
            {countryOptions.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label} ({c.count.toLocaleString()} · {formatCompactUsd(c.marketCapUsd)})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            {(["ALL", "STOCK", "ETF", "CRYPTO"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setAssetFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  assetFilter === tab
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-900 text-slate-300 border border-slate-800"
                }`}
              >
                {tab === "ALL" ? "전체 자산" : tab}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="종목명 또는 티커 검색..."
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
          />
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">자산명</th>
                <th className="px-4 py-3">국가</th>
                <th className="px-4 py-3 text-right">주가</th>
                <th className="px-4 py-3 text-right">Market Cap (USD)</th>
                <th className="px-4 py-3 text-right">24H</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredItems.slice(0, 200).map((item, idx) => (
                <tr key={`${item.ticker}-${idx}`} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3 text-slate-400">{idx + 1}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-white">{item.name}</div>
                    <div className="text-xs text-slate-400">{item.ticker}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{getCountryLabel(item.country_code)}</td>
                  <td className="px-4 py-3 text-right">
                    {item.price_usd != null ? `$${Number(item.price_usd).toFixed(2)}` : "-"}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-white">
                    {formatCompactUsd(Number(item.market_cap_usd || 0))}
                  </td>
                  <td
                    className={`px-4 py-3 text-right ${
                      Number(item.change_pct || 0) >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {item.change_pct != null
                      ? `${Number(item.change_pct) >= 0 ? "+" : ""}${Number(item.change_pct).toFixed(2)}%`
                      : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
