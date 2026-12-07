-- =====================================================================
-- M0 · Fondamenta: oratorio, profili, ruoli e permessi, famiglie, ragazzi
-- =====================================================================
-- Principi:
--  * ogni tabella ha oratorio_id: oggi un solo oratorio, domani più di uno;
--  * i permessi sono codici testuali assegnati ai ruoli, i ruoli alle persone;
--  * i dati sanitari stanno in una tabella separata, leggibile solo da chi ha
--    il permesso 'dati_sanitari.leggi' (don e segreteria) e dai genitori del ragazzo;
--  * RLS attiva su tutto, funzioni di controllo nello schema private (non esposto).

create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------
-- Oratorio e impostazioni
-- ---------------------------------------------------------------------
create table public.oratori (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  -- colori del tema, modificabili dal pannello
  colore_primario   text not null default '#1E3A8A' check (colore_primario ~ '^#[0-9A-Fa-f]{6}$'),
  colore_accento    text not null default '#B3141C' check (colore_accento ~ '^#[0-9A-Fa-f]{6}$'),
  colore_secondario text not null default '#A8D8EA' check (colore_secondario ~ '^#[0-9A-Fa-f]{6}$'),
  created_at  timestamptz not null default now()
);

create table public.sedi (
  id          uuid primary key default gen_random_uuid(),
  oratorio_id uuid not null references public.oratori(id) on delete cascade,
  nome        text not null,
  indirizzo   text,
  unique (oratorio_id, nome)
);
create index sedi_oratorio_idx on public.sedi (oratorio_id);

-- ---------------------------------------------------------------------
-- Profili (uno per account di accesso)
-- ---------------------------------------------------------------------
create table public.profili (
  id          uuid primary key references auth.users(id) on delete cascade,
  oratorio_id uuid not null references public.oratori(id),
  nome        text not null default '',
  cognome     text not null default '',
  telefono    text,
  email       text,
  created_at  timestamptz not null default now()
);
create index profili_oratorio_idx on public.profili (oratorio_id);

-- ---------------------------------------------------------------------
-- Permessi, ruoli, assegnazioni
-- ---------------------------------------------------------------------
create table public.permessi (
  codice      text primary key,
  descrizione text not null
);

insert into public.permessi (codice, descrizione) values
  ('configurazione.gestisci', 'Configurare anno, settimane, fasce, prezzi, colori'),
  ('ruoli.gestisci',          'Creare ruoli e assegnarli alle persone'),
  ('persone.leggi',           'Vedere anagrafiche di base di famiglie e ragazzi'),
  ('iscrizioni.gestisci',     'Confermare iscrizioni, bloccare settimane'),
  ('pagamenti.gestisci',      'Registrare incassi ed emettere ricevute'),
  ('dati_sanitari.leggi',     'Vedere allergie, note sanitarie e dati riservati'),
  ('tribu.gestisci',          'Configurare tribù e assegnare ragazzi e animatori'),
  ('presenze.registra',       'Registrare ingressi e uscite anticipate'),
  ('pasti.leggi',             'Vedere conteggio pasti ed esigenze alimentari'),
  ('bar.cassa',               'Usare la cassa del bar'),
  ('bar.gestisci',            'Gestire listino e impostazioni del bar'),
  ('classifica.gestisci',     'Vedere e modificare la classifica della propria fascia'),
  ('animatori.gestisci',      'Approvare candidature animatori'),
  ('catechismo.gestisci',     'Gestire gruppi ed eventi di catechismo'),
  ('catechismo.gruppo',       'Gestire il proprio gruppo di catechismo');

create table public.ruoli (
  id          uuid primary key default gen_random_uuid(),
  oratorio_id uuid not null references public.oratori(id) on delete cascade,
  codice      text not null,
  nome        text not null,
  descrizione text,
  di_sistema  boolean not null default false, -- i ruoli di sistema non si cancellano
  unique (oratorio_id, codice)
);
create index ruoli_oratorio_idx on public.ruoli (oratorio_id);

create table public.ruoli_permessi (
  ruolo_id        uuid not null references public.ruoli(id) on delete cascade,
  permesso_codice text not null references public.permessi(codice) on delete cascade,
  primary key (ruolo_id, permesso_codice)
);
create index ruoli_permessi_permesso_idx on public.ruoli_permessi (permesso_codice);

create table public.assegnazioni_ruolo (
  id          uuid primary key default gen_random_uuid(),
  profilo_id  uuid not null references public.profili(id) on delete cascade,
  ruolo_id    uuid not null references public.ruoli(id) on delete cascade,
  -- validità opzionale (es. capo fascia di una sola settimana); null = sempre
  valido_dal  date,
  valido_al   date,
  created_at  timestamptz not null default now(),
  check (valido_al is null or valido_dal is null or valido_al >= valido_dal)
);
create index assegnazioni_profilo_idx on public.assegnazioni_ruolo (profilo_id);
create index assegnazioni_ruolo_idx on public.assegnazioni_ruolo (ruolo_id);

-- ---------------------------------------------------------------------
-- Famiglie, contatti, ragazzi
-- ---------------------------------------------------------------------
create table public.famiglie (
  id          uuid primary key default gen_random_uuid(),
  oratorio_id uuid not null references public.oratori(id),
  nome        text not null,           -- es. "Famiglia Rossi"
  created_by  uuid references public.profili(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index famiglie_oratorio_idx on public.famiglie (oratorio_id);

-- account collegati alla famiglia (uno o più genitori)
create table public.famiglie_account (
  famiglia_id uuid not null references public.famiglie(id) on delete cascade,
  profilo_id  uuid not null references public.profili(id) on delete cascade,
  primary key (famiglia_id, profilo_id)
);
create index famiglie_account_profilo_idx on public.famiglie_account (profilo_id);

-- genitori, tutori e delegati al ritiro (anche senza account)
create table public.contatti (
  id             uuid primary key default gen_random_uuid(),
  famiglia_id    uuid not null references public.famiglie(id) on delete cascade,
  relazione      text not null check (relazione in ('madre','padre','tutore','delegato')),
  nome           text not null,
  cognome        text not null,
  telefono       text,
  email          text,
  delegato_ritiro boolean not null default false,
  created_at     timestamptz not null default now()
);
create index contatti_famiglia_idx on public.contatti (famiglia_id);

create table public.ragazzi (
  id              uuid primary key default gen_random_uuid(),
  famiglia_id     uuid not null references public.famiglie(id) on delete cascade,
  nome            text not null,
  cognome         text not null,
  sesso           text not null check (sesso in ('M','F')),
  data_nascita    date not null,
  luogo_nascita   text,
  -- anno scolastico in corso: 1..5 elementari, 6..8 medie
  classe          smallint check (classe between 1 and 8),
  taglia_maglietta text,
  note            text,
  created_at      timestamptz not null default now()
);
create index ragazzi_famiglia_idx on public.ragazzi (famiglia_id);

-- DATI RISERVATI: separati dall'anagrafica, visibili solo a don/segreteria e famiglia
create table public.ragazzi_dati_sanitari (
  ragazzo_id      uuid primary key references public.ragazzi(id) on delete cascade,
  allergie        text,
  intolleranze    text,
  farmaci         text,
  note_sanitarie  text,
  codice_fiscale  text,
  updated_at      timestamptz not null default now(),
  updated_by      uuid references public.profili(id) on delete set null
);

-- registro modifiche ai dati riservati
create table public.registro_dati_sanitari (
  id          bigint generated always as identity primary key,
  ragazzo_id  uuid not null,
  profilo_id  uuid,
  operazione  text not null,
  at          timestamptz not null default now()
);
create index registro_dati_sanitari_ragazzo_idx on public.registro_dati_sanitari (ragazzo_id);

-- =====================================================================
-- Funzioni di controllo (schema private, security definer)
-- =====================================================================

-- oratorio dell'utente corrente
create or replace function private.mio_oratorio()
returns uuid language sql stable security definer set search_path = '' as $$
  select p.oratorio_id from public.profili p where p.id = (select auth.uid());
$$;

-- l'utente corrente ha il permesso, oggi?
create or replace function private.ha_permesso(p_codice text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.assegnazioni_ruolo a
    join public.ruoli_permessi rp on rp.ruolo_id = a.ruolo_id
    where a.profilo_id = (select auth.uid())
      and rp.permesso_codice = p_codice
      and (a.valido_dal is null or a.valido_dal <= current_date)
      and (a.valido_al  is null or a.valido_al  >= current_date)
  );
$$;

-- l'utente corrente è un account della famiglia?
create or replace function private.e_mia_famiglia(p_famiglia uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.famiglie_account fa
    where fa.famiglia_id = p_famiglia and fa.profilo_id = (select auth.uid())
  );
$$;

create or replace function private.e_mio_ragazzo(p_ragazzo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.ragazzi r
    join public.famiglie_account fa on fa.famiglia_id = r.famiglia_id
    where r.id = p_ragazzo and fa.profilo_id = (select auth.uid())
  );
$$;

revoke all on function private.mio_oratorio(), private.ha_permesso(text),
  private.e_mia_famiglia(uuid), private.e_mio_ragazzo(uuid) from public;
grant execute on function private.mio_oratorio(), private.ha_permesso(text),
  private.e_mia_famiglia(uuid), private.e_mio_ragazzo(uuid) to authenticated;

-- elenco permessi dell'utente corrente (usato dall'interfaccia per il menu)
create or replace function public.miei_permessi()
returns setof text language sql stable security definer set search_path = '' as $$
  select distinct rp.permesso_codice
  from public.assegnazioni_ruolo a
  join public.ruoli_permessi rp on rp.ruolo_id = a.ruolo_id
  where a.profilo_id = (select auth.uid())
    and (a.valido_dal is null or a.valido_dal <= current_date)
    and (a.valido_al  is null or a.valido_al  >= current_date);
$$;
revoke all on function public.miei_permessi() from public, anon;
grant execute on function public.miei_permessi() to authenticated;

-- crea una famiglia e collega l'utente corrente (primo accesso del genitore)
create or replace function public.crea_mia_famiglia(p_nome text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'non autenticato'; end if;
  if exists (select 1 from public.famiglie_account where profilo_id = v_uid) then
    raise exception 'hai già una famiglia collegata';
  end if;
  insert into public.famiglie (oratorio_id, nome, created_by)
    values ((select oratorio_id from public.profili where id = v_uid), p_nome, v_uid)
    returning id into v_id;
  insert into public.famiglie_account (famiglia_id, profilo_id) values (v_id, v_uid);
  return v_id;
end;
$$;
revoke all on function public.crea_mia_famiglia(text) from public, anon;
grant execute on function public.crea_mia_famiglia(text) to authenticated;

-- =====================================================================
-- Trigger
-- =====================================================================

-- alla registrazione crea il profilo nell'unico oratorio esistente
create or replace function private.nuovo_utente()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profili (id, oratorio_id, nome, cognome, email)
  values (
    new.id,
    (select id from public.oratori order by created_at limit 1),
    coalesce(new.raw_user_meta_data->>'nome', split_part(coalesce(new.raw_user_meta_data->>'full_name',''), ' ', 1), ''),
    coalesce(new.raw_user_meta_data->>'cognome', nullif(substr(coalesce(new.raw_user_meta_data->>'full_name',''), length(split_part(coalesce(new.raw_user_meta_data->>'full_name',''), ' ', 1)) + 2), ''), ''),
    new.email
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.nuovo_utente();

-- traccia ogni modifica ai dati sanitari
create or replace function private.registra_dati_sanitari()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.registro_dati_sanitari (ragazzo_id, profilo_id, operazione)
  values (coalesce(new.ragazzo_id, old.ragazzo_id), (select auth.uid()), tg_op);
  if tg_op = 'DELETE' then return old; end if;
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

create trigger ragazzi_dati_sanitari_registro
  before insert or update or delete on public.ragazzi_dati_sanitari
  for each row execute function private.registra_dati_sanitari();

-- i ruoli di sistema non si cancellano
create or replace function private.proteggi_ruoli_sistema()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.di_sistema then raise exception 'i ruoli di sistema non si possono eliminare'; end if;
  return old;
end;
$$;

create trigger ruoli_proteggi_sistema
  before delete on public.ruoli
  for each row execute function private.proteggi_ruoli_sistema();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.oratori                 enable row level security;
alter table public.sedi                    enable row level security;
alter table public.profili                 enable row level security;
alter table public.permessi                enable row level security;
alter table public.ruoli                   enable row level security;
alter table public.ruoli_permessi          enable row level security;
alter table public.assegnazioni_ruolo      enable row level security;
alter table public.famiglie                enable row level security;
alter table public.famiglie_account        enable row level security;
alter table public.contatti                enable row level security;
alter table public.ragazzi                 enable row level security;
alter table public.ragazzi_dati_sanitari   enable row level security;
alter table public.registro_dati_sanitari  enable row level security;

-- oratorio e sedi: tutti gli utenti dell'oratorio leggono, solo la configurazione modifica
create policy oratori_leggi on public.oratori for select to authenticated
  using (id = (select private.mio_oratorio()));
create policy oratori_modifica on public.oratori for update to authenticated
  using (id = (select private.mio_oratorio()) and (select private.ha_permesso('configurazione.gestisci')));

create policy sedi_leggi on public.sedi for select to authenticated
  using (oratorio_id = (select private.mio_oratorio()));
create policy sedi_scrivi on public.sedi for all to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('configurazione.gestisci')))
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('configurazione.gestisci')));

-- profili: ognuno il proprio; chi gestisce ruoli o persone vede quelli dell'oratorio
create policy profili_leggi on public.profili for select to authenticated
  using (
    id = (select auth.uid())
    or (oratorio_id = (select private.mio_oratorio())
        and ((select private.ha_permesso('ruoli.gestisci')) or (select private.ha_permesso('persone.leggi'))))
  );
create policy profili_modifica_proprio on public.profili for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and oratorio_id = (select private.mio_oratorio()));

-- permessi: catalogo in sola lettura
create policy permessi_leggi on public.permessi for select to authenticated using (true);

-- ruoli: leggibili da tutti nell'oratorio, gestiti da chi ha ruoli.gestisci
create policy ruoli_leggi on public.ruoli for select to authenticated
  using (oratorio_id = (select private.mio_oratorio()));
create policy ruoli_scrivi on public.ruoli for all to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('ruoli.gestisci')))
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('ruoli.gestisci')));

create policy ruoli_permessi_leggi on public.ruoli_permessi for select to authenticated
  using (exists (select 1 from public.ruoli r where r.id = ruolo_id));
create policy ruoli_permessi_scrivi on public.ruoli_permessi for all to authenticated
  using ((select private.ha_permesso('ruoli.gestisci'))
         and exists (select 1 from public.ruoli r where r.id = ruolo_id and r.oratorio_id = (select private.mio_oratorio())))
  with check ((select private.ha_permesso('ruoli.gestisci'))
         and exists (select 1 from public.ruoli r where r.id = ruolo_id and r.oratorio_id = (select private.mio_oratorio())));

-- assegnazioni: ognuno vede le proprie; chi gestisce ruoli vede e modifica tutte
create policy assegnazioni_leggi on public.assegnazioni_ruolo for select to authenticated
  using (profilo_id = (select auth.uid()) or (select private.ha_permesso('ruoli.gestisci')));
create policy assegnazioni_scrivi on public.assegnazioni_ruolo for all to authenticated
  using ((select private.ha_permesso('ruoli.gestisci'))
         and exists (select 1 from public.ruoli r where r.id = ruolo_id and r.oratorio_id = (select private.mio_oratorio())))
  with check ((select private.ha_permesso('ruoli.gestisci'))
         and exists (select 1 from public.ruoli r where r.id = ruolo_id and r.oratorio_id = (select private.mio_oratorio())));

-- famiglie: la propria, oppure staff con persone.leggi; modifica: la propria o segreteria
create policy famiglie_leggi on public.famiglie for select to authenticated
  using ((select private.e_mia_famiglia(id))
         or (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('persone.leggi'))));
create policy famiglie_modifica on public.famiglie for update to authenticated
  using ((select private.e_mia_famiglia(id))
         or (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('iscrizioni.gestisci'))))
  with check (oratorio_id = (select private.mio_oratorio()));
create policy famiglie_crea_staff on public.famiglie for insert to authenticated
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('iscrizioni.gestisci')));

create policy famiglie_account_leggi on public.famiglie_account for select to authenticated
  using (profilo_id = (select auth.uid()) or (select private.e_mia_famiglia(famiglia_id))
         or (select private.ha_permesso('persone.leggi')));
create policy famiglie_account_staff on public.famiglie_account for all to authenticated
  using ((select private.ha_permesso('iscrizioni.gestisci')))
  with check ((select private.ha_permesso('iscrizioni.gestisci')));

-- contatti e ragazzi: famiglia + staff con persone.leggi (lettura) / iscrizioni.gestisci (scrittura)
create policy contatti_leggi on public.contatti for select to authenticated
  using ((select private.e_mia_famiglia(famiglia_id)) or (select private.ha_permesso('persone.leggi')));
create policy contatti_scrivi on public.contatti for all to authenticated
  using ((select private.e_mia_famiglia(famiglia_id)) or (select private.ha_permesso('iscrizioni.gestisci')))
  with check ((select private.e_mia_famiglia(famiglia_id)) or (select private.ha_permesso('iscrizioni.gestisci')));

create policy ragazzi_leggi on public.ragazzi for select to authenticated
  using ((select private.e_mia_famiglia(famiglia_id)) or (select private.ha_permesso('persone.leggi')));
create policy ragazzi_scrivi on public.ragazzi for all to authenticated
  using ((select private.e_mia_famiglia(famiglia_id)) or (select private.ha_permesso('iscrizioni.gestisci')))
  with check ((select private.e_mia_famiglia(famiglia_id)) or (select private.ha_permesso('iscrizioni.gestisci')));

-- DATI SANITARI: solo famiglia del ragazzo e chi ha dati_sanitari.leggi (don, segreteria)
create policy sanitari_leggi on public.ragazzi_dati_sanitari for select to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id)) or (select private.ha_permesso('dati_sanitari.leggi')));
create policy sanitari_scrivi on public.ragazzi_dati_sanitari for all to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id)) or (select private.ha_permesso('dati_sanitari.leggi')))
  with check ((select private.e_mio_ragazzo(ragazzo_id)) or (select private.ha_permesso('dati_sanitari.leggi')));

create policy registro_sanitari_leggi on public.registro_dati_sanitari for select to authenticated
  using ((select private.ha_permesso('dati_sanitari.leggi')));

-- nessun accesso anonimo ai dati
revoke all on all tables in schema public from anon;

-- =====================================================================
-- Regola anti-escalation: i permessi "delicati" li concede solo chi li ha
-- (es. un coordinatore non può darsi l'accesso ai dati sanitari)
-- =====================================================================
create or replace function private.controlla_permessi_delicati()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_ruolo uuid;
  v_permesso text;
begin
  -- operazioni dal pannello SQL / service role: nessun controllo
  if (select auth.uid()) is null then return coalesce(new, old); end if;

  if tg_table_name = 'ruoli_permessi' then
    v_permesso := coalesce(new.permesso_codice, old.permesso_codice);
    if v_permesso in ('dati_sanitari.leggi', 'ruoli.gestisci')
       and not private.ha_permesso(v_permesso) then
      raise exception 'non puoi concedere o togliere un permesso che non hai: %', v_permesso;
    end if;
  else -- assegnazioni_ruolo
    v_ruolo := coalesce(new.ruolo_id, old.ruolo_id);
    select rp.permesso_codice into v_permesso
    from public.ruoli_permessi rp
    where rp.ruolo_id = v_ruolo
      and rp.permesso_codice in ('dati_sanitari.leggi', 'ruoli.gestisci')
      and not private.ha_permesso(rp.permesso_codice)
    limit 1;
    if v_permesso is not null then
      raise exception 'non puoi assegnare un ruolo con un permesso che non hai: %', v_permesso;
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger ruoli_permessi_delicati
  before insert or update or delete on public.ruoli_permessi
  for each row execute function private.controlla_permessi_delicati();
create trigger assegnazioni_permessi_delicati
  before insert or update or delete on public.assegnazioni_ruolo
  for each row execute function private.controlla_permessi_delicati();

-- nomina il primo amministratore (da eseguire nel pannello SQL di Supabase)
--   select private.nomina_ruolo('email@esempio.it', 'don');
create or replace function private.nomina_ruolo(p_email text, p_ruolo text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_profilo uuid; v_ruolo uuid;
begin
  select id into v_profilo from public.profili where lower(email) = lower(p_email);
  if v_profilo is null then raise exception 'nessun account con email %', p_email; end if;
  select id into v_ruolo from public.ruoli
    where codice = p_ruolo and oratorio_id = (select oratorio_id from public.profili where id = v_profilo);
  if v_ruolo is null then raise exception 'ruolo % inesistente', p_ruolo; end if;
  insert into public.assegnazioni_ruolo (profilo_id, ruolo_id) values (v_profilo, v_ruolo);
end;
$$;
revoke all on function private.nomina_ruolo(text, text) from public, authenticated;
