import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Download } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { askCovlo } from "@/lib/covlo.functions";
import { readCovloStream, type CovloAttachment } from "@/lib/covlo-client";
import { covloPrompts } from "@/lib/covlo";
import type { Workspace } from "@/lib/pharmacy-types";
import { CovloAvatar } from "./CovloAvatar";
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
  const scopeTag = `[${ws.active_branch_id || "all"}] `;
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
    queryFn: async () => {
      const { data, error } = await supabase
        .from("covlo_threads")
        .select("id,title,updated_at")
        .eq("pharmacy_id", ws.id)
        .eq("user_id", userId)
        .like("title", scopeTag + "%")
        .order("updated_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });
  const { data: messages = [], error: messageError } = useQuery({
    queryKey: ["covlo-msgs", userId, ws.id, ws.active_branch_id, active],
    enabled: !!active && online,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("covlo_messages")
        .select("role,content")
        .eq("thread_id", active!)
        .eq("user_id", userId)
        .order("created_at");
      if (error) throw error;
      return data as Msg[];
    },
  });
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [messages, pending]);
  const send = async (text: string, language: "en" | "sw" = "en", attachment?: CovloAttachment) => {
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
          threadId: active,
          message: text,
          language,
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
        setActive(result.threadId);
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
    <div className="grid md:grid-cols-[230px_1fr] gap-4 h-[calc(100dvh-170px)] min-h-[480px]">
      <aside className={`${cardCls} p-3 flex flex-col gap-2 overflow-hidden`}>
        <button
          disabled={busy}
          onClick={() => {
            setActive(null);
            setPending([]);
            setStatus("");
          }}
          className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          New conversation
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
                  setActive(t.id);
                  setPending([]);
                  setStatus("");
                }}
                className="flex-1 min-w-0 text-left text-sm px-2 py-2 truncate"
              >
                {t.title.slice(scopeTag.length)}
              </button>
              <button
                disabled={busy}
                aria-label="Delete conversation"
                className="p-2 text-slate-400 hover:text-red-600"
                onClick={async () => {
                  if (!window.confirm("Delete this conversation?")) return;
                  const { error } = await supabase
                    .from("covlo_threads")
                    .delete()
                    .eq("id", t.id)
                    .eq("user_id", userId)
                    .eq("pharmacy_id", ws.id);
                  if (error) {
                    toast.error("Could not delete conversation.");
                    return;
                  }
                  if (active === t.id) setActive(null);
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
        <header className="flex gap-3 items-center px-4 py-3 border-b">
          <CovloAvatar />
          <div className="flex-1 min-w-0">
            <div className="font-black">Covlo AI</div>
            <p className="text-xs text-slate-500 truncate">
              {ws.name} · {model || "Live data within your permissions"}
            </p>
          </div>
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
            <div className="text-center py-8 space-y-3">
              <p className="text-sm text-slate-600">
                Ask about sales, stock, expiry, forecasts or how to use Afyadawa.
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
        <CovloComposer busy={busy} onSend={send} />
      </section>
    </div>
  );
}
