import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TOKEN_TIMEOUT_MS = 15_000;

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const gatewayUrl = process.env.NANOBOT_GATEWAY_URL;
  const bootstrapSecret = process.env.NANOBOT_BOOTSTRAP_SECRET;
  if (!gatewayUrl || !bootstrapSecret) {
    return NextResponse.json(
      { error: "gateway_not_configured" },
      { status: 500 }
    );
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TOKEN_TIMEOUT_MS);
    const res = await fetch(`${gatewayUrl}/auth/token`, {
      method: "GET",
      headers: { Authorization: `Bearer ${bootstrapSecret}` },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);

    if (!res.ok) {
      return NextResponse.json(
        { error: "gateway_token_failed", status: res.status },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { token?: string; expires_in?: number };
    if (!data.token) {
      return NextResponse.json(
        { error: "gateway_token_missing" },
        { status: 502 }
      );
    }

    return NextResponse.json({
      wsUrl: `${gatewayUrl.replace(/^http/, "ws")}/`,
      token: data.token,
      expiresIn: typeof data.expires_in === "number" ? data.expires_in : 300,
    });
  } catch (error) {
    console.error("chat/token error:", error);
    return NextResponse.json({ error: "gateway_unreachable" }, { status: 502 });
  }
}
