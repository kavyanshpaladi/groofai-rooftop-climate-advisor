import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { backendConnected } from "./backend";
import { ACTIVE_ANALYSIS_OWNER_KEY } from "./report";
import { saveAnalysisContext } from "./chat.functions";
import type { AnalysisContext, ChatBill, ChatReport } from "./chat";
import type { AdvisorChat } from "./advisor";

const ChatReportContext = createContext<ChatReport | null>(null);
const SetChatReportContext = createContext<(report: ChatReport | null, expectedOwner?: string | null) => void>(() => {});

type AdvisorChatState = { advisor: AdvisorChat | null; openRequest: number; askAbout: (a: AdvisorChat, expectedOwner?: string | null) => void; clear: () => void; setAdvisor: (a: AdvisorChat, expectedOwner?: string | null) => void };
const AdvisorChatContext = createContext<AdvisorChatState>({ advisor: null, openRequest: 0, askAbout: () => {}, clear: () => {}, setAdvisor: () => {} });
const AnalysisSessionContext = createContext({ userId: null as string | null, identityRevision: 0,
  bill: null as ChatBill | null, setBill: (_bill: ChatBill, _expectedOwner?: string | null) => {}, flush: async (_owner: string) => {} });

export function ChatReportProvider({ children }: { children: ReactNode }) {
  const [report, setReport] = useState<ChatReport | null>(null);
  const [advisor, setAdvisor] = useState<AdvisorChat | null>(null);
  const [bill, setBill] = useState<ChatBill | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [identityRevision, setIdentityRevision] = useState(0);
  const owner = useRef<string | null | undefined>(undefined);
  const latest = useRef(new Map<AnalysisContext["source"], AnalysisContext>());
  const pending = useRef(Promise.resolve());
  const failed = useRef(false);
  const save = useServerFn(saveAnalysisContext);
  const saveRef = useRef(save);
  saveRef.current = save;
  const [openRequest, setOpenRequest] = useState(0);
  const enqueue = useCallback((analysis: AnalysisContext, id: string) => {
    pending.current = pending.current.then(async () => {
      if (owner.current !== id || latest.current.get(analysis.source) !== analysis) return;
      try { await saveRef.current({ data: { analysis, expectedUserId: id } }); }
      catch { if (owner.current === id) failed.current = true; }
    });
  }, []);
  const publish = useCallback((analysis: AnalysisContext) => {
    latest.current.set(analysis.source, analysis);
    if (owner.current) enqueue(analysis, owner.current);
  }, [enqueue]);
  useEffect(() => {
    if (!backendConnected()) { owner.current = null; return; }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? null;
      if (owner.current === next) return;
      const initial = owner.current === undefined;
      owner.current = next;
      try { sessionStorage.setItem(ACTIVE_ANALYSIS_OWNER_KEY, next ?? ""); } catch { /* best effort provenance */ }
      setUserId(next);
      if (!initial) {
        latest.current.clear(); failed.current = false;
        setReport(null); setAdvisor(null); setBill(null);
        setIdentityRevision((n) => n + 1);
      } else if (next) {
        for (const analysis of latest.current.values()) enqueue(analysis, next);
      }
    });
    return () => subscription.unsubscribe();
  }, [enqueue]);
  const shareReport = useCallback((next: ChatReport | null, expectedOwner?: string | null) => {
    if (expectedOwner !== undefined && owner.current !== expectedOwner) return;
    setReport(next);
    if (next) publish({ source: "results", payload: next });
  }, [publish]);
  const shareAdvisor = useCallback((next: AdvisorChat, expectedOwner?: string | null) => {
    if (expectedOwner !== undefined && owner.current !== expectedOwner) return;
    setAdvisor(next); publish({ source: "advisor", payload: next });
  }, [publish]);
  const shareBill = useCallback((next: ChatBill, expectedOwner?: string | null) => {
    if (expectedOwner !== undefined && owner.current !== expectedOwner) return;
    setBill(next); publish({ source: "bill", payload: next });
  }, [publish]);
  const flush = useCallback(async (id: string) => {
    await pending.current;
    if (owner.current !== id) throw new Error("Account changed.");
    if (failed.current) {
      failed.current = false;
      for (const analysis of latest.current.values()) enqueue(analysis, id);
      await pending.current;
      if (failed.current || owner.current !== id) throw new Error("Analysis sync unavailable.");
    }
  }, [enqueue]);
  const askAbout = useCallback((a: AdvisorChat, expectedOwner?: string | null) => {
    shareAdvisor(a, expectedOwner);
    setOpenRequest((n) => n + 1);
  }, [shareAdvisor]);
  const clear = useCallback(() => setAdvisor(null), []);
  const advisorState = useMemo(() => ({ advisor, openRequest, askAbout, clear, setAdvisor: shareAdvisor }), [advisor, openRequest, askAbout, clear, shareAdvisor]);
  return (
    <AnalysisSessionContext.Provider value={{ userId, identityRevision, bill, setBill: shareBill, flush }}>
    <SetChatReportContext.Provider value={shareReport}>
      <AdvisorChatContext.Provider value={advisorState}>
        <ChatReportContext.Provider value={report}>{children}</ChatReportContext.Provider>
      </AdvisorChatContext.Provider>
    </SetChatReportContext.Provider>
    </AnalysisSessionContext.Provider>
  );
}

export const useChatReport = () => useContext(ChatReportContext);
export const useSetChatReport = () => useContext(SetChatReportContext);
/** Advisor result shared with the chatbot, plus a counter that opens the chat when bumped. */
export const useAdvisorChat = () => useContext(AdvisorChatContext);
export const useAnalysisSession = () => useContext(AnalysisSessionContext);
