# IPL AUCTION ARENA — Real-Time Multiplayer IPL Auction Game

Production-grade, real-time multiplayer IPL Mock Auction web application built with a Neobrutalist esports broadcast aesthetic, an authoritative WebSocket + SQLite server, and a full Supabase PostgreSQL + Realtime + RPC migration bundle.

## Verified TATA IPL 2027 Dataset
Extracted deterministically from the two official PDFs in the repository via `scripts/extract_ipl2027_data.py`:
- **282** Auction Players across **39** official sets (`BA1` → `UAL9`) in `data/ipl2027/auction_players.json`
- **184** Retained & Traded Players across all **10** IPL franchises in `data/ipl2027/retained_players.json`
- **0** duplicate players and **0** cross-list overlaps (`data/ipl2027/dataset_audit.json`)
- All amounts stored internally in integer **Lakhs** and rendered across the UI in **Crores** (`₹X.XX Cr`)

## Quick Start (Local Authoritative Multiplayer)

```bash
npm install
npm run dev
```
- Frontend (Vite): `http://localhost:5173`
- Authoritative API + WebSocket server: `http://localhost:3001` (`ws://localhost:3001/ws`)

### Production Build & Run
```bash
npm run build
npm start
```

### Run Automated Tests
```bash
npm test
```

## Deployment
- **Single-Service Full Stack (Recommended — Render / Railway / Docker)**: Uses `render.yaml` or `Dockerfile` (`npm ci && npm run build` + `npm start`). Serves `dist/`, `/api/*`, and `/ws` WebSockets on one origin with `sql.js` persistence (`DB_PATH`).
- **Vercel Frontend + Hosted WebSocket Backend**: `vercel.json` builds `dist/` cleanly with zero native C++ build dependencies (`sql.js`). Set `VITE_API_BASE_URL=https://your-backend-url` in Vercel Environment Variables so `/api/*` and `wss://` WebSocket calls route to your Render/Railway backend.

## Optional Supabase PostgreSQL + Realtime Mode
Complete PostgreSQL schema (`14` tables), RLS policies, row-locked PL/pgSQL RPCs (`place_auction_bid`, `settle_current_player`), and IPL 2027 seed SQL live in `supabase/migrations/`. See [supabase/README.md](supabase/README.md) for setup.

---
Made with ❤️ by **Irfan**
