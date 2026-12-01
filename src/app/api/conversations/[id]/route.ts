import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  getConversationsCollection,
  getMessagesCollection,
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
  const col = await getConversationsCollection();
  const doc = await col.findOne({ _id: id, userId: user.id });
  if (!doc) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ conversation: doc });
}

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: { title?: string; gatewayChatId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const update: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof body.title === "string" && body.title.trim()) {
    update.title = body.title.trim().slice(0, 120);
  }
  if (typeof body.gatewayChatId === "string" && body.gatewayChatId) {
    update.gatewayChatId = body.gatewayChatId;
  }

  const col = await getConversationsCollection();
  const doc = await col.findOneAndUpdate(
    { _id: id, userId: user.id },
    { $set: update },
    { returnDocument: "after" }
  );
  if (!doc) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ conversation: doc });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const col = await getConversationsCollection();
  const result = await col.deleteOne({ _id: id, userId: user.id });
  if (result.deletedCount === 0) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const messages = await getMessagesCollection();
  await messages.deleteMany({ conversationId: id });
  return NextResponse.json({ ok: true });
}
