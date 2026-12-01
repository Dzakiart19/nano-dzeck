import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getConversationsCollection, type ConversationDoc } from "@/lib/mongo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const col = await getConversationsCollection();
  const docs = await col
    .find({ userId: user.id })
    .sort({ updatedAt: -1 })
    .limit(200)
    .toArray();

  return NextResponse.json({ conversations: docs });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { title?: string; gatewayChatId?: string | null } = {};
  try {
    body = await request.json();
  } catch {
    // allow empty body
  }

  const now = new Date();
  const doc: ConversationDoc = {
    _id: crypto.randomUUID(),
    userId: user.id,
    title:
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : "Percakapan baru",
    gatewayChatId:
      typeof body.gatewayChatId === "string" ? body.gatewayChatId : null,
    createdAt: now,
    updatedAt: now,
  };

  const col = await getConversationsCollection();
  await col.insertOne(doc);
  return NextResponse.json({ conversation: doc }, { status: 201 });
}
