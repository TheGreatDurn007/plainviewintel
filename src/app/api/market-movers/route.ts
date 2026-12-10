import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const COMPLETE_TTL = 20 * 60 * 1000;
const PARTIAL_TTL = 60 * 1000;
const MAX_STALE_AGE = 6 * 60 * 60 * 1000;

const YF_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36 Plainview/1.0",
  Accept: "application/json,text/plain,*/*",
};

type MarketRow = {
  symbol: string;
  name: string;
  price: number;
  changePct: number | null;
  quoteAsOf: number | null;
};

type Candidate = Omit<MarketRow, "price"> & { weight: number | null };
type Quote = MarketRow & { volume: number | null };
type Coverage = { gainers: boolean; losers: boolean; actives: boolean };
type MarketLists = {
  topPicks: MarketRow[];
  trending: string[];
  watching: MarketRow[];
  candidates: Candidate[];
  marketAsOf: number | null;
};
type Snapshot = MarketLists & {
  asOf: number;
  status: "complete" | "partial";
  coverage: Coverage;
};

let cache: Snapshot | null = null;
let inFlight: Promise<Snapshot | null> | null = null;

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseQuote(value: unknown): Quote | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const price = finiteNumber(raw.regularMarketPrice);
  if (typeof raw.symbol !== "string" || !/^[A-Z0-9.\-]{1,24}$/i.test(raw.symbol) || price === null) return null;
  const name = [raw.shortName, raw.longName].find((item): item is string => typeof item === "string" && !!item.trim());
  const quoteTime = finiteNumber(raw.regularMarketTime);
  const volume = finiteNumber(raw.regularMarketVolume);
  return {
    symbol: raw.symbol.toUpperCase(),
    name: name ?? raw.symbol,
    price,
    changePct: finiteNumber(raw.regularMarketChangePercent),
    quoteAsOf: quoteTime !== null && Number.isInteger(quoteTime) && quoteTime > 0 && quoteTime < 1e11 ? quoteTime * 1000 : null,
    volume: volume !== null && volume >= 0 ? volume : null,
  };
}

async function yfScreen(scrId: string, count: number): Promise<Quote[] | null> {
  let receivedEmptyResponse = false;
  for (const host of ["query1", "query2"]) {
    try {
      const response = await fetch(
        `https://${host}.finance.yahoo.com/v1/finance/screener/predefined/saved?scrIds=${scrId}&count=${count}`,
        { headers: YF_HEADERS, cache: "no-store", signal: AbortSignal.timeout(4000) }
      );
      if (!response.ok) continue;
      const data = await response.json();
      const quotes: unknown = data?.finance?.result?.[0]?.quotes;
      if (!Array.isArray(quotes)) continue;
      receivedEmptyResponse = true;
      const parsed = quotes.map(parseQuote).filter((quote): quote is Quote => quote !== null);
      if (parsed.length) return parsed;
    } catch {
      // Try the second provider host if the first one is unavailable.
    }
  }
  return receivedEmptyResponse ? [] : null;
}

function selectMarketFields(quote: Quote): MarketRow {
  return {
    symbol: quote.symbol,
    name: quote.name,
    price: quote.price,
    changePct: quote.changePct,
    quoteAsOf: quote.quoteAsOf,
  };
}

async function refreshSnapshot(): Promise<Snapshot | null> {
  const [gainers, losers, actives] = await Promise.all([
    yfScreen("day_gainers", 14),
    yfScreen("day_losers", 10),
    yfScreen("most_actives", 18),
  ]);
  const coverage: Coverage = { gainers: gainers !== null, losers: losers !== null, actives: actives !== null };
  if (!coverage.gainers && !coverage.losers && !coverage.actives) return null;

  const topPicks = (gainers ?? []).slice(0, 3).map(selectMarketFields);
  const watching = (actives ?? []).slice(0, 6).map(selectMarketFields);
  const trending = watching.map((row) => row.symbol);
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  for (const row of [...(gainers ?? []).slice(0, 5), ...(losers ?? []).slice(0, 4), ...(actives ?? []).slice(0, 10)]) {
    if (seen.has(row.symbol)) continue;
    seen.add(row.symbol);
    candidates.push({ symbol: row.symbol, name: row.name, changePct: row.changePct, quoteAsOf: row.quoteAsOf, weight: row.volume });
    if (candidates.length === 15) break;
  }
  const times = [...topPicks, ...watching, ...candidates].map((row) => row.quoteAsOf).filter((time): time is number => time !== null);
  return {
    topPicks,
    trending,
    watching,
    candidates,
    asOf: Date.now(),
    marketAsOf: times.length ? Math.max(...times) : null,
    status: coverage.gainers && coverage.losers && coverage.actives ? "complete" : "partial",
    coverage,
  };
}

function cacheTTL(snapshot: Snapshot): number {
  return snapshot.status === "complete" ? COMPLETE_TTL : PARTIAL_TTL;
}

function serveSnapshot(snapshot: Snapshot) {
  const remaining = Math.max(0, Math.floor((cacheTTL(snapshot) - (Date.now() - snapshot.asOf)) / 1000));
  return NextResponse.json(snapshot, { headers: { "cache-control": `public, max-age=${Math.min(600, remaining)}` } });
}

export async function GET() {
  if (cache && Date.now() - cache.asOf < cacheTTL(cache)) return serveSnapshot(cache);

  if (!inFlight) {
    inFlight = refreshSnapshot().then((snapshot) => {
      if (snapshot) cache = snapshot;
      return snapshot;
    }).finally(() => { inFlight = null; });
  }
  const snapshot = await inFlight;
  if (snapshot) return serveSnapshot(snapshot);
  if (cache && Date.now() - cache.asOf <= MAX_STALE_AGE) {
    return NextResponse.json({ ...cache, status: "stale" }, { headers: { "cache-control": "no-store" } });
  }
  return NextResponse.json({
    topPicks: [],
    trending: [],
    watching: [],
    candidates: [],
    asOf: null,
    marketAsOf: null,
    status: "unavailable",
    coverage: { gainers: false, losers: false, actives: false },
  }, { status: 503, headers: { "cache-control": "no-store" } });
}
