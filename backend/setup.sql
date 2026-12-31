begin;
create schema if not exists lebsa;
revoke all on schema lebsa from public, anon, authenticated;
create table lebsa.jobs (
 id uuid primary key, owner_id uuid not null,
 created_at timestamptz not null default now(),
 state text not null check(state in ('pending','done','failed'))
);
create index jobs_owner on lebsa.jobs(owner_id,state);
alter table lebsa.jobs enable row level security;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('lebsa-art','lebsa-art',false,8388608,array['image/png']);
-- Count every attempted provider request toward the global ceiling, even on timeouts.
create function public.lebsa_job(uid uuid, job uuid, action text, ceiling integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare balance integer; remaining integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(682491371);
 if action in ('failed','done') then
   update lebsa.jobs set state=action where owner_id=uid and id=job and state='pending';
   if not found then raise exception 'Invalid transition'; end if;
 end if;
 select 3-count(*) into balance from lebsa.jobs where owner_id=uid and
 (state='done' or (state='pending' and created_at>now()-interval '10 minutes'));
 select greatest(0,ceiling-count(*)) into remaining from lebsa.jobs;
 if action='reserve' then
   if balance<=0 or remaining<=0 then return jsonb_build_object('error','limit'); end if;
   if exists(select from lebsa.jobs where owner_id=uid and created_at>now()-interval '15 seconds') then
     return jsonb_build_object('error','slow'); end if;
   insert into lebsa.jobs(id,owner_id,state) values(job,uid,'pending');
   balance:=balance-1; remaining:=remaining-1;
 end if;
 return jsonb_build_object('credits',balance,'available',remaining>0,'images',
 coalesce((select jsonb_agg(id order by created_at desc) from lebsa.jobs where owner_id=uid and state='done'),'[]'::jsonb));
end $$;
revoke execute on function public.lebsa_job(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.lebsa_job(uuid,uuid,text,integer) to service_role;
commit;
