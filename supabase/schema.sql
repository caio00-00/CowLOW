-- =====================================================================
-- LacZap — esquema do banco (Supabase / Postgres)
-- Rode este arquivo inteiro no SQL Editor do Supabase (uma vez).
-- 8 tabelas do MVP + regras de acesso (RLS) + buckets privados de fotos e laudos.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. usuarios (perfil ligado ao Supabase Auth)
-- ---------------------------------------------------------------------
create table if not exists public.usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  telefone text,
  papel text not null default 'produtor' check (papel in ('produtor','tecnico','admin')),
  consentimento_lgpd_em timestamptz,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. propriedades
-- ---------------------------------------------------------------------
create table if not exists public.propriedades (
  id uuid primary key default gen_random_uuid(),
  produtor_id uuid not null references public.usuarios(id) on delete cascade,
  nome text not null,
  municipio text,
  area_ha numeric(10,2),
  latitude double precision,
  longitude double precision,
  preco_leite_referencia numeric(10,2), -- preço por litro usado quando ainda não há venda registrada
  criado_em timestamptz not null default now()
);
create index if not exists propriedades_produtor_idx on public.propriedades(produtor_id);

-- ---------------------------------------------------------------------
-- 3. lotes
-- ---------------------------------------------------------------------
create table if not exists public.lotes (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id) on delete cascade,
  nome text not null,
  qtd_animais integer not null default 0,
  categoria text, -- ex.: vacas em lactação, vacas secas, novilhas, bezerras
  criado_em timestamptz not null default now()
);
create index if not exists lotes_prop_idx on public.lotes(propriedade_id);

-- ---------------------------------------------------------------------
-- 4. lancamentos (gastos, leite produzido, vendas)
-- ---------------------------------------------------------------------
create table if not exists public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id) on delete cascade,
  lote_id uuid references public.lotes(id) on delete set null,
  tipo text not null check (tipo in ('gasto','leite','venda')),
  categoria text check (categoria in ('racao','volumoso','sal_mineral','saude','mao_de_obra','outros')),
  valor numeric(12,2),          -- R$ (gasto ou total recebido na venda)
  litros numeric(12,2),         -- litros produzidos (leite) ou vendidos (venda)
  quantidade numeric(12,2),     -- ex.: 10 (sacos)
  unidade text,                 -- ex.: sacos, kg
  data date not null default current_date,
  origem text not null default 'texto' check (origem in ('voz','texto')),
  texto_original text,
  sync_id uuid not null unique, -- gerado no celular: impede duplicar ao sincronizar offline
  criado_em timestamptz not null default now()
);
create index if not exists lanc_prop_data_idx on public.lancamentos(propriedade_id, data);

-- ---------------------------------------------------------------------
-- 5. pastos
-- ---------------------------------------------------------------------
create table if not exists public.pastos (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id) on delete cascade,
  nome text not null,
  area_ha numeric(10,2),
  tipo_capim text,
  criado_em timestamptz not null default now()
);
create index if not exists pastos_prop_idx on public.pastos(propriedade_id);

-- ---------------------------------------------------------------------
-- 6. triagens (foto + perguntas guiadas + resultado da IA)
-- ---------------------------------------------------------------------
create table if not exists public.triagens (
  id uuid primary key default gen_random_uuid(),
  pasto_id uuid not null references public.pastos(id) on delete cascade,
  foto_urls text[] not null default '{}', -- caminhos no bucket privado "fotos"
  respostas jsonb not null default '{}'::jsonb,
  resultado jsonb,
  data timestamptz not null default now()
);
create index if not exists triagens_pasto_idx on public.triagens(pasto_id);

-- ---------------------------------------------------------------------
-- 7. visitas (pedido de técnico)
-- ---------------------------------------------------------------------
create table if not exists public.visitas (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id) on delete cascade,
  pasto_id uuid references public.pastos(id) on delete set null,
  triagem_id uuid references public.triagens(id) on delete set null,
  tecnico_id uuid references public.usuarios(id) on delete set null,
  status text not null default 'solicitada' check (status in ('solicitada','agendada','realizada','cancelada')),
  motivo text,
  melhor_dia text,
  data_agendada timestamptz,
  observacoes text,
  laudo_url text, -- caminho no bucket privado "laudos"
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists visitas_prop_idx on public.visitas(propriedade_id);
create index if not exists visitas_tec_idx on public.visitas(tecnico_id);

-- ---------------------------------------------------------------------
-- 8. conversas (histórico do assistente, para revisão da equipe)
-- ---------------------------------------------------------------------
create table if not exists public.conversas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  mensagens jsonb not null default '[]'::jsonb, -- [{papel:'produtor'|'assistente', texto, em}]
  contexto jsonb not null default '{}'::jsonb,   -- {pasto_id, triagem_id}
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists conversas_usuario_idx on public.conversas(usuario_id);

-- =====================================================================
-- Funções auxiliares (security definer, evitam recursão de RLS)
-- =====================================================================
create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = public as $$
  select papel from public.usuarios where id = auth.uid()
$$;

create or replace function public.e_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select papel = 'admin' from public.usuarios where id = auth.uid()), false)
$$;

-- dono da propriedade?
create or replace function public.e_dono(prop uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.propriedades p where p.id = prop and p.produtor_id = auth.uid())
$$;

-- técnico com visita atribuída nesta propriedade?
create or replace function public.tecnico_da_propriedade(prop uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.visitas v where v.propriedade_id = prop and v.tecnico_id = auth.uid())
$$;

create or replace function public.prop_do_pasto(p uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select propriedade_id from public.pastos where id = p
$$;

-- Cria o perfil automaticamente quando alguém se cadastra
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.usuarios (id, nome, telefone, papel, consentimento_lgpd_em)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nome', ''),
    new.raw_user_meta_data->>'telefone',
    'produtor',
    case when (new.raw_user_meta_data->>'consentimento') = 'true' then now() else null end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.novo_usuario();

-- Ninguém muda o próprio papel; só o admin muda papel de alguém
create or replace function public.protege_papel() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.papel is distinct from old.papel and not public.e_admin() and auth.uid() is not null then
    raise exception 'Somente o administrador pode mudar o papel do usuário';
  end if;
  return new;
end $$;
drop trigger if exists usuarios_protege_papel on public.usuarios;
create trigger usuarios_protege_papel before update on public.usuarios
  for each row execute function public.protege_papel();

create or replace function public.toca_atualizado_em() returns trigger
language plpgsql as $$ begin new.atualizado_em = now(); return new; end $$;
drop trigger if exists visitas_atualizado on public.visitas;
create trigger visitas_atualizado before update on public.visitas
  for each row execute function public.toca_atualizado_em();

-- Quem pode mudar o quê numa visita:
--  admin: tudo · técnico atribuído: data, status, observações, laudo · produtor: só cancelar
create or replace function public.protege_visita() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.e_admin() then return new; end if;
  if old.tecnico_id = auth.uid() then
    if new.tecnico_id is distinct from old.tecnico_id or new.propriedade_id <> old.propriedade_id
       or new.pasto_id is distinct from old.pasto_id or new.motivo is distinct from old.motivo then
      raise exception 'O técnico só pode mudar data, status, observações e laudo';
    end if;
    return new;
  end if;
  if public.e_dono(old.propriedade_id) then
    if new.status <> 'cancelada' or new.tecnico_id is distinct from old.tecnico_id
       or new.data_agendada is distinct from old.data_agendada or new.laudo_url is distinct from old.laudo_url
       or new.observacoes is distinct from old.observacoes then
      raise exception 'O produtor só pode cancelar o pedido';
    end if;
    return new;
  end if;
  raise exception 'Sem permissão';
end $$;
drop trigger if exists visitas_protege on public.visitas;
create trigger visitas_protege before update on public.visitas
  for each row execute function public.protege_visita();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.usuarios     enable row level security;
alter table public.propriedades enable row level security;
alter table public.lotes        enable row level security;
alter table public.lancamentos  enable row level security;
alter table public.pastos       enable row level security;
alter table public.triagens     enable row level security;
alter table public.visitas      enable row level security;
alter table public.conversas    enable row level security;

-- usuarios
drop policy if exists usuarios_sel on public.usuarios;
create policy usuarios_sel on public.usuarios for select using (
  id = auth.uid() or public.e_admin()
  -- técnico vê o produtor das visitas dele; produtor vê o técnico da sua visita
  or exists (select 1 from public.visitas v join public.propriedades p on p.id = v.propriedade_id
             where (v.tecnico_id = auth.uid() and p.produtor_id = usuarios.id)
                or (p.produtor_id = auth.uid() and v.tecnico_id = usuarios.id))
);
drop policy if exists usuarios_upd on public.usuarios;
create policy usuarios_upd on public.usuarios for update using (id = auth.uid() or public.e_admin());

-- propriedades
drop policy if exists prop_sel on public.propriedades;
create policy prop_sel on public.propriedades for select using (
  produtor_id = auth.uid() or public.e_admin() or public.tecnico_da_propriedade(id));
drop policy if exists prop_ins on public.propriedades;
create policy prop_ins on public.propriedades for insert with check (produtor_id = auth.uid());
drop policy if exists prop_upd on public.propriedades;
create policy prop_upd on public.propriedades for update using (produtor_id = auth.uid());
drop policy if exists prop_del on public.propriedades;
create policy prop_del on public.propriedades for delete using (produtor_id = auth.uid());

-- lotes, lancamentos, pastos: mesmo padrão (dono escreve; técnico da visita e admin leem)
do $$
declare t text;
begin
  foreach t in array array['lotes','lancamentos','pastos'] loop
    execute format('drop policy if exists %1$s_sel on public.%1$s', t);
    execute format('create policy %1$s_sel on public.%1$s for select using (public.e_dono(propriedade_id) or public.e_admin() or public.tecnico_da_propriedade(propriedade_id))', t);
    execute format('drop policy if exists %1$s_ins on public.%1$s', t);
    execute format('create policy %1$s_ins on public.%1$s for insert with check (public.e_dono(propriedade_id))', t);
    execute format('drop policy if exists %1$s_upd on public.%1$s', t);
    execute format('create policy %1$s_upd on public.%1$s for update using (public.e_dono(propriedade_id))', t);
    execute format('drop policy if exists %1$s_del on public.%1$s', t);
    execute format('create policy %1$s_del on public.%1$s for delete using (public.e_dono(propriedade_id))', t);
  end loop;
end $$;

-- triagens (pelo pasto)
drop policy if exists triagens_sel on public.triagens;
create policy triagens_sel on public.triagens for select using (
  public.e_dono(public.prop_do_pasto(pasto_id)) or public.e_admin()
  or public.tecnico_da_propriedade(public.prop_do_pasto(pasto_id)));
drop policy if exists triagens_ins on public.triagens;
create policy triagens_ins on public.triagens for insert with check (public.e_dono(public.prop_do_pasto(pasto_id)));
drop policy if exists triagens_upd on public.triagens;
create policy triagens_upd on public.triagens for update using (public.e_dono(public.prop_do_pasto(pasto_id)));

-- visitas
drop policy if exists visitas_sel on public.visitas;
create policy visitas_sel on public.visitas for select using (
  public.e_dono(propriedade_id) or tecnico_id = auth.uid() or public.e_admin());
drop policy if exists visitas_ins on public.visitas;
create policy visitas_ins on public.visitas for insert with check (
  public.e_dono(propriedade_id) and status = 'solicitada' and tecnico_id is null);
drop policy if exists visitas_upd on public.visitas;
create policy visitas_upd on public.visitas for update using (
  public.e_dono(propriedade_id)   -- produtor pode cancelar (validado no app)
  or tecnico_id = auth.uid()      -- técnico agenda/conclui
  or public.e_admin());           -- admin atribui técnico e data

-- conversas
drop policy if exists conversas_sel on public.conversas;
create policy conversas_sel on public.conversas for select using (usuario_id = auth.uid() or public.e_admin());
drop policy if exists conversas_ins on public.conversas;
create policy conversas_ins on public.conversas for insert with check (usuario_id = auth.uid());
drop policy if exists conversas_upd on public.conversas;
create policy conversas_upd on public.conversas for update using (usuario_id = auth.uid());

-- =====================================================================
-- Storage: buckets PRIVADOS (LGPD). Caminho: <produtor_id>/<arquivo>
-- =====================================================================
insert into storage.buckets (id, name, public) values ('fotos','fotos', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('laudos','laudos', false) on conflict (id) do nothing;

create or replace function public.pode_ver_pasta(pasta text) returns boolean
language sql stable security definer set search_path = public as $$
  select pasta = auth.uid()::text
      or public.e_admin()
      or exists (select 1 from public.visitas v join public.propriedades p on p.id = v.propriedade_id
                 where v.tecnico_id = auth.uid() and p.produtor_id::text = pasta)
$$;

drop policy if exists fotos_sel on storage.objects;
create policy fotos_sel on storage.objects for select
  using (bucket_id in ('fotos','laudos') and public.pode_ver_pasta((storage.foldername(name))[1]));
drop policy if exists fotos_ins on storage.objects;
create policy fotos_ins on storage.objects for insert
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists laudos_ins on storage.objects;
create policy laudos_ins on storage.objects for insert
  with check (bucket_id = 'laudos' and public.pode_ver_pasta((storage.foldername(name))[1]) and public.meu_papel() in ('tecnico','admin'));
drop policy if exists fotos_del on storage.objects;
create policy fotos_del on storage.objects for delete
  using (bucket_id in ('fotos','laudos') and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- Primeiro administrador: depois de criar sua conta pelo app, rode:
--   update public.usuarios set papel = 'admin' where id = (select id from auth.users where email = 'SEU_EMAIL');
-- (O script scripts/seed-demo.mjs já cria admin, técnico e produtor de demonstração.)
-- =====================================================================
