import { Lamatic } from "lamatic";

export interface CandleDataPoint {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketPulseInput {
  symbol: string;
  interval: string;
  currentPrice: number;
  candles: CandleDataPoint[];
}

export const LAMATIC_PROJECT_ID = import.meta.env.VITE_LAMATIC_PROJECT_ID || "";
export const LAMATIC_API_KEY = import.meta.env.VITE_LAMATIC_API_KEY || "";
export const LAMATIC_ENDPOINT = import.meta.env.VITE_LAMATIC_ENDPOINT || "";
export const LAMATIC_FLOW_ID = import.meta.env.VITE_LAMATIC_FLOW_ID || "";

export function isLamaticConfigured(): boolean {
  return Boolean(
    LAMATIC_PROJECT_ID &&
    LAMATIC_ENDPOINT &&
    LAMATIC_API_KEY &&
    LAMATIC_FLOW_ID
  );
}

let lamaticClientInstance: Lamatic | null = null;

function getLamaticClient(): Lamatic | null {
  if (!isLamaticConfigured()) return null;
  if (!lamaticClientInstance) {
    lamaticClientInstance = new Lamatic({
      projectId: LAMATIC_PROJECT_ID,
      apiKey: LAMATIC_API_KEY,
      endpoint: LAMATIC_ENDPOINT,
    });
  }
  return lamaticClientInstance;
}

/**
 * Recommended prompt for your Lamatic Studio Flow:
 *
 * Node 1: Input (symbol, interval, currentPrice, candleSummary, high, low, changePct)
 * Node 2: Prompt / LLM (e.g. Gemini 1.5 Flash or GPT-4o-mini)
 * System Prompt:
 * "You are an institutional crypto technical analyst for ORBIT Exchange.
 * Analyze the provided recent candle data and market metrics.
 * Provide a punchy 3-4 sentence market pulse report covering:
 * 1. Current price structure and momentum (breakout, pullback, consolidation).
 * 2. Key support and resistance levels from the recent range.
 * 3. Volume conviction and short-term directional bias (Bullish/Bearish/Neutral).
 * Keep it strictly under 80 words. Use crisp markdown styling (bold key numbers and terms)."
 */
export const RECOMMENDED_PROMPT_DOC = `
System Prompt for Lamatic Flow:
"You are an institutional crypto technical analyst for ORBIT Exchange.
Analyze the provided recent candle data and market metrics.
Provide a punchy 3-4 sentence market pulse report covering:
1. Current price structure and momentum (breakout, pullback, consolidation).
2. Key support and resistance levels from the recent range.
3. Volume conviction and short-term directional bias (Bullish/Bearish/Neutral).
Keep it strictly under 80 words. Use crisp markdown styling (bold key numbers and terms)."
`;

/**
 * Executes token streaming for market pulse analysis.
 * Uses Lamatic SDK when configured, or provides an intelligent local technical generator
 * as a preview mode so the UI can be tested without waiting for cloud credentials.
 */
export async function* streamMarketPulse(
  input: MarketPulseInput,
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  const client = getLamaticClient();

  // If live credentials are provided, stream from Lamatic Flow
  if (client && LAMATIC_FLOW_ID) {
    const candlesSlice = input.candles.slice(-15);
    const formatNum = (n: number) => Number((Math.round(n * 100) / 100).toFixed(2));

    const highs = candlesSlice.map((c) => c.high);
    const lows = candlesSlice.map((c) => c.low);
    const rangeHigh = highs.length ? Math.max(...highs) : input.currentPrice;
    const rangeLow = lows.length ? Math.min(...lows) : input.currentPrice;
    const firstClose = candlesSlice[0]?.close ?? input.currentPrice;
    const changePct = firstClose ? ((input.currentPrice - firstClose) / firstClose) * 100 : 0;

    const cleanCandles = candlesSlice.map((c) => ({
      t: new Date(c.timestamp).toISOString().slice(11, 16),
      o: formatNum(c.open),
      h: formatNum(c.high),
      l: formatNum(c.low),
      c: formatNum(c.close),
      v: formatNum(c.volume),
    }));

    // Formatted single-line summary to prevent [object Object] in string templates
    const candleTextSummary = cleanCandles
      .map((c) => `[${c.t}] O:${c.o} H:${c.h} L:${c.l} C:${c.c} V:${c.v}`)
      .join(" | ");

    const payload = {
      symbol: input.symbol,
      interval: input.interval,
      currentPrice: formatNum(input.currentPrice),
      rangeHigh: formatNum(rangeHigh),
      rangeLow: formatNum(rangeLow),
      changePct: Number(changePct.toFixed(2)),
      candleCount: cleanCandles.length,
      candles: cleanCandles,
      candleSummary: candleTextSummary,
    };

    const tokenStream = client.executeFlowTokenStream(LAMATIC_FLOW_ID, payload, { signal });

    for await (const event of tokenStream) {
      if (signal?.aborted) return;
      if (event.type === "token") {
        yield event.token;
      } else if (event.type === "error") {
        throw new Error(event.message || "Lamatic flow error");
      }
    }
    return;
  }

  // Graceful local technical analysis generator (demo preview mode)
  yield* generateLocalTechnicalStream(input, signal);
}

/**
 * Technical simulation that analyzes real chart candle data and yields token-by-token
 * with a realistic typing delay.
 */
async function* generateLocalTechnicalStream(
  input: MarketPulseInput,
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  const { symbol, interval, currentPrice, candles } = input;
  const recent = candles.slice(-20);

  if (recent.length === 0) {
    yield `Market data for **${symbol}** is currently initializing. Awaiting new trade ticks.`;
    return;
  }

  const highs = recent.map((c) => c.high);
  const lows = recent.map((c) => c.low);
  const highest = Math.max(...highs);
  const lowest = Math.min(...lows);
  const firstClose = recent[0].open;
  const priceDelta = currentPrice - firstClose;
  const pctChange = firstClose ? (priceDelta / firstClose) * 100 : 0;

  const lastCandle = recent[recent.length - 1];
  const isLastBullish = lastCandle.close >= lastCandle.open;
  const totalVolume = recent.reduce((sum, c) => sum + (c.volume || 0), 0);
  const avgVolume = totalVolume / recent.length;
  const recentVolume = lastCandle.volume || 0;
  const volumeSurge = recentVolume > avgVolume * 1.3;

  let trendBias = "Neutral Consolidation";
  if (pctChange > 0.4) trendBias = "Bullish Momentum";
  else if (pctChange < -0.4) trendBias = "Bearish Pressure";

  let structureObservation = "";
  if (pctChange > 0.5) {
    structureObservation = `showing aggressive buying interest and pressing resistance near **${highest.toFixed(2)}**`;
  } else if (pctChange < -0.5) {
    structureObservation = `under distribution with sellers defending lower highs toward support at **${lowest.toFixed(2)}**`;
  } else {
    structureObservation = `trading in a tight range between **${lowest.toFixed(2)}** and **${highest.toFixed(2)}**`;
  }

  const volumeNote = volumeSurge
    ? "Volume is **elevated**, signaling institutional participation."
    : "Volume remains moderate, confirming balanced two-way liquidity.";

  const text =
    `**${symbol} (${interval})** is currently exhibiting **${trendBias}** (${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(2)}%), ${structureObservation}. ` +
    `Immediate support rests at **${lowest.toFixed(2)}** while local overhead supply forms at **${highest.toFixed(2)}**. ` +
    `${volumeNote} Short-term bias remains **${isLastBullish ? "cautiously upward" : "defensive"}** on the ${interval} timeframe.\n\n` +
    `*(⚡ Demo Mode: Add \`VITE_LAMATIC_*\` credentials to stream directly from your live Lamatic Cloud Flow)*`;

  // Stream in realistic token chunks (3 to 6 words at a time, or word by word)
  const tokens = text.split(/(\s+)/);
  for (const token of tokens) {
    if (signal?.aborted) return;
    yield token;
    // Typing delay between 15ms and 35ms
    await new Promise((resolve) => setTimeout(resolve, Math.random() * 20 + 15));
  }
}
