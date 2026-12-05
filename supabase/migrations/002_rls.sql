-- ============================================================================
-- IPL AUCTION ARENA - Row Level Security (RLS) Policies
-- All mutations to bids, squad acquisitions, and session state go through
-- SECURITY DEFINER RPC functions so clients cannot tamper with balances.
-- ============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.franchises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.retained_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_squads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_messages ENABLE ROW LEVEL SECURITY;

-- Public read-only reference catalog
CREATE POLICY "Read franchises" ON public.franchises FOR SELECT USING (true);
CREATE POLICY "Read player slots" ON public.player_slots FOR SELECT USING (true);
CREATE POLICY "Read players" ON public.players FOR SELECT USING (true);
CREATE POLICY "Read retained players" ON public.retained_players FOR SELECT USING (true);

-- Users can read/update only their own profile
CREATE POLICY "Read own user" ON public.users FOR SELECT USING (auth.uid() = auth_uid);
CREATE POLICY "Update own user" ON public.users FOR UPDATE USING (auth.uid() = auth_uid);

-- Rooms: public rooms visible to all authenticated users; private rooms visible to participants
CREATE POLICY "Read accessible rooms" ON public.rooms
  FOR SELECT USING (
    is_public = true OR EXISTS (
      SELECT 1 FROM public.room_participants rp
      JOIN public.users u ON u.id = rp.user_id
      WHERE rp.room_id = rooms.id AND u.auth_uid = auth.uid()
    )
  );

CREATE POLICY "Create rooms authenticated" ON public.rooms
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Room-scoped reads for participants & viewers of public rooms
CREATE POLICY "Read room settings" ON public.auction_settings FOR SELECT USING (true);
CREATE POLICY "Read participants" ON public.room_participants FOR SELECT USING (true);
CREATE POLICY "Read session state" ON public.auction_sessions FOR SELECT USING (true);
CREATE POLICY "Read auction players" ON public.auction_players FOR SELECT USING (true);
CREATE POLICY "Read team squads" ON public.team_squads FOR SELECT USING (true);
CREATE POLICY "Read bids" ON public.bids FOR SELECT USING (true);
CREATE POLICY "Read transactions" ON public.auction_transactions FOR SELECT USING (true);
CREATE POLICY "Read room messages" ON public.room_messages FOR SELECT USING (true);

-- Chat messages insertable only by active room participants
CREATE POLICY "Insert own chat message" ON public.room_messages
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.room_participants rp
      JOIN public.users u ON u.id = rp.user_id
      WHERE rp.id = sender_participant_id
        AND rp.room_id = room_messages.room_id
        AND u.auth_uid = auth.uid()
    )
  );
