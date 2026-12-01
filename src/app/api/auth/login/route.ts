import { NextResponse } from "next/server";
import {
  createSessionToken,
  normalizeUsername,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  verifyPassword,
} from "@/lib/auth";
import { getUsersCollection } from "@/lib/mongo";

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
  if (!username || !password) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const users = await getUsersCollection();
  const user = await users.findOne({ username });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return NextResponse.json(
      {
        error: "invalid_credentials",
        detail:
          "Username atau password salah. Belum punya akun? Klik \"Daftar\" untuk membuat akun baru.",
      },
      { status: 401 }
    );
  }

  const token = await createSessionToken({ id: user._id, name: user.username });
  const response = NextResponse.json({
    user: { id: user._id, name: user.username },
  });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return response;
}
