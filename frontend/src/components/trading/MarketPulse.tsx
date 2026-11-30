import { useState, useRef, useEffect } from "react";
import { Sparkles, X, RefreshCw, Check, Copy, Activity, Zap } from "lucide-react";
import {
  streamMarketPulse,
  isLamaticConfigured,
  type CandleDataPoint,
} from "../../lib/lamatic";

interface MarketPulseProps {
  symbol: string;
  interval: string;
  currentPrice: number | null;
  getCandles: () => CandleDataPoint[];
}

export default function MarketPulse({
  symbol,
  interval,
  currentPrice,
  getCandles,
}: MarketPulseProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [analysisText, setAnalysisText] = useState("");
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const textEndRef = useRef<HTMLDivElement>(null);

  const isConfigured = isLamaticConfigured();

  // Clean up streaming on unmount or symbol change
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [symbol, interval]);

  const runAnalysis = async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    setIsOpen(true);
    setIsStreaming(true);
    setAnalysisText("");
    setErrorMsg(null);

    const candles = getCandles();
    if (!candles || candles.length === 0) {
      setErrorMsg("Awaiting chart candle data. Please wait for initial ticks and retry.");
      setIsStreaming(false);
      return;
    }

    const resolvedPrice = currentPrice ?? (candles.length ? candles[candles.length - 1].close : 0);

    try {
      const stream = streamMarketPulse(
        {
          symbol,
          interval,
          currentPrice: resolvedPrice,
          candles,
        },
        abortController.signal
      );

      for await (const token of stream) {
        if (abortController.signal.aborted) break;
        setAnalysisText((prev) => prev + token);
      }
    } catch (err: unknown) {
      if (!abortController.signal.aborted) {
        const msg = err instanceof Error ? err.message : "Failed to generate market pulse";
        setErrorMsg(msg);
      }
    } finally {
      if (!abortController.signal.aborted) {
        setIsStreaming(false);
      }
    }
  };

  const handleCopy = () => {
    if (!analysisText) return;
    navigator.clipboard.writeText(analysisText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClose = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setIsStreaming(false);
    setIsOpen(false);
  };

  // Safe formatting of bold, italics, and linebreaks
  const renderFormatted = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*|\*\(.*?\)\*|\n)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={idx} className="text-white font-semibold">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith("*(") && part.endsWith(")*")) {
        return (
          <span key={idx} className="text-[10.5px] text-white/40 block mt-2 italic font-mono">
            {part.slice(2, -2)}
          </span>
        );
      }
      if (part === "\n") {
        return <br key={idx} />;
      }
      return <span key={idx}>{part}</span>;
    });
  };

  return (
    <div className="relative inline-flex items-center">
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => {
          if (!isOpen) {
            runAnalysis();
          } else {
            setIsOpen(false);
          }
        }}
        title="Institutional AI Market Pulse (Powered by Lamatic)"
        className={`group flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold tracking-wide rounded-md border transition-all duration-200 cursor-pointer ${
          isOpen
            ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/40 shadow-[0_0_12px_rgba(99,102,241,0.25)]"
            : "bg-white/[0.04] text-white/70 hover:text-white border-white/10 hover:border-white/20 hover:bg-white/[0.08]"
        }`}
      >
        <Sparkles
          className={`w-3.5 h-3.5 transition-transform duration-300 ${
            isStreaming
              ? "text-indigo-400 animate-spin"
              : isOpen
              ? "text-indigo-400"
              : "text-white/50 group-hover:text-indigo-400 group-hover:scale-110"
          }`}
        />
        <span>AI Pulse</span>
        {isStreaming ? (
          <span className="flex h-1.5 w-1.5 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-indigo-500"></span>
          </span>
        ) : (
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isConfigured ? "bg-emerald-400" : "bg-amber-400/80"
            }`}
            title={isConfigured ? "Lamatic Cloud Connected" : "Local Preview Mode"}
          />
        )}
      </button>

      {/* Popover / Overlay Card */}
      {isOpen && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            right: 0,
            zIndex: 40,
            width: "350px",
            maxWidth: "calc(100vw - 24px)",
          }}
          className="bg-[#111111]/95 backdrop-blur-xl border border-white/10 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.8)] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-3.5 py-2.5 bg-white/[0.03] border-b border-white/5">
            <div className="flex items-center gap-2">
              <div className="p-1 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                <Activity size={13} />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-bold text-white tracking-wide">
                    {symbol}
                  </span>
                  <span className="text-[10px] text-white/40 uppercase font-mono px-1 py-0.2 rounded bg-white/5">
                    {interval}
                  </span>
                </div>
                <span className="text-[9.5px] text-white/50">Market Intelligence Pulse</span>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={runAnalysis}
                disabled={isStreaming}
                title="Regenerate Analysis"
                className="p-1 rounded text-white/40 hover:text-white hover:bg-white/5 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw size={13} className={isStreaming ? "animate-spin" : ""} />
              </button>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!analysisText}
                title="Copy Analysis"
                className="p-1 rounded text-white/40 hover:text-white hover:bg-white/5 transition-colors disabled:opacity-40 cursor-pointer"
              >
                {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              </button>
              <button
                type="button"
                onClick={handleClose}
                title="Close"
                className="p-1 rounded text-white/40 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {/* Content Area */}
          <div className="p-3.5 max-h-[260px] overflow-y-auto space-y-2.5">
            {errorMsg ? (
              <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
                {errorMsg}
              </div>
            ) : analysisText ? (
              <div className="text-[11.5px] leading-relaxed text-neutral-300 font-sans select-text">
                {renderFormatted(analysisText)}
                {isStreaming && (
                  <span className="inline-block w-1.5 h-3.5 ml-1 bg-indigo-400 animate-pulse align-middle" />
                )}
                <div ref={textEndRef} />
              </div>
            ) : isStreaming ? (
              <div className="flex flex-col items-center justify-center py-6 gap-2 text-white/40 text-xs">
                <RefreshCw className="w-5 h-5 animate-spin text-indigo-400" />
                <span className="text-[11px] font-mono">Synthesizing chart momentum...</span>
              </div>
            ) : null}
          </div>

          {/* Footer Bar */}
          <div className="flex items-center justify-between px-3.5 py-2 bg-black/40 border-t border-white/5 text-[10px] text-white/40">
            <span className="flex items-center gap-1">
              <Zap size={11} className={isConfigured ? "text-emerald-400" : "text-amber-400"} />
              {isConfigured ? "Lamatic Cloud Stream" : "Lamatic Demo Mode"}
            </span>
            <span className="text-[9.5px] text-white/30">Educational • Not Financial Advice</span>
          </div>
        </div>
      )}
    </div>
  );
}
