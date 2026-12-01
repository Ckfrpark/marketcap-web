import { NextResponse } from 'next/server';
import { Pool } from 'pg';

const globalForPg = globalThis as unknown as { __pgPool?: Pool };

const pool =
  globalForPg.__pgPool ||
  new Pool({
    connectionString: process.env.SUPABASE_DB_URL,
    ssl: { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 30000,
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPg.__pgPool = pool;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  if (!process.env.SUPABASE_DB_URL) {
    return NextResponse.json(
      { error: 'SUPABASE_DB_URL is not configured', data: [] },
      { status: 500 }
    );
  }

  const { ticker } = await context.params;
  const normalizedTicker = decodeURIComponent(ticker || '').trim().toUpperCase();

  if (!normalizedTicker) {
    return NextResponse.json({ error: 'Ticker is required', data: [] }, { status: 400 });
  }

  try {
    const companyRes = await pool.query(
      `
      SELECT company_id, ticker, name, asset_type, currency
      FROM companies
      WHERE UPPER(ticker) = $1
        AND is_active = TRUE
      ORDER BY company_id ASC
      LIMIT 1;
      `,
      [normalizedTicker]
    );

    if (companyRes.rows.length === 0) {
      return NextResponse.json({ error: 'Asset not found', data: [] }, { status: 404 });
    }

    const company = companyRes.rows[0];

    const historyRes = await pool.query(
      `
      SELECT
        TO_CHAR(trade_date, 'YYYY-MM-DD') AS date,
        currency_code,
        close_price_local::float8 AS close_price_local,
        fx_local_per_usd::float8 AS fx_local_per_usd,
        close_price_usd::float8 AS close_price_usd,
        shares_outstanding::float8 AS shares_outstanding,
        market_cap_local::float8 AS market_cap_local,
        market_cap_usd::float8 AS market_cap_usd
      FROM daily_market_data
      WHERE company_id = $1
        AND (
          (close_price_usd IS NOT NULL AND close_price_usd > 0)
          OR (close_price_local IS NOT NULL AND close_price_local > 0)
        )
      ORDER BY trade_date ASC;
      `,
      [company.company_id]
    );

    return NextResponse.json(
      {
        ticker: company.ticker,
        name: company.name,
        asset_type: company.asset_type,
        currency: company.currency,
        count: historyRes.rows.length,
        data: historyRes.rows,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (err) {
    console.error('GET /api/history/[ticker] error:', err);
    return NextResponse.json(
      { error: 'Failed to query daily_market_data', data: [] },
      { status: 500 }
    );
  }
}
