export interface Conversation {
  id: string;
  title: string;
  gatewayChatId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UiMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  reasoning?: string;
  reasoningLive?: boolean;
  streaming?: boolean;
  failed?: boolean;
  failureKind?: string;
}

export function toConversation(doc: {
  _id: string;
  title: string;
  gatewayChatId: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}): Conversation {
  return {
    id: doc._id,
    title: doc.title,
    gatewayChatId: doc.gatewayChatId,
    createdAt:
      typeof doc.createdAt === "string" ? doc.createdAt : doc.createdAt.toISOString(),
    updatedAt:
      typeof doc.updatedAt === "string" ? doc.updatedAt : doc.updatedAt.toISOString(),
  };
}
