-- supabase/migrations/20261202120000_beta_feedback.sql
-- Beta feedback inbox for UGC Blocking Studio.
-- Security model: the public (anon) key can only INSERT one row at a time; nobody can read,
-- update or delete through the API. The team reads rows in the Supabase dashboard (service role).

create table if not exists public.beta_feedback (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  kind            text not null check (kind in ('bug', 'idea', 'question', 'praise')),
  message         text not null check (char_length(message) between 3 and 2000),
  contact_email   text check (
                    contact_email is null
                    or (char_length(contact_email) <= 254 and contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
                  ),
  -- An e-mail is only kept with explicit consent to be contacted (KVKK/GDPR).
  consent_contact boolean not null default false,
  constraint email_needs_consent check (contact_email is null or consent_contact),
  app_version     text not null check (char_length(app_version) <= 40),
  page            text not null check (page in ('studio', 'phone', 'test')),
  device_report   text check (char_length(device_report) <= 8000),
  -- Optional camera-view snapshot as a JPEG data URL, capped at ~300 KB.
  screenshot      text check (
                    screenshot is null
                    or (char_length(screenshot) <= 400000 and screenshot like 'data:image/jpeg;base64,%')
                  ),
  user_agent      text check (char_length(user_agent) <= 400),
  viewport        text check (char_length(viewport) <= 40)
);

comment on table public.beta_feedback is 'UGC Blocking Studio beta feedback. Insert-only for anon; read via dashboard.';

alter table public.beta_feedback enable row level security;
alter table public.beta_feedback force row level security;

-- Only INSERT is granted; no select/update/delete policy exists, so those are denied.
revoke all on public.beta_feedback from anon, authenticated;
grant insert on public.beta_feedback to anon, authenticated;

drop policy if exists "beta feedback: anyone can submit" on public.beta_feedback;
create policy "beta feedback: anyone can submit"
  on public.beta_feedback
  for insert
  to anon, authenticated
  with check (true);

-- Spam brake: at most 30 submissions per minute across everyone.
create or replace function public.beta_feedback_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.beta_feedback where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Too many feedback submissions, try again in a minute' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.beta_feedback_rate_limit() from public, anon, authenticated;

drop trigger if exists beta_feedback_rate_limit on public.beta_feedback;
create trigger beta_feedback_rate_limit
  before insert on public.beta_feedback
  for each row execute function public.beta_feedback_rate_limit();

create index if not exists beta_feedback_created_at_idx on public.beta_feedback (created_at desc);
