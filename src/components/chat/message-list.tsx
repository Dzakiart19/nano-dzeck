"use client";

import { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import {
  Brain,
  Cat,
  ChevronDown,
  CircleAlert,
  Loader2,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { UiMessage } from "./types";

function MarkdownContent({ text }: { text: string }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_h1]:mt-3 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mt-3 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-2 [&_h3]:text-sm [&_h3]:font-semibold [&_hr]:border-border [&_li]:ml-4 [&_ol]:list-decimal [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_ul]:list-disc">
      <ReactMarkdown>{text}</ReactMarkdown>
    </div>
  );
}

function ReasoningBlock({ message }: { message: UiMessage }) {
  const live = Boolean(message.reasoningLive);
  const [open, setOpen] = useState(live);
  const [prevLive, setPrevLive] = useState(live);

  // Auto-collapse once reasoning finishes (state adjusted during render)
  if (live !== prevLive) {
    setPrevLive(live);
    setOpen(live);
  }

  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted",
          live && "text-emerald-700 dark:text-emerald-400"
        )}
        aria-expanded={open}
      >
        <Brain className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{live ? "Sedang berpikir..." : "Proses berpikir"}</span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 transition-transform",
            open && "rotate-180"
          )}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="mt-1 whitespace-pre-wrap rounded-lg border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          {message.reasoning || "..."}
        </div>
      )}
    </div>
  );
}

export function MessageList({
  messages,
  emptyHint,
}: {
  messages: UiMessage[];
  emptyHint: React.ReactNode;
}) {
  if (messages.length === 0) {
    return <div className="flex-1">{emptyHint}</div>;
  }

  return (
    <div className="flex flex-col gap-5 py-4">
      {messages.map((m) => {
        if (m.role === "user") {
          return (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-primary-foreground sm:max-w-[70%]">
                <p className="whitespace-pre-wrap text-sm leading-relaxed">
                  {m.content}
                </p>
              </div>
            </div>
          );
        }

        return (
          <div key={m.id} className="flex gap-3">
            <div
              className={cn(
                "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-card",
                m.failed && "border-destructive/50"
              )}
            >
              {m.failed ? (
                <CircleAlert className="h-4 w-4 text-destructive" aria-hidden="true" />
              ) : (
                <Cat className="h-4 w-4" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              {m.reasoning && <ReasoningBlock message={m} />}
              {m.content ? (
                <MarkdownContent text={m.content} />
              ) : (
                !m.reasoning && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Menyusun jawaban...</span>
                  </div>
                )
              )}
              {m.streaming && m.content && (
                <span className="ml-0.5 inline-block h-4 w-2 animate-pulse bg-foreground/70 align-middle" />
              )}
              {m.failed && m.failureKind && (
                <p className="mt-1 text-xs text-destructive">
                  Turn gagal ({m.failureKind}). Coba kirim ulang pesan.
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function UserAvatarHint() {
  return <User className="h-4 w-4" aria-hidden="true" />;
}
