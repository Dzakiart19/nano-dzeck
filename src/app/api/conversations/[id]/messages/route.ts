import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  getConversationsCollection,
  getMessagesCollection,
  type MessageDoc,
} from "@/lib/mongo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const conversations = await getConversationsCollection();
  const conv = await conversations.findOne(
    { _id: id, userId: user.id },
    { projection: { _id: 1 } }
  );
  if (!conv) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const messages = await getMessagesCollection();
  const docs = await messages
    .find({ conversationId: id })
    .sort({ createdAt: 1 })
    .limit(1000)
    .toArray();
  return NextResponse.json({ messages: docs });
}

export async function POST(request: Request, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: { role?: string; content?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const role = body.role === "assistant" || body.role === "system" ? body.role : "user";
  const content = typeof body.content === "string" ? body.content : "";
  if (!content.trim()) {
    return NextResponse.json({ error: "empty_content" }, { status: 400 });
  }

  const conversations = await getConversationsCollection();
  const conv = await conversations.findOne(
    { _id: id, userId: user.id },
    { projection: { _id: 1 } }
  );
  if (!conv) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const messages = await getMessagesCollection();
  const doc: MessageDoc = {
    _id: crypto.randomUUID(),
    conversationId: id,
    role,
    content,
    createdAt: new Date(),
  };
  await messages.insertOne(doc);
  await conversations.updateOne(
    { _id: id },
    { $set: { updatedAt: new Date() } }
  );

  return NextResponse.json({ message: doc }, { status: 201 });
}
