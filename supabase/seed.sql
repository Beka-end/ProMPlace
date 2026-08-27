-- =============================================================================
-- DevMarket — demo data
-- Safe to run repeatedly (idempotent).  Creates 13 demo accounts, projects in
-- every lifecycle state, proposals, workspaces, milestones, tasks, chat
-- threads, reviews and a couple of moderation cases.
--
-- Every demo account uses the password:  password123
-- =============================================================================

-- ----------------------------------------------------------------------------
-- seed_user(): inserts into auth.users using only the columns that exist, so
-- the same file works on hosted Supabase and on a plain PostgreSQL instance.
-- ----------------------------------------------------------------------------
create or replace function public.seed_user(
  p_id uuid, p_email text, p_password text, p_role text, p_full_name text
) returns uuid
language plpgsql
as $$
declare
  v_wanted jsonb;
  v_cols   text := '';
  v_vals   text := '';
  r        record;
begin
  if exists (select 1 from auth.users where id = p_id) then
    return p_id;
  end if;

  v_wanted := jsonb_build_object(
    'instance_id', '00000000-0000-0000-0000-000000000000',
    'id', p_id::text,
    'aud', 'authenticated',
    'role', 'authenticated',
    'email', p_email,
    'encrypted_password', crypt(p_password, gen_salt('bf')),
    'email_confirmed_at', now()::text,
    'raw_app_meta_data', '{"provider":"email","providers":["email"]}',
    'raw_user_meta_data', jsonb_build_object('role', p_role, 'full_name', p_full_name)::text,
    'created_at', now()::text,
    'updated_at', now()::text,
    'last_sign_in_at', now()::text,
    'confirmation_token', '',
    'email_change', '',
    'email_change_token_new', '',
    'recovery_token', ''
  );

  for r in
    select key, value from jsonb_each_text(v_wanted)
     where key in (
       select column_name from information_schema.columns
        where table_schema = 'auth' and table_name = 'users'
     )
  loop
    v_cols := v_cols || case when v_cols = '' then '' else ', ' end || quote_ident(r.key);
    v_vals := v_vals || case when v_vals = '' then '' else ', ' end || quote_literal(r.value);
  end loop;

  execute format('insert into auth.users (%s) values (%s)', v_cols, v_vals);
  return p_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- Categories
-- ----------------------------------------------------------------------------
insert into public.categories (id, slug, name, description, icon, sort_order) values
  ('c0000000-0000-4000-8000-000000000001', 'web-development', 'Web Development', 'Landing pages, portals, SaaS dashboards and e-commerce.', 'globe', 1),
  ('c0000000-0000-4000-8000-000000000002', 'mobile-apps', 'Mobile Apps', 'iOS, Android, React Native and Flutter applications.', 'smartphone', 2),
  ('c0000000-0000-4000-8000-000000000003', 'ai-ml', 'AI & Machine Learning', 'LLM products, chatbots, computer vision and data pipelines.', 'brain', 3),
  ('c0000000-0000-4000-8000-000000000004', 'backend-api', 'Backend & API', 'APIs, microservices, integrations and databases.', 'server', 4),
  ('c0000000-0000-4000-8000-000000000005', 'devops-cloud', 'DevOps & Cloud', 'CI/CD, Kubernetes, infrastructure as code and monitoring.', 'cloud', 5),
  ('c0000000-0000-4000-8000-000000000006', 'ui-ux-design', 'UI/UX Design', 'Product design, design systems and prototypes.', 'palette', 6),
  ('c0000000-0000-4000-8000-000000000007', 'automation-bots', 'Automation & Bots', 'Telegram bots, scrapers, RPA and internal tooling.', 'bot', 7),
  ('c0000000-0000-4000-8000-000000000008', 'desktop-software', 'Desktop Software', 'Cross-platform desktop applications and utilities.', 'monitor', 8)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- Accounts
-- ----------------------------------------------------------------------------
select public.seed_user('a0000000-0000-4000-8000-000000000001', 'admin@devmarket.dev',  'password123', 'admin',     'Aisha Nurlanova');

select public.seed_user('c1000000-0000-4000-8000-000000000001', 'client1@devmarket.dev', 'password123', 'client', 'Daniyar Iskakov');
select public.seed_user('c1000000-0000-4000-8000-000000000002', 'client2@devmarket.dev', 'password123', 'client', 'Elena Voronova');
select public.seed_user('c1000000-0000-4000-8000-000000000003', 'client3@devmarket.dev', 'password123', 'client', 'Marcus Bell');
select public.seed_user('c1000000-0000-4000-8000-000000000004', 'client4@devmarket.dev', 'password123', 'client', 'Sofia Marchenko');

select public.seed_user('d1000000-0000-4000-8000-000000000001', 'dev1@devmarket.dev', 'password123', 'developer', 'Timur Abenov');
select public.seed_user('d1000000-0000-4000-8000-000000000002', 'dev2@devmarket.dev', 'password123', 'developer', 'Nurlan Serikov');
select public.seed_user('d1000000-0000-4000-8000-000000000003', 'dev3@devmarket.dev', 'password123', 'developer', 'Priya Raman');
select public.seed_user('d1000000-0000-4000-8000-000000000004', 'dev4@devmarket.dev', 'password123', 'developer', 'Oleg Kravtsov');
select public.seed_user('d1000000-0000-4000-8000-000000000005', 'dev5@devmarket.dev', 'password123', 'developer', 'Mei Chen');
select public.seed_user('d1000000-0000-4000-8000-000000000006', 'dev6@devmarket.dev', 'password123', 'developer', 'Adam Whitfield');
select public.seed_user('d1000000-0000-4000-8000-000000000007', 'dev7@devmarket.dev', 'password123', 'developer', 'Zarina Alimova');
select public.seed_user('d1000000-0000-4000-8000-000000000008', 'dev8@devmarket.dev', 'password123', 'developer', 'Lucas Ferreira');

-- Profiles are created by the on_auth_user_created trigger; enrich them here.
update public.profiles set
  role = 'admin', full_name = 'Aisha Nurlanova', headline = 'Platform administrator',
  country = 'Kazakhstan', city = 'Astana', email = 'admin@devmarket.dev'
where id = 'a0000000-0000-4000-8000-000000000001';

update public.profiles p set
  role = v.role::public.user_role, full_name = v.full_name, headline = v.headline, bio = v.bio,
  country = v.country, city = v.city, email = v.email, avatar_url = v.avatar_url
from (values
  ('c1000000-0000-4000-8000-000000000001'::uuid, 'client', 'Daniyar Iskakov', 'Founder at LogiTech Central Asia',
   'Building logistics software for Central Asian markets. I hire small focused teams.', 'Kazakhstan', 'Almaty', 'client1@devmarket.dev', null),
  ('c1000000-0000-4000-8000-000000000002', 'client', 'Elena Voronova', 'Head of Product, FinEdge',
   'Fintech product lead. I care about clean UX and reliable delivery.', 'Georgia', 'Tbilisi', 'client2@devmarket.dev', null),
  ('c1000000-0000-4000-8000-000000000003', 'client', 'Marcus Bell', 'Operations Director, NordRetail',
   'Retail chain going digital. Looking for long term partners.', 'Estonia', 'Tallinn', 'client3@devmarket.dev', null),
  ('c1000000-0000-4000-8000-000000000004', 'client', 'Sofia Marchenko', 'Co-founder, MedFlow',
   'Healthtech startup. We ship fast and iterate with users.', 'Poland', 'Krakow', 'client4@devmarket.dev', null)
) as v(id, role, full_name, headline, bio, country, city, email, avatar_url)
where p.id = v.id;

update public.profiles p set
  role = 'developer', full_name = v.full_name, headline = v.headline, bio = v.bio,
  country = v.country, city = v.city, email = v.email,
  skills = v.skills, hourly_rate = v.hourly_rate,
  experience_level = v.experience_level::public.experience_level,
  github_url = v.github_url, portfolio_url = v.portfolio_url,
  languages = v.languages, rating = v.rating, reviews_count = v.reviews_count,
  completed_projects = v.completed_projects, total_earned = v.total_earned
from (values
  ('d1000000-0000-4000-8000-000000000001'::uuid, 'Timur Abenov', 'Senior Full-Stack Engineer · Next.js & PostgreSQL',
   'Eight years building SaaS products. I take a spec to production and stay for the boring parts: migrations, monitoring, on-call.',
   'Kazakhstan', 'Almaty', 'dev1@devmarket.dev',
   array['TypeScript','Next.js','React','PostgreSQL','Supabase','Node.js','Tailwind CSS'], 45.00, 'senior',
   'https://github.com/example-timur', 'https://timur.dev', array['Russian','English','Kazakh'], 4.90, 27, 31, 82400.00),
  ('d1000000-0000-4000-8000-000000000002', 'Nurlan Serikov', 'Backend Engineer · Go, Postgres, Kafka',
   'Distributed systems and payment integrations. I like problems that involve queues and idempotency.',
   'Kazakhstan', 'Astana', 'dev2@devmarket.dev',
   array['Go','PostgreSQL','Kafka','Docker','Kubernetes','gRPC'], 52.00, 'senior',
   'https://github.com/example-nurlan', null, array['Russian','English'], 4.75, 18, 22, 61500.00),
  ('d1000000-0000-4000-8000-000000000003', 'Priya Raman', 'AI Engineer · LLM applications & RAG',
   'I build retrieval pipelines and LLM features that survive real users. Python, evals, and a lot of prompt regression tests.',
   'India', 'Bengaluru', 'dev3@devmarket.dev',
   array['Python','LangChain','OpenAI API','RAG','FastAPI','PostgreSQL','pgvector'], 48.00, 'senior',
   'https://github.com/example-priya', 'https://priya.ai', array['English','Hindi','Tamil'], 4.95, 24, 26, 74300.00),
  ('d1000000-0000-4000-8000-000000000004', 'Oleg Kravtsov', 'Mobile Developer · React Native & Flutter',
   'Cross-platform apps with native modules when needed. Shipped 20+ apps to both stores.',
   'Ukraine', 'Lviv', 'dev4@devmarket.dev',
   array['React Native','Flutter','TypeScript','Dart','Firebase','iOS','Android'], 38.00, 'middle',
   'https://github.com/example-oleg', null, array['Ukrainian','Russian','English'], 4.60, 15, 19, 40200.00),
  ('d1000000-0000-4000-8000-000000000005', 'Mei Chen', 'Product Designer & Front-end Engineer',
   'Design systems that developers actually keep using. Figma to production React.',
   'Singapore', 'Singapore', 'dev5@devmarket.dev',
   array['Figma','UI/UX','Design Systems','React','Tailwind CSS','Framer Motion'], 42.00, 'senior',
   null, 'https://meichen.design', array['English','Mandarin'], 4.85, 21, 23, 55600.00),
  ('d1000000-0000-4000-8000-000000000006', 'Adam Whitfield', 'DevOps Engineer · AWS & Kubernetes',
   'Infrastructure as code, cost control and pipelines that do not wake anyone at 3am.',
   'United Kingdom', 'Manchester', 'dev6@devmarket.dev',
   array['AWS','Kubernetes','Terraform','CI/CD','Docker','Prometheus'], 55.00, 'senior',
   'https://github.com/example-adam', null, array['English'], 4.70, 12, 16, 48800.00),
  ('d1000000-0000-4000-8000-000000000007', 'Zarina Alimova', 'Full-Stack Developer · Django & Vue',
   'I enjoy internal tools and admin panels — the software people use eight hours a day.',
   'Uzbekistan', 'Tashkent', 'dev7@devmarket.dev',
   array['Python','Django','Vue.js','PostgreSQL','Celery','Redis'], 30.00, 'middle',
   'https://github.com/example-zarina', null, array['Uzbek','Russian','English'], 4.55, 9, 11, 21400.00),
  ('d1000000-0000-4000-8000-000000000008', 'Lucas Ferreira', 'Automation Engineer · Bots & Scrapers',
   'Telegram bots, scraping at scale and workflow automation. Junior rates, senior stubbornness.',
   'Brazil', 'Porto Alegre', 'dev8@devmarket.dev',
   array['Python','Telegram Bot API','Playwright','Scrapy','n8n','PostgreSQL'], 22.00, 'junior',
   'https://github.com/example-lucas', null, array['Portuguese','English','Spanish'], 4.40, 6, 8, 9600.00)
) as v(id, full_name, headline, bio, country, city, email, skills, hourly_rate, experience_level,
       github_url, portfolio_url, languages, rating, reviews_count, completed_projects, total_earned)
where p.id = v.id;

-- ----------------------------------------------------------------------------
-- Projects
-- ----------------------------------------------------------------------------
insert into public.projects
  (id, client_id, category_id, title, description, skills, budget_min, budget_max, currency,
   project_type, experience_level, deadline, duration_days, status, created_at)
values
  ('40000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
   'B2B logistics dashboard with real-time shipment tracking',
   'We move about 400 shipments a day and currently track everything in spreadsheets. We need a web dashboard where dispatchers see live shipment status, filter by route and carrier, and export weekly reports. Integration with our existing REST API is required. Design can be pragmatic but must work well on a 13" laptop and on tablets in the warehouse.',
   array['Next.js','TypeScript','PostgreSQL','Tailwind CSS','REST API'], 3000, 6000, 'USD', 'fixed', 'senior',
   current_date + 45, 45, 'open', now() - interval '2 days'),

  ('40000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000003',
   'AI assistant for customer support with knowledge base retrieval',
   'We want an assistant that answers customer questions from our 900-page documentation and escalates to a human when confidence is low. Needs a retrieval pipeline, an evaluation harness with a labelled question set, and an admin screen to review answers. Data stays in our own cloud — no third party storage of customer transcripts.',
   array['Python','RAG','LLM','FastAPI','pgvector'], 5000, 9000, 'USD', 'fixed', 'senior',
   current_date + 60, 60, 'open', now() - interval '3 days'),

  ('40000000-0000-4000-8000-000000000003', 'c1000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000002',
   'Loyalty mobile app for a retail chain (iOS + Android)',
   'A loyalty app for 62 stores: digital card with QR, personal offers, purchase history and push notifications. Backend already exists and exposes a documented API. We need the mobile app, store listing assets and a handover session with our in-house team.',
   array['React Native','TypeScript','Firebase','iOS','Android'], 4000, 7500, 'USD', 'fixed', 'middle',
   current_date + 50, 50, 'open', now() - interval '5 days'),

  ('40000000-0000-4000-8000-000000000004', 'c1000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000004',
   'HL7/FHIR integration service between clinic systems',
   'Build a service that synchronises patient appointments between our scheduling product and two hospital systems over FHIR. Must be idempotent, replayable, and log every exchange for audit. Written tests are part of the deliverable, not an extra.',
   array['Go','PostgreSQL','FHIR','Docker','Kafka'], 6000, 11000, 'USD', 'fixed', 'senior',
   current_date + 70, 70, 'open', now() - interval '1 day'),

  ('40000000-0000-4000-8000-000000000005', 'c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000007',
   'Telegram bot for warehouse staff with shift reports',
   'Warehouse staff should submit shift reports through a Telegram bot: photos, counted pallets, incidents. Reports land in a Postgres database and a small web page shows them by day. Bot must work reliably on weak mobile connections.',
   array['Python','Telegram Bot API','PostgreSQL','Docker'], 900, 1800, 'USD', 'fixed', 'junior',
   current_date + 21, 21, 'open', now() - interval '6 hours'),

  ('40000000-0000-4000-8000-000000000006', 'c1000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000006',
   'Design system and component library for a fintech dashboard',
   'We have 40+ screens designed by three different people over two years. We need one coherent design system in Figma plus a documented React component library that our engineers can adopt incrementally without a rewrite.',
   array['Figma','Design Systems','React','Tailwind CSS','Storybook'], 3500, 6500, 'USD', 'fixed', 'senior',
   current_date + 40, 40, 'open', now() - interval '4 days'),

  ('40000000-0000-4000-8000-000000000007', 'c1000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000005',
   'Migrate a monolith deployment to Kubernetes with CI/CD',
   'Our PHP + Node monolith is deployed by hand to three VMs. We want containerised deployments, a staging environment, blue-green releases and alerting. Documentation and a training session for two engineers included.',
   array['Kubernetes','Terraform','AWS','CI/CD','Docker'], 4500, 8000, 'USD', 'fixed', 'senior',
   current_date + 55, 55, 'open', now() - interval '7 days'),

  ('40000000-0000-4000-8000-000000000008', 'c1000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000001',
   'Patient intake web portal with document upload',
   'A portal where patients fill in an intake form before their appointment, upload referrals and insurance documents, and receive a confirmation. Accessibility matters: our users are often over 60. Must be available in Polish and English.',
   array['Next.js','TypeScript','Supabase','Accessibility','i18n'], 2500, 5000, 'USD', 'fixed', 'middle',
   current_date + 35, 35, 'open', now() - interval '12 hours')
on conflict (id) do nothing;

-- Active project (in progress) and two completed ones
insert into public.projects
  (id, client_id, category_id, title, description, skills, budget_min, budget_max, currency,
   project_type, experience_level, deadline, duration_days, status, developer_id, created_at)
values
  ('40000000-0000-4000-8000-000000000009', 'c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
   'Internal CRM for a freight forwarding company',
   'Replace the current spreadsheet workflow with a small CRM: companies, contacts, deals, and a weekly pipeline view. Roughly 12 screens. We want something maintainable by one developer, not a framework zoo.',
   array['Next.js','TypeScript','PostgreSQL','Supabase'], 4000, 7000, 'USD', 'fixed', 'senior',
   current_date + 25, 40, 'in_progress', 'd1000000-0000-4000-8000-000000000001', now() - interval '20 days'),

  ('40000000-0000-4000-8000-000000000010', 'c1000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000003',
   'Document classification model for incoming invoices',
   'Classify incoming invoice PDFs into 14 categories and extract totals. Accuracy target was agreed at 95% on our labelled set of 4,000 documents.',
   array['Python','Machine Learning','FastAPI','PostgreSQL'], 3000, 5500, 'USD', 'fixed', 'senior',
   current_date - 10, 35, 'completed', 'd1000000-0000-4000-8000-000000000003', now() - interval '70 days'),

  ('40000000-0000-4000-8000-000000000011', 'c1000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000002',
   'Store audit mobile app for regional managers',
   'Offline-capable checklist app used by 18 regional managers to audit stores. Photos, scoring, and a sync queue that survives poor connectivity in shopping centres.',
   array['React Native','TypeScript','Offline-first','Firebase'], 2500, 4500, 'USD', 'fixed', 'middle',
   current_date - 25, 30, 'completed', 'd1000000-0000-4000-8000-000000000004', now() - interval '95 days')
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- Proposals on the open projects
-- ----------------------------------------------------------------------------
insert into public.proposals (id, project_id, developer_id, cover_letter, bid_amount, delivery_days, status, created_at)
values
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001',
   'I have built two dispatcher dashboards with live status feeds. My plan: week 1 data model and API contract, weeks 2-4 the dashboard with filters and exports, week 5 hardening and handover. I would use server-side rendering for the list views so the warehouse tablets stay fast.',
   4800, 38, 'pending', now() - interval '1 day'),
  ('50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000007',
   'Coming from an internal tools background, I would keep this deliberately simple: one table view with saved filters, a detail drawer and a scheduled export job. I can start on Monday and would deliver in three increments you can review.',
   3600, 42, 'pending', now() - interval '20 hours'),
  ('50000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000003',
   'I would start with the evaluation set, not the model: 150 labelled questions from your real tickets, then build retrieval against it. That way we can prove the accuracy claim instead of guessing. Escalation threshold would be tuned on that set.',
   7800, 55, 'pending', now() - interval '2 days'),
  ('50000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000004',
   'I have shipped three loyalty apps with QR cards. React Native with a thin native module for the wallet pass. I will also prepare the store listings and run the handover session with your team.',
   6200, 45, 'pending', now() - interval '3 days'),
  ('50000000-0000-4000-8000-000000000005', '40000000-0000-4000-8000-000000000004', 'd1000000-0000-4000-8000-000000000002',
   'FHIR synchronisation is mostly a problem of idempotency and replay. I would model every exchange as an event with a natural key, store the raw payloads for audit, and make the whole pipeline replayable from any point in time.',
   9500, 65, 'pending', now() - interval '10 hours'),
  ('50000000-0000-4000-8000-000000000006', '40000000-0000-4000-8000-000000000005', 'd1000000-0000-4000-8000-000000000008',
   'Telegram bots on weak connections are my daily work. I would queue submissions locally in the bot and retry, so a report is never lost when the signal drops. Photos compressed client-side before upload.',
   1400, 18, 'pending', now() - interval '3 hours'),
  ('50000000-0000-4000-8000-000000000007', '40000000-0000-4000-8000-000000000006', 'd1000000-0000-4000-8000-000000000005',
   'Incremental adoption is the hard part here. I would deliver tokens first, then the ten components that cover 80% of your screens, each with Storybook docs and a migration note for the old component it replaces.',
   5900, 35, 'pending', now() - interval '3 days'),
  ('50000000-0000-4000-8000-000000000008', '40000000-0000-4000-8000-000000000007', 'd1000000-0000-4000-8000-000000000006',
   'I would not containerise everything at once. First staging with the Node service, then the PHP monolith, then blue-green. Terraform for the infrastructure, and alerting rules that map to your actual on-call rota.',
   7200, 50, 'pending', now() - interval '6 days'),
  ('50000000-0000-4000-8000-000000000009', '40000000-0000-4000-8000-000000000008', 'd1000000-0000-4000-8000-000000000001',
   'Accessibility for older users means large targets, real form labels and no timeouts. I would build it with server components, test with a screen reader, and ship Polish and English from the first release rather than retrofitting i18n later.',
   4200, 30, 'pending', now() - interval '5 hours'),
  ('50000000-0000-4000-8000-000000000010', '40000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000007',
   'I have built a smaller version of this for an insurance client: retrieval over policy documents with a human handover. I would reuse that architecture and adapt the evaluation harness to your ticket data.',
   6400, 60, 'pending', now() - interval '1 day')
on conflict (id) do nothing;

-- Accepted proposals for the active / completed projects
insert into public.proposals (id, project_id, developer_id, cover_letter, bid_amount, delivery_days, status, created_at)
values
  ('50000000-0000-4000-8000-000000000020', '40000000-0000-4000-8000-000000000009', 'd1000000-0000-4000-8000-000000000001',
   'Twelve screens is a good size for one engineer. I would use a single Postgres schema, server actions for mutations and keep the dependency list short so your team can maintain it after handover.',
   6000, 40, 'accepted', now() - interval '19 days'),
  ('50000000-0000-4000-8000-000000000021', '40000000-0000-4000-8000-000000000010', 'd1000000-0000-4000-8000-000000000003',
   'I would build the labelling and evaluation loop first, then iterate on the model until the 95% target holds on a held-out split rather than the training set.',
   5200, 35, 'accepted', now() - interval '68 days'),
  ('50000000-0000-4000-8000-000000000022', '40000000-0000-4000-8000-000000000011', 'd1000000-0000-4000-8000-000000000004',
   'Offline-first is the whole project here. A local queue with conflict resolution on sync, and photos uploaded separately so a failed image never blocks a submitted audit.',
   4100, 30, 'accepted', now() - interval '93 days')
on conflict (id) do nothing;

update public.projects set selected_proposal_id = '50000000-0000-4000-8000-000000000020' where id = '40000000-0000-4000-8000-000000000009';
update public.projects set selected_proposal_id = '50000000-0000-4000-8000-000000000021' where id = '40000000-0000-4000-8000-000000000010';
update public.projects set selected_proposal_id = '50000000-0000-4000-8000-000000000022' where id = '40000000-0000-4000-8000-000000000011';

-- ----------------------------------------------------------------------------
-- Workspaces
-- ----------------------------------------------------------------------------
insert into public.workspaces
  (id, project_id, proposal_id, client_id, developer_id, status, deadline, started_at, completed_at,
   project_amount, platform_fee_percentage, currency, payment_status, created_at)
values
  ('60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000009', '50000000-0000-4000-8000-000000000020',
   'c1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'in_progress',
   current_date + 25, now() - interval '18 days', null, 6000, 10, 'USD', 'unpaid', now() - interval '19 days'),
  ('60000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000010', '50000000-0000-4000-8000-000000000021',
   'c1000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000003', 'completed',
   current_date - 10, now() - interval '66 days', now() - interval '9 days', 5200, 10, 'USD', 'pending', now() - interval '68 days'),
  ('60000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000011', '50000000-0000-4000-8000-000000000022',
   'c1000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000004', 'completed',
   current_date - 25, now() - interval '91 days', now() - interval '24 days', 4100, 10, 'USD', 'pending', now() - interval '93 days')
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- Milestones
-- ----------------------------------------------------------------------------
insert into public.milestones (id, workspace_id, title, description, amount, due_date, status, position, submitted_at, approved_at)
values
  ('70000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'Data model & API contract',
   'Schema for companies, contacts and deals plus the agreed API surface.', 1200, current_date - 12, 'approved', 1, now() - interval '14 days', now() - interval '13 days'),
  ('70000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', 'Core CRM screens',
   'Companies, contacts, deals list and detail views with filters.', 3000, current_date + 5, 'submitted', 2, now() - interval '1 day', null),
  ('70000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000001', 'Pipeline view & handover',
   'Weekly pipeline board, deployment docs and a handover call.', 1800, current_date + 24, 'pending', 3, null, null),

  ('70000000-0000-4000-8000-000000000004', '60000000-0000-4000-8000-000000000002', 'Labelled evaluation set',
   '4,000 documents labelled and split into train/validation/test.', 1200, current_date - 55, 'approved', 1, now() - interval '58 days', now() - interval '57 days'),
  ('70000000-0000-4000-8000-000000000005', '60000000-0000-4000-8000-000000000002', 'Classification model',
   'Model reaching the agreed 95% accuracy on the held-out split.', 2600, current_date - 30, 'approved', 2, now() - interval '33 days', now() - interval '31 days'),
  ('70000000-0000-4000-8000-000000000006', '60000000-0000-4000-8000-000000000002', 'API & deployment',
   'FastAPI service, Docker image and deployment runbook.', 1400, current_date - 12, 'approved', 3, now() - interval '14 days', now() - interval '10 days'),

  ('70000000-0000-4000-8000-000000000007', '60000000-0000-4000-8000-000000000003', 'Offline sync engine',
   'Local queue, conflict resolution and retry logic.', 1800, current_date - 60, 'approved', 1, now() - interval '62 days', now() - interval '61 days'),
  ('70000000-0000-4000-8000-000000000008', '60000000-0000-4000-8000-000000000003', 'Audit checklists & scoring',
   'Checklist builder, scoring rules and photo attachments.', 1500, current_date - 40, 'approved', 2, now() - interval '42 days', now() - interval '40 days'),
  ('70000000-0000-4000-8000-000000000009', '60000000-0000-4000-8000-000000000003', 'Store release',
   'Both store submissions approved and released.', 800, current_date - 26, 'approved', 3, now() - interval '28 days', now() - interval '25 days')
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- Tasks
-- ----------------------------------------------------------------------------
insert into public.tasks (id, workspace_id, milestone_id, title, description, status, assignee_id, due_date, position, created_by)
values
  ('80000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000002',
   'Companies list with saved filters', 'Server-rendered table, filter chips persisted in the URL.', 'done',
   'd1000000-0000-4000-8000-000000000001', current_date - 4, 1, 'd1000000-0000-4000-8000-000000000001'),
  ('80000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000002',
   'Deal detail drawer', 'Inline editing of stage, amount and owner.', 'done',
   'd1000000-0000-4000-8000-000000000001', current_date - 2, 2, 'd1000000-0000-4000-8000-000000000001'),
  ('80000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000002',
   'Contact import from CSV', 'Column mapping step and a dry-run preview before import.', 'in_progress',
   'd1000000-0000-4000-8000-000000000001', current_date + 3, 3, 'd1000000-0000-4000-8000-000000000001'),
  ('80000000-0000-4000-8000-000000000004', '60000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000003',
   'Weekly pipeline board', 'Drag between stages, week-over-week comparison.', 'todo',
   'd1000000-0000-4000-8000-000000000001', current_date + 18, 4, 'c1000000-0000-4000-8000-000000000001'),
  ('80000000-0000-4000-8000-000000000005', '60000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000003',
   'Deployment documentation', 'Runbook for our two engineers, including rollback.', 'todo',
   'd1000000-0000-4000-8000-000000000001', current_date + 22, 5, 'c1000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- Conversations & messages (all pass the contact filter — the trigger enforces it)
-- ----------------------------------------------------------------------------
insert into public.conversations (id, project_id, client_id, developer_id, last_message_at, created_at)
values
  ('90000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000009',
   'c1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', now() - interval '2 hours', now() - interval '19 days'),
  ('90000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001',
   'c1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', now() - interval '1 day', now() - interval '1 day'),
  ('90000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002',
   'c1000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000003', now() - interval '2 days', now() - interval '2 days'),
  ('90000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000010',
   'c1000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000003', now() - interval '10 days', now() - interval '68 days')
on conflict (id) do nothing;

insert into public.messages (id, conversation_id, sender_id, body, read_at, created_at)
values
  ('91000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001',
   'Timur, welcome aboard. I created the workspace and the three milestones we agreed on.', now() - interval '18 days', now() - interval '19 days'),
  ('91000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001',
   'Thanks. I will start with the data model today and share the schema by Thursday.', now() - interval '18 days', now() - interval '19 days' + interval '20 minutes'),
  ('91000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001',
   'Schema is up. I used PostgreSQL 16 with one schema per environment. Deals and contacts are separate tables with a join table for roles.', now() - interval '13 days', now() - interval '14 days'),
  ('91000000-0000-4000-8000-000000000004', '90000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001',
   'Approved the first milestone. The filter chips look exactly right on the tablets.', now() - interval '12 days', now() - interval '13 days'),
  ('91000000-0000-4000-8000-000000000005', '90000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001',
   'Core screens are submitted for review. CSV import is still in progress, I expect 3 more days for the mapping step.', null, now() - interval '2 hours'),

  ('91000000-0000-4000-8000-000000000006', '90000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001',
   'Hi Daniyar, I sent a proposal for the dispatcher dashboard. One question: is the shipment API paginated, and what is the peak request rate you expect?', null, now() - interval '1 day'),
  ('91000000-0000-4000-8000-000000000007', '90000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000001',
   'It is paginated, 100 per page. Peak is around 40 requests per second during the morning dispatch window.', null, now() - interval '22 hours'),

  ('91000000-0000-4000-8000-000000000008', '90000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000003',
   'Elena, about the evaluation set — do you already have labelled tickets, or should the first milestone cover labelling as well?', null, now() - interval '2 days'),

  ('91000000-0000-4000-8000-000000000009', '90000000-0000-4000-8000-000000000004', 'c1000000-0000-4000-8000-000000000002',
   'The model has been running in production for a week now. 96.2% on our own sample. Marking the project complete.', now() - interval '9 days', now() - interval '10 days'),
  ('91000000-0000-4000-8000-000000000010', '90000000-0000-4000-8000-000000000004', 'd1000000-0000-4000-8000-000000000003',
   'Great to hear. The runbook covers retraining if the categories change — ping me here if you add new ones.', now() - interval '9 days', now() - interval '10 days' + interval '35 minutes')
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- Reviews (completed projects, both directions)
-- ----------------------------------------------------------------------------
insert into public.reviews (id, workspace_id, project_id, reviewer_id, reviewee_id, rating, comment, created_at)
values
  ('a1000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000010',
   'c1000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000003', 5,
   'Priya insisted on building the evaluation set before touching the model, which felt slow for a week and then saved us a month. Hit the accuracy target and documented everything.', now() - interval '8 days'),
  ('a1000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000010',
   'd1000000-0000-4000-8000-000000000003', 'c1000000-0000-4000-8000-000000000002', 5,
   'Clear requirements and fast feedback on every milestone. The kind of client who answers questions in hours, not weeks.', now() - interval '8 days'),
  ('a1000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000011',
   'c1000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000004', 4,
   'Solid offline sync, the managers stopped losing audits. Store release took a week longer than planned but the communication was honest throughout.', now() - interval '23 days')
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- Moderation demo: one user with blocked messages and an automatic report
-- ----------------------------------------------------------------------------
insert into public.violations (id, user_id, conversation_id, content, reasons, severity, source, created_at)
values
  ('b1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000008', '90000000-0000-4000-8000-000000000002',
   'Let us discuss the details in telegram, my handle is @fastdev', array['messenger'], 1, 'chat', now() - interval '9 days'),
  ('b1000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000008', null,
   'You can pay me directly, I will give a 15% discount without the platform', array['bypass_intent'], 1, 'chat', now() - interval '6 days'),
  ('b1000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000008', null,
   'my number is +7 707 000 11 22, write me on whatsapp', array['phone','messenger','bypass_intent'], 3, 'chat', now() - interval '2 days')
on conflict (id) do nothing;

update public.profiles set violation_count = 3 where id = 'd1000000-0000-4000-8000-000000000008';

insert into public.reports (id, reporter_id, reported_user_id, project_id, reason, description, status, is_automatic, created_at)
values
  ('b2000000-0000-4000-8000-000000000001', null, 'd1000000-0000-4000-8000-000000000008', '40000000-0000-4000-8000-000000000005',
   'commission_bypass', 'Automatic report: 3 blocked message(s). Latest triggers: phone, messenger, bypass_intent', 'open', true, now() - interval '2 days'),
  ('b2000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000008',
   '40000000-0000-4000-8000-000000000005', 'spam',
   'This developer keeps asking to move the conversation to another app instead of answering my questions about the bot.', 'open', false, now() - interval '1 day')
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- Notifications
-- ----------------------------------------------------------------------------
insert into public.notifications (user_id, type, title, body, link, is_read, created_at)
values
  ('c1000000-0000-4000-8000-000000000001', 'milestone', 'Milestone submitted', '"Core CRM screens" is waiting for your review.', '/workspace/60000000-0000-4000-8000-000000000001', false, now() - interval '1 day'),
  ('c1000000-0000-4000-8000-000000000001', 'proposal', 'New proposal', 'You received a new proposal for "B2B logistics dashboard with real-time shipment tracking".', '/projects/40000000-0000-4000-8000-000000000001', false, now() - interval '20 hours'),
  ('d1000000-0000-4000-8000-000000000001', 'message', 'New message', 'It is paginated, 100 per page.', '/messages/90000000-0000-4000-8000-000000000002', false, now() - interval '22 hours'),
  ('d1000000-0000-4000-8000-000000000003', 'review', 'New review', 'You received a 5 star review.', '/profile/d1000000-0000-4000-8000-000000000003', true, now() - interval '8 days')
on conflict do nothing;

-- Keep derived counters consistent with the seeded rows.
update public.projects p
   set proposals_count = (select count(*) from public.proposals pr where pr.project_id = p.id);

update public.profiles p
   set rating = coalesce(agg.avg_rating, p.rating),
       reviews_count = greatest(p.reviews_count, coalesce(agg.cnt, 0))
  from (select reviewee_id, round(avg(rating)::numeric, 2) as avg_rating, count(*) as cnt
          from public.reviews group by reviewee_id) agg
 where p.id = agg.reviewee_id;

drop function if exists public.seed_user(uuid, text, text, text, text);
