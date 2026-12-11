-- =====================================================================
-- CowLOW: bot de Telegram (rode DEPOIS de whatsapp.sql, no SQL Editor do Supabase)
-- Pode rodar mais de uma vez sem problema.
-- O Telegram usa as mesmas tabelas do bot do WhatsApp (códigos, eventos, pendentes, uso);
-- aqui só entram o vínculo na conta e a origem 'telegram' nos lançamentos.
-- =====================================================================

-- 1. Vínculo do Telegram com a conta (id do chat que o Telegram envia)
alter table public.usuarios add column if not exists telegram_id text unique;
alter table public.usuarios add column if not exists telegram_vinculado_em timestamptz;

-- O produtor pode desconectar (telegram_id = null) pelo app, mas só o servidor conecta.
create or replace function public.protege_telegram() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.telegram_id is not null
     and new.telegram_id is distinct from old.telegram_id then
    raise exception 'O Telegram só pode ser conectado pelo código enviado ao bot';
  end if;
  return new;
end $$;
drop trigger if exists usuarios_protege_telegram on public.usuarios;
create trigger usuarios_protege_telegram before update on public.usuarios
  for each row execute function public.protege_telegram();

-- 2. Lançamentos feitos pelo Telegram
alter table public.lancamentos drop constraint if exists lancamentos_origem_check;
alter table public.lancamentos add constraint lancamentos_origem_check
  check (origem in ('voz','texto','whatsapp','telegram'));
