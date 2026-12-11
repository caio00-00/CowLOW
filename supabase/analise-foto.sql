-- =====================================================================
-- LacZap: análise por foto além do pasto (vaca, úbere, ferida, carrapato, cocho, silagem, fezes)
-- Rode DEPOIS de schema.sql, no SQL Editor do Supabase. Pode rodar mais de uma vez.
-- Sem esta tabela a análise funciona, mas não fica no histórico.
-- =====================================================================

create table if not exists public.analises_foto (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id) on delete cascade,
  tipo text not null default 'outro'
    check (tipo in ('pasto','vaca','ubere','ferimento','parasitas','cocho_agua','alimento','fezes','outro')),
  foto_urls text[] not null default '{}', -- caminhos no bucket privado "fotos"
  descricao text,                          -- o que o produtor escreveu junto da foto
  resultado jsonb,
  origem text not null default 'app' check (origem in ('app','whatsapp','telegram')),
  data timestamptz not null default now()
);
create index if not exists analises_foto_prop_idx on public.analises_foto(propriedade_id, data desc);

alter table public.analises_foto enable row level security;

drop policy if exists analises_foto_sel on public.analises_foto;
create policy analises_foto_sel on public.analises_foto for select using (
  public.e_dono(propriedade_id) or public.e_admin() or public.tecnico_da_propriedade(propriedade_id));
drop policy if exists analises_foto_ins on public.analises_foto;
create policy analises_foto_ins on public.analises_foto for insert with check (public.e_dono(propriedade_id));
drop policy if exists analises_foto_del on public.analises_foto;
create policy analises_foto_del on public.analises_foto for delete using (public.e_dono(propriedade_id));
