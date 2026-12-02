-- Run in Supabase SQL Editor. First create the owner account in Authentication > Users.
create extension if not exists pgcrypto;
create table public.workspaces (id uuid primary key default gen_random_uuid(),name text not null default 'TPOP Analytics',created_at timestamptz not null default now());
create table public.workspace_members (workspace_id uuid not null references public.workspaces(id) on delete cascade,user_id uuid not null references auth.users(id) on delete cascade,role text not null check(role in ('owner','admin','viewer')),primary key(workspace_id,user_id));
create function public.is_workspace_member(p_workspace uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.workspace_members where workspace_id=p_workspace and user_id=(select auth.uid()))$$;
create function public.can_edit_workspace(p_workspace uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.workspace_members where workspace_id=p_workspace and user_id=(select auth.uid()) and role in ('owner','admin'))$$;
create table public.music_videos (id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.workspaces(id) on delete cascade,title text not null,artist_name text,youtube_id text not null,published_at timestamptz,created_at timestamptz not null default now(),unique(workspace_id,youtube_id));
create table public.view_snapshots (id bigint generated always as identity primary key,workspace_id uuid not null references public.workspaces(id) on delete cascade,video_id uuid not null references public.music_videos(id) on delete cascade,views bigint not null check(views>=0),recorded_at timestamptz not null default now(),source text not null default 'manual');
create index view_snapshots_latest_idx on public.view_snapshots(video_id,recorded_at desc,id desc);
create table public.view_goals (id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.workspaces(id) on delete cascade,video_id uuid not null references public.music_videos(id) on delete cascade,target_views bigint not null check(target_views>0),created_at timestamptz not null default now(),notified_at timestamptz);
create table public.notification_logs (id bigint generated always as identity primary key,workspace_id uuid not null references public.workspaces(id) on delete cascade,goal_id uuid references public.view_goals(id) on delete set null,message text not null,created_at timestamptz not null default now());
-- Workspaces are provisioned by the SQL editor / trusted server, not by the public client.
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.music_videos enable row level security;
alter table public.view_snapshots enable row level security;
alter table public.view_goals enable row level security;
alter table public.notification_logs enable row level security;
create policy workspace_read on public.workspaces for select to authenticated using(public.is_workspace_member(id));
create policy member_read on public.workspace_members for select to authenticated using(public.is_workspace_member(workspace_id));
create policy video_read on public.music_videos for select to authenticated using(public.is_workspace_member(workspace_id));
create policy video_insert on public.music_videos for insert to authenticated with check(public.can_edit_workspace(workspace_id));
create policy video_update on public.music_videos for update to authenticated using(public.can_edit_workspace(workspace_id)) with check(public.can_edit_workspace(workspace_id));
create policy video_delete on public.music_videos for delete to authenticated using(public.can_edit_workspace(workspace_id));
create policy snapshot_read on public.view_snapshots for select to authenticated using(public.is_workspace_member(workspace_id));
create policy snapshot_insert on public.view_snapshots for insert to authenticated with check(public.can_edit_workspace(workspace_id) and exists(select 1 from public.music_videos v where v.id=video_id and v.workspace_id=workspace_id));
create policy goal_read on public.view_goals for select to authenticated using(public.is_workspace_member(workspace_id));
create policy goal_insert on public.view_goals for insert to authenticated with check(public.can_edit_workspace(workspace_id) and exists(select 1 from public.music_videos v where v.id=video_id and v.workspace_id=workspace_id));
create policy goal_update on public.view_goals for update to authenticated using(public.can_edit_workspace(workspace_id)) with check(public.can_edit_workspace(workspace_id));
create policy log_read on public.notification_logs for select to authenticated using(public.is_workspace_member(workspace_id));
-- Single workspace client: resolve workspace from current user membership, no client-provided workspace_id.
create or replace function public.add_music_video(p_title text,p_youtube_id text,p_artist_name text default null,p_views bigint default null) returns uuid language plpgsql security definer set search_path='' as $$declare w uuid; v uuid;begin select workspace_id into w from public.workspace_members where user_id=auth.uid() and role in ('owner','admin') order by workspace_id limit 1;if w is null then raise exception 'No editable workspace';end if;insert into public.music_videos(workspace_id,title,youtube_id,artist_name) values(w,p_title,p_youtube_id,p_artist_name) returning id into v;if p_views is not null then insert into public.view_snapshots(workspace_id,video_id,views) values(w,v,p_views);end if;return v;end$$;
revoke all on function public.add_music_video(text,text,text,bigint) from public,anon;
grant execute on function public.add_music_video(text,text,text,bigint) to authenticated;
create or replace view public.video_overview with (security_invoker=true) as select v.id,v.workspace_id,v.title,v.artist_name,v.youtube_id,v.published_at,coalesce(s.views,0) as latest_views from public.music_videos v left join lateral(select views from public.view_snapshots s where s.video_id=v.id order by recorded_at desc,id desc limit 1)s on true;
-- Bootstrap AFTER creating the owner in Authentication. Replace UUID below with your real auth.users ID.
-- with w as (insert into public.workspaces(name) values('TPOP Analytics') returning id)
-- insert into public.workspace_members(workspace_id,user_id,role) select id,'REPLACE-WITH-OWNER-UUID'::uuid,'owner' from w;
