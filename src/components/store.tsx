"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { alerts as buildAlerts, type Alert } from "@/lib/alerts";
import { todayIST } from "@/lib/dates";
import { detect } from "@/lib/detect";
import type { RepoRate } from "@/lib/rate";
import { REPO_RATE } from "@/lib/rules";
import type { AppState, CheckedFlag, Dispute, Finding, ISODate } from "@/lib/types";

const KEY = "creditshield.v1";
export const EMPTY: AppState = { transactions: [], dismissed: [], disputes: [] };

export interface Account {
  email: string;
  name: string | null;
  isAdmin: boolean;
}
export interface Lender {
  name: string;
  kind: string;
  aliases: string[];
  grievanceEmail: string | null;
  grievanceUrl: string | null;
  nodalOfficer: string | null;
  notes: string | null;
  verifiedOn: string | null;
}
export type Sync = "browser" | "saving" | "saved" | "error";

interface Store {
  state: AppState;
  today: ISODate;
  findings: Finding[];
  checked: CheckedFlag[];
  alerts: Alert[];
  account: Account | null;
  assistant: boolean;
  /** Who answers assistant questions, such as "Google's Gemini". */
  assistantBy: string;
  repo: RepoRate[];
  lenders: Lender[];
  sync: Sync;
  syncMessage: string;
  update: (change: (s: AppState) => AppState) => void;
  updateDispute: (id: string, change: Partial<Dispute>) => void;
  clear: () => void;
  /** Reloads who is signed in and their data. Moves browser data into a new, empty account. */
  refreshAccount: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

function loadLocal(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as AppState) } : EMPTY;
  } catch {
    return EMPTY;
  }
}
const hasData = (s: AppState) => !!s.report || s.disputes.length > 0 || s.transactions.length > 0 || (s.loans?.length ?? 0) > 0;

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw Object.assign(new Error(data.error ?? "Something went wrong."), { status: res.status });
  return data;
}

const FALLBACK_REPO: RepoRate[] = [{ effectiveOn: REPO_RATE.asOf, ratePct: REPO_RATE.percent }];

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [today, setToday] = useState<ISODate>("");
  const [account, setAccount] = useState<Account | null>(null);
  const [assistant, setAssistant] = useState(false);
  const [assistantBy, setAssistantBy] = useState("an AI service");
  const [repo, setRepo] = useState<RepoRate[]>(FALLBACK_REPO);
  const [lenders, setLenders] = useState<Lender[]>([]);
  const [sync, setSync] = useState<Sync>("browser");
  const [syncMessage, setSyncMessage] = useState("");
  const version = useRef(0);
  /** The state that came from loading, which is not saved back. */
  const fromLoad = useRef<AppState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const signedIn = useRef(false);

  const loaded = (s: AppState) => {
    fromLoad.current = s;
    setState(s);
  };

  const refreshAccount = useCallback(async () => {
    try {
      const me = await api<{ user: Account | null; assistant: boolean; assistantBy: string | null }>("/api/me");
      setAssistant(me.assistant);
      if (me.assistantBy) setAssistantBy(me.assistantBy);
      setAccount(me.user);
      signedIn.current = !!me.user;
      if (!me.user) {
        setSync("browser");
        loaded(loadLocal());
        return;
      }
      let server = await api<{ state: AppState; version: number }>("/api/state");
      const local = loadLocal();
      // A new, empty account takes over what the person did before signing in.
      if (!hasData(server.state) && hasData(local) && !local.isSample) {
        const saved = await api<{ version: number }>("/api/state", { method: "PUT", body: JSON.stringify({ state: local, version: server.version }) });
        server = { state: local, version: saved.version };
        localStorage.removeItem(KEY);
      }
      version.current = server.version;
      loaded({ ...EMPTY, ...server.state });
      setSync("saved");
      setSyncMessage("");
    } catch (e) {
      // No server reachable: keep working in this browser.
      signedIn.current = false;
      setAccount(null);
      setSync("browser");
      loaded(loadLocal());
      if ((e as { status?: number }).status === 503) setSyncMessage((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const refreshDay = () => setToday(todayIST());
    refreshDay();
    void refreshAccount();
    api<{ repo: RepoRate[]; lenders: Lender[] }>("/api/rates")
      .then((r) => {
        if (r.repo.length) setRepo(r.repo);
        setLenders(r.lenders);
      })
      .catch(() => {});
    const fromOtherTab = (e: StorageEvent) => {
      if (!signedIn.current && (e.key === KEY || e.key === null)) loaded(loadLocal());
    };
    window.addEventListener("focus", refreshDay);
    window.addEventListener("storage", fromOtherTab);
    return () => {
      window.removeEventListener("focus", refreshDay);
      window.removeEventListener("storage", fromOtherTab);
    };
  }, [refreshAccount]);

  useEffect(() => {
    if (!state) return;
    if (state === fromLoad.current) return;
    if (!signedIn.current) {
      try {
        if (state === EMPTY) localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, JSON.stringify(state));
        setSync("browser");
        setSyncMessage("");
      } catch {
        setSync("error");
        setSyncMessage("This browser is not saving your data. It will be lost when you close the page.");
      }
      return;
    }
    setSync("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const res = await api<{ version: number }>("/api/state", { method: "PUT", body: JSON.stringify({ state, version: version.current }) });
        version.current = res.version;
        setSync("saved");
        setSyncMessage("");
      } catch (e) {
        setSync("error");
        setSyncMessage((e as Error).message);
        if ((e as { status?: number }).status === 409) {
          const server = await api<{ state: AppState; version: number }>("/api/state").catch(() => null);
          if (server) {
            version.current = server.version;
            loaded({ ...EMPTY, ...server.state });
          }
        }
      }
    }, 600);
  }, [state]);

  const results = useMemo(
    () => (state?.report?.reviewed ? detect(state.report, state.transactions) : { findings: [], checked: [] }),
    [state?.report, state?.transactions],
  );
  const alertList = useMemo(() => (state && today ? buildAlerts(state, today, repo) : []), [state, today, repo]);

  if (!state || !today) return <p className="loading">Loading your data…</p>;

  const update: Store["update"] = (change) => setState((s) => change(s ?? EMPTY));
  return (
    <Ctx.Provider
      value={{
        state,
        today,
        ...results,
        alerts: alertList,
        account,
        assistant,
        assistantBy,
        repo,
        lenders,
        sync,
        syncMessage,
        update,
        updateDispute: (id, change) =>
          update((s) => ({ ...s, disputes: s.disputes.map((d) => (d.id === id ? { ...d, ...change } : d)) })),
        clear: () => setState(EMPTY),
        refreshAccount,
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
