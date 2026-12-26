-- היעד ל-Postgres. עוד לא מחובר לקוד (המשימה: "Store chats in Postgres").
create table chats (
  id uuid primary key,
  user_name text not null,
  title text not null,
  created_at timestamptz not null default now()
);

create table messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references chats (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index on messages (chat_id, id);

create table model_calls (
  id bigint generated always as identity primary key,
  model text not null,
  input_tokens integer not null,
  output_tokens integer not null,
  cost_usd numeric(10, 6) not null,
  created_at timestamptz not null default now()
);
create index on model_calls (created_at);
