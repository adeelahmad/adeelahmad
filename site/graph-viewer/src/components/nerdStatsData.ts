import { useEffect, useRef, useState } from "react";

export interface Slot {
  slot_id?: number; task_id?: number | null; context_size?: number | null;
  phase: string; prompt_tokens_total: number | null; prompt_tokens_processed: number | null; prompt_tokens_cached: number | null;
  decoded_tokens: number | null; max_new_tokens: number | null; prompt_tokens_per_second: number | null;
  generation_tokens_per_second: number | null; time_to_first_token_ms: number | null; elapsed_ms: number | null;
}
export interface Call { completed_at: string; duration_ms: number; outcome: string; error?: string | null; prompt_tokens: number | null; completion_tokens: number | null; prompt_tokens_per_second?: number | null; generation_tokens_per_second: number | null; time_to_first_token_ms?: number | null }
export interface Inference { provider?: string; model: string; active: number; queued: number; max_parallel?: number; thinking_disabled?: boolean; sampled_at?: string; live: Slot[]; recent: Call[]; totals: { requests: number; errors: number; prompt_tokens: number; completion_tokens: number } }
export interface Job { id: string; status: string; total_items: number; completed_items: number; failed_items: number }

export const n = (v: number | null | undefined, digits = 0) => (v == null ? "—" : v.toLocaleString(undefined, { maximumFractionDigits: digits }));
export const secs = (ms: number | null | undefined) => (ms == null ? "—" : `${Math.round(ms / 1000)} s`);

// Polls only while `on`, so a closed panel costs nothing. `onTiming` gets each round trip in ms.
export function usePoll<T>(url: string, ms: number, on: boolean, onTiming?: (ms: number) => void): T | null {
  const [data, setData] = useState<T | null>(null);
  const timing = useRef(onTiming); timing.current = onTiming;
  useEffect(() => {
    if (!on) return;
    let stop = false;
    const tick = () => {
      const t0 = performance.now();
      return fetch(url).then(r => r.json()).then(j => { if (!stop) { timing.current?.(performance.now() - t0); setData(j.data ?? j); } }).catch(() => undefined);
    };
    void tick();
    const t = setInterval(tick, ms);
    return () => { stop = true; clearInterval(t); };
  }, [url, ms, on]);
  return data;
}
