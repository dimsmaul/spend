import { describe, it, expect } from "bun:test";
import { fakeSupabase } from "@/test/fakeSupabase";
import { fetchAdvisorMessages, saveAdvisorMessage } from "@/features/advisor/query/advisor";

describe("advisor API: real DB only", () => {
  it("advisor: empty -> [] (no fake greeting row); first save creates a real session; later saves reuse it", async () => {
    expect(await fetchAdvisorMessages()).toEqual([]);
    const m1 = await saveAdvisorMessage({ role: "user", text: "halo" });
    const m2 = await saveAdvisorMessage({ role: "model", text: "hai" });
    expect(fakeSupabase.tables.ai_advisor_sessions).toHaveLength(1);
    expect(fakeSupabase.tables.ai_advisor_messages.every((m) => m.session_id === fakeSupabase.tables.ai_advisor_sessions[0].id)).toBe(true);
    expect((await fetchAdvisorMessages()).map((m) => m.id)).toEqual([m1.id, m2.id]);
  });

  it("advisor: save errors surface instead of returning an optimistic fake message", async () => {
    fakeSupabase.failTable("ai_advisor_messages", "msg down");
    await expect(saveAdvisorMessage({ role: "user", text: "x" })).rejects.toThrow("msg down");
    fakeSupabase.failTable("ai_advisor_messages", null);
    fakeSupabase.failTable("ai_advisor_sessions", "sess down");
    await expect(fetchAdvisorMessages()).rejects.toThrow("sess down");
  });
});
