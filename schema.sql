-- Anonymous, capability-based access: poll UUID is the invitation; edit UUID is private.
create table public.schedular_polls (
 id uuid primary key,
 title text not null check (length(btrim(title)) between 1 and 100),
 zone text not null check (length(zone) between 1 and 100),
 rows jsonb not null,
 duration integer not null check (duration in (1,2,3,4,6))
);
create table public.schedular_responses (
 poll_id uuid not null references public.schedular_polls(id) on delete cascade,
 id uuid not null,
 edit_token uuid not null,
 name text not null check (length(btrim(name)) between 1 and 80),
 slots jsonb not null,
 primary key(poll_id,id)
);
alter table public.schedular_polls enable row level security;
alter table public.schedular_responses enable row level security;
revoke all on public.schedular_polls,public.schedular_responses from public,anon,authenticated;
grant select,insert on public.schedular_polls to anon;
grant select(poll_id,id,name,slots),insert(poll_id,id,edit_token,name,slots),update(name,slots) on public.schedular_responses to anon;
create function public.schedular_header(part integer) returns text
language sql stable security invoker set search_path = ''
as $$ select split_part(coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'x-client-info',''), '/', part) $$;
revoke all on function public.schedular_header(integer) from public,authenticated;
grant execute on function public.schedular_header(integer) to anon;
create function public.schedular_valid_rows(r jsonb) returns boolean
language plpgsql immutable security invoker set search_path = ''
as $$
declare rowval jsonb; slot jsonb; lastval numeric;
begin
 if jsonb_typeof(r)<>'array' or jsonb_array_length(r) not between 1 and 14 then return false; end if;
 for rowval in select value from jsonb_array_elements(r) loop
  if jsonb_typeof(rowval)<>'array' or jsonb_array_length(rowval)<>24 then return false; end if;
  lastval:=null;
  for slot in select value from jsonb_array_elements(rowval) loop
   if jsonb_typeof(slot)<>'number' or (slot::text)::numeric not between 0 and 4102444800000 or mod((slot::text)::numeric,1)<>0 then return false; end if;
   if lastval is not null and (slot::text)::numeric<>lastval+1800000 then return false; end if;
   lastval:=(slot::text)::numeric;
  end loop;
 end loop;
 return true;
exception when others then return false;
end $$;
revoke all on function public.schedular_valid_rows(jsonb) from public,authenticated;
grant execute on function public.schedular_valid_rows(jsonb) to anon;
alter table public.schedular_polls add constraint schedular_valid_rows_check check(public.schedular_valid_rows(rows));
create function public.schedular_valid_response(pid uuid, picked jsonb) returns boolean
language plpgsql stable security invoker set search_path = ''
as $$
declare poll_rows jsonb;
begin
 if jsonb_typeof(picked)<>'array' or jsonb_array_length(picked)>336 then return false; end if;
 select rows into poll_rows from public.schedular_polls where id=pid;
 if poll_rows is null then return false; end if;
 return not exists (select 1 from jsonb_array_elements(picked) s where not exists (
  select 1 from jsonb_array_elements(poll_rows) r cross join lateral jsonb_array_elements(r.value) t where t.value=s.value
 )) and (select count(distinct value)=count(*) from jsonb_array_elements(picked));
exception when others then return false;
end $$;
revoke all on function public.schedular_valid_response(uuid,jsonb) from public,authenticated;
grant execute on function public.schedular_valid_response(uuid,jsonb) to anon;
create policy schedular_poll_read on public.schedular_polls for select to anon using(id::text=(select public.schedular_header(2)));
create policy schedular_poll_create on public.schedular_polls for insert to anon with check(id::text=(select public.schedular_header(2)));
create policy schedular_response_read on public.schedular_responses for select to anon using(poll_id::text=(select public.schedular_header(2)));
create policy schedular_response_create on public.schedular_responses for insert to anon with check(
 poll_id::text=(select public.schedular_header(2)) and edit_token::text=(select public.schedular_header(3)) and public.schedular_valid_response(poll_id,slots)
);
create policy schedular_response_edit on public.schedular_responses for update to anon using(
 poll_id::text=(select public.schedular_header(2)) and edit_token::text=(select public.schedular_header(3))
) with check(
 poll_id::text=(select public.schedular_header(2)) and edit_token::text=(select public.schedular_header(3)) and public.schedular_valid_response(poll_id,slots)
);

