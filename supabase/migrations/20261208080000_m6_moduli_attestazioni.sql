-- M6: moduli da firmare (online se il don o la segreteria lo attivano, oppure su carta)
-- e dati dell'oratorio per le attestazioni di spesa (bonus centri estivi INPS).

insert into public.permessi (codice, descrizione) values
  ('moduli.gestisci', 'Preparare i moduli da firmare e registrare le firme su carta')
on conflict (codice) do nothing;

insert into public.ruoli_permessi (ruolo_id, permesso_codice)
select r.id, p.permesso
from public.ruoli r
join (values ('don', 'moduli.gestisci'), ('segreteria', 'moduli.gestisci')) as p(codice, permesso)
  on p.codice = r.codice and r.di_sistema
on conflict do nothing;

alter table public.oratori
  add column moduli_online   boolean not null default false,   -- firma online attivata da don/segreteria
  add column ente_nome       text,    -- intestazione delle attestazioni (es. Parrocchia …)
  add column ente_codice_fiscale text,
  add column ente_indirizzo  text;

-- =====================================================================
-- Modelli di modulo
-- =====================================================================
create table public.moduli (
  id           uuid primary key default gen_random_uuid(),
  oratorio_id  uuid not null references public.oratori(id) on delete cascade,
  titolo       text not null check (length(trim(titolo)) > 0),
  testo        text not null check (length(trim(testo)) > 0),
  ambito       text not null default 'estate' check (ambito in ('estate', 'catechismo', 'generale')),
  obbligatorio boolean not null default false,
  attivo       boolean not null default true,
  versione     integer not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index moduli_oratorio_idx on public.moduli (oratorio_id);

-- cambiando il testo cambia la versione: le firme vecchie restano legate al testo firmato
create or replace function private.moduli_versione()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.testo is distinct from old.testo or new.titolo is distinct from old.titolo then
    new.versione := old.versione + 1;
  else
    new.versione := old.versione;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger moduli_versione before update on public.moduli
  for each row execute function private.moduli_versione();

-- =====================================================================
-- Firme
-- =====================================================================
create table public.moduli_firme (
  id                 uuid primary key default gen_random_uuid(),
  modulo_id          uuid not null references public.moduli(id) on delete cascade,
  ragazzo_id         uuid not null references public.ragazzi(id) on delete cascade,
  versione           integer not null,
  titolo_firmato     text not null,
  testo_firmato      text not null,
  firmatario_nome    text not null check (length(trim(firmatario_nome)) > 0),
  firmatario_profilo uuid references public.profili(id) on delete set null,
  modo               text not null check (modo in ('online', 'carta')),
  registrata_da      uuid references public.profili(id) on delete set null,
  firmata_at         timestamptz not null default now(),
  revocata_at        timestamptz,
  unique (modulo_id, ragazzo_id, versione)
);
create index moduli_firme_ragazzo_idx on public.moduli_firme (ragazzo_id);
create index moduli_firme_firmatario_idx on public.moduli_firme (firmatario_profilo);
create index moduli_firme_registrata_da_idx on public.moduli_firme (registrata_da);

create or replace function private.moduli_online_attivi()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select o.moduli_online from public.oratori o where o.id = private.mio_oratorio()), false);
$$;
revoke all on function private.moduli_online_attivi() from public;
grant execute on function private.moduli_online_attivi() to authenticated;

create or replace function private.modulo_del_mio_oratorio(p_modulo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moduli m where m.id = p_modulo and m.oratorio_id = private.mio_oratorio());
$$;
revoke all on function private.modulo_del_mio_oratorio(uuid) from public;
grant execute on function private.modulo_del_mio_oratorio(uuid) to authenticated;

-- il testo firmato è sempre quello attuale del modulo, chi firma e quando non si possono falsificare
create or replace function private.prima_di_firma()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m public.moduli;
begin
  if tg_op = 'INSERT' then
    select * into m from public.moduli where id = new.modulo_id;
    if not m.attivo then raise exception 'modulo non attivo'; end if;
    new.versione := m.versione;
    new.titolo_firmato := m.titolo;
    new.testo_firmato := m.testo;
    new.firmata_at := now();
    new.revocata_at := null;
    new.registrata_da := (select auth.uid());
    if new.modo = 'online' then
      new.firmatario_profilo := (select auth.uid());
    else
      new.firmatario_profilo := null;
    end if;
    return new;
  end if;
  -- in modifica si può solo revocare (o annullare la revoca)
  if (new.modulo_id, new.ragazzo_id, new.versione, new.titolo_firmato, new.testo_firmato, new.firmatario_nome,
      new.firmatario_profilo, new.modo, new.registrata_da, new.firmata_at)
     is distinct from
     (old.modulo_id, old.ragazzo_id, old.versione, old.titolo_firmato, old.testo_firmato, old.firmatario_nome,
      old.firmatario_profilo, old.modo, old.registrata_da, old.firmata_at) then
    raise exception 'una firma non si modifica: si può solo revocare';
  end if;
  return new;
end;
$$;
create trigger moduli_firme_prima before insert or update on public.moduli_firme
  for each row execute function private.prima_di_firma();

alter table public.moduli enable row level security;
create policy moduli_leggi on public.moduli for select to authenticated
  using (oratorio_id = (select private.mio_oratorio()));
create policy moduli_ins on public.moduli for insert to authenticated
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('moduli.gestisci')));
create policy moduli_upd on public.moduli for update to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('moduli.gestisci')))
  with check (oratorio_id = (select private.mio_oratorio()));
create policy moduli_del on public.moduli for delete to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('moduli.gestisci')));

alter table public.moduli_firme enable row level security;
create policy moduli_firme_leggi on public.moduli_firme for select to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id))
         or ((select private.ha_permesso('moduli.gestisci')) and (select private.e_ragazzo_del_mio_oratorio(ragazzo_id))));
-- genitore: firma online solo se attivata; segreteria: registra le firme su carta
create policy moduli_firme_ins on public.moduli_firme for insert to authenticated
  with check (
    (select private.modulo_del_mio_oratorio(modulo_id)) and (
      (modo = 'online' and (select private.e_mio_ragazzo(ragazzo_id)) and (select private.moduli_online_attivi()))
      or (modo = 'carta' and (select private.ha_permesso('moduli.gestisci')) and (select private.e_ragazzo_del_mio_oratorio(ragazzo_id)))
    ));
-- revoca: il genitore per i propri figli, la segreteria per tutti
create policy moduli_firme_upd on public.moduli_firme for update to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id))
         or ((select private.ha_permesso('moduli.gestisci')) and (select private.e_ragazzo_del_mio_oratorio(ragazzo_id))));

grant select, insert, update, delete on public.moduli to authenticated;
grant select, insert, update on public.moduli_firme to authenticated;

-- =====================================================================
-- Attestazione di spesa per il bonus centri estivi (INPS)
-- =====================================================================
-- dati dell'ente per l'intestazione, leggibili da chi stampa l'attestazione
create or replace function public.dati_ente()
returns table (nome text, ente_nome text, ente_codice_fiscale text, ente_indirizzo text, moduli_online boolean)
language sql stable security definer set search_path = '' as $$
  select o.nome, o.ente_nome, o.ente_codice_fiscale, o.ente_indirizzo, o.moduli_online
  from public.oratori o where o.id = private.mio_oratorio();
$$;
revoke all on function public.dati_ente() from public, anon;
grant execute on function public.dati_ente() to authenticated;

-- la segreteria non modifica le impostazioni dell'oratorio, ma può attivare la firma online
create or replace function public.imposta_moduli_online(p_attivo boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.ha_permesso('moduli.gestisci') then
    raise exception 'Non hai i permessi per questa operazione' using errcode = '42501';
  end if;
  update public.oratori set moduli_online = p_attivo where id = private.mio_oratorio();
end;
$$;
revoke all on function public.imposta_moduli_online(boolean) from public, anon;
grant execute on function public.imposta_moduli_online(boolean) to authenticated;
