-- Incarichi settimanali e presenze solo all'ingresso.
-- Capi tribù e capi fascia sono animatori che cambiano ogni settimana: non registrano
-- le presenze, che vengono prese all'ingresso dalla segreteria (o da chi ha il ruolo "Ingresso").

-- 1. le presenze non sono più un permesso di animatori, capi tribù e capi fascia
delete from public.ruoli_permessi rp
using public.ruoli r
where r.id = rp.ruolo_id and r.di_sistema
  and r.codice in ('animatore', 'capo_tribu', 'capo_fascia')
  and rp.permesso_codice = 'presenze.registra';

update public.ruoli set descrizione = 'Animatore dell''oratorio estivo'
  where di_sistema and codice = 'animatore';
update public.ruoli set descrizione = 'Responsabile di una tribù per la settimana'
  where di_sistema and codice = 'capo_tribu';
update public.ruoli set descrizione = 'Gestisce la classifica della propria fascia per la settimana'
  where di_sistema and codice = 'capo_fascia';

-- 2. nuovo ruolo per chi aiuta la segreteria all'ingresso senza vedere dati riservati
insert into public.ruoli (oratorio_id, codice, nome, descrizione, di_sistema)
select o.id, 'ingresso', 'Ingresso', 'Registra ingressi e uscite anticipate, senza dati riservati', true
from public.oratori o
where not exists (select 1 from public.ruoli r where r.oratorio_id = o.id and r.codice = 'ingresso');

insert into public.ruoli_permessi (ruolo_id, permesso_codice)
select r.id, 'presenze.registra' from public.ruoli r
where r.codice = 'ingresso' and r.di_sistema
on conflict do nothing;

-- 3. un incarico può riferirsi a una settimana, una fascia e una tribù
alter table public.assegnazioni_ruolo
  add column settimana_id uuid references public.settimane(id) on delete cascade,
  add column fascia_id    uuid references public.fasce(id) on delete set null,
  add column tribu_id     uuid references public.tribu(id) on delete set null;
create index assegnazioni_settimana_idx on public.assegnazioni_ruolo (settimana_id);
create index assegnazioni_fascia_idx on public.assegnazioni_ruolo (fascia_id);
create index assegnazioni_tribu_idx on public.assegnazioni_ruolo (tribu_id);

-- se c'è la settimana, le date di validità sono quelle della settimana (se non indicate)
create or replace function private.date_da_settimana()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.settimana_id is not null then
    select coalesce(new.valido_dal, s.data_inizio), coalesce(new.valido_al, s.data_fine)
      into new.valido_dal, new.valido_al
      from public.settimane s where s.id = new.settimana_id;
  end if;
  return new;
end $$;
create trigger assegnazioni_date_settimana before insert or update on public.assegnazioni_ruolo
  for each row execute function private.date_da_settimana();

grant select, insert, update, delete on public.assegnazioni_ruolo to authenticated;
