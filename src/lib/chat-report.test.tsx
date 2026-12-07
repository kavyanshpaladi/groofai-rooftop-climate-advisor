import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatReportProvider, useAnalysisSession } from "./chat-report";
import { toChatBill } from "./chat";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  authChanged: null as null | ((event: string, session: { user: { id: string } } | null) => void),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("./backend", () => ({ backendConnected: () => true }));
vi.mock("./chat.functions", () => ({ saveAnalysisContext: mocks.save }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {
  onAuthStateChange: (callback: typeof mocks.authChanged) => {
    mocks.authChanged = callback;
    return { data: { subscription: { unsubscribe: () => {} } } };
  },
} } }));

let session: ReturnType<typeof useAnalysisSession> | undefined;
function Probe() { session = useAnalysisSession(); return null; }
const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";
const bill = toChatBill({ units_kwh: 600, bill_amount_inr: 4800, billing_period_days: 60,
  billing_month: "November 2026", tariff_category: "domestic", sanctioned_load_kw: 3,
  cost_per_unit_inr: 8, confidence: "high", notes: null }, null);
function signIn(id: string) {
  act(() => mocks.authChanged?.("SIGNED_IN", { user: { id } }));
}
beforeEach(() => { mocks.save.mockReset().mockResolvedValue({ saved: true }); session = undefined; });
afterEach(cleanup);
describe("analysis synchronization and identity boundaries", () => {
  it("saves new bill data for the signed-in owner before chat reads", async () => {
    render(<ChatReportProvider><Probe /></ChatReportProvider>);
    signIn(a);
    act(() => session?.setBill(bill));
    await act(async () => session?.flush(a));
    expect(mocks.save).toHaveBeenCalledWith({ data: { expectedUserId: a, analysis: { source: "bill", payload: bill } } });
    expect(session?.bill?.unitsKwh).toBe(600);
  });
  it("clears previous account context and cancels queued writes on account change", async () => {
    render(<ChatReportProvider><Probe /></ChatReportProvider>);
    signIn(a);
    act(() => session?.setBill(bill));
    signIn(b);
    await act(async () => session?.flush(b));
    expect(session?.bill).toBeNull();
    expect(session?.identityRevision).toBe(1);
    expect(mocks.save).not.toHaveBeenCalled();
    await expect(session?.flush(a)).rejects.toThrow("Account changed");
  });
  it("keeps anonymous results session-only", async () => {
    render(<ChatReportProvider><Probe /></ChatReportProvider>);
    act(() => mocks.authChanged?.("INITIAL_SESSION", null));
    act(() => session?.setBill(bill));
    await act(async () => { await Promise.resolve(); });
    expect(mocks.save).not.toHaveBeenCalled();
    expect(session?.bill?.unitsKwh).toBe(600);
  });
  it("rejects a late analysis generated under the previous identity", async () => {
    render(<ChatReportProvider><Probe /></ChatReportProvider>);
    signIn(a);
    signIn(b);
    act(() => session?.setBill(bill, a));
    await act(async () => session?.flush(b));
    expect(session?.bill).toBeNull();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("retries failed synchronization and blocks chat when persistence still fails", async () => {
    mocks.save.mockRejectedValue(new Error("database unavailable"));
    render(<ChatReportProvider><Probe /></ChatReportProvider>);
    signIn(a);
    act(() => session?.setBill(bill));
    await expect(session?.flush(a)).rejects.toThrow("Analysis sync unavailable");
    expect(mocks.save).toHaveBeenCalledTimes(2);
  });
});