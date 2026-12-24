create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger interviews_updated before update on public.interviews
  for each row execute function public.set_updated_at();
create trigger sessions_updated before update on public.interview_sessions
  for each row execute function public.set_updated_at();
create trigger responses_updated before update on public.interview_responses
  for each row execute function public.set_updated_at();

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(new.raw_user_meta_data->>'full_name', 100), ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.create_interview(
  p_user uuid, p_role text, p_level public.experience_level,
  p_type public.interview_type, p_difficulty public.difficulty_level,
  p_duration int, p_count int, p_skills text[],
  p_retake_of uuid, p_daily_limit int
) returns uuid language plpgsql set search_path = '' as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  if (select count(*) from public.usage_events
      where user_id = p_user and kind = 'interview_created'
        and created_at > now() - interval '24 hours') >= p_daily_limit then
    raise exception 'QUOTA_DAILY';
  end if;
  if p_retake_of is not null and not exists (
      select 1 from public.interviews where id = p_retake_of and user_id = p_user) then
    raise exception 'NOT_FOUND';
  end if;

  insert into public.interviews (user_id, retake_of, role, experience_level, interview_type,
      difficulty, duration_minutes, question_count, skills)
  values (p_user, p_retake_of, p_role, p_level, p_type, p_difficulty, p_duration, p_count, p_skills)
  returning id into v_id;

  if p_retake_of is not null then
    insert into public.interview_questions (interview_id, user_id, position, category, skill,
        text, expected_points, follow_up_hints)
    select v_id, p_user, position, category, skill, text, expected_points, follow_up_hints
    from public.interview_questions
    where interview_id = p_retake_of and parent_question_id is null;
    if found then
      update public.interviews set status = 'ready' where id = v_id;
    end if;
  end if;

  insert into public.usage_events (user_id, interview_id, kind)
  values (p_user, v_id, 'interview_created');
  return v_id;
end $$;

create function public.start_session(p_user uuid, p_interview uuid, p_monthly_seconds int)
returns table (session_id uuid, question_id uuid, question_text text,
               max_seconds int, is_resume boolean)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  v_i public.interviews;
  v_used int;
  v_max int;
  v_q public.interview_questions;
  v_sid uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  select * into v_i from public.interviews
    where id = p_interview and user_id = p_user for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_i.status not in ('ready','paused') then raise exception 'INVALID_STATE'; end if;
  if exists (select 1 from public.interview_sessions
             where user_id = p_user and status in ('created','active','ending')) then
    raise exception 'SESSION_ACTIVE';
  end if;

  select coalesce(sum(amount),0) into v_used from public.usage_events
    where user_id = p_user and kind = 'voice_seconds'
      and created_at >= date_trunc('month', now(), 'UTC');
  v_max := least(v_i.duration_minutes * 60 - v_i.seconds_used + 60,
                 p_monthly_seconds - v_used);
  if p_monthly_seconds - v_used < 60 then raise exception 'QUOTA_MINUTES'; end if;
  if v_i.duration_minutes * 60 - v_i.seconds_used < 30 then raise exception 'TIME_EXHAUSTED'; end if;

  select q.* into v_q from public.interview_questions q
    left join public.interview_responses r on r.question_id = q.id
    where q.interview_id = p_interview and (r.id is null or r.status = 'asked')
    order by q.position, (q.parent_question_id is not null)
    limit 1;
  if not found then raise exception 'NOTHING_TO_ASK'; end if;

  insert into public.interview_sessions (interview_id, user_id, current_question_id, max_seconds)
  values (p_interview, p_user, v_q.id, v_max) returning id into v_sid;

  return query select v_sid, v_q.id, v_q.text, v_max,
    exists (select 1 from public.interview_sessions s
            where s.interview_id = p_interview and s.id <> v_sid and s.status = 'finalized');
end $$;

create function public.mark_asked(p_question uuid) returns void
language sql set search_path = '' as $$
  update public.interview_questions set asked_at = coalesce(asked_at, now()) where id = p_question;
  insert into public.interview_responses (interview_id, user_id, question_id)
  select interview_id, user_id, id from public.interview_questions where id = p_question
  on conflict (question_id) do nothing;
$$;

create function public.advance_question(
  p_session uuid, p_tool_call_id text, p_outcome text,
  p_follow_up text, p_elapsed_seconds int
) returns jsonb language plpgsql set search_path = '' as $$
declare
  v_s public.interview_sessions;
  v_i public.interviews;
  v_cur public.interview_questions;
  v_next public.interview_questions;
  v_left int;
  v_result jsonb;
begin
  select * into v_s from public.interview_sessions where id = p_session for update;
  if not found or v_s.status not in ('created','active') then
    return jsonb_build_object('action','wrap_up');
  end if;
  if v_s.last_tool_call_id = p_tool_call_id then return v_s.last_tool_result; end if;
  if p_outcome not in ('answered','skipped','follow_up') then raise exception 'BAD_OUTCOME'; end if;

  select * into v_i from public.interviews where id = v_s.interview_id;
  select * into v_cur from public.interview_questions where id = v_s.current_question_id;
  v_left := v_i.duration_minutes * 60 - v_i.seconds_used - greatest(p_elapsed_seconds, 0);

  if p_outcome = 'follow_up'
     and v_cur.parent_question_id is null
     and char_length(coalesce(p_follow_up,'')) between 10 and 600
     and v_left > 90
     and not exists (select 1 from public.interview_questions where parent_question_id = v_cur.id)
  then
    insert into public.interview_questions (interview_id, user_id, parent_question_id,
        position, category, skill, text)
    values (v_cur.interview_id, v_cur.user_id, v_cur.id, v_cur.position,
            v_cur.category, v_cur.skill, p_follow_up)
    returning * into v_next;
    update public.interview_responses set status = 'answered' where question_id = v_cur.id;
  else
    update public.interview_responses
      set status = case when p_outcome = 'skipped' then 'skipped'
                        else 'answered' end::public.response_status
      where question_id = v_cur.id;
    if v_left > 30 then
      select q.* into v_next from public.interview_questions q
        where q.interview_id = v_s.interview_id and q.parent_question_id is null
          and q.position > v_cur.position
        order by q.position limit 1;
    end if;
  end if;

  if v_next.id is null then
    v_result := jsonb_build_object('action','wrap_up');
  else
    perform public.mark_asked(v_next.id);
    update public.interview_sessions set current_question_id = v_next.id where id = p_session;
    v_result := jsonb_build_object('action','ask','question_id',v_next.id,'say',v_next.text);
  end if;

  update public.interview_sessions
    set last_tool_call_id = p_tool_call_id, last_tool_result = v_result
    where id = p_session;
  return v_result;
end $$;

create function public.finalize_session(
  p_session uuid, p_transcript jsonb, p_seconds int, p_reason text, p_answers jsonb
) returns public.interview_status language plpgsql set search_path = '' as $$
declare
  v_s public.interview_sessions;
  v_status public.interview_status;
  v_remaining boolean;
begin
  select * into v_s from public.interview_sessions where id = p_session for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_s.status in ('finalized','failed') then
    select status into v_status from public.interviews where id = v_s.interview_id;
    return v_status;
  end if;

  update public.interview_sessions set status = 'finalized', transcript = p_transcript,
    duration_seconds = p_seconds, ended_reason = p_reason, ended_at = now()
    where id = p_session;

  update public.interview_responses r set answer_text = a.answer_text
    from jsonb_to_recordset(p_answers) as a(question_id uuid, answer_text text)
    where r.question_id = a.question_id and r.interview_id = v_s.interview_id;

  insert into public.usage_events (user_id, interview_id, kind, amount)
  values (v_s.user_id, v_s.interview_id, 'voice_seconds', p_seconds);

  select exists (
    select 1 from public.interview_questions q
    left join public.interview_responses r on r.question_id = q.id
    where q.interview_id = v_s.interview_id and (r.id is null or r.status = 'asked')
  ) into v_remaining;

  update public.interviews set
    seconds_used = seconds_used + p_seconds,
    status = (case
      when status = 'processing' then 'processing'
      when v_s.end_intent = 'finish' or not v_remaining
           or seconds_used + p_seconds >= duration_minutes * 60 - 30 then 'processing'
      else 'paused' end)::public.interview_status
  where id = v_s.interview_id and status in ('ready','in_progress','paused','processing')
  returning status into v_status;
  return v_status;
end $$;

create function public.claim_evaluation(p_interview uuid, p_lease_seconds int)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.interviews set
    processing_lease_until = now() + make_interval(secs => p_lease_seconds),
    processing_attempts = processing_attempts + 1
  where id = p_interview and status = 'processing' and processing_attempts < 6
    and (processing_lease_until is null or processing_lease_until < now())
    and not exists (select 1 from public.interview_sessions
                    where interview_id = p_interview
                      and status in ('created','active','ending'));
  return found;
end $$;

create function public.save_evaluation(p_interview uuid, p_feedback jsonb, p_evaluations jsonb)
returns void language plpgsql set search_path = '' as $$
declare v_user uuid;
begin
  select user_id into v_user from public.interviews
    where id = p_interview and status = 'processing' for update;
  if not found then return; end if;

  insert into public.response_evaluations (interview_id, user_id, question_id,
    technical_accuracy, conceptual_understanding, communication_clarity, problem_solving,
    relevance, score, what_was_good, what_was_missing, evidence, ideal_answer)
  select p_interview, v_user, e.question_id, e.technical_accuracy, e.conceptual_understanding,
    e.communication_clarity, e.problem_solving, e.relevance, e.score,
    e.what_was_good, e.what_was_missing, e.evidence, e.ideal_answer
  from jsonb_to_recordset(p_evaluations) as e(question_id uuid, technical_accuracy smallint,
    conceptual_understanding smallint, communication_clarity smallint, problem_solving smallint,
    relevance smallint, score smallint, what_was_good jsonb, what_was_missing jsonb,
    evidence jsonb, ideal_answer text);

  insert into public.interview_feedback (interview_id, user_id, overall_score, is_partial,
    dimension_scores, summary, strengths, improvements, recommendations, model, prompt_version)
  select p_interview, v_user, f.overall_score, f.is_partial, f.dimension_scores, f.summary,
    f.strengths, f.improvements, f.recommendations, f.model, f.prompt_version
  from jsonb_to_record(p_feedback) as f(overall_score smallint, is_partial boolean,
    dimension_scores jsonb, summary text, strengths jsonb, improvements jsonb,
    recommendations jsonb, model text, prompt_version text);

  update public.interviews set status = 'completed', completed_at = now(),
    processing_lease_until = null, failure_code = null where id = p_interview;
end $$;

create function public.is_repeat_question(p_user uuid, p_role text, p_text text)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.interview_questions q
    join public.interviews i on i.id = q.interview_id
    where q.user_id = p_user and i.role = p_role and q.parent_question_id is null
      and extensions.similarity(lower(q.text), lower(p_text)) > 0.6);
$$;