-- =============================================================================
-- DevMarket — 0003 business logic
-- Anti-bypass chat guard + every state transition of the marketplace flow.
-- All functions are SECURITY DEFINER and re-check authorisation themselves.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- detect_contact_info(text) -> text[]
-- Server-side backstop for the TypeScript guard in src/lib/guard/contact-filter.ts.
-- Returns an array of reason codes; an empty array means the text is clean.
--
-- It must NOT fire on normal project talk such as
--   'Python 3.12', '10 дней', '$500', 'React 19', 'бюджет 500 000 тенге'.
-- ----------------------------------------------------------------------------
create or replace function public.detect_contact_info(p_text text)
returns text[]
language plpgsql
immutable
as $$
declare
  t        text;          -- normalised original
  lat      text;          -- Cyrillic look-alikes folded to Latin
  cyr      text;          -- Latin look-alikes folded to Cyrillic
  sq_lat   text;          -- separators removed (from lat)
  sq_cyr   text;          -- separators removed (from cyr)
  norm     text;
  prev     text;
  i        int;
  technical boolean;
  handles   boolean;
  reasons  text[] := '{}';
begin
  t := lower(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
  t := regexp_replace(t, '[­​‌‍⁠﻿]', '', 'g');
  if btrim(t) = '' then
    return reasons;
  end if;

  lat := translate(t, 'авеёкмнорстухіјѕ', 'abeekmhopctyxijs');
  cyr := translate(t, 'abcehkmoptxy',     'авсенкмортху');
  sq_lat := regexp_replace(lat, '[^a-z0-9а-яё]', '', 'g');
  sq_cyr := regexp_replace(cyr, '[^a-z0-9а-яё]', '', 'g');

  -- A handle or a link means the sender is clearly exchanging contacts.
  handles := lat ~ '(t\.me/|wa\.me/|telegram\.me/|api\.whatsapp\.com|discord\.gg/|(^| )@[a-z0-9_]{3,32}([^a-z0-9_/-]|$)|\+?[0-9][0-9 \-().]{7,})';

  -- On a development marketplace a messenger name is often the work itself
  -- ("нужен Telegram bot", "WhatsApp Business API integration").
  technical := (not handles) and (
       t ~* '(\ybot\y|бот|\yapi\y|апи|\ysdk\y|webhook|вебхук|integrat|интеграц|parser|парсер|scraper|скрап|mini ?app|мини ?прил|рассылк|newsletter|notification|уведомл|library|библиотек)'
    or lat ~* '(\ybot\y|\yapi\y|\ysdk\y|webhook|integrat|parser|scraper|mini ?app|newsletter|notification|library)'
  );

  -- --- e-mail (plain and obfuscated) ---------------------------------------
  if lat ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
     or lat ~ '[a-z0-9._%+-]{2,} *[\(\[\{]? *(at|dog) *[\)\]\}]? *[a-z0-9-]{2,} *[\(\[\{]? *(dot|\.) *[\)\]\}]? *(com|net|org|ru|kz|io|dev|me|co|edu|info|biz)\M'
     or cyr ~ '[а-яё0-9._%+-]{2,} *[\(\[\{]? *(собака|эт) *[\)\]\}]? *[а-яё0-9-]{2,} *[\(\[\{]? *(точка|\.) *[\)\]\}]? *(com|net|org|ru|kz|ком|ру|кз)\M'
     or sq_lat ~ '[a-z0-9]{3,}at[a-z0-9]{3,}dot(com|net|org|ru|kz|io|dev|me)' then
    reasons := reasons || 'email'::text;
  end if;

  -- --- messengers / social handles -----------------------------------------
  if not technical and (
       lat ~ '\y(telegram|telegramm|whatsapp|whats ?app|watsapp|viber|skype|zangi|botim)\y'
    or cyr ~ '\y(телеграмм?|телега|телеге|телегу|телегой|вотсапп?|ватсапп?|вацап|воцап|вайбер|скайп|аська)\y'
    or lat ~ '(t\.me/|wa\.me/|api\.whatsapp\.com|telegram\.me/|discord\.gg/|m\.me/|instagram\.com/|vk\.com/|facebook\.com/)'
    or sq_lat ~ '(telegram|whatsapp|tme[a-z0-9_]{3,})'
    or sq_cyr ~ '(телеграм|вотсап|ватсап|вацап)'
    or cyr ~ '\y(тг|вотс)\y *[:—–-]? *@?[а-яёa-z0-9_]{3,32}\M'
  ) then
    reasons := reasons || 'messenger'::text;
  end if;

  -- --- banking details ------------------------------------------------------
  if lat ~ '\y(kaspi|halyk|jusan|forte ?bank|tinkoff|sberbank|sber ?bank|alfa ?bank|iban|bic ?code|swift ?(code|bic)|routing ?number|bank ?account|card ?number)\y'
     or cyr ~ '\y(каспи( ?голд)?|халык|жусан|фортебанк|тинькофф?|сбербанк|сбер|альфа-?банк|реквизит[а-яё]*|номер[а-яё]* карт[а-яё]*|номер[а-яё]* сч[её]т[а-яё]*|свифт|иик)\y'
     or lat ~ '\ykz ?[0-9]{2} ?[a-z0-9]{2}[a-z0-9 ]{10,20}\M'
     or lat ~ '(^|[^0-9])[0-9]{4}[ -]?[0-9]{4}[ -]?[0-9]{4}[ -]?[0-9]{2,7}([^0-9]|$)'
     or sq_cyr ~ '(каспиголд|номеркарты|реквизиты)' then
    reasons := reasons || 'banking'::text;
  end if;

  -- --- external payment services / links ------------------------------------
  if lat ~ '\y(paypal|payoneer|revolut|qiwi|yoomoney|webmoney|payeer|donationalerts|boosty|patreon|ko-?fi|western ?union|usdt|trc20|erc20|bitcoin|binance)\y'
     or cyr ~ '\y(киви|юмани|ю-?мани|вебмани|биткоин|золотая ?корона|денежн[а-яё]* перевод[а-яё]*)\y'
     or lat ~ '(paypal\.me/|kaspi\.kz|halykbank\.kz|wise\.com|revolut\.me/|pay\.[a-z]{2,6}/|/donate\M|/checkout\M)' then
    reasons := reasons || 'payment_link'::text;
  end if;

  -- --- explicit attempts to leave the platform ------------------------------
  if cyr ~ '(мимо (платформ[а-яё]*|сайт[а-яё]*|биржи)|вне платформ[а-яё]*|без комисси[а-яё]*|обойти комисси[а-яё]*|обойд[её]м комисси[а-яё]*|минуя (платформ[а-яё]*|сайт[а-яё]*)|не через (платформ[а-яё]*|сайт|биржу))'
     or cyr ~ '(напрямую (оплат[а-яё]*|заплат[а-яё]*|перевед[а-яё]*|работ[а-яё]*|договор[а-яё]*)|(оплат[а-яё]*|заплат[а-яё]*|плати[а-яё]*|перевед[а-яё]*|работать|договоримся) напрямую)'
     or cyr ~ '(на карт[уые]\M|перевед[а-яё]* на карт[а-яё]*|скин[а-яё]* (мне )?(номер|карту|реквизит[а-яё]*|телефон|почт[а-яё]*|контакт[а-яё]*)|дай (мне )?(свой )?(номер|телефон|контакт[а-яё]*|почт[а-яё]*)|ваш (номер|телефон)\M|мой (номер|телефон)\M|напиши мне (в|на)\M|свяж[а-яё]* со мной (в|на|через))'
     or lat ~ '(off[ -]?platform|outside (the )?platform|avoid (the )?(fee|commission)|skip (the )?(fee|commission)|pay (me )?directly|direct payment|contact me (on|at|via)|reach me (on|at)|my (phone|number|email) is|send me your (phone|number|email))' then
    reasons := reasons || 'bypass_intent'::text;
  end if;

  -- --- phone numbers --------------------------------------------------------
  -- Collapse separators sitting between two digits so that a grouped number
  -- such as "+7 (707) 123-45-67" becomes one run, then look for 9..15 digits.
  norm := lat;
  for i in 1..8 loop
    prev := norm;
    norm := regexp_replace(norm, '([0-9])[ \t\-\(\)\.]{1,3}([0-9])', '\1\2', 'g');
    exit when norm = prev;
  end loop;

  if norm ~ '(^|[^0-9])\+?[0-9]{9,15}([^0-9]|$)' then
    -- Ignore large money amounts: "бюджет 1 000 000 тенге", "$1 200 000".
    if not (
      norm ~ '[$€₽₸] ?\+?[0-9]{9,15}'
      or norm ~ '\+?[0-9]{9,15} *(тг|тенге|₸|руб[а-яё]*|usd|eur|kzt|доллар[а-яё]*|евро|\$)'
      or norm ~ '(бюджет|цена|стоимость|сумма|budget|price|amount|total)[^0-9]{0,12}[0-9]{9,15}'
    ) then
      reasons := reasons || 'phone'::text;
    end if;
  end if;

  return reasons;
end;
$$;

-- Hard backstop: even a direct INSERT (service role, SQL editor, a future
-- code path that forgets the guard) cannot store contact details.
create or replace function public.enforce_message_policy()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reasons text[];
begin
  v_reasons := public.detect_contact_info(new.body);
  if coalesce(array_length(v_reasons, 1), 0) > 0 then
    raise exception 'MESSAGE_BLOCKED: %', array_to_string(v_reasons, ',')
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists messages_enforce_policy on public.messages;
create trigger messages_enforce_policy
  before insert on public.messages
  for each row execute function public.enforce_message_policy();

-- A delivered message is a record of what was agreed: it is never rewritten.
create or replace function public.freeze_message_body()
returns trigger
language plpgsql
as $$
begin
  if new.body is distinct from old.body then
    raise exception 'MESSAGE_IMMUTABLE: a delivered message cannot be edited'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists messages_freeze_body on public.messages;
create trigger messages_freeze_body
  before update on public.messages
  for each row execute function public.freeze_message_body();

-- ----------------------------------------------------------------------------
-- Notifications helper
-- ----------------------------------------------------------------------------
create or replace function public.notify_user(
  p_user_id uuid, p_type text, p_title text, p_body text, p_link text
) returns void
language sql
security definer
set search_path = public
as $$
  insert into public.notifications (user_id, type, title, body, link)
  values (p_user_id, p_type, p_title, p_body, p_link);
$$;

-- ----------------------------------------------------------------------------
-- ensure_conversation — one thread per (project, developer)
-- ----------------------------------------------------------------------------
create or replace function public.ensure_conversation(p_project_id uuid, p_developer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_project public.projects;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  select * into v_project from public.projects where id = p_project_id;
  if not found then
    raise exception 'PROJECT_NOT_FOUND' using errcode = 'no_data_found';
  end if;

  if v_uid <> v_project.client_id and v_uid <> p_developer_id then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if v_project.client_id = p_developer_id then
    raise exception 'INVALID_PARTICIPANTS' using errcode = 'check_violation';
  end if;

  insert into public.conversations (project_id, client_id, developer_id)
  values (p_project_id, v_project.client_id, p_developer_id)
  on conflict (project_id, developer_id) do update set project_id = excluded.project_id
  returning id into v_id;

  return v_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- record_violation — the moderation bookkeeping for one blocked message.
-- Increments the counter, files an automatic report and blocks the account
-- once the thresholds in app_settings are reached.  It never delivers
-- anything, so the application layer can call it when ITS guard matched
-- without any chance of the message slipping through.
-- ----------------------------------------------------------------------------
create or replace function public.record_violation(
  p_conversation_id uuid,
  p_content text,
  p_reasons text[]
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_project   uuid;
  v_count     int;
  v_blocked   boolean := false;
  v_report_at int := public.setting_int('violation_report_threshold', 3);
  v_block_at  int := public.setting_int('violation_block_threshold', 5);
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  if p_conversation_id is not null and not public.is_conversation_member(p_conversation_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if coalesce(array_length(p_reasons, 1), 0) = 0 then
    raise exception 'NO_REASONS' using errcode = 'check_violation';
  end if;

  select project_id into v_project from public.conversations where id = p_conversation_id;

  insert into public.violations (user_id, conversation_id, content, reasons, severity)
  values (v_uid, p_conversation_id, left(coalesce(p_content, ''), 2000), p_reasons,
          array_length(p_reasons, 1));

  update public.profiles
     set violation_count = violation_count + 1
   where id = v_uid
  returning violation_count into v_count;

  if v_count >= v_report_at then
    insert into public.reports (reporter_id, reported_user_id, project_id, reason, description, is_automatic, status)
    select null, v_uid, v_project, 'commission_bypass',
           format('Automatic report: %s blocked message(s). Latest triggers: %s',
                  v_count, array_to_string(p_reasons, ', ')),
           true, 'open'
     where not exists (
       select 1 from public.reports r
        where r.reported_user_id = v_uid
          and r.is_automatic
          and r.status in ('open', 'reviewing')
     );
  end if;

  if v_count >= v_block_at then
    update public.profiles
       set is_blocked = true,
           blocked_at = now(),
           blocked_reason = 'Automatically blocked after repeated attempts to exchange off-platform contact or payment details.'
     where id = v_uid and is_blocked = false;
    v_blocked := true;
  end if;

  return jsonb_build_object(
    'ok', false,
    'blocked', true,
    'reasons', to_jsonb(p_reasons),
    'violation_count', v_count,
    'user_blocked', v_blocked
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- send_message — the ONLY way a message can reach the messages table
-- ----------------------------------------------------------------------------
create or replace function public.send_message(p_conversation_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid        uuid := auth.uid();
  v_conv       public.conversations;
  v_reasons    text[];
  v_msg        public.messages;
  v_other      uuid;
  v_body       text := trim(coalesce(p_body, ''));
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  select * into v_conv from public.conversations where id = p_conversation_id;
  if not found then
    raise exception 'CONVERSATION_NOT_FOUND' using errcode = 'no_data_found';
  end if;

  if v_uid <> v_conv.client_id and v_uid <> v_conv.developer_id then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if coalesce((select is_blocked from public.profiles where id = v_uid), false) then
    raise exception 'USER_BLOCKED' using errcode = '42501';
  end if;

  if v_body = '' then
    raise exception 'EMPTY_MESSAGE' using errcode = 'check_violation';
  end if;

  if char_length(v_body) > 4000 then
    raise exception 'MESSAGE_TOO_LONG' using errcode = 'check_violation';
  end if;

  v_reasons := public.detect_contact_info(v_body);

  if coalesce(array_length(v_reasons, 1), 0) > 0 then
    -- The message is NOT stored and NOT delivered.  Only the violation is.
    return public.record_violation(p_conversation_id, v_body, v_reasons);
  end if;

  insert into public.messages (conversation_id, sender_id, body)
  values (p_conversation_id, v_uid, v_body)
  returning * into v_msg;

  update public.conversations set last_message_at = now() where id = p_conversation_id;

  v_other := case when v_uid = v_conv.client_id then v_conv.developer_id else v_conv.client_id end;
  perform public.notify_user(
    v_other, 'message', 'New message',
    left(v_body, 120), '/messages/' || p_conversation_id::text
  );

  return jsonb_build_object('ok', true, 'blocked', false, 'message', to_jsonb(v_msg));
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_conversation_member(p_conversation_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  update public.messages
     set read_at = now()
   where conversation_id = p_conversation_id
     and sender_id <> auth.uid()
     and read_at is null;
end;
$$;

-- ----------------------------------------------------------------------------
-- submit_proposal — creates the proposal, the chat thread and a notification
-- ----------------------------------------------------------------------------
create or replace function public.submit_proposal(
  p_project_id uuid,
  p_cover_letter text,
  p_bid_amount numeric,
  p_delivery_days integer
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_project public.projects;
  v_id      uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  if public.auth_role() <> 'developer' then
    raise exception 'DEVELOPER_ONLY' using errcode = '42501';
  end if;

  if public.is_user_blocked() then
    raise exception 'USER_BLOCKED' using errcode = '42501';
  end if;

  select * into v_project from public.projects where id = p_project_id;
  if not found then
    raise exception 'PROJECT_NOT_FOUND' using errcode = 'no_data_found';
  end if;

  if v_project.status <> 'open' then
    raise exception 'PROJECT_NOT_OPEN' using errcode = 'check_violation';
  end if;

  if v_project.client_id = v_uid then
    raise exception 'OWN_PROJECT' using errcode = 'check_violation';
  end if;

  if coalesce(array_length(public.detect_contact_info(p_cover_letter), 1), 0) > 0 then
    raise exception 'PROPOSAL_BLOCKED: cover letter contains contact or payment details'
      using errcode = 'check_violation';
  end if;

  insert into public.proposals (project_id, developer_id, cover_letter, bid_amount, delivery_days)
  values (p_project_id, v_uid, trim(p_cover_letter), p_bid_amount, p_delivery_days)
  returning id into v_id;

  perform public.ensure_conversation(p_project_id, v_uid);

  perform public.notify_user(
    v_project.client_id, 'proposal', 'New proposal',
    format('You received a new proposal for "%s".', v_project.title),
    '/projects/' || p_project_id::text
  );

  return v_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- accept_proposal — the hand-off from marketplace to workspace
-- ----------------------------------------------------------------------------
create or replace function public.accept_proposal(p_proposal_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_proposal  public.proposals;
  v_project   public.projects;
  v_fee       numeric(5, 2);
  v_ws_id     uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  select * into v_proposal from public.proposals where id = p_proposal_id;
  if not found then
    raise exception 'PROPOSAL_NOT_FOUND' using errcode = 'no_data_found';
  end if;

  select * into v_project from public.projects where id = v_proposal.project_id;

  if v_project.client_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if v_project.status <> 'open' then
    raise exception 'PROJECT_NOT_OPEN' using errcode = 'check_violation';
  end if;

  if v_proposal.status <> 'pending' then
    raise exception 'PROPOSAL_NOT_PENDING' using errcode = 'check_violation';
  end if;

  v_fee := public.setting_int('platform_fee_percentage', 10);

  update public.proposals set status = 'accepted' where id = p_proposal_id;
  update public.proposals
     set status = 'rejected'
   where project_id = v_project.id and id <> p_proposal_id and status = 'pending';

  update public.projects
     set status = 'pending',
         developer_id = v_proposal.developer_id,
         selected_proposal_id = p_proposal_id
   where id = v_project.id;

  insert into public.workspaces (
    project_id, proposal_id, client_id, developer_id, status, deadline,
    project_amount, platform_fee_percentage, currency, payment_status
  ) values (
    v_project.id, p_proposal_id, v_project.client_id, v_proposal.developer_id, 'pending',
    coalesce(v_project.deadline, (current_date + v_proposal.delivery_days)),
    v_proposal.bid_amount, v_fee, v_project.currency, 'unpaid'
  )
  returning id into v_ws_id;

  -- A sensible default plan the client can edit right away.
  insert into public.milestones (workspace_id, title, description, amount, due_date, status, position)
  values
    (v_ws_id, 'Kick-off & requirements',
     'Align on scope, acceptance criteria and the delivery plan.',
     round(v_proposal.bid_amount * 0.2, 2),
     current_date + greatest(1, (v_proposal.delivery_days * 0.2)::int), 'pending', 1),
    (v_ws_id, 'Development',
     'Main implementation work.',
     round(v_proposal.bid_amount * 0.5, 2),
     current_date + greatest(2, (v_proposal.delivery_days * 0.7)::int), 'pending', 2),
    (v_ws_id, 'Delivery & handover',
     'Final delivery, review fixes and handover of sources.',
     v_proposal.bid_amount - round(v_proposal.bid_amount * 0.2, 2) - round(v_proposal.bid_amount * 0.5, 2),
     current_date + greatest(3, v_proposal.delivery_days), 'pending', 3);

  perform public.ensure_conversation(v_project.id, v_proposal.developer_id);

  perform public.notify_user(
    v_proposal.developer_id, 'proposal_accepted', 'Your proposal was accepted',
    format('You were selected for "%s".', v_project.title),
    '/workspace/' || v_ws_id::text
  );

  return v_ws_id;
end;
$$;

create or replace function public.reject_proposal(p_proposal_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_proposal public.proposals;
  v_project  public.projects;
begin
  select * into v_proposal from public.proposals where id = p_proposal_id;
  if not found then
    raise exception 'PROPOSAL_NOT_FOUND' using errcode = 'no_data_found';
  end if;

  select * into v_project from public.projects where id = v_proposal.project_id;
  if v_project.client_id <> auth.uid() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  update public.proposals set status = 'rejected' where id = p_proposal_id and status = 'pending';

  perform public.notify_user(
    v_proposal.developer_id, 'proposal_rejected', 'Proposal declined',
    format('Your proposal for "%s" was not selected.', v_project.title),
    '/proposals'
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- Workspace state machine
--   pending -> in_progress -> submitted -> (revision -> submitted)* -> completed
-- ----------------------------------------------------------------------------
create or replace function public.update_workspace_status(
  p_workspace_id uuid,
  p_status public.project_status
) returns public.project_status
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws  public.workspaces;
  v_is_client boolean;
  v_is_dev boolean;
  v_allowed boolean := false;
begin
  select * into v_ws from public.workspaces where id = p_workspace_id;
  if not found then
    raise exception 'WORKSPACE_NOT_FOUND' using errcode = 'no_data_found';
  end if;

  v_is_client := (v_ws.client_id = v_uid);
  v_is_dev := (v_ws.developer_id = v_uid);

  if not (v_is_client or v_is_dev or public.is_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  -- Who is allowed to perform which transition
  v_allowed := case
    when v_ws.status = 'pending'     and p_status = 'in_progress' then (v_is_dev or v_is_client)
    when v_ws.status = 'in_progress' and p_status = 'submitted'   then v_is_dev
    when v_ws.status = 'submitted'   and p_status = 'revision'    then v_is_client
    when v_ws.status = 'revision'    and p_status = 'submitted'   then v_is_dev
    when v_ws.status = 'submitted'   and p_status = 'completed'   then v_is_client
    when v_ws.status in ('pending', 'in_progress') and p_status = 'cancelled' then v_is_client
    else false
  end;

  if not v_allowed and not public.is_admin() then
    raise exception 'INVALID_TRANSITION: % -> %', v_ws.status, p_status
      using errcode = 'check_violation';
  end if;

  update public.workspaces
     set status = p_status,
         started_at   = case when p_status = 'in_progress' and started_at is null then now() else started_at end,
         submitted_at = case when p_status = 'submitted' then now() else submitted_at end,
         completed_at = case when p_status = 'completed' then now() else completed_at end
   where id = p_workspace_id;

  update public.projects set status = p_status where id = v_ws.project_id;

  if p_status = 'completed' then
    update public.profiles
       set completed_projects = completed_projects + 1,
           total_earned = total_earned + v_ws.developer_amount
     where id = v_ws.developer_id;

    -- Real payouts are not part of this MVP; the deal is only marked as due.
    update public.workspaces set payment_status = 'pending' where id = p_workspace_id;

    perform public.notify_user(v_ws.developer_id, 'project_completed', 'Project completed',
      'The client marked the project as completed. You can leave a review now.',
      '/workspace/' || p_workspace_id::text);
    perform public.notify_user(v_ws.client_id, 'project_completed', 'Project completed',
      'Leave a review for your developer.',
      '/workspace/' || p_workspace_id::text);
  else
    perform public.notify_user(
      case when v_uid = v_ws.client_id then v_ws.developer_id else v_ws.client_id end,
      'status', 'Project status changed',
      format('New status: %s', p_status),
      '/workspace/' || p_workspace_id::text
    );
  end if;

  return p_status;
end;
$$;

create or replace function public.set_milestone_status(
  p_milestone_id uuid,
  p_status public.milestone_status
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ms  public.milestones;
  v_ws  public.workspaces;
begin
  select * into v_ms from public.milestones where id = p_milestone_id;
  if not found then
    raise exception 'MILESTONE_NOT_FOUND' using errcode = 'no_data_found';
  end if;

  select * into v_ws from public.workspaces where id = v_ms.workspace_id;

  if v_uid <> v_ws.client_id and v_uid <> v_ws.developer_id and not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  -- Only the client approves; the developer moves work forward.
  if p_status = 'approved' and v_uid <> v_ws.client_id and not public.is_admin() then
    raise exception 'CLIENT_ONLY' using errcode = '42501';
  end if;

  if p_status in ('in_progress', 'submitted') and v_uid <> v_ws.developer_id and not public.is_admin() then
    raise exception 'DEVELOPER_ONLY' using errcode = '42501';
  end if;

  update public.milestones
     set status = p_status,
         submitted_at = case when p_status = 'submitted' then now() else submitted_at end,
         approved_at  = case when p_status = 'approved' then now() else approved_at end
   where id = p_milestone_id;

  perform public.notify_user(
    case when v_uid = v_ws.client_id then v_ws.developer_id else v_ws.client_id end,
    'milestone', 'Milestone updated',
    format('"%s" is now %s.', v_ms.title, p_status),
    '/workspace/' || v_ws.id::text
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- Reviews
-- ----------------------------------------------------------------------------
create or replace function public.leave_review(
  p_workspace_id uuid,
  p_rating integer,
  p_comment text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_ws       public.workspaces;
  v_reviewee uuid;
  v_id       uuid;
begin
  if p_rating < 1 or p_rating > 5 then
    raise exception 'INVALID_RATING' using errcode = 'check_violation';
  end if;

  select * into v_ws from public.workspaces where id = p_workspace_id;
  if not found then
    raise exception 'WORKSPACE_NOT_FOUND' using errcode = 'no_data_found';
  end if;

  if v_uid <> v_ws.client_id and v_uid <> v_ws.developer_id then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if v_ws.status <> 'completed' then
    raise exception 'PROJECT_NOT_COMPLETED' using errcode = 'check_violation';
  end if;

  v_reviewee := case when v_uid = v_ws.client_id then v_ws.developer_id else v_ws.client_id end;

  insert into public.reviews (workspace_id, project_id, reviewer_id, reviewee_id, rating, comment)
  values (p_workspace_id, v_ws.project_id, v_uid, v_reviewee, p_rating, nullif(trim(coalesce(p_comment, '')), ''))
  on conflict (workspace_id, reviewer_id)
  do update set rating = excluded.rating, comment = excluded.comment
  returning id into v_id;

  update public.profiles p
     set rating = coalesce(agg.avg_rating, 0),
         reviews_count = coalesce(agg.cnt, 0)
    from (
      select round(avg(rating)::numeric, 2) as avg_rating, count(*) as cnt
        from public.reviews where reviewee_id = v_reviewee
    ) agg
   where p.id = v_reviewee;

  perform public.notify_user(v_reviewee, 'review', 'New review',
    format('You received a %s star review.', p_rating),
    '/profile/' || v_reviewee::text);

  return v_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- Admin operations
-- ----------------------------------------------------------------------------
create or replace function public.admin_block_user(p_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'CANNOT_BLOCK_SELF' using errcode = 'check_violation';
  end if;

  update public.profiles
     set is_blocked = true, blocked_at = now(),
         blocked_reason = coalesce(nullif(trim(p_reason), ''), 'Blocked by an administrator.')
   where id = p_user_id;

  perform public.notify_user(p_user_id, 'moderation', 'Account blocked',
    coalesce(nullif(trim(p_reason), ''), 'Your account was blocked by an administrator.'), '/dashboard');
end;
$$;

create or replace function public.admin_unblock_user(p_user_id uuid, p_reset_violations boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;

  update public.profiles
     set is_blocked = false, blocked_at = null, blocked_reason = null,
         violation_count = case when p_reset_violations then 0 else violation_count end
   where id = p_user_id;

  perform public.notify_user(p_user_id, 'moderation', 'Account restored',
    'Your account has been unblocked.', '/dashboard');
end;
$$;

create or replace function public.admin_resolve_report(
  p_report_id uuid,
  p_status public.report_status,
  p_note text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;

  update public.reports
     set status = p_status,
         resolution_note = nullif(trim(coalesce(p_note, '')), ''),
         resolved_by = auth.uid(),
         resolved_at = case when p_status in ('resolved', 'dismissed') then now() else null end
   where id = p_report_id;
end;
$$;

create or replace function public.admin_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'users_total',        (select count(*) from public.profiles),
    'clients',            (select count(*) from public.profiles where role = 'client'),
    'developers',         (select count(*) from public.profiles where role = 'developer'),
    'blocked_users',      (select count(*) from public.profiles where is_blocked),
    'projects_total',     (select count(*) from public.projects),
    'projects_open',      (select count(*) from public.projects where status = 'open'),
    'projects_active',    (select count(*) from public.projects where status in ('pending','in_progress','submitted','revision')),
    'projects_completed', (select count(*) from public.projects where status = 'completed'),
    'proposals_total',    (select count(*) from public.proposals),
    'proposals_accepted', (select count(*) from public.proposals where status = 'accepted'),
    'reports_open',       (select count(*) from public.reports where status in ('open','reviewing')),
    'violations_total',   (select count(*) from public.violations),
    'violations_7d',      (select count(*) from public.violations where created_at > now() - interval '7 days'),
    'gmv',                (select coalesce(sum(project_amount), 0) from public.workspaces),
    'fees_projected',     (select coalesce(sum(platform_fee_amount), 0) from public.workspaces),
    'messages_total',     (select count(*) from public.messages)
  ) into v;

  return v;
end;
$$;

-- ----------------------------------------------------------------------------
-- Public (anon-safe) reads for the landing page
-- ----------------------------------------------------------------------------
create or replace function public.platform_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'developers',        (select count(*) from public.profiles where role = 'developer'),
    'clients',           (select count(*) from public.profiles where role = 'client'),
    'projects_open',     (select count(*) from public.projects where status = 'open'),
    'projects_completed',(select count(*) from public.projects where status = 'completed'),
    'total_budget',      (select coalesce(sum(budget_max), 0) from public.projects)
  );
$$;

create or replace function public.featured_projects(p_limit integer default 6)
returns table (
  id uuid, title text, description text, budget_min numeric, budget_max numeric,
  currency text, skills text[], created_at timestamptz, category_name text, proposals_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.title, left(p.description, 260), p.budget_min, p.budget_max,
         p.currency, p.skills, p.created_at, c.name, p.proposals_count
    from public.projects p
    left join public.categories c on c.id = p.category_id
   where p.status = 'open'
   order by p.created_at desc
   limit greatest(1, least(coalesce(p_limit, 6), 24));
$$;

create or replace function public.featured_developers(p_limit integer default 4)
returns table (
  id uuid, full_name text, headline text, avatar_url text, skills text[],
  hourly_rate numeric, rating numeric, reviews_count integer, completed_projects integer, country text
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.full_name, p.headline, p.avatar_url, p.skills,
         p.hourly_rate, p.rating, p.reviews_count, p.completed_projects, p.country
    from public.profiles p
   where p.role = 'developer' and not p.is_blocked
   order by p.rating desc, p.completed_projects desc
   limit greatest(1, least(coalesce(p_limit, 4), 24));
$$;

-- ----------------------------------------------------------------------------
-- Execution grants
-- ----------------------------------------------------------------------------
revoke all on function public.admin_block_user(uuid, text) from public;
revoke all on function public.admin_unblock_user(uuid, boolean) from public;
revoke all on function public.admin_resolve_report(uuid, public.report_status, text) from public;
revoke all on function public.admin_stats() from public;
revoke all on function public.notify_user(uuid, text, text, text, text) from public;

grant execute on function
  public.detect_contact_info(text),
  public.send_message(uuid, text),
  public.record_violation(uuid, text, text[]),
  public.mark_conversation_read(uuid),
  public.ensure_conversation(uuid, uuid),
  public.submit_proposal(uuid, text, numeric, integer),
  public.accept_proposal(uuid),
  public.reject_proposal(uuid),
  public.update_workspace_status(uuid, public.project_status),
  public.set_milestone_status(uuid, public.milestone_status),
  public.leave_review(uuid, integer, text),
  public.admin_block_user(uuid, text),
  public.admin_unblock_user(uuid, boolean),
  public.admin_resolve_report(uuid, public.report_status, text),
  public.admin_stats(),
  public.auth_role(),
  public.is_admin()
  to authenticated, service_role;

grant execute on function
  public.platform_stats(),
  public.featured_projects(integer),
  public.featured_developers(integer)
  to anon, authenticated, service_role;
