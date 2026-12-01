import { useState } from "react";
import { Paperclip, Send, X } from "lucide-react";
import { toast } from "sonner";
import { readCovloAttachment, type CovloAttachment } from "@/lib/covlo-client";
import { useOnline } from "@/hooks/useOnline";

export function CovloComposer({
  busy,
  onSend,
  voice,
}: {
  busy: boolean;
  voice?: (language: "en" | "sw") => import("react").ReactNode;
  onSend: (text: string, language: "en" | "sw", attachment?: CovloAttachment) => Promise<boolean>;
}) {
  const online = useOnline();
  const [draft, setDraft] = useState("");
  const [language, setLanguage] = useState<"en" | "sw">("en");
  const [attachment, setAttachment] = useState<CovloAttachment>();
  const submit = async () => {
    if (busy || !online || !draft.trim()) return;
    if (await onSend(draft, language, attachment)) {
      setDraft("");
      setAttachment(undefined);
    }
  };
  return (
    <div className="border-t border-slate-200 p-3 space-y-2">
      {!online && (
        <p role="status" className="text-sm text-amber-800">
          Covlo needs internet. Your typed draft stays here while this page is open.
        </p>
      )}
      {attachment && (
        <div className="flex items-center gap-2 text-sm text-blue-700">
          <span className="truncate">{attachment.name}</span>
          <button aria-label="Remove attachment" onClick={() => setAttachment(undefined)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="flex gap-2 items-end"
      >
        <textarea
          aria-label="Ask Covlo"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          rows={2}
          maxLength={4000}
          placeholder={language === "sw" ? "Uliza Covlo…" : "Ask Covlo…"}
          className="flex-1 min-w-0 resize-none rounded-xl border px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={busy || !online || !draft.trim()}
          aria-label="Send"
          className="h-10 w-10 shrink-0 rounded-xl bg-blue-600 text-white flex items-center justify-center disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
      <div className="flex flex-wrap gap-3 items-center text-sm">
        <select
          aria-label="Covlo language"
          value={language}
          onChange={(e) => setLanguage(e.target.value as "en" | "sw")}
          className="rounded border px-2 py-1"
        >
          <option value="en">English</option>
          <option value="sw">Kiswahili</option>
        </select>
        <label className="cursor-pointer flex items-center gap-1 text-slate-600">
          <Paperclip className="h-4 w-4" />
          Attach file
          <input
            type="file"
            disabled={busy || !online}
            accept=".txt,.csv,image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                setAttachment(await readCovloAttachment(file));
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not attach file.");
              }
            }}
          />
        </label>
        {voice?.(language)}
      </div>
      <p className="text-xs text-slate-500">
        Sending shares your question and attachment with the AI provider. Remove patient
        identifiers. Voice uses OpenRouter speech services. Clinical decisions require professional
        review.
      </p>
    </div>
  );
}
