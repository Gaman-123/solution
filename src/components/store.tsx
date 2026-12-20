"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { todayIST } from "@/lib/dates";
import { detect } from "@/lib/detect";
import type { AppState, CheckedFlag, Dispute, Finding, ISODate } from "@/lib/types";

const KEY = "creditshield.v1";
export const EMPTY: AppState = { transactions: [], dismissed: [], disputes: [] };

interface Store {
  state: AppState;
  today: ISODate;
  findings: Finding[];
  checked: CheckedFlag[];
  /** False when the browser refuses to save, for example in some private modes. */
  saving: boolean;
  update: (change: (s: AppState) => AppState) => void;
  updateDispute: (id: string, change: Partial<Dispute>) => void;
  clear: () => void;
}

const Ctx = createContext<Store | null>(null);

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as AppState) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  // Saved data exists only in the browser, so nothing renders until it has loaded.
  const [state, setState] = useState<AppState | null>(null);
  const [today, setToday] = useState<ISODate>("");
  const [saving, setSaving] = useState(true);

  useEffect(() => {
    const refreshDay = () => setToday(todayIST());
    const fromOtherTab = (e: StorageEvent) => {
      if (e.key === KEY || e.key === null) setState(load());
    };
    setState(load());
    refreshDay();
    window.addEventListener("focus", refreshDay);
    window.addEventListener("storage", fromOtherTab);
    return () => {
      window.removeEventListener("focus", refreshDay);
      window.removeEventListener("storage", fromOtherTab);
    };
  }, []);

  useEffect(() => {
    if (!state) return;
    try {
      if (state === EMPTY) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, JSON.stringify(state));
      setSaving(true);
    } catch {
      setSaving(false);
    }
  }, [state]);

  const results = useMemo(
    () => (state?.report?.reviewed ? detect(state.report, state.transactions) : { findings: [], checked: [] }),
    [state?.report, state?.transactions],
  );

  if (!state || !today) return <p className="loading">Loading your data…</p>;

  const update: Store["update"] = (change) => setState((s) => change(s ?? EMPTY));
  return (
    <Ctx.Provider
      value={{
        state,
        today,
        saving,
        ...results,
        update,
        updateDispute: (id, change) =>
          update((s) => ({ ...s, disputes: s.disputes.map((d) => (d.id === id ? { ...d, ...change } : d)) })),
        clear: () => setState(EMPTY),
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}
