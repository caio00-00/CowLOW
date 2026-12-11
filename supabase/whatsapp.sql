-- =====================================================================
-- LacZap: bot de WhatsApp (rode DEPOIS de schema.sql, no SQL Editor do Supabase)
-- Pode rodar mais de uma vez sem problema.
-- As tabelas whatsapp_* não têm política de acesso: só o servidor (service role) lê e grava.
-- =====================================================================

-- 1. Vínculo do número com a conta
alter table public.usuarios add column if not exists whatsapp_id text unique;
alter table public.usuarios add column if not exists whatsapp_vinculado_em timestamptz;

-- O produtor pode desconectar (whatsapp_id = null) pelo app, mas só o servidor conecta um número.
create or replace function public.protege_whatsapp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.whatsapp_id is not null
     and new.whatsapp_id is distinct from old.whatsapp_id then
    raise exception 'O número do WhatsApp só pode ser conectado pelo código enviado ao bot';
  end if;
  return new;
end $$;
drop trigger if exists usuarios_protege_whatsapp on public.usuarios;
create trigger usuarios_protege_whatsapp before update on public.usuarios
  for each row execute function public.protege_whatsapp();

-- 2. Lançamentos feitos pelo WhatsApp
alter table public.lancamentos drop constraint if exists lancamentos_origem_check;
alter table public.lancamentos add constraint lancamentos_origem_check
  check (origem in ('voz','texto','whatsapp'));

-- 3. Códigos de 6 números para conectar (valem 15 minutos)
create table if not exists public.whatsapp_codigos (
  codigo text primary key,
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  expira_em timestamptz not null,
  criado_em timestamptz not null default now()
);
create index if not exists whatsapp_codigos_usuario_idx on public.whatsapp_codigos(usuario_id);

-- 4. Mensagens já recebidas (a Meta reenvia; isto evita gravar duas vezes)
create table if not exists public.whatsapp_eventos (
  id text primary key,
  recebido_em timestamptz not null default now()
);

-- 5. Registro esperando o "sim" do produtor (um por usuário)
create table if not exists public.whatsapp_pendentes (
  usuario_id uuid primary key references public.usuarios(id) on delete cascade,
  lancamento jsonb not null,
  criado_em timestamptz not null default now()
);

-- 6. Limites: códigos errados (5 por hora) e perguntas ao assistente (30 por dia)
create table if not exists public.whatsapp_uso (
  id bigint generated always as identity primary key,
  remetente text not null,
  tipo text not null check (tipo in ('codigo_errado','pergunta')),
  em timestamptz not null default now()
);
create index if not exists whatsapp_uso_idx on public.whatsapp_uso(remetente, tipo, em);

alter table public.whatsapp_codigos   enable row level security;
alter table public.whatsapp_eventos   enable row level security;
alter table public.whatsapp_pendentes enable row level security;
alter table public.whatsapp_uso       enable row level security;
