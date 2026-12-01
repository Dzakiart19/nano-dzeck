# Dzeck

Dzeck adalah web chat AI agent pribadi yang bisa dipakai publik: siapa pun bisa membuat akun, login, dan mengobrol dengan agent.

## Fitur

- Signup / login multi-user (username + password, hash scrypt, session JWT httpOnly cookie)
- Chat streaming real-time via WebSocket langsung ke gateway agent
- Percakapan dan riwayat pesan per-user tersimpan di MongoDB Atlas
- Reasoning model ditampilkan collapsible ("Proses berpikir")

## Arsitektur

- **Frontend**: Next.js 16 (App Router) + Tailwind CSS 4 + shadcn/ui
- **Engine agent**: gateway WebSocket nanobot (model NVIDIA Nemotron via provider OpenAI-compatible), hosting di InstaBox
- **Database**: MongoDB Atlas (collections: `users`, `conversations`, `messages`)
- **Keamanan**: secret `NANOBOT_BOOTSTRAP_SECRET` hanya ada di server. Browser menerima token WebSocket short-lived (5 menit, sekali pakai) lewat `/api/chat/token` yang wajib login.

Alur: browser -> API route (validasi session JWT) -> minta token ke gateway -> browser konek `wss://gateway/?token=...` -> chat streaming.

## Menjalankan lokal

```bash
bun install
cp .env.example .env.local   # isi nilai asli
bun run dev
```

## Environment

| Variabel | Keterangan |
|----------|------------|
| `MONGODB_URI` | Connection string MongoDB Atlas |
| `MONGODB_DATABASE` | Nama database (default `dzeck`) |
| `NANOBOT_GATEWAY_URL` | URL publik gateway agent (HTTP(S)) |
| `NANOBOT_BOOTSTRAP_SECRET` | `tokenIssueSecret` di `channels.websocket` config gateway |
| `JWT_SECRET_KEY` | Secret untuk sign session JWT |

## Deploy Vercel

Set kelima env var di atas pada project Vercel, lalu deploy. WebSocket dibuka langsung oleh browser ke gateway (bukan lewat Vercel), jadi tidak ada batasan serverless.
