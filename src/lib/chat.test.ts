import { describe, expect, it } from "vitest";
import { analysisContextSchema, chatBillSchema, chatReportSchema, recentMessages, savedContextInstruction, sendGate, toChatBill, type ChatMessage } from "./chat";
import type { BillResult } from "./bill";

describe("assistant session rules", () => {
  it("allows the 15th user message but not the 16th", () => {
    expect(sendGate(14, null, 10000)).toBe("ok");
    expect(sendGate(15, null, 10000)).toBe("limit");
  });

  it("requires 3 seconds between user messages", () => {
    expect(sendGate(1, 10000, 12999)).toBe("wait");
    expect(sendGate(1, 10000, 13000)).toBe("ok");
  });

  it("sends only the last 10 messages", () => {
    const messages: ChatMessage[] = Array.from({ length: 12 }, (_, index) => ({
      role: "user",
      content: `message ${index + 1}`,
    }));
    expect(recentMessages(messages).map((message) => message.content)).toEqual([
      "message 3",
      "message 4",
      "message 5",
      "message 6",
      "message 7",
      "message 8",
      "message 9",
      "message 10",
      "message 11",
      "message 12",
    ]);
  });

  it("rejects coordinates or other unexpected report fields", () => {
    const result = chatReportSchema.safeParse({ lat: 17.385, lon: 78.4867 });
    expect(result.success).toBe(false);
  });
});

const bill: BillResult = { units_kwh: 600, bill_amount_inr: 4800, billing_period_days: 60,
  billing_month: "November 2026", tariff_category: "domestic", sanctioned_load_kw: 3,
  cost_per_unit_inr: 8, confidence: "high", notes: "private name and account number" };
describe("private analysis context", () => {
  it("shares the actual bill and displayed monthly consumption and savings without personal text", () => {
    const context = toChatBill(bill, null);
    expect(context).toMatchObject({ unitsKwh: 600, amountInr: 4800, billingMonth: "2026-11",
      analysis: { monthlyUnitsKwh: 300, monthlyAmountInr: 2400 } });
    expect(context.analysis?.yearlySavingsInr).toBeCloseTo(28800);
    expect(JSON.stringify(context)).not.toContain("private name");
    expect(chatBillSchema.safeParse({ ...context, image: "photo" }).success).toBe(false);
  });
  it("keeps missing billing days missing rather than inventing monthly use or ROI", () => {
    const context = toChatBill({ ...bill, billing_period_days: null }, null);
    expect(context.periodDays).toBeNull();
    expect(context.analysis).toBeNull();
    expect("roi" in context).toBe(false);
  });
  it("includes only validated source summaries and their timestamps", () => {
    const text = savedContextInstruction([
      { source: "bill", payload: toChatBill(bill, null), updated_at: "2026-12-07T00:00:00Z" },
      { source: "results", payload: { otherUserSecret: "do not expose" }, updated_at: "2026-12-07T00:00:00Z" },
    ]);
    expect(text).toContain('"unitsKwh":600');
    expect(text).toContain('"updatedAt":"2026-12-07T00:00:00Z"');
    expect(text).not.toContain("otherUserSecret");
  });
  it("rejects unsupported sources and owner IDs supplied inside summaries", () => {
    expect(analysisContextSchema.safeParse({ source: "admin", payload: toChatBill(bill, null) }).success).toBe(false);
    expect(analysisContextSchema.safeParse({ source: "bill", payload: { ...toChatBill(bill, null), userId: "other-user" } }).success).toBe(false);
  });
});
