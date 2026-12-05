# Supabase Setup Guide — IPL AUCTION ARENA

The application runs **out of the box** using the authoritative Node.js + WebSocket + SQLite server (`npm run dev`), AND ships with a complete production PostgreSQL + Supabase Realtime backend bundle in `supabase/migrations/`.

## 1. Run Migrations in Supabase SQL Editor (or `supabase db push`)

Execute the files in `supabase/migrations/` in exact order:
1. `001_schema.sql` — Creates all 14 normalized tables (`users`, `franchises`, `player_slots`, `players`, `retained_players`, `rooms`, `auction_settings`, `room_participants`, `auction_sessions`, `auction_players`, `team_squads`, `bids`, `auction_transactions`, `room_messages`) and adds live tables to `supabase_realtime`.
2. `002_rls.sql` — Enables Row Level Security and read/chat policies (financial/auction mutations are locked down behind `SECURITY DEFINER` RPCs).
3. `003_rpcs.sql` — Installs atomic row-locked RPCs (`place_auction_bid`, `settle_current_player`) using `SELECT ... FOR UPDATE`.
4. `004_seed_ipl2027.sql` — Seeds all 10 IPL franchises, 39 slots, 282 auction players, and 184 retained players directly from the official TATA IPL 2027 PDFs.

## 2. Configure Frontend Environment Variables

Copy `.env.example` to `.env` and populate ONLY the public anon key (never expose `service_role` in frontend code):

```env
VITE_BACKEND_MODE=supabase
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```
