"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Cat, Menu, Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useToast } from "@/hooks/use-toast";
import { NanobotClient } from "@/lib/nanobot-client";
import { cn } from "@/lib/utils";
import { Composer } from "./composer";
import { LoginGate } from "./login-gate";
import { MessageList } from "./message-list";
import { SidebarContent } from "./sidebar";
import { toConversation, type Conversation, type UiMessage } from "./types";

interface StreamingState {
  content: string;
  reasoning: string;
  persisted: boolean;
}

const MODEL_LABEL = "NVIDIA Nemotron 3.5 Lightning";

export function ChatApp() {
  const { toast } = useToast();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [userName, setUserName] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [wsOnline, setWsOnline] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const clientRef = useRef<NanobotClient | null>(null);
  const activeConvRef = useRef<Conversation | null>(null);
  const streamingRef = useRef<StreamingState | null>(null);
  const pendingNewChatRef = useRef<{
    requestId: string;
    resolve: (chatId: string) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const getClient = useCallback(() => {
    if (!clientRef.current) {
      clientRef.current = new NanobotClient();
    }
    return clientRef.current;
  }, []);

  const persistAssistantMessage = useCallback(
    async (conversationId: string, content: string) => {
      try {
        await fetch(`/api/conversations/${conversationId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "assistant", content }),
        });
      } catch {
        // keep UI responsive even if persistence fails
      }
    },
    []
  );

  const registerHandlers = useCallback(() => {
    const client = getClient();

    client.setHandlers({
      onStatus: (status) => setWsOnline(status === "online"),

      onReady: () => {
        const conv = activeConvRef.current;
        if (conv?.gatewayChatId) {
          client.attach(conv.gatewayChatId);
        }
      },

      onAttached: (chatId, requestId) => {
        const pending = pendingNewChatRef.current;
        if (pending && requestId === pending.requestId) {
          clearTimeout(pending.timer);
          pendingNewChatRef.current = null;
          pending.resolve(chatId);
        }
      },

      onDelta: (chatId, text) => {
        const conv = activeConvRef.current;
        if (!conv || chatId !== conv.gatewayChatId) return;
        if (!streamingRef.current) {
          streamingRef.current = { content: "", reasoning: "", persisted: false };
        }
        streamingRef.current.content += text;
        const content = streamingRef.current.content;
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === "assistant" && last.streaming) {
            return [
              ...prev.slice(0, -1),
              { ...last, content, streaming: true },
            ];
          }
          return [
            ...prev,
            {
              id: `stream-${Date.now()}`,
              role: "assistant",
              content,
              streaming: true,
            },
          ];
        });
      },

      onReasoningDelta: (chatId, text) => {
        const conv = activeConvRef.current;
        if (!conv || chatId !== conv.gatewayChatId) return;
        if (!streamingRef.current) {
          streamingRef.current = { content: "", reasoning: "", persisted: false };
        }
        streamingRef.current.reasoning += text;
        const reasoning = streamingRef.current.reasoning;
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === "assistant" && last.streaming) {
            return [
              ...prev.slice(0, -1),
              { ...last, reasoning, reasoningLive: true },
            ];
          }
          return [
            ...prev,
            {
              id: `stream-${Date.now()}`,
              role: "assistant",
              content: "",
              reasoning,
              reasoningLive: true,
              streaming: true,
            },
          ];
        });
      },

      onReasoningEnd: () => {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === "assistant" && last.streaming) {
            return [
              ...prev.slice(0, -1),
              { ...last, reasoningLive: false },
            ];
          }
          return prev;
        });
      },

      onStreamEnd: (chatId) => {
        const conv = activeConvRef.current;
        if (!conv || chatId !== conv.gatewayChatId) return;
        const state = streamingRef.current;
        if (!state) return;
        streamingRef.current = null;
        const finalContent = state.content;
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === "assistant" && last.streaming) {
            return [
              ...prev.slice(0, -1),
              { ...last, content: finalContent, streaming: false, reasoningLive: false },
            ];
          }
          return prev;
        });
        // With streaming enabled the gateway sends no final `message` event,
        // so persist the accumulated reply here.
        if (finalContent.trim()) {
          state.persisted = true;
          void persistAssistantMessage(conv.id, finalContent);
        }
      },

      onMessage: (chatId, text) => {
        const conv = activeConvRef.current;
        if (!conv || chatId !== conv.gatewayChatId) return;
        const state = streamingRef.current;
        streamingRef.current = null;
        const finalContent = state && state.content.trim() ? state.content : text;
        if (state && !state.persisted && finalContent.trim()) {
          state.persisted = true;
          void persistAssistantMessage(conv.id, finalContent);
        }
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === "assistant" && last.streaming) {
            return [
              ...prev.slice(0, -1),
              { ...last, content: finalContent, streaming: false, reasoningLive: false },
            ];
          }
          // Non-streaming delivery: append the reply directly (skip duplicates).
          if (
            last &&
            last.role === "assistant" &&
            !last.streaming &&
            last.content === finalContent
          ) {
            return prev;
          }
          return [
            ...prev,
            {
              id: `msg-${Date.now()}`,
              role: "assistant",
              content: finalContent,
            },
          ];
        });
        setSending(false);
      },

      onTurnEnd: (_chatId, outcome, failure) => {
        if (outcome === "failed") {
          streamingRef.current = null;
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === "assistant" && last.streaming) {
              return [
                ...prev.slice(0, -1),
                {
                  ...last,
                  streaming: false,
                  failed: true,
                  failureKind: failure?.kind ?? "unknown",
                  reasoningLive: false,
                },
              ];
            }
            return prev;
          });
        }
        setSending(false);
      },

      onErrorEvent: (detail) => {
        toast({
          title: "Gateway",
          description: detail,
          variant: "destructive",
        });
      },
    });
  }, [getClient, persistAssistantMessage, toast]);

  const loadConversations = useCallback(async () => {
    const res = await fetch("/api/conversations");
    if (!res.ok) return;
    const data = (await res.json()) as {
      conversations: Array<{
        _id: string;
        title: string;
        gatewayChatId: string | null;
        createdAt: string;
        updatedAt: string;
      }>;
    };
    setConversations(data.conversations.map(toConversation));
  }, []);

  const connectGateway = useCallback(async () => {
    const client = getClient();
    registerHandlers();
    try {
      await client.ensureConnected();
    } catch (err) {
      setWsOnline(false);
      toast({
        title: "Gateway offline",
        description:
          err instanceof Error ? err.message : "Tidak dapat terhubung ke backend",
        variant: "destructive",
      });
    }
  }, [getClient, registerHandlers, toast]);

  // Session check on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/session");
        const data = (await res.json()) as {
          authenticated: boolean;
          user?: { id: string; name: string };
        };
        if (!cancelled) {
          setAuthed(data.authenticated);
          setUserName(data.user?.name ?? "");
        }
      } catch {
        if (!cancelled) setAuthed(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // After auth: load conversations and connect gateway
  useEffect(() => {
    if (authed !== true) return;
    void loadConversations();
    void connectGateway();
    return () => {
      clientRef.current?.close();
    };
  }, [authed, loadConversations, connectGateway]);

  // Auto scroll to bottom
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (nearBottom) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const openConversation = useCallback(
    async (id: string) => {
      setActiveId(id);
      setMobileOpen(false);
      streamingRef.current = null;
      const conv = conversations.find((c) => c.id === id) ?? null;
      activeConvRef.current = conv;
      setMessages([]);

      const res = await fetch(`/api/conversations/${id}/messages`);
      if (res.ok) {
        const data = (await res.json()) as {
          messages: Array<{
            _id: string;
            role: UiMessage["role"];
            content: string;
          }>;
        };
        setMessages(
          data.messages.map((m) => ({
            id: m._id,
            role: m.role,
            content: m.content,
          }))
        );
      }

      if (conv?.gatewayChatId && clientRef.current?.isConnected()) {
        clientRef.current.attach(conv.gatewayChatId);
      }
    },
    [conversations]
  );

  const startNewChat = useCallback(() => {
    setActiveId(null);
    activeConvRef.current = null;
    streamingRef.current = null;
    setMessages([]);
    setMobileOpen(false);
  }, []);

  const deleteConversation = useCallback(
    async (id: string) => {
      await fetch(`/api/conversations/${id}`, { method: "DELETE" });
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeId === id) {
        startNewChat();
      }
      toast({ title: "Percakapan dihapus" });
    },
    [activeId, startNewChat, toast]
  );

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || sending) return;
    setInput("");
    setSending(true);

    const client = getClient();

    try {
      // 1. Ensure a conversation exists
      let conv = activeConvRef.current;
      if (!conv) {
        const res = await fetch("/api/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: text.slice(0, 48) }),
        });
        if (!res.ok) throw new Error("Gagal membuat percakapan");
        const data = (await res.json()) as {
          conversation: {
            _id: string;
            title: string;
            gatewayChatId: string | null;
            createdAt: string;
            updatedAt: string;
          };
        };
        conv = toConversation(data.conversation);
        activeConvRef.current = conv;
        const created = conv;
        setConversations((prev) => [created, ...prev]);
        setActiveId(created.id);
      }

      // 2. Optimistic user message + persist
      const userMsg: UiMessage = {
        id: `local-user-${Date.now()}`,
        role: "user",
        content: text,
      };
      setMessages((prev) => [...prev, userMsg]);
      void fetch(`/api/conversations/${conv.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "user", content: text }),
      }).catch((e) => console.error("persist user message failed", e));

      // 3. Ensure gateway connection
      await client.ensureConnected();

      // 4. Ensure gateway chat id exists
      if (!conv.gatewayChatId) {
        const requestId = client.requestId();
        const gatewayChatId = await new Promise<string>((resolve, reject) => {
          const timer = setTimeout(() => {
            pendingNewChatRef.current = null;
            reject(new Error("Timeout membuat sesi chat di gateway"));
          }, 15_000);
          pendingNewChatRef.current = {
            requestId,
            resolve,
            reject,
            timer,
          };
          client.newChat(requestId);
        });
        conv = { ...conv, gatewayChatId };
        activeConvRef.current = conv;
        const updated = conv;
        setConversations((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c))
        );
        void fetch(`/api/conversations/${conv.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gatewayChatId }),
        }).catch((e) => console.error("patch gatewayChatId failed", e));
      } else if (client.isConnected()) {
        client.attach(conv.gatewayChatId);
      }

      // 5. Streaming placeholder
      streamingRef.current = { content: "", reasoning: "", persisted: false };
      setMessages((prev) => [
        ...prev,
        {
          id: `stream-${Date.now()}`,
          role: "assistant",
          content: "",
          streaming: true,
        },
      ]);

      // 6. Send to gateway
      client.sendMessage(conv.gatewayChatId, text);
    } catch (err) {
      streamingRef.current = null;
      setMessages((prev) =>
        prev.filter((m) => !(m.role === "assistant" && m.streaming && !m.content))
      );
      setSending(false);
      toast({
        title: "Gagal mengirim",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan tak terduga",
        variant: "destructive",
      });
    }
  }, [getClient, input, sending, toast]);

  const handleLogout = useCallback(async () => {
    clientRef.current?.close();
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthed(false);
    setConversations([]);
    setMessages([]);
    setActiveId(null);
    activeConvRef.current = null;
  }, []);

  const activeConv = conversations.find((c) => c.id === activeId) ?? null;

  if (authed === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex items-center gap-3 text-muted-foreground">
          <Cat className="h-6 w-6 animate-pulse" aria-hidden="true" />
          <span className="text-sm">Memuat...</span>
        </div>
      </div>
    );
  }

  if (authed === false) {
    return (
      <LoginGate
        onSuccess={() => {
          setAuthed(true);
        }}
      />
    );
  }

  const sidebarNode = (
    <SidebarContent
      conversations={conversations}
      activeId={activeId}
      wsOnline={wsOnline}
      userName={userName}
      onSelect={(id) => void openConversation(id)}
      onNewChat={startNewChat}
      onDelete={(id) => void deleteConversation(id)}
      onLogout={() => void handleLogout()}
    />
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <div className="flex min-h-0 flex-1">
        {/* Desktop sidebar */}
        <aside className="hidden w-64 shrink-0 border-r bg-card/50 md:block">
          {sidebarNode}
        </aside>

        {/* Main column */}
        <main className="flex min-w-0 flex-1 flex-col">
          {/* Top bar */}
          <header className="flex items-center gap-2 border-b px-3 py-2.5 md:px-5">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label="Buka daftar percakapan"
                >
                  <Menu className="h-5 w-5" aria-hidden="true" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0">
                <SheetTitle className="sr-only">Daftar percakapan</SheetTitle>
                {sidebarNode}
              </SheetContent>
            </Sheet>

            <h1 className="min-w-0 flex-1 truncate text-sm font-medium">
              {activeConv ? activeConv.title : "Percakapan baru"}
            </h1>

            <Badge
              variant="outline"
              className={cn(
                "gap-1.5 font-normal",
                wsOnline ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"
              )}
            >
              {wsOnline ? (
                <Wifi className="h-3 w-3" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3 w-3" aria-hidden="true" />
              )}
              {wsOnline ? "Terhubung" : "Offline"}
            </Badge>
          </header>

          {/* Messages */}
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-3xl px-4">
              <MessageList
                messages={messages}
                emptyHint={
                  <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                      <Cat className="h-7 w-7" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold">
                        Halo, saya Dzeck
                      </h2>
                      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                        Agent pribadi Anda berjalan di InstaBox dengan model{" "}
                        {MODEL_LABEL}. Tanya apa saja, atau minta bantuan
                        membaca dan mengedit file.
                      </p>
                    </div>
                  </div>
                }
              />
              <div ref={bottomRef} />
            </div>
          </div>

          {/* Composer */}
          <Composer
            value={input}
            onChange={setInput}
            onSend={() => void handleSend()}
            sending={sending}
          />
        </main>
      </div>

      {/* Sticky status footer */}
      <footer className="flex items-center justify-between gap-2 border-t bg-background px-4 py-1.5 text-[11px] text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className={cn(
              "inline-block h-2 w-2 shrink-0 rounded-full",
              wsOnline ? "bg-emerald-500" : "bg-muted-foreground/40"
            )}
            aria-hidden="true"
          />
          <span className="truncate">
            Backend: gateway Dzeck di InstaBox &middot; MongoDB Atlas
          </span>
        </span>
        <span className="shrink-0">Model: {MODEL_LABEL}</span>
      </footer>
    </div>
  );
}
