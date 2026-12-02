"use client";

import { useState } from "react";
import { Cat, Loader2, Lock, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type AuthMode = "login" | "signup";

export function LoginGate({ onSuccess }: { onSuccess: () => void }) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    const uname = username.trim();
    const pass = password;
    if (!uname || !pass) {
      setError("Username dan password wajib diisi.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: uname, password: pass }),
      });
      if (!res.ok) {
        let detail =
          mode === "login"
            ? "Username atau password salah."
            : "Gagal membuat akun.";
        try {
          const data = (await res.json()) as { detail?: string };
          if (data.detail) detail = data.detail;
        } catch {
          // keep default detail
        }
        setError(detail);
        setLoading(false);
        return;
      }
      onSuccess();
    } catch {
      setError("Tidak dapat menghubungi server. Coba lagi.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Cat className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-semibold tracking-tight">Dzeck</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Backend berjalan di InstaBox &middot; frontend di sini
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border bg-card p-6 shadow-sm"
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError(null);
                  }}
                  placeholder="masukkan username"
                  className="pl-9"
                  autoCapitalize="none"
                  autoFocus
                />
              </div>
              {mode === "signup" && (
                <p className="text-xs text-muted-foreground">
                  3-24 karakter: huruf kecil, angka, titik, atau underscore.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder={
                    mode === "login"
                      ? "Masukkan password"
                      : "Buat password (minimal 6 karakter)"
                  }
                  className="pl-9"
                />
              </div>
            </div>
            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={loading || !username.trim() || !password}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  {mode === "login" ? "Memeriksa..." : "Membuat akun..."}
                </>
              ) : mode === "login" ? (
                "Masuk"
              ) : (
                "Buat akun"
              )}
            </Button>
          </div>
        </form>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          {mode === "login" ? (
            <>
              Belum punya akun?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Daftar
              </button>
            </>
          ) : (
            <>
              Sudah punya akun?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Masuk
              </button>
            </>
          )}
        </p>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          MongoDB Atlas &middot; JWT session &middot; WebSocket ke gateway Dzeck
        </p>
      </div>
    </div>
  );
}
