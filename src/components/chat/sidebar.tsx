"use client";

import { Cat, LogOut, MessageSquare, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { Conversation } from "./types";

export interface SidebarContentProps {
  conversations: Conversation[];
  activeId: string | null;
  wsOnline: boolean;
  userName?: string;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
  onLogout: () => void;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "baru saja";
  if (m < 60) return `${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  return `${d} hari lalu`;
}

export function SidebarContent({
  conversations,
  activeId,
  wsOnline,
  userName,
  onSelect,
  onNewChat,
  onDelete,
  onLogout,
}: SidebarContentProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Cat className="h-4.5 w-4.5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">Dzeck</p>
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span
              className={cn(
                "inline-block h-2 w-2 rounded-full",
                wsOnline ? "bg-emerald-500" : "bg-muted-foreground/40"
              )}
              aria-hidden="true"
            />
            {wsOnline ? "Gateway online" : "Gateway offline"}
          </p>
        </div>
      </div>

      <div className="px-3 pb-2">
        <Button onClick={onNewChat} className="w-full justify-start gap-2 bg-emerald-600 text-white hover:bg-emerald-700">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Percakapan baru
        </Button>
      </div>

      <ScrollArea className="flex-1 px-3">
        <div className="flex flex-col gap-1 pb-4">
          {conversations.length === 0 && (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">
              Belum ada percakapan
            </p>
          )}
          {conversations.map((c) => (
            <div
              key={c.id}
              className={cn(
                "group flex items-center gap-1 rounded-lg px-2 py-2 transition-colors",
                activeId === c.id
                  ? "bg-accent text-accent-foreground"
                  : "hover:bg-muted"
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(c.id)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <MessageSquare
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{c.title}</span>
                  <span className="block text-[10px] text-muted-foreground">
                    {timeAgo(c.updatedAt)}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(c.id);
                }}
                className="opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                aria-label={`Hapus percakapan ${c.title}`}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </ScrollArea>

      <div className="border-t px-3 py-3">
        {userName && (
          <p className="mb-2 truncate px-2 text-xs text-muted-foreground">
            Masuk sebagai <span className="font-medium text-foreground">{userName}</span>
          </p>
        )}
        <Button
          variant="ghost"
          onClick={onLogout}
          className="w-full justify-start gap-2 text-muted-foreground hover:text-foreground"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Keluar
        </Button>
      </div>
    </div>
  );
}
