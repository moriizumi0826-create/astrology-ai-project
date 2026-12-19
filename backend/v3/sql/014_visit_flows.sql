-- Apply once after 012. No changes to daily counts.
begin;
create table public.v3_flows (
  visitor_id uuid not null,
  session_id uuid not null,
  started_on date not null,
  source text not null check (source in ('note','google','sns','other','unknown')),
  article text,
  reached boolean not null,
  primary key (visitor_id, session_id),
  check (article is null or
         (source = 'note' and article in ('note_01','note_02','note_03','note_04','note_05')) or
         (source = 'sns' and article = 'x_05'))
);
alter table public.v3_flows enable row level security;
alter table public.v3_flows force row level security;
revoke all on public.v3_flows from public, anon, authenticated, service_role;

create function public.v3_record_flow(p_visitor_id uuid, p_session_id uuid,
  p_source text, p_article text, p_reached boolean)
returns void language sql security definer set search_path = '' as $$
  insert into public.v3_flows as f
    (visitor_id, session_id, started_on, source, article, reached)
  values (p_visitor_id, p_session_id, (clock_timestamp() at time zone 'Asia/Tokyo')::date,
          p_source, p_article, p_reached)
  on conflict (visitor_id, session_id) do update set reached = true
    where excluded.reached and not f.reached;
$$;
revoke all on function public.v3_record_flow(uuid,uuid,text,text,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.v3_record_flow(uuid,uuid,text,text,boolean) to service_role;
commit;
