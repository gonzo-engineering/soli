-- Encrypted playback: per-track keys, play sessions, and atomic start/commit functions.
-- Run in the Supabase SQL editor. Safe to re-run: tables and functions are created idempotently.
--
-- Money rules live here (one transaction, row-locked) so the API can't double-charge or
-- overspend. Key handling lives in the API: keys are stored WRAPPED (AES-256-GCM with a
-- master key the database never sees), so a database leak alone cannot decrypt any audio.

-- 1. Guard: stop early if the schema isn't what this migration assumes.
do $$
declare
  bad text;
begin
  bad := (
    select string_agg(format('%s.%s is %s', table_name, column_name, data_type), ', ')
    from information_schema.columns
    where table_schema = 'public'
      and (table_name, column_name) in (('users','id'), ('tracks','id'), ('tracks','artist_id'),
                                        ('artists','id'), ('streams','id'), ('artist_members','user_id'),
                                        ('artist_members','artist_id'))
      and data_type <> 'uuid'
  );
  if bad is not null then
    raise exception 'Expected uuid columns but found: %', bad;
  end if;
end $$;

-- 2. Tracks point at the encrypted HLS directory on IPFS.
alter table public.tracks add column if not exists ipfs_cid text;

-- 3. Wrapped track keys. Service role only.
create table if not exists public.track_keys (
  track_id uuid primary key references public.tracks (id) on delete cascade,
  wrapped_key text not null,
  created_at timestamptz not null default now()
);
alter table public.track_keys enable row level security;
revoke all on public.track_keys from public, anon, authenticated;
grant all on public.track_keys to service_role;

-- 4. Play sessions: one row per play. Created when playback starts, charged on commit.
create table if not exists public.play_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  track_id uuid not null references public.tracks (id) on delete cascade,
  artist_id uuid not null references public.artists (id),
  price numeric not null default 0 check (price >= 0),
  started_at timestamptz not null default now(),
  committed_at timestamptz
);
create index if not exists idx_play_sessions_user_started on public.play_sessions (user_id, started_at desc);
create index if not exists idx_play_sessions_track on public.play_sessions (track_id);
alter table public.play_sessions enable row level security;
revoke all on public.play_sessions from public, anon, authenticated;
grant all on public.play_sessions to service_role;

-- 5. Start a play: checks the track is playable and the listener can afford it.
--    Artists who belong to the track's artist are never charged.
--    (Plain assignments are used instead of SELECT ... INTO, which the Supabase editor
--    mistakes for the table-creating form of that statement.)
create or replace function public.start_play_session(p_user_id uuid, p_track_id uuid)
returns table (session_id uuid, session_price numeric)
language plpgsql
set search_path = ''
as $$
declare
  v_artist uuid;
  v_price numeric;
  v_balance numeric;
begin
  v_artist := (
    select t.artist_id
    from public.tracks t
    join public.track_keys k on k.track_id = t.id
    where t.id = p_track_id
  );
  if v_artist is null then
    raise exception 'track_not_playable';
  end if;

  if not exists (select 1 from public.users u where u.id = p_user_id) then
    raise exception 'user_not_found';
  end if;
  v_balance := (select u.tokens_balance from public.users u where u.id = p_user_id);
  v_price := (select u.pay_per_stream from public.users u where u.id = p_user_id);

  if exists (
    select 1 from public.artist_members m
    where m.user_id = p_user_id and m.artist_id = v_artist
  ) then
    v_price := 0;
  end if;

  if v_balance < v_price then
    raise exception 'insufficient_tokens';
  end if;

  return query
    insert into public.play_sessions (user_id, track_id, artist_id, price)
    values (p_user_id, p_track_id, v_artist, v_price)
    returning id, price;
end;
$$;

-- 6. Commit a play: only after the threshold has passed on the SERVER's clock. Idempotent.
create or replace function public.commit_play_session(
  p_user_id uuid,
  p_session_id uuid,
  p_threshold_seconds integer
)
returns table (charged numeric, balance numeric, already_committed boolean)
language plpgsql
set search_path = ''
as $$
declare
  s public.play_sessions%rowtype;
  v_balance numeric;
  v_rows integer;
begin
  -- Lock the session row so concurrent commits for it run one at a time.
  perform 1 from public.play_sessions
  where id = p_session_id and user_id = p_user_id
  for update;
  if not found then
    raise exception 'session_not_found';
  end if;
  s := (select ps from public.play_sessions ps where ps.id = p_session_id);

  if s.committed_at is not null then
    v_balance := (select u.tokens_balance from public.users u where u.id = p_user_id);
    return query select 0::numeric, v_balance, true;
    return;
  end if;

  if now() < s.started_at + make_interval(secs => p_threshold_seconds) then
    raise exception 'too_early';
  end if;

  if s.price > 0 then
    update public.users
    set tokens_balance = tokens_balance - s.price, updated_at = now()
    where id = p_user_id and tokens_balance >= s.price;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then
      raise exception 'insufficient_tokens';
    end if;
  end if;
  v_balance := (select u.tokens_balance from public.users u where u.id = p_user_id);

  insert into public.streams (id, user_id, artist_id, track_id, tokens_used)
  values (s.id, s.user_id, s.artist_id, s.track_id, s.price);

  insert into public.earnings_ledger (artist_id, stream_id, tokens_earned, earned_at)
  values (s.artist_id, s.id, s.price, now());

  update public.play_sessions set committed_at = now() where id = s.id;

  return query select s.price, v_balance, false;
end;
$$;

-- 7. Only the API (service role) may call these. Supabase grants EXECUTE to anon and
--    authenticated by default, so revoke explicitly.
revoke all on function public.start_play_session(uuid, uuid) from public, anon, authenticated;
revoke all on function public.commit_play_session(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.start_play_session(uuid, uuid) to service_role;
grant execute on function public.commit_play_session(uuid, uuid, integer) to service_role;
