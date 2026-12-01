import { NextResponse } from "next/server";
import {
  createSessionToken,
  hashPassword,
  normalizeUsername,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  validateCredentials,
} from "@/lib/auth";
import { getUsersCollection, type UserDoc } from "@/lib/mongo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: { username?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const username = normalizeUsername(
    typeof body.username === "string" ? body.username : ""
  );
  const password = typeof body.password === "string" ? body.password : "";

  const problem = validateCredentials(username, password);
  if (problem) {
    return NextResponse.json(
      { error: "validation", detail: problem },
      { status: 400 }
    );
  }

  const users = await getUsersCollection();
  const existing = await users.findOne(
    { username },
    { projection: { _id: 1 } }
  );
  if (existing) {
    return NextResponse.json(
      { error: "username_taken", detail: "Username sudah dipakai, coba yang lain." },
      { status: 409 }
    );
  }

  const doc: UserDoc = {
    _id: crypto.randomUUID(),
    username,
    passwordHash: hashPassword(password),
    createdAt: new Date(),
  };

  try {
    await users.insertOne(doc);
  } catch {
    // Unique index race: someone registered the same username concurrently.
    return NextResponse.json(
      { error: "username_taken", detail: "Username sudah dipakai, coba yang lain." },
      { status: 409 }
    );
  }

  const token = await createSessionToken({ id: doc._id, name: doc.username });
  const response = NextResponse.json(
    { user: { id: doc._id, name: doc.username } },
    { status: 201 }
  );
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return response;
}
