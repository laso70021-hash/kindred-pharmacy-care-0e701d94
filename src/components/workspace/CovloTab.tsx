import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Download, FileUp, Sparkles, History } from "lucide-react";
import { toast } from "sonner";
import { CovloService } from "@/lib/pharmacy-service";
import { askCovlo } from "@/lib/covlo.functions";
import { readCovloStream, type CovloAttachment } from "@/lib/covlo-client";
import { covloPrompts } from "@/lib/covlo";
import type { Workspace } from "@/lib/pharmacy-types";
import { CovloAvatar } from "./CovloAvatar";
import { CovloVoice } from "./CovloVoice";
import { CovloDocumentReview } from "./CovloDocumentReview";
import { hasPermission } from "@/lib/access";
import { CovloComposer } from "./CovloComposer";
import { cardCls } from "./ws-ui";
import { useOnline } from "@/hooks/useOnline";
import type { CovloInsight } from "@/lib/covlo-intelligence";
import { CovloInsights } from "./CovloInsights";

type Msg = { role: "user" | "assistant"; content: string };
export function CovloTab({ ws, userId }: { ws: Workspace; userId: string }) {
  const scope = `${userId}:${ws.id}:${ws.active_branch_id || "all"}`;
  return <CovloConversation key={scope} ws={ws} userId={userId} />;
}

function CovloConversation({ ws, userId }: { ws: Workspace; userId: string }) {
  const [documentOpen, setDocumentOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const qc = useQueryClient();
  const online = useOnline();
  const role =
    ws.role === "owner"
      ? ws.business_type === "supplier"
        ? "supplier"
        : "pharmacy_owner"
      : ws.role === "admin"
        ? "platform_admin"
        : ws.role;
  const [voiceReset, setVoiceReset] = useState(0);
  const activeRef = useRef<string | null>(null);
  const setConversation = (id: string | null) => {
    activeRef.current = id;
    setActive(id);
  };
  const [active, setActive] = useState<string | null>(null);
  const [pending, setPending] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [model, setModel] = useState("");
  const [insights, setInsights] = useState<CovloInsight | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const key = ["covlo-threads", userId, ws.id, ws.active_branch_id || "all"];
  const { data: threads = [], error: threadError } = useQuery({
    queryKey: key,
    enabled: online,
    queryFn: () => CovloService.threads(ws.id, userId, ws.active_branch_id || null),
  });
  const { data: messages = [], error: messageError } = useQuery({
    queryKey: ["covlo-msgs", userId, ws.id, ws.active_branch_id, active],
    enabled: !!active && online,
    queryFn: () => CovloService.messages(ws.id, userId, ws.active_branch_id || null, active!),
  });
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [messages, pending]);
  const send = async (
    text: string,
    language: "en" | "sw" = "en",
    attachment?: CovloAttachment,
    voice = false,
  ) => {
    if (busy || !online) return false;
    setBusy(true);
    setStatus("Reading authorized data…");
    setPending([
      { role: "user", content: text + (attachment ? `\n[${attachment.name}]` : "") },
      { role: "assistant", content: "" },
    ]);
    let reply = "";
    let ok = false;
    try {
      const result = await askCovlo({
        data: {
          pharmacyId: ws.id,
          branchId: ws.active_branch_id || null,
          threadId: activeRef.current,
          message: text,
          language,
          conversationMode: voice ? "voice" : "text",
          attachment,
        },
      });
      if (!alive.current) {
        await result.stream.cancel();
        return false;
      }
      await readCovloStream(result.stream, (event) => {
        if (!alive.current) return;
        if (event.type === "start") {
          setModel(event.model);
          setStatus("Covlo is thinking…");
        }
        if (event.type === "insights") setInsights(event.data);
        if (event.type === "tool") setStatus(`Checking ${event.name.replaceAll("_", " ")}…`);
        if (event.type === "text") {
          reply += event.text;
          setStatus("");
          setPending((p) => [p[0]!, { role: "assistant", content: reply }]);
        }
      });
      if (alive.current) {
        setConversation(result.threadId);
        await qc.invalidateQueries({
          queryKey: ["covlo-msgs", userId, ws.id, ws.active_branch_id, result.threadId],
        });
        await qc.invalidateQueries({ queryKey: key });
        setPending([]);
      }
      ok = true;
    } catch (err) {
      if (alive.current) {
        const message = err instanceof Error ? err.message : "Covlo is unavailable.";
        toast.error(message);
        setStatus(message);
      }
    } finally {
      if (alive.current) setBusy(false);
    }
    return ok;
  };
  const shown = [...messages, ...pending];
  return (
    <div className="relative grid md:grid-cols-[230px_1fr] gap-4 h-[calc(100dvh-150px)] min-h-[480px]">
      {documentOpen && <CovloDocumentReview ws={ws} onClose={() => setDocumentOpen(false)} />}
      <aside
        className={`${cardCls} ${historyOpen ? "flex" : "hidden md:flex"} absolute inset-y-0 left-0 z-20 w-72 max-w-[85%] md:static md:w-auto md:max-w-none p-3 flex-col gap-2 overflow-hidden bg-white`}
      >
        <button
          disabled={busy}
          onClick={() => {
            setVoiceReset((x) => x + 1);
            setConversation(null);
            setPending([]);
            setStatus("");
          }}
          className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          New conversation
        </button>
        <button
          className="md:hidden text-xs text-indigo-700 p-2"
          onClick={() => setHistoryOpen(false)}
        >
          Close history
        </button>
        <p className="text-xs text-slate-500">
          Private history for {ws.active_branch_id ? "this branch" : "all branches"}. Start a new
          chat when changing scope.
        </p>
        {threadError && (
          <p role="alert" className="text-sm text-red-600">
            Could not load history. Reconnect and retry.
          </p>
        )}
        <div className="overflow-y-auto space-y-1">
          {threads.map((t) => (
            <div
              key={t.id}
              className={`flex items-center rounded-lg ${active === t.id ? "bg-blue-50" : "hover:bg-slate-50"}`}
            >
              <button
                disabled={busy}
                onClick={() => {
                  setVoiceReset((x) => x + 1);
                  setConversation(t.id);
                  setPending([]);
                  setStatus("");
                }}
                className="flex-1 min-w-0 text-left text-sm px-2 py-2 truncate"
              >
                {t.title.replace(/^\[(all|[a-f0-9-]{36})\] /, "")}
              </button>
              <button
                disabled={busy}
                aria-label="Delete conversation"
                className="p-2 text-slate-400 hover:text-red-600"
                onClick={async () => {
                  if (!window.confirm("Delete this conversation?")) return;
                  try {
                    await CovloService.remove(ws.id, userId, t.id);
                  } catch {
                    toast.error("Could not delete conversation.");
                    return;
                  }
                  if (active === t.id) {
                    setVoiceReset((x) => x + 1);
                    setConversation(null);
                  }
                  void qc.invalidateQueries({ queryKey: key });
                }}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </aside>
      <section className={`${cardCls} flex flex-col overflow-hidden min-h-0`}>
        <header className="flex gap-3 items-center px-4 py-3 border-b bg-gradient-to-r from-indigo-50 to-white">
          <button
            className="md:hidden rounded-lg p-2 text-slate-500"
            aria-label="Toggle conversation history"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((x) => !x)}
          >
            <History className="size-5" />
          </button>
          <CovloAvatar />
          <div className="flex-1 min-w-0">
            <div className="font-black">
              Covlo <span className="text-indigo-600">AI</span>
            </div>
            <p className="text-xs text-slate-500 truncate">
              {ws.name} · {model || "Live data within your permissions"}
            </p>
          </div>
          {(hasPermission(ws, "products.import", ws.active_branch_id, true) ||
            hasPermission(ws, "prescriptions.create", ws.active_branch_id, true)) && (
            <button
              disabled={busy || !online}
              onClick={() => {
                setVoiceReset((x) => x + 1);
                setDocumentOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 disabled:opacity-40"
            >
              <FileUp className="size-4" />
              <span className="hidden sm:inline">Review document</span>
            </button>
          )}
          <button
            aria-label="Download conversation report"
            disabled={!shown.length || busy}
            className="p-2 disabled:opacity-40"
            onClick={() => {
              const blob = new Blob(
                [shown.map((m) => `${m.role.toUpperCase()}\n${m.content}`).join("\n\n")],
                { type: "text/plain;charset=utf-8" },
              );
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "covlo-report.txt";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            <Download className="h-5 w-5" />
          </button>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3" aria-live="polite">
          {insights && <CovloInsights data={insights} />}
          {messageError && <p role="alert">Could not load this conversation.</p>}
          {!shown.length && (
            <div className="text-center py-8 sm:py-16 space-y-5 max-w-xl mx-auto">
              <div className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-500 text-white shadow-lg shadow-indigo-200">
                <Sparkles className="size-8" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                How can I help your business today?
              </h2>
              <p className="text-sm text-slate-600">
                Talk naturally in English or Kiswahili, explore your permitted business records, or
                review a document before saving it.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {covloPrompts(role).map((p) => (
                  <button
                    key={p}
                    disabled={busy || !online}
                    onClick={() => void send(p)}
                    className="text-sm px-3 py-2 rounded-full border hover:border-blue-500 disabled:opacity-50"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
          {shown.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
              <div
                className={`max-w-[90%] whitespace-pre-wrap break-words text-sm ${m.role === "user" ? "rounded-2xl bg-blue-600 text-white px-3.5 py-2" : "text-slate-800"}`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {status && (
            <p role="status" className="text-sm text-slate-500">
              {status}
            </p>
          )}
          <div ref={end} />
        </div>
        <CovloComposer
          busy={busy}
          onSend={send}
          voice={(language) => (
            <CovloVoice
              pharmacyId={ws.id}
              branchId={ws.active_branch_id || null}
              threadId={active}
              language={language}
              disabled={busy || !online}
              resetKey={voiceReset}
              onThread={setConversation}
              onTurn={(text, lang) => send(text, lang, undefined, true)}
            />
          )}
        />
      </section>
    </div>
  );
}
