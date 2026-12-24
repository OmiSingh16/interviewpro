alter table public.profiles             enable row level security;
alter table public.interviews           enable row level security;
alter table public.interview_questions  enable row level security;
alter table public.interview_sessions   enable row level security;
alter table public.interview_responses  enable row level security;
alter table public.response_evaluations enable row level security;
alter table public.interview_feedback   enable row level security;
alter table public.usage_events         enable row level security;

revoke all on all tables in schema public from anon, authenticated;

grant select on public.profiles, public.interviews, public.interview_responses,
  public.response_evaluations, public.interview_feedback, public.usage_events,
  public.skill_performance to authenticated;
grant update (full_name, target_role, experience_level, skills, preferred_type)
  on public.profiles to authenticated;
grant delete on public.interviews to authenticated;
grant select (id, interview_id, user_id, parent_question_id, position, category, skill,
  text, asked_at, created_at) on public.interview_questions to authenticated;
grant select (id, interview_id, user_id, status, duration_seconds, ended_reason, transcript,
  started_at, ended_at, created_at) on public.interview_sessions to authenticated;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

create policy profiles_select on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy profiles_update on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy interviews_select on public.interviews for select to authenticated
  using ((select auth.uid()) = user_id);
create policy interviews_delete on public.interviews for delete to authenticated
  using ((select auth.uid()) = user_id and status <> 'in_progress'
    and not exists (select 1 from public.interview_sessions s
                    where s.interview_id = interviews.id
                      and s.status in ('created','active','ending')));

create policy questions_select on public.interview_questions for select to authenticated
  using ((select auth.uid()) = user_id and asked_at is not null);

create policy sessions_select on public.interview_sessions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy responses_select on public.interview_responses for select to authenticated
  using ((select auth.uid()) = user_id);
create policy evaluations_select on public.response_evaluations for select to authenticated
  using ((select auth.uid()) = user_id);
create policy feedback_select on public.interview_feedback for select to authenticated
  using ((select auth.uid()) = user_id);
create policy usage_select on public.usage_events for select to authenticated
  using ((select auth.uid()) = user_id);

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;