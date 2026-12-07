-- =====================================================================
-- M1 · Configurazione dell'estate e iscrizioni online
-- =====================================================================

-- ---------------------------------------------------------------------
-- Edizione (un'estate), settimane, fasce, attività (gite, piscina)
-- ---------------------------------------------------------------------
create table public.edizioni (
  id                  uuid primary key default gen_random_uuid(),
  oratorio_id         uuid not null references public.oratori(id) on delete cascade,
  anno                smallint not null,
  nome                text not null,                       -- es. "Oratorio estivo 2027"
  stato               text not null default 'bozza' check (stato in ('bozza','aperta','chiusa')),
  prezzo_settimana    numeric(8,2) not null default 45 check (prezzo_settimana >= 0),
  prezzo_mezza_giornata numeric(8,2) not null default 30 check (prezzo_mezza_giornata >= 0),
  sconto_fratelli     numeric(8,2) not null default 30 check (sconto_fratelli >= 0),
  -- false: lo sconto vale una volta per ogni fratello dopo il primo
  -- true:  lo sconto vale per ogni settimana in cui il fratello è presente insieme a un altro
  sconto_per_settimana boolean not null default false,
  mezza_giornata_attiva boolean not null default true,
  regolamento         text,
  created_at          timestamptz not null default now(),
  unique (oratorio_id, anno)
);
create index edizioni_oratorio_idx on public.edizioni (oratorio_id);

create table public.settimane (
  id              uuid primary key default gen_random_uuid(),
  edizione_id     uuid not null references public.edizioni(id) on delete cascade,
  numero          smallint not null,
  nome            text not null,                     -- es. "1ª settimana", "Settimana di settembre"
  data_inizio     date not null,
  data_fine       date not null,
  iscrizioni_fino date,                              -- ultimo giorno utile per iscriversi online
  capienza        integer check (capienza is null or capienza > 0),
  lista_attesa    boolean not null default true,     -- oltre la capienza: lista d'attesa o stop
  piedibus_attivo boolean not null default false,
  bloccata        boolean not null default false,    -- nessuna modifica dai genitori
  check (data_fine >= data_inizio),
  unique (edizione_id, numero)
);
create index settimane_edizione_idx on public.settimane (edizione_id);

create table public.fasce (
  id           uuid primary key default gen_random_uuid(),
  edizione_id  uuid not null references public.edizioni(id) on delete cascade,
  nome         text not null,                        -- es. "1ª-2ª elementare"
  classe_min   smallint not null check (classe_min between 1 and 8),
  classe_max   smallint not null check (classe_max between 1 and 8),
  sede_id      uuid references public.sedi(id) on delete set null,
  orario       text,                                 -- es. "8:30-17:00"
  pranzo       text not null default 'pasta' check (pranzo in ('pasta','sacco','nessuno')),
  ordine       smallint not null default 0,
  check (classe_max >= classe_min)
);
create index fasce_edizione_idx on public.fasce (edizione_id);
create index fasce_sede_idx on public.fasce (sede_id);

create table public.attivita (
  id             uuid primary key default gen_random_uuid(),
  settimana_id   uuid not null references public.settimane(id) on delete cascade,
  fascia_id      uuid references public.fasce(id) on delete cascade,  -- null = tutte le fasce
  tipo           text not null check (tipo in ('gita','piscina','altro')),
  titolo         text not null,
  data           date not null,
  prezzo         numeric(8,2) not null default 0 check (prezzo >= 0),
  sesso          text check (sesso in ('M','F')),    -- piscina divisa per genere
  iscrizione_richiesta boolean not null default true, -- false = partecipano tutti (es. piscina)
  accompagnatori_richiesti boolean not null default false, -- es. gite 1ª-2ª elementare
  descrizione    text
);
create index attivita_settimana_idx on public.attivita (settimana_id);
create index attivita_fascia_idx on public.attivita (fascia_id);

-- ---------------------------------------------------------------------
-- Iscrizioni
-- ---------------------------------------------------------------------
create table public.iscrizioni (
  id               uuid primary key default gen_random_uuid(),
  edizione_id      uuid not null references public.edizioni(id) on delete cascade,
  ragazzo_id       uuid not null references public.ragazzi(id) on delete cascade,
  fascia_id        uuid references public.fasce(id) on delete set null,
  stato            text not null default 'richiesta'
                   check (stato in ('richiesta','confermata','annullata')),
  consensi         jsonb not null default '{}'::jsonb,
  taglia_maglietta text,
  maglietta_consegnata boolean not null default false,
  note_genitore    text,
  note_segreteria  text,
  created_by       uuid references public.profili(id) on delete set null,
  created_at       timestamptz not null default now(),
  confermata_at    timestamptz,
  confermata_da    uuid references public.profili(id) on delete set null,
  unique (edizione_id, ragazzo_id)
);
create index iscrizioni_ragazzo_idx on public.iscrizioni (ragazzo_id);
create index iscrizioni_fascia_idx on public.iscrizioni (fascia_id);
create index iscrizioni_created_by_idx on public.iscrizioni (created_by);
create index iscrizioni_confermata_da_idx on public.iscrizioni (confermata_da);

create table public.iscrizioni_settimane (
  iscrizione_id  uuid not null references public.iscrizioni(id) on delete cascade,
  settimana_id   uuid not null references public.settimane(id) on delete cascade,
  stato          text not null default 'richiesta'
                 check (stato in ('richiesta','in_attesa','confermata','annullata')),
  mezza_giornata boolean not null default false,
  piedibus       boolean not null default false,
  created_at     timestamptz not null default now(),
  primary key (iscrizione_id, settimana_id)
);
create index iscrizioni_settimane_settimana_idx on public.iscrizioni_settimane (settimana_id);

create table public.iscrizioni_attivita (
  iscrizione_id  uuid not null references public.iscrizioni(id) on delete cascade,
  attivita_id    uuid not null references public.attivita(id) on delete cascade,
  accompagnatore boolean not null default false,   -- il genitore si offre come accompagnatore
  primary key (iscrizione_id, attivita_id)
);
create index iscrizioni_attivita_attivita_idx on public.iscrizioni_attivita (attivita_id);

-- =====================================================================
-- Funzioni di supporto
-- =====================================================================

create or replace function private.e_mia_iscrizione(p_iscrizione uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.iscrizioni i
    join public.ragazzi r on r.id = i.ragazzo_id
    join public.famiglie_account fa on fa.famiglia_id = r.famiglia_id
    where i.id = p_iscrizione and fa.profilo_id = (select auth.uid())
  );
$$;

create or replace function private.edizione_del_mio_oratorio(p_edizione uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.edizioni e
    where e.id = p_edizione and e.oratorio_id = (select private.mio_oratorio())
  );
$$;

create or replace function private.edizione_di_settimana(p_settimana uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select edizione_id from public.settimane where id = p_settimana;
$$;

create or replace function private.edizione_di_iscrizione(p_iscrizione uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select edizione_id from public.iscrizioni where id = p_iscrizione;
$$;

revoke all on function private.e_mia_iscrizione(uuid), private.edizione_del_mio_oratorio(uuid),
  private.edizione_di_settimana(uuid), private.edizione_di_iscrizione(uuid) from public;
grant execute on function private.e_mia_iscrizione(uuid), private.edizione_del_mio_oratorio(uuid),
  private.edizione_di_settimana(uuid), private.edizione_di_iscrizione(uuid) to authenticated;

-- =====================================================================
-- Regole sulle iscrizioni (trigger)
-- =====================================================================

-- fascia automatica in base alla classe; controlli per i genitori
create or replace function private.prima_di_iscrizione()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_staff boolean := (select auth.uid()) is null or private.ha_permesso('iscrizioni.gestisci');
  v_stato_edizione text;
  v_classe smallint;
begin
  select stato into v_stato_edizione from public.edizioni where id = new.edizione_id;

  if tg_op = 'INSERT' then
    if not v_staff then
      if v_stato_edizione <> 'aperta' then
        raise exception 'le iscrizioni per questa estate non sono aperte';
      end if;
      new.stato := 'richiesta';
      new.created_by := (select auth.uid());
    end if;
    if new.fascia_id is null then
      select classe into v_classe from public.ragazzi where id = new.ragazzo_id;
      select f.id into new.fascia_id from public.fasce f
        where f.edizione_id = new.edizione_id and v_classe between f.classe_min and f.classe_max
        order by f.ordine limit 1;
    end if;
    return new;
  end if;

  -- UPDATE
  if not v_staff then
    if old.stato = 'confermata' then
      raise exception 'iscrizione già confermata in segreteria: per modifiche rivolgiti alla segreteria';
    end if;
    -- il genitore può solo annullare o modificare i propri dati
    if new.stato not in ('richiesta','annullata') then
      raise exception 'stato non consentito';
    end if;
    new.fascia_id := old.fascia_id;
    new.note_segreteria := old.note_segreteria;
    new.maglietta_consegnata := old.maglietta_consegnata;
    new.confermata_at := old.confermata_at;
    new.confermata_da := old.confermata_da;
    new.edizione_id := old.edizione_id;
    new.ragazzo_id := old.ragazzo_id;
  elsif new.stato = 'confermata' and old.stato <> 'confermata' then
    new.confermata_at := now();
    new.confermata_da := (select auth.uid());
  end if;
  return new;
end;
$$;

create trigger iscrizioni_prima
  before insert or update on public.iscrizioni
  for each row execute function private.prima_di_iscrizione();

-- settimane: termini, blocco, capienza e lista d'attesa
create or replace function private.prima_di_iscrizione_settimana()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_staff boolean := (select auth.uid()) is null or private.ha_permesso('iscrizioni.gestisci');
  s public.settimane%rowtype;
  v_iscr public.iscrizioni%rowtype;
  v_occupati integer;
begin
  select * into s from public.settimane where id = coalesce(new.settimana_id, old.settimana_id);
  select * into v_iscr from public.iscrizioni where id = coalesce(new.iscrizione_id, old.iscrizione_id);

  if s.edizione_id <> v_iscr.edizione_id then
    raise exception 'settimana di un''altra estate';
  end if;

  if not v_staff then
    if s.bloccata then raise exception 'la settimana "%" è bloccata', s.nome; end if;
    if v_iscr.stato = 'confermata' then
      raise exception 'iscrizione già confermata: le settimane si modificano in segreteria';
    end if;
    if tg_op = 'DELETE' then return old; end if;
    if s.iscrizioni_fino is not null and current_date > s.iscrizioni_fino then
      raise exception 'iscrizioni chiuse per la settimana "%"', s.nome;
    end if;
    if new.piedibus and not s.piedibus_attivo then
      raise exception 'il piedibus non è attivo nella settimana "%"', s.nome;
    end if;
    if tg_op = 'UPDATE' then
      new.stato := old.stato;   -- lo stato lo decide la segreteria
    else
      new.stato := 'richiesta';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;

  -- capienza: se piena, lista d'attesa (o rifiuto)
  if tg_op = 'INSERT' and s.capienza is not null and new.stato in ('richiesta','confermata') then
    select count(*) into v_occupati from public.iscrizioni_settimane x
      join public.iscrizioni i on i.id = x.iscrizione_id
      where x.settimana_id = s.id and x.stato in ('richiesta','confermata') and i.stato <> 'annullata';
    if v_occupati >= s.capienza then
      if s.lista_attesa then new.stato := 'in_attesa';
      else raise exception 'la settimana "%" è al completo', s.nome;
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger iscrizioni_settimane_prima
  before insert or update or delete on public.iscrizioni_settimane
  for each row execute function private.prima_di_iscrizione_settimana();

create or replace function private.prima_di_iscrizione_attivita()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_staff boolean := (select auth.uid()) is null or private.ha_permesso('iscrizioni.gestisci');
  v_stato text;
  v_bloccata boolean;
begin
  select i.stato into v_stato from public.iscrizioni i where i.id = coalesce(new.iscrizione_id, old.iscrizione_id);
  select s.bloccata into v_bloccata from public.attivita a join public.settimane s on s.id = a.settimana_id
    where a.id = coalesce(new.attivita_id, old.attivita_id);
  if not v_staff and (v_stato = 'confermata' or v_bloccata) then
    raise exception 'iscrizione confermata o settimana bloccata: rivolgiti alla segreteria';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger iscrizioni_attivita_prima
  before insert or update or delete on public.iscrizioni_attivita
  for each row execute function private.prima_di_iscrizione_attivita();

-- =====================================================================
-- Calcolo del costo (fonte di verità: il database)
-- =====================================================================
-- Regole:
--  * ogni settimana non annullata e non in attesa: prezzo pieno o mezza giornata;
--  * più le attività a pagamento scelte;
--  * sconto fratelli: i figli dopo il primo (per data di iscrizione) della stessa famiglia
--    nella stessa estate hanno lo sconto una volta, oppure per ogni settimana in comune
--    se l'edizione ha sconto_per_settimana = true. Il costo non scende mai sotto zero.
create or replace function public.costo_iscrizione(p_iscrizione uuid)
returns table (settimane numeric, attivita numeric, sconto numeric, totale numeric)
language sql stable security invoker set search_path = '' as $$
  with i as (
    select i.*, r.famiglia_id, e.prezzo_settimana, e.prezzo_mezza_giornata, e.sconto_fratelli, e.sconto_per_settimana
    from public.iscrizioni i
    join public.ragazzi r on r.id = i.ragazzo_id
    join public.edizioni e on e.id = i.edizione_id
    where i.id = p_iscrizione and i.stato <> 'annullata'
  ),
  sett as (
    select coalesce(sum(case when x.mezza_giornata then i.prezzo_mezza_giornata else i.prezzo_settimana end), 0) as tot
    from i join public.iscrizioni_settimane x on x.iscrizione_id = i.id
    where x.stato in ('richiesta','confermata')
  ),
  att as (
    select coalesce(sum(a.prezzo), 0) as tot
    from i join public.iscrizioni_attivita ia on ia.iscrizione_id = i.id
    join public.attivita a on a.id = ia.attivita_id
  ),
  -- fratelli iscritti prima di me nella stessa estate
  fratelli_prima as (
    select o.id from i
    join public.ragazzi r2 on r2.famiglia_id = i.famiglia_id and r2.id <> i.ragazzo_id
    join public.iscrizioni o on o.ragazzo_id = r2.id and o.edizione_id = i.edizione_id and o.stato <> 'annullata'
    where (o.created_at, o.id) < (i.created_at, i.id)
  ),
  sconto as (
    select case
      when not exists (select 1 from fratelli_prima) then 0
      when (select sconto_per_settimana from i) then
        (select sconto_fratelli from i) * (
          select count(*) from i join public.iscrizioni_settimane x on x.iscrizione_id = i.id
          where x.stato in ('richiesta','confermata') and exists (
            select 1 from public.iscrizioni_settimane y
            where y.iscrizione_id in (select id from fratelli_prima)
              and y.settimana_id = x.settimana_id and y.stato in ('richiesta','confermata')))
      else (select sconto_fratelli from i)
    end as tot
  )
  select sett.tot, att.tot, least(sconto.tot, sett.tot + att.tot),
         greatest(sett.tot + att.tot - sconto.tot, 0)
  from i, sett, att, sconto;
$$;
grant execute on function public.costo_iscrizione(uuid) to authenticated;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.edizioni             enable row level security;
alter table public.settimane            enable row level security;
alter table public.fasce                enable row level security;
alter table public.attivita             enable row level security;
alter table public.iscrizioni           enable row level security;
alter table public.iscrizioni_settimane enable row level security;
alter table public.iscrizioni_attivita  enable row level security;

-- configurazione: tutti leggono, chi ha configurazione.gestisci modifica
create policy edizioni_leggi on public.edizioni for select to authenticated
  using (oratorio_id = (select private.mio_oratorio()));
create policy edizioni_ins on public.edizioni for insert to authenticated
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('configurazione.gestisci')));
create policy edizioni_upd on public.edizioni for update to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('configurazione.gestisci')))
  with check (oratorio_id = (select private.mio_oratorio()));
create policy edizioni_del on public.edizioni for delete to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('configurazione.gestisci')));

do $$
declare t text;
begin
  foreach t in array array['settimane','fasce'] loop
    execute format('create policy %1$s_leggi on public.%1$s for select to authenticated using ((select private.edizione_del_mio_oratorio(edizione_id)))', t);
    execute format('create policy %1$s_ins on public.%1$s for insert to authenticated with check ((select private.edizione_del_mio_oratorio(edizione_id)) and (select private.ha_permesso(''configurazione.gestisci'')))', t);
    execute format('create policy %1$s_upd on public.%1$s for update to authenticated using ((select private.edizione_del_mio_oratorio(edizione_id)) and (select private.ha_permesso(''configurazione.gestisci''))) with check ((select private.edizione_del_mio_oratorio(edizione_id)))', t);
    execute format('create policy %1$s_del on public.%1$s for delete to authenticated using ((select private.edizione_del_mio_oratorio(edizione_id)) and (select private.ha_permesso(''configurazione.gestisci'')))', t);
  end loop;
end $$;

-- il blocco delle settimane lo può mettere anche la segreteria
create policy settimane_blocco_segreteria on public.settimane for update to authenticated
  using ((select private.edizione_del_mio_oratorio(edizione_id)) and (select private.ha_permesso('iscrizioni.gestisci')))
  with check ((select private.edizione_del_mio_oratorio(edizione_id)));

create policy attivita_leggi on public.attivita for select to authenticated
  using ((select private.edizione_del_mio_oratorio(private.edizione_di_settimana(settimana_id))));
create policy attivita_ins on public.attivita for insert to authenticated
  with check ((select private.ha_permesso('configurazione.gestisci')) and (select private.edizione_del_mio_oratorio(private.edizione_di_settimana(settimana_id))));
create policy attivita_upd on public.attivita for update to authenticated
  using ((select private.ha_permesso('configurazione.gestisci')) and (select private.edizione_del_mio_oratorio(private.edizione_di_settimana(settimana_id))));
create policy attivita_del on public.attivita for delete to authenticated
  using ((select private.ha_permesso('configurazione.gestisci')) and (select private.edizione_del_mio_oratorio(private.edizione_di_settimana(settimana_id))));

-- iscrizioni: la famiglia per i propri figli, lo staff secondo i permessi
create policy iscrizioni_leggi on public.iscrizioni for select to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id))
         or ((select private.ha_permesso('persone.leggi')) and (select private.edizione_del_mio_oratorio(edizione_id))));
create policy iscrizioni_ins on public.iscrizioni for insert to authenticated
  with check (((select private.e_mio_ragazzo(ragazzo_id)) or (select private.ha_permesso('iscrizioni.gestisci')))
              and (select private.edizione_del_mio_oratorio(edizione_id)));
create policy iscrizioni_upd on public.iscrizioni for update to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id)) or (select private.ha_permesso('iscrizioni.gestisci')))
  with check ((select private.edizione_del_mio_oratorio(edizione_id)));
create policy iscrizioni_del on public.iscrizioni for delete to authenticated
  using ((select private.ha_permesso('iscrizioni.gestisci')));

create policy isc_settimane_leggi on public.iscrizioni_settimane for select to authenticated
  using ((select private.e_mia_iscrizione(iscrizione_id))
         or ((select private.ha_permesso('persone.leggi')) and (select private.edizione_del_mio_oratorio(private.edizione_di_iscrizione(iscrizione_id)))));
create policy isc_settimane_ins on public.iscrizioni_settimane for insert to authenticated
  with check ((select private.e_mia_iscrizione(iscrizione_id)) or (select private.ha_permesso('iscrizioni.gestisci')));
create policy isc_settimane_upd on public.iscrizioni_settimane for update to authenticated
  using ((select private.e_mia_iscrizione(iscrizione_id)) or (select private.ha_permesso('iscrizioni.gestisci')));
create policy isc_settimane_del on public.iscrizioni_settimane for delete to authenticated
  using ((select private.e_mia_iscrizione(iscrizione_id)) or (select private.ha_permesso('iscrizioni.gestisci')));

create policy isc_attivita_leggi on public.iscrizioni_attivita for select to authenticated
  using ((select private.e_mia_iscrizione(iscrizione_id))
         or ((select private.ha_permesso('persone.leggi')) and (select private.edizione_del_mio_oratorio(private.edizione_di_iscrizione(iscrizione_id)))));
create policy isc_attivita_ins on public.iscrizioni_attivita for insert to authenticated
  with check ((select private.e_mia_iscrizione(iscrizione_id)) or (select private.ha_permesso('iscrizioni.gestisci')));
create policy isc_attivita_upd on public.iscrizioni_attivita for update to authenticated
  using ((select private.e_mia_iscrizione(iscrizione_id)) or (select private.ha_permesso('iscrizioni.gestisci')));
create policy isc_attivita_del on public.iscrizioni_attivita for delete to authenticated
  using ((select private.e_mia_iscrizione(iscrizione_id)) or (select private.ha_permesso('iscrizioni.gestisci')));

revoke all on all tables in schema public from anon;

-- la segreteria può solo bloccare/sbloccare le settimane, non cambiarne le date o i prezzi
create or replace function private.settimane_solo_blocco()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.ha_permesso('configurazione.gestisci') then return new; end if;
  if (to_jsonb(new) - 'bloccata') <> (to_jsonb(old) - 'bloccata') then
    raise exception 'puoi solo bloccare o sbloccare la settimana';
  end if;
  return new;
end;
$$;
create trigger settimane_solo_blocco
  before update on public.settimane
  for each row execute function private.settimane_solo_blocco();
