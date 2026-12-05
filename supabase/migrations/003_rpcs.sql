-- ============================================================================
-- IPL AUCTION ARENA - Authoritative Server-Side PL/pgSQL RPCs
-- Enforces row-level locks (FOR UPDATE) to eliminate race conditions,
-- negative balances, duplicate purchases, and unauthorized host commands.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.place_auction_bid(
  p_room_id UUID,
  p_participant_id UUID,
  p_amount_lakhs INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_session public.auction_sessions%ROWTYPE;
  v_settings public.auction_settings%ROWTYPE;
  v_part public.room_participants%ROWTYPE;
  v_player public.players%ROWTYPE;
  v_retained_spent INTEGER := 0;
  v_auction_spent INTEGER := 0;
  v_deduction INTEGER := 0;
  v_remaining_purse INTEGER := 0;
  v_squad_count INTEGER := 0;
  v_overseas_count INTEGER := 0;
  v_min_next_bid INTEGER := 0;
  v_target_bid INTEGER := 0;
  v_inc INTEGER := 25;
  v_slab JSONB;
  v_reserved_min INTEGER := 0;
BEGIN
  -- Lock authoritative session row for this room
  SELECT * INTO v_session FROM public.auction_sessions WHERE room_id = p_room_id FOR UPDATE;
  IF NOT FOUND OR v_session.phase <> 'bidding' OR v_session.current_player_id IS NULL THEN
    RAISE EXCEPTION 'Bidding is not currently active';
  END IF;

  IF v_session.timer_ends_at IS NOT NULL AND now() > v_session.timer_ends_at THEN
    RAISE EXCEPTION 'Auction timer has expired';
  END IF;

  SELECT * INTO v_settings FROM public.auction_settings WHERE room_id = p_room_id;
  SELECT * INTO v_part FROM public.room_participants WHERE id = p_participant_id AND room_id = p_room_id;
  IF NOT FOUND OR v_part.is_spectator OR v_part.franchise_code IS NULL THEN
    RAISE EXCEPTION 'Participant cannot bid without a selected franchise';
  END IF;

  IF v_session.highest_bidder_participant_id = p_participant_id THEN
    RAISE EXCEPTION 'You already hold the highest bid';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE id = v_session.current_player_id;

  -- Check squad and purse constraints atomically
  SELECT
    COALESCE(SUM(CASE WHEN acquisition_type IN ('retained','traded') THEN price_lakhs ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN acquisition_type IN ('auction','accelerated') THEN price_lakhs ELSE 0 END), 0),
    COUNT(*),
    COALESCE(SUM(CASE WHEN is_overseas THEN 1 ELSE 0 END), 0)
  INTO v_retained_spent, v_auction_spent, v_squad_count, v_overseas_count
  FROM public.team_squads
  WHERE room_id = p_room_id AND franchise_code = v_part.franchise_code;

  IF v_settings.include_retained_players AND v_settings.apply_retention_deductions THEN
    SELECT COALESCE(retention_deduction_lakhs, 0) INTO v_deduction
    FROM public.franchises WHERE code = v_part.franchise_code;
  END IF;

  v_remaining_purse := v_settings.starting_purse_lakhs - v_retained_spent - v_deduction - v_auction_spent;

  IF v_squad_count >= v_settings.max_squad_size THEN
    RAISE EXCEPTION 'Squad size limit (%) reached', v_settings.max_squad_size;
  END IF;

  IF v_player.is_overseas AND v_overseas_count >= v_settings.max_overseas THEN
    RAISE EXCEPTION 'Overseas limit (%) reached', v_settings.max_overseas;
  END IF;

  -- Compute legal next bid from configurable increment slabs
  IF v_session.current_bid_lakhs IS NULL THEN
    v_min_next_bid := v_player.base_price_lakhs;
  ELSE
    FOR v_slab IN SELECT * FROM jsonb_array_elements(v_settings.increment_slabs) LOOP
      IF (v_slab->>'upToLakhs') IS NULL OR v_session.current_bid_lakhs < (v_slab->>'upToLakhs')::INTEGER THEN
        v_inc := (v_slab->>'incrementLakhs')::INTEGER;
        EXIT;
      END IF;
    END LOOP;
    v_min_next_bid := v_session.current_bid_lakhs + v_inc;
  END IF;

  v_target_bid := COALESCE(p_amount_lakhs, v_min_next_bid);
  IF v_target_bid < v_min_next_bid THEN
    RAISE EXCEPTION 'Bid must be at least % lakhs', v_min_next_bid;
  END IF;

  IF v_settings.reserve_min_squad_budget THEN
    v_reserved_min := GREATEST(0, v_settings.min_squad_size - (v_squad_count + 1)) * 30;
  END IF;

  IF v_target_bid > (v_remaining_purse - v_reserved_min) THEN
    RAISE EXCEPTION 'Bid exceeds legal available budget';
  END IF;

  -- Record immutable bid & reset server countdown
  INSERT INTO public.bids (room_id, player_id, participant_id, franchise_code, amount_lakhs)
  VALUES (p_room_id, v_player.id, p_participant_id, v_part.franchise_code, v_target_bid);

  UPDATE public.auction_sessions
  SET current_bid_lakhs = v_target_bid,
      highest_bidder_participant_id = p_participant_id,
      highest_bidder_franchise = v_part.franchise_code,
      timer_ends_at = now() + make_interval(secs => v_settings.timer_duration_sec),
      updated_at = now()
  WHERE room_id = p_room_id;

  RETURN jsonb_build_object(
    'ok', true,
    'amount_lakhs', v_target_bid,
    'franchise_code', v_part.franchise_code
  );
END;
$$;


CREATE OR REPLACE FUNCTION public.settle_current_player(p_room_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_session public.auction_sessions%ROWTYPE;
  v_player public.players%ROWTYPE;
  v_pool_item public.auction_players%ROWTYPE;
  v_tx_type TEXT;
  v_acq_type TEXT;
BEGIN
  SELECT * INTO v_session FROM public.auction_sessions WHERE room_id = p_room_id FOR UPDATE;
  IF NOT FOUND OR v_session.phase <> 'bidding' OR v_session.current_player_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'No active player');
  END IF;

  SELECT * INTO v_player FROM public.players WHERE id = v_session.current_player_id;
  SELECT * INTO v_pool_item FROM public.auction_players
  WHERE room_id = p_room_id AND player_id = v_session.current_player_id FOR UPDATE;

  IF v_pool_item.status IN ('sold','unsold') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'Already settled');
  END IF;

  IF v_session.highest_bidder_franchise IS NOT NULL AND v_session.current_bid_lakhs IS NOT NULL THEN
    v_tx_type := CASE WHEN v_pool_item.is_accelerated THEN 'accelerated_sale' ELSE 'auction_sale' END;
    v_acq_type := CASE WHEN v_pool_item.is_accelerated THEN 'accelerated' ELSE 'auction' END;

    UPDATE public.auction_players
    SET status = 'sold',
        sold_to_franchise = v_session.highest_bidder_franchise,
        sold_to_participant_id = v_session.highest_bidder_participant_id,
        sold_price_lakhs = v_session.current_bid_lakhs
    WHERE id = v_pool_item.id;

    INSERT INTO public.team_squads (
      room_id, franchise_code, player_id, full_name, is_overseas, country, role, price_lakhs, acquisition_type
    ) VALUES (
      p_room_id, v_session.highest_bidder_franchise, v_player.id, v_player.full_name,
      v_player.is_overseas, v_player.country, v_player.specialism, v_session.current_bid_lakhs, v_acq_type
    );

    INSERT INTO public.auction_transactions (
      room_id, tx_type, franchise_code, player_id, player_name, amount_lakhs, description
    ) VALUES (
      p_room_id, v_tx_type, v_session.highest_bidder_franchise, v_player.id, v_player.full_name,
      v_session.current_bid_lakhs,
      format('%s sold to %s for %s lakhs', v_player.full_name, v_session.highest_bidder_franchise, v_session.current_bid_lakhs)
    );

    UPDATE public.auction_sessions
    SET phase = 'sold_reveal',
        phase_reveal_ends_at = now() + interval '3 seconds',
        updated_at = now()
    WHERE room_id = p_room_id;

    RETURN jsonb_build_object('ok', true, 'outcome', 'sold', 'franchise', v_session.highest_bidder_franchise);
  ELSE
    UPDATE public.auction_players SET status = 'unsold' WHERE id = v_pool_item.id;

    INSERT INTO public.auction_transactions (
      room_id, tx_type, franchise_code, player_id, player_name, amount_lakhs, description
    ) VALUES (
      p_room_id, 'unsold', NULL, v_player.id, v_player.full_name, 0,
      format('%s went unsold', v_player.full_name)
    );

    UPDATE public.auction_sessions
    SET phase = 'unsold_reveal',
        phase_reveal_ends_at = now() + interval '2.5 seconds',
        updated_at = now()
    WHERE room_id = p_room_id;

    RETURN jsonb_build_object('ok', true, 'outcome', 'unsold');
  END IF;
END;
$$;
