-- ============================================================================
-- IPL AUCTION ARENA - Supabase / PostgreSQL Schema (14 Core Tables)
-- All monetary columns are stored strictly in integer LAKHS (100L = ₹1.00 Cr)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. users (linked to Supabase auth.users or guest session profiles)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid UUID UNIQUE,
  display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 40),
  avatar_url TEXT,
  sound_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. franchises (the 10 IPL franchises)
CREATE TABLE IF NOT EXISTS public.franchises (
  code TEXT PRIMARY KEY CHECK (code IN ('CSK','MI','RCB','KKR','SRH','RR','DC','PBKS','GT','LSG')),
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  city TEXT NOT NULL,
  primary_color TEXT NOT NULL,
  secondary_color TEXT NOT NULL,
  text_on_primary TEXT NOT NULL,
  motto TEXT NOT NULL,
  titles INTEGER NOT NULL DEFAULT 0,
  retention_deduction_lakhs INTEGER NOT NULL DEFAULT 0
);

-- 3. player_slots (preserved exact slot order from source dataset)
CREATE TABLE IF NOT EXISTS public.player_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_key TEXT NOT NULL DEFAULT 'ipl_2027_official',
  set_no INTEGER NOT NULL,
  set_code TEXT NOT NULL,
  category_name TEXT NOT NULL,
  player_count INTEGER NOT NULL DEFAULT 0,
  UNIQUE (dataset_key, set_no)
);

-- 4. players (complete auction player catalog)
CREATE TABLE IF NOT EXISTS public.players (
  id TEXT PRIMARY KEY,
  dataset_key TEXT NOT NULL DEFAULT 'ipl_2027_official',
  sr_no INTEGER NOT NULL,
  slot_id UUID REFERENCES public.player_slots(id) ON DELETE CASCADE,
  set_no INTEGER NOT NULL,
  set_code TEXT NOT NULL,
  first_name TEXT NOT NULL,
  surname TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL,
  country TEXT NOT NULL,
  is_overseas BOOLEAN NOT NULL DEFAULT false,
  state_association TEXT,
  dob TEXT,
  age INTEGER,
  specialism TEXT NOT NULL CHECK (specialism IN ('BATTER','BOWLER','ALL-ROUNDER','WICKETKEEPER')),
  batting_style TEXT,
  bowling_style TEXT,
  test_caps INTEGER,
  odi_caps INTEGER,
  t20_caps INTEGER,
  ipl_caps INTEGER,
  ipl_2026_team TEXT,
  ipl_2026_matches INTEGER,
  cua_status TEXT NOT NULL CHECK (cua_status IN ('Capped','Uncapped','Associate')),
  base_price_lakhs INTEGER NOT NULL CHECK (base_price_lakhs > 0),
  image_url TEXT,
  UNIQUE (dataset_key, sr_no)
);

-- 5. retained_players (authoritative retained/traded players list)
CREATE TABLE IF NOT EXISTS public.retained_players (
  id TEXT PRIMARY KEY,
  dataset_key TEXT NOT NULL DEFAULT 'ipl_2027_official',
  franchise_code TEXT NOT NULL REFERENCES public.franchises(code),
  full_name TEXT NOT NULL,
  raw_name TEXT NOT NULL,
  is_overseas BOOLEAN NOT NULL DEFAULT false,
  is_traded BOOLEAN NOT NULL DEFAULT false,
  country TEXT NOT NULL,
  role TEXT CHECK (role IN ('BATTER','BOWLER','ALL-ROUNDER','WICKETKEEPER')),
  salary_lakhs INTEGER NOT NULL CHECK (salary_lakhs >= 0),
  batting_style TEXT,
  bowling_style TEXT,
  age INTEGER,
  image_url TEXT
);

-- 6. rooms (public & private multiplayer rooms)
CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  host_user_id UUID REFERENCES public.users(id),
  is_public BOOLEAN NOT NULL DEFAULT true,
  dataset_key TEXT NOT NULL DEFAULT 'ipl_2027_official',
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','live','completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. auction_settings (per-room configuration)
CREATE TABLE IF NOT EXISTS public.auction_settings (
  room_id UUID PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  min_participants INTEGER NOT NULL DEFAULT 2 CHECK (min_participants BETWEEN 2 AND 10),
  max_participants INTEGER NOT NULL DEFAULT 10 CHECK (max_participants BETWEEN 2 AND 10),
  timer_duration_sec INTEGER NOT NULL DEFAULT 20 CHECK (timer_duration_sec BETWEEN 5 AND 120),
  starting_purse_lakhs INTEGER NOT NULL DEFAULT 13000 CHECK (starting_purse_lakhs >= 500),
  apply_retention_deductions BOOLEAN NOT NULL DEFAULT true,
  include_retained_players BOOLEAN NOT NULL DEFAULT true,
  max_squad_size INTEGER NOT NULL DEFAULT 25 CHECK (max_squad_size BETWEEN 15 AND 30),
  min_squad_size INTEGER NOT NULL DEFAULT 18 CHECK (min_squad_size BETWEEN 11 AND 25),
  max_overseas INTEGER NOT NULL DEFAULT 8 CHECK (max_overseas BETWEEN 4 AND 12),
  reserve_min_squad_budget BOOLEAN NOT NULL DEFAULT true,
  sound_enabled_by_default BOOLEAN NOT NULL DEFAULT true,
  auto_bid_enabled BOOLEAN NOT NULL DEFAULT true,
  auction_format TEXT NOT NULL DEFAULT 'retained_2027' CHECK (auction_format IN ('retained_2027','mega_fresh')),
  increment_slabs JSONB NOT NULL DEFAULT '[{"upToLakhs":100,"incrementLakhs":5},{"upToLakhs":200,"incrementLakhs":10},{"upToLakhs":500,"incrementLakhs":20},{"upToLakhs":null,"incrementLakhs":25}]'::jsonb
);

-- 8. room_participants (players + spectators)
CREATE TABLE IF NOT EXISTS public.room_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id),
  display_name TEXT NOT NULL,
  is_host BOOLEAN NOT NULL DEFAULT false,
  is_spectator BOOLEAN NOT NULL DEFAULT false,
  franchise_code TEXT REFERENCES public.franchises(code),
  connected BOOLEAN NOT NULL DEFAULT true,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (room_id, franchise_code)
);

-- 9. auction_sessions (single authoritative live state per room)
CREATE TABLE IF NOT EXISTS public.auction_sessions (
  room_id UUID PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  phase TEXT NOT NULL DEFAULT 'waiting' CHECK (phase IN ('waiting','slot_intro','bidding','sold_reveal','unsold_reveal','paused','unsold_pool','completed')),
  phase_before_pause TEXT,
  current_slot_no INTEGER,
  current_player_id TEXT REFERENCES public.players(id),
  current_bid_lakhs INTEGER,
  highest_bidder_participant_id UUID REFERENCES public.room_participants(id),
  highest_bidder_franchise TEXT REFERENCES public.franchises(code),
  timer_ends_at TIMESTAMPTZ,
  paused_remaining_ms INTEGER,
  phase_reveal_ends_at TIMESTAMPTZ,
  passed_participant_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. auction_players (room-specific randomized order per slot + status)
CREATE TABLE IF NOT EXISTS public.auction_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES public.players(id),
  set_no INTEGER NOT NULL,
  set_code TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','sold','unsold','skipped')),
  sold_to_franchise TEXT REFERENCES public.franchises(code),
  sold_to_participant_id UUID REFERENCES public.room_participants(id),
  sold_price_lakhs INTEGER,
  is_accelerated BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (room_id, player_id)
);

-- 11. team_squads (retained + auction-acquired players for each room & franchise)
CREATE TABLE IF NOT EXISTS public.team_squads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  franchise_code TEXT NOT NULL REFERENCES public.franchises(code),
  player_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  is_overseas BOOLEAN NOT NULL DEFAULT false,
  country TEXT NOT NULL,
  role TEXT CHECK (role IN ('BATTER','BOWLER','ALL-ROUNDER','WICKETKEEPER')),
  price_lakhs INTEGER NOT NULL CHECK (price_lakhs >= 0),
  acquisition_type TEXT NOT NULL CHECK (acquisition_type IN ('retained','traded','auction','accelerated')),
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (room_id, player_id)
);

-- 12. bids (immutable audit log of every valid bid)
CREATE TABLE IF NOT EXISTS public.bids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES public.players(id),
  participant_id UUID NOT NULL REFERENCES public.room_participants(id),
  franchise_code TEXT NOT NULL REFERENCES public.franchises(code),
  amount_lakhs INTEGER NOT NULL CHECK (amount_lakhs > 0),
  is_auto_bid BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. auction_transactions (immutable financial & state ledger)
CREATE TABLE IF NOT EXISTS public.auction_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('retention','retention_deduction','auction_sale','accelerated_sale','unsold','slot_skipped')),
  franchise_code TEXT REFERENCES public.franchises(code),
  player_id TEXT,
  player_name TEXT,
  amount_lakhs INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. room_messages (real-time chat, reactions & system announcements)
CREATE TABLE IF NOT EXISTS public.room_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  sender_participant_id UUID REFERENCES public.room_participants(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL,
  franchise_code TEXT REFERENCES public.franchises(code),
  kind TEXT NOT NULL DEFAULT 'chat' CHECK (kind IN ('chat','emoji','system')),
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auction_players_room_set ON public.auction_players(room_id, set_no, order_index);
CREATE INDEX IF NOT EXISTS idx_team_squads_room_team ON public.team_squads(room_id, franchise_code);
CREATE INDEX IF NOT EXISTS idx_bids_room_player ON public.bids(room_id, player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_room_messages_room ON public.room_messages(room_id, created_at ASC);

-- Enable Supabase Realtime on live multiplayer tables
ALTER PUBLICATION supabase_realtime ADD TABLE
  public.rooms,
  public.room_participants,
  public.auction_sessions,
  public.auction_players,
  public.team_squads,
  public.bids,
  public.auction_transactions,
  public.room_messages;
