"use client";

export type WsStatus = "idle" | "connecting" | "online" | "offline";

export interface GatewayTokenResponse {
  wsUrl: string;
  token: string;
  expiresIn: number;
}

interface RawEvent {
  event?: string;
  chat_id?: string;
  client_id?: string;
  request_id?: string;
  text?: string;
  stream_id?: string;
  media?: string[];
  outcome?: string;
  failure_kind?: string;
  failure_error_kind?: string;
  detail?: string;
  type?: string;
}

export interface NanobotHandlers {
  onStatus?: (status: WsStatus) => void;
  onReady?: (defaultChatId: string) => void;
  onAttached?: (chatId: string, requestId?: string) => void;
  onDelta?: (chatId: string, text: string, streamId?: string) => void;
  onReasoningDelta?: (chatId: string, text: string, streamId?: string) => void;
  onStreamEnd?: (chatId: string, streamId?: string) => void;
  onReasoningEnd?: (streamId?: string) => void;
  onMessage?: (chatId: string, text: string, media?: string[]) => void;
  onTurnEnd?: (
    chatId: string,
    outcome: string,
    failure?: { kind: string; errorKind?: string }
  ) => void;
  onErrorEvent?: (detail: string) => void;
}

const TOKEN_REFRESH_AGE_MS = 4 * 60 * 1000; // refresh token before 5 min TTL
const CONNECT_TIMEOUT_MS = 20_000;

export class NanobotClient {
  private ws: WebSocket | null = null;
  private wsUrl = "";
  private token = "";
  private openedAt = 0;
  private nextRequestId = 1;
  private connectPromise: Promise<void> | null = null;
  private handlers: NanobotHandlers = {};

  setHandlers(handlers: NanobotHandlers) {
    this.handlers = handlers;
  }

  private emitStatus(status: WsStatus) {
    this.handlers.onStatus?.(status);
  }

  private handleRaw(data: string) {
    let msg: RawEvent;
    try {
      msg = JSON.parse(data) as RawEvent;
    } catch {
      return;
    }
    switch (msg.event) {
      case "ready":
        this.openedAt = Date.now();
        this.emitStatus("online");
        this.handlers.onReady?.(msg.chat_id ?? "");
        break;
      case "attached":
        this.handlers.onAttached?.(msg.chat_id ?? "", msg.request_id);
        break;
      case "delta":
        this.handlers.onDelta?.(
          msg.chat_id ?? "",
          msg.text ?? "",
          msg.stream_id
        );
        break;
      case "reasoning_delta":
        this.handlers.onReasoningDelta?.(
          msg.chat_id ?? "",
          msg.text ?? "",
          msg.stream_id
        );
        break;
      case "stream_end":
        this.handlers.onStreamEnd?.(msg.chat_id ?? "", msg.stream_id);
        break;
      case "reasoning_end":
        this.handlers.onReasoningEnd?.(msg.stream_id);
        break;
      case "message":
        this.handlers.onMessage?.(
          msg.chat_id ?? "",
          msg.text ?? "",
          msg.media
        );
        break;
      case "turn_end":
        this.handlers.onTurnEnd?.(
          msg.chat_id ?? "",
          msg.outcome ?? "completed",
          msg.failure_kind
            ? {
                kind: msg.failure_kind,
                errorKind: msg.failure_error_kind,
              }
            : undefined
        );
        break;
      case "error":
        this.handlers.onErrorEvent?.(msg.detail ?? "unknown error");
        break;
      default:
        break;
    }
  }

  private async fetchToken(): Promise<GatewayTokenResponse> {
    const res = await fetch("/api/chat/token", { method: "POST" });
    if (!res.ok) {
      throw new Error(
        res.status === 401
          ? "Sesi berakhir, silakan login ulang"
          : "Gagal mengambil token gateway"
      );
    }
    return (await res.json()) as GatewayTokenResponse;
  }

  private openSocket(): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(
        `${this.wsUrl}?client_id=${this.clientId()}&token=${encodeURIComponent(this.token)}`
      );
      this.ws = ws;
      const timer = setTimeout(() => {
        reject(new Error("Timeout menunggu koneksi gateway"));
      }, CONNECT_TIMEOUT_MS);

      ws.onopen = () => {
        // wait for the ready event before resolving
      };
      ws.onmessage = (ev: MessageEvent) => {
        const raw = typeof ev.data === "string" ? ev.data : "";
        let msg: RawEvent;
        try {
          msg = JSON.parse(raw) as RawEvent;
        } catch {
          return;
        }
        if (msg.event === "ready") {
          clearTimeout(timer);
          this.handleRaw(raw);
          resolve();
          return;
        }
        if (msg.event === "error") {
          clearTimeout(timer);
          this.handleRaw(raw);
          reject(new Error(msg.detail ?? "Gateway menolak koneksi"));
          return;
        }
        this.handleRaw(raw);
      };
      ws.onerror = () => {
        clearTimeout(timer);
        this.emitStatus("offline");
        reject(new Error("Gagal terhubung ke gateway Dzeck"));
      };
      ws.onclose = () => {
        clearTimeout(timer);
        this.ws = null;
        this.emitStatus("offline");
      };
    });
  }

  private clientId(): string {
    if (!this.cid) {
      this.cid = `web-${Math.random().toString(36).slice(2, 10)}`;
    }
    return this.cid;
  }

  private cid = "";

  get status(): WsStatus {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return "online";
    if (this.connectPromise) return "connecting";
    return "idle";
  }

  /** Ensures an open connection with a fresh-enough token. */
  async ensureConnected(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (Date.now() - this.openedAt < TOKEN_REFRESH_AGE_MS) return;
      // Token is about to expire: reconnect with a fresh one.
      this.ws.close();
      this.ws = null;
    }
    if (!this.connectPromise) {
      this.emitStatus("connecting");
      this.connectPromise = (async () => {
        const data = await this.fetchToken();
        this.wsUrl = data.wsUrl;
        this.token = data.token;
        await this.openSocket();
      })()
        .catch((err) => {
          this.connectPromise = null;
          throw err;
        })
        .then(() => {
          this.connectPromise = null;
        });
    }
    await this.connectPromise;
  }

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  send(obj: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  requestId(): string {
    return `req-${Date.now()}-${this.nextRequestId++}`;
  }

  newChat(requestId: string) {
    this.send({ type: "new_chat", request_id: requestId });
  }

  attach(chatId: string) {
    this.send({ type: "attach", chat_id: chatId });
  }

  sendMessage(chatId: string, content: string) {
    this.send({ type: "message", chat_id: chatId, content });
  }

  close() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
