-- =====================================================================
-- M2 · Segreteria (pagamenti, ricevute, tessere) e candidature animatori
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tessera / braccialetto: codice letto da NFC o QR
-- ---------------------------------------------------------------------
alter table public.ragazzi add column codice_tessera text;
create unique index ragazzi_codice_tessera_idx on public.ragazzi (codice_tessera) where codice_tessera is not null;

-- i genitori non possono cambiare il codice della tessera
create or replace function private.ragazzi_protezione_tessera()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not private.ha_permesso('iscrizioni.gestisci') then
    if tg_op = 'INSERT' then new.codice_tessera := null;
    else new.codice_tessera := old.codice_tessera;
    end if;
  end if;
  if new.codice_tessera is not null then new.codice_tessera := upper(trim(new.codice_tessera)); end if;
  return new;
end;
$$;
create trigger ragazzi_protezione_tessera
  before insert or update on public.ragazzi
  for each row execute function private.ragazzi_protezione_tessera();

-- ---------------------------------------------------------------------
-- Pagamenti e ricevute
-- ---------------------------------------------------------------------
create table public.pagamenti (
  id               uuid primary key default gen_random_uuid(),
  oratorio_id      uuid not null references public.oratori(id) on delete cascade,
  famiglia_id      uuid not null references public.famiglie(id) on delete cascade,
  edizione_id      uuid references public.edizioni(id) on delete set null,
  importo          numeric(8,2) not null check (importo <> 0),  -- negativo = rimborso
  metodo           text not null check (metodo in ('contanti','carta','bonifico','satispay','stripe')),
  causale          text not null default 'Oratorio estivo',
  pagato_il        date not null default current_date,
  ricevuta_anno    smallint,
  ricevuta_numero  integer,
  intestatario     text,          -- nome sulla ricevuta, se richiesta
  note             text,
  registrato_da    uuid references public.profili(id) on delete set null,
  created_at       timestamptz not null default now(),
  unique (oratorio_id, ricevuta_anno, ricevuta_numero)
);
create index pagamenti_famiglia_idx on public.pagamenti (famiglia_id);
create index pagamenti_edizione_idx on public.pagamenti (edizione_id);
create index pagamenti_registrato_da_idx on public.pagamenti (registrato_da);

create table public.contatori_ricevute (
  oratorio_id uuid not null references public.oratori(id) on delete cascade,
  anno        smallint not null,
  ultimo      integer not null default 0,
  primary key (oratorio_id, anno)
);

-- numera la ricevuta (progressivo per anno, senza buchi né doppioni)
create or replace function public.emetti_ricevuta(p_pagamento uuid, p_intestatario text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  p public.pagamenti%rowtype;
  v_anno smallint;
  v_num integer;
begin
  if not private.ha_permesso('pagamenti.gestisci') then raise exception 'non hai i permessi'; end if;
  select * into p from public.pagamenti where id = p_pagamento for update;
  if p.oratorio_id is distinct from private.mio_oratorio() then raise exception 'pagamento non trovato'; end if;
  if p.ricevuta_numero is not null then return p.ricevuta_numero; end if;
  v_anno := extract(year from p.pagato_il);
  insert into public.contatori_ricevute (oratorio_id, anno, ultimo) values (p.oratorio_id, v_anno, 1)
    on conflict (oratorio_id, anno) do update set ultimo = public.contatori_ricevute.ultimo + 1
    returning ultimo into v_num;
  update public.pagamenti set ricevuta_anno = v_anno, ricevuta_numero = v_num,
    intestatario = coalesce(p_intestatario, intestatario) where id = p_pagamento;
  return v_num;
end;
$$;
revoke all on function public.emetti_ricevuta(uuid, text) from public, anon;
grant execute on function public.emetti_ricevuta(uuid, text) to authenticated;

create or replace function private.prima_di_pagamento()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.registrato_da := (select auth.uid());
    new.ricevuta_anno := null;
    new.ricevuta_numero := null;
  elsif old.ricevuta_numero is not null and (select auth.uid()) is not null
        and (new.importo <> old.importo or new.metodo <> old.metodo or new.famiglia_id <> old.famiglia_id) then
    raise exception 'pagamento con ricevuta emessa: registra uno storno invece di modificarlo';
  end if;
  return new;
end;
$$;
create trigger pagamenti_prima
  before insert or update on public.pagamenti
  for each row execute function private.prima_di_pagamento();

-- saldo di una famiglia per un'estate: costi (iscrizioni non annullate) meno pagamenti
create or replace function public.saldo_famiglia(p_famiglia uuid, p_edizione uuid)
returns table (dovuto numeric, pagato numeric, da_pagare numeric)
language sql stable security invoker set search_path = '' as $$
  with dov as (
    select coalesce(sum(c.totale), 0) as tot
    from public.iscrizioni i
    join public.ragazzi r on r.id = i.ragazzo_id
    cross join lateral public.costo_iscrizione(i.id) c
    where r.famiglia_id = p_famiglia and i.edizione_id = p_edizione and i.stato <> 'annullata'
  ),
  pag as (
    select coalesce(sum(importo), 0) as tot from public.pagamenti
    where famiglia_id = p_famiglia and edizione_id = p_edizione
  )
  select dov.tot, pag.tot, dov.tot - pag.tot from dov, pag;
$$;
grant execute on function public.saldo_famiglia(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Candidature animatori
-- ---------------------------------------------------------------------
create table public.candidature_animatori (
  id               uuid primary key default gen_random_uuid(),
  edizione_id      uuid not null references public.edizioni(id) on delete cascade,
  profilo_id       uuid not null references public.profili(id) on delete cascade,
  nome             text not null,
  cognome          text not null,
  data_nascita     date not null,
  telefono         text not null,
  scuola_classe    text,
  settimane        uuid[] not null default '{}',
  competenze       text,
  esperienze       text,
  taglia_maglietta text,
  -- per i minorenni: genitore che autorizza
  genitore_nome    text,
  genitore_telefono text,
  autorizzazione_genitore boolean not null default false,
  stato            text not null default 'inviata' check (stato in ('inviata','approvata','rifiutata')),
  note_coordinatori text,
  created_at       timestamptz not null default now(),
  unique (edizione_id, profilo_id)
);
create index candidature_profilo_idx on public.candidature_animatori (profilo_id);

create or replace function private.prima_di_candidatura()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_staff boolean := (select auth.uid()) is null or private.ha_permesso('animatori.gestisci');
begin
  if not v_staff then
    if tg_op = 'INSERT' then
      new.stato := 'inviata';
      new.profilo_id := (select auth.uid());
      new.note_coordinatori := null;
    else
      if old.stato <> 'inviata' then raise exception 'candidatura già valutata'; end if;
      new.stato := old.stato;
      new.note_coordinatori := old.note_coordinatori;
    end if;
    if age(current_date, new.data_nascita) < interval '18 years'
       and (new.genitore_nome is null or new.genitore_telefono is null or not new.autorizzazione_genitore) then
      raise exception 'per i minorenni serve l''autorizzazione di un genitore';
    end if;
  end if;
  return new;
end;
$$;
create trigger candidature_prima
  before insert or update on public.candidature_animatori
  for each row execute function private.prima_di_candidatura();

-- approva: assegna il ruolo animatore per il periodo dell'estate
create or replace function public.approva_candidatura(p_candidatura uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.candidature_animatori%rowtype;
  v_ruolo uuid;
  v_dal date;
  v_al date;
begin
  if not private.ha_permesso('animatori.gestisci') then raise exception 'non hai i permessi'; end if;
  select * into c from public.candidature_animatori where id = p_candidatura for update;
  if not private.edizione_del_mio_oratorio(c.edizione_id) then raise exception 'candidatura non trovata'; end if;
  update public.candidature_animatori set stato = 'approvata' where id = p_candidatura;
  select id into v_ruolo from public.ruoli where codice = 'animatore' and oratorio_id = private.mio_oratorio();
  select min(data_inizio) - 14, max(data_fine) + 7 into v_dal, v_al from public.settimane where edizione_id = c.edizione_id;
  if not exists (select 1 from public.assegnazioni_ruolo where profilo_id = c.profilo_id and ruolo_id = v_ruolo
                 and coalesce(valido_al, 'infinity') >= coalesce(v_al, current_date)) then
    insert into public.assegnazioni_ruolo (profilo_id, ruolo_id, valido_dal, valido_al)
      values (c.profilo_id, v_ruolo, least(coalesce(v_dal, current_date), current_date), v_al);
  end if;
end;
$$;
revoke all on function public.approva_candidatura(uuid) from public, anon;
grant execute on function public.approva_candidatura(uuid) to authenticated;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.pagamenti             enable row level security;
alter table public.contatori_ricevute    enable row level security;
alter table public.candidature_animatori enable row level security;

create policy pagamenti_leggi on public.pagamenti for select to authenticated
  using ((select private.e_mia_famiglia(famiglia_id))
         or (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('pagamenti.gestisci'))));
create policy pagamenti_ins on public.pagamenti for insert to authenticated
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('pagamenti.gestisci')));
create policy pagamenti_upd on public.pagamenti for update to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('pagamenti.gestisci')));
create policy pagamenti_del on public.pagamenti for delete to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('pagamenti.gestisci'))
         and ricevuta_numero is null);

-- contatori: solo tramite emetti_ricevuta (nessuna policy = nessun accesso diretto)

create policy candidature_leggi on public.candidature_animatori for select to authenticated
  using (profilo_id = (select auth.uid())
         or ((select private.ha_permesso('animatori.gestisci')) and (select private.edizione_del_mio_oratorio(edizione_id))));
create policy candidature_ins on public.candidature_animatori for insert to authenticated
  with check ((select private.edizione_del_mio_oratorio(edizione_id)));
create policy candidature_upd on public.candidature_animatori for update to authenticated
  using (profilo_id = (select auth.uid())
         or ((select private.ha_permesso('animatori.gestisci')) and (select private.edizione_del_mio_oratorio(edizione_id))));

-- chi gestisce gli animatori deve poter leggere i profili dei candidati
create policy profili_leggi_animatori on public.profili for select to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('animatori.gestisci')));

revoke all on all tables in schema public from anon;
