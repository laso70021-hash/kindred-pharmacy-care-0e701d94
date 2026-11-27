import { afterEach, describe, expect, it, vi } from "vitest";
import { runCovloTools } from "@/lib/covlo-gateway.server";
import { AI_MODEL } from "@/lib/openrouter.server";
import { COVLO_TOOLS } from "@/lib/covlo-tools.server";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const finalResponse = () =>
  new Response(
    'data: {"choices":[{"delta":{"content":"Recorded revenue: 50"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":3,"completion_tokens":4}}\n\ndata: [DONE]\n\n',
    { headers: { "Content-Type": "text/event-stream" } },
  );
describe("Covlo provider execution", () => {
  it("executes only declared tools and streams the final answer with the configured model", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-only-key");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  tool_calls: [
                    {
                      id: "one",
                      type: "function",
                      function: { name: "read_business_facts", arguments: '{"section":"sales"}' },
                    },
                  ],
                },
              },
            ],
            usage: { prompt_tokens: 1, completion_tokens: 2 },
          }),
        ),
      )
      .mockResolvedValueOnce(finalResponse());
    vi.stubGlobal("fetch", fetchMock);
    const execute = vi.fn(async () => ({ revenue: 50 }));
    const deltas: string[] = [];
    const result = await runCovloTools({
      messages: [{ role: "user", content: "Summarize sales" }],
      tools: COVLO_TOOLS,
      execute,
      onText: (t) => deltas.push(t),
      onTool: () => {},
      signal: new AbortController().signal,
    });
    expect(execute).toHaveBeenCalledExactlyOnceWith("read_business_facts", { section: "sales" });
    expect(deltas.join("")).toBe("Recorded revenue: 50");
    expect(result.usage).toMatchObject({ promptTokens: 4, completionTokens: 6, model: AI_MODEL });
    for (const call of fetchMock.mock.calls)
      expect(JSON.parse(call[1].body).model).toBe("openai/gpt-5.6-terra");
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body).stream).toBe(true);
  });
  it("rejects injected tool names before execution", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-only-key");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    tool_calls: [
                      {
                        id: "bad",
                        type: "function",
                        function: { name: "delete_records", arguments: "{}" },
                      },
                    ],
                  },
                },
              ],
            }),
          ),
        ),
    );
    const execute = vi.fn();
    await expect(
      runCovloTools({
        messages: [],
        tools: COVLO_TOOLS,
        execute,
        onText: () => {},
        onTool: () => {},
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow("unsupported tool");
    expect(execute).not.toHaveBeenCalled();
  });
  it("does not retry an uncertain transport failure or accept an unfinished response", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-only-key");
    const transport = vi.fn().mockRejectedValue(new TypeError("network lost"));
    vi.stubGlobal("fetch", transport);
    const args = {
      messages: [],
      tools: COVLO_TOOLS,
      execute: vi.fn(),
      onText: () => {},
      onTool: () => {},
      signal: new AbortController().signal,
    };
    await expect(runCovloTools(args)).rejects.toThrow("network lost");
    expect(transport).toHaveBeenCalledOnce();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response('{"choices":[{"message":{"content":"plan"}}]}'))
        .mockResolvedValueOnce(
          new Response('data: {"choices":[{"delta":{"content":"incomplete"}}]}\n'),
        ),
    );
    await expect(runCovloTools(args)).rejects.toThrow("did not finish");
  });
});
