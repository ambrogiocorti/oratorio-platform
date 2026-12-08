-- =====================================================================
-- M3 · Tribù, presenze, uscite anticipate, pasti
-- =====================================================================

create table public.tribu (
  id           uuid primary key default gen_random_uuid(),
  edizione_id  uuid not null references public.edizioni(id) on delete cascade,
  fascia_id    uuid not null references public.fasce(id) on delete cascade,
  squadra      text not null check (squadra in ('rossi','verdi','gialli','blu')),
  nome         text not null,
  sesso        text check (sesso in ('M','F')),   -- tribù divise per genere
  capienza     integer check (capienza is null or capienza > 0),
  ordine       smallint not null default 0
);
create index tribu_edizione_idx on public.tribu (edizione_id);
create index tribu_fascia_idx on public.tribu (fascia_id);

-- ragazzi: una tribù per tutta l'estate
create table public.tribu_ragazzi (
  tribu_id      uuid not null references public.tribu(id) on delete cascade,
  iscrizione_id uuid not null references public.iscrizioni(id) on delete cascade,
  primary key (iscrizione_id),
  created_at    timestamptz not null default now()
);
create index tribu_ragazzi_tribu_idx on public.tribu_ragazzi (tribu_id);

-- animatori: riassegnati ogni settimana
create table public.tribu_animatori (
  tribu_id     uuid not null references public.tribu(id) on delete cascade,
  settimana_id uuid not null references public.settimane(id) on delete cascade,
  profilo_id   uuid not null references public.profili(id) on delete cascade,
  incarico     text not null default 'animatore',   -- es. "capo tribù"
  primary key (settimana_id, profilo_id)
);
create index tribu_animatori_tribu_idx on public.tribu_animatori (tribu_id);
create index tribu_animatori_profilo_idx on public.tribu_animatori (profilo_id);

-- ---------------------------------------------------------------------
-- Presenze (una riga per ragazzo per giorno)
-- ---------------------------------------------------------------------
create table public.presenze (
  id                 uuid primary key default gen_random_uuid(),
  ragazzo_id         uuid not null references public.ragazzi(id) on delete cascade,
  data               date not null default current_date,
  ingresso_at        timestamptz not null default now(),
  uscita_anticipata_at timestamptz,
  ritirato_da        text,
  note               text,
  registrato_da      uuid references public.profili(id) on delete set null,
  uscita_registrata_da uuid references public.profili(id) on delete set null,
  unique (ragazzo_id, data)
);
create index presenze_data_idx on public.presenze (data);
create index presenze_registrato_da_idx on public.presenze (registrato_da);
create index presenze_uscita_da_idx on public.presenze (uscita_registrata_da);

create or replace function private.prima_di_presenza()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.registrato_da := (select auth.uid());
  elsif new.uscita_anticipata_at is distinct from old.uscita_anticipata_at then
    new.uscita_registrata_da := (select auth.uid());
    if new.uscita_anticipata_at is not null and coalesce(trim(new.ritirato_da), '') = '' then
      raise exception 'indica chi ritira il ragazzo';
    end if;
  end if;
  return new;
end;
$$;
create trigger presenze_prima
  before insert or update on public.presenze
  for each row execute function private.prima_di_presenza();

-- =====================================================================
-- Funzioni per lo staff: espongono solo i campi indispensabili
-- =====================================================================

-- chi può ritirare il ragazzo (senza telefoni né altri dati)
create or replace function public.delegati_ritiro(p_ragazzo uuid)
returns table (nome text, cognome text, relazione text)
language sql stable security definer set search_path = '' as $$
  select c.nome, c.cognome, c.relazione
  from public.contatti c
  join public.ragazzi r on r.famiglia_id = c.famiglia_id
  where r.id = p_ragazzo
    and (c.delegato_ritiro or c.relazione in ('madre','padre','tutore'))
    and (private.ha_permesso('presenze.registra') or private.e_mio_ragazzo(p_ragazzo))
  order by c.relazione, c.cognome;
$$;
revoke all on function public.delegati_ritiro(uuid) from public, anon;
grant execute on function public.delegati_ritiro(uuid) to authenticated;

-- pasti del giorno: conteggi per fascia e solo allergie/intolleranze (per i cuochi)
create or replace function public.pasti_del_giorno(p_data date default current_date)
returns table (fascia text, pranzo text, iscritti bigint, presenti bigint, mezza_giornata bigint)
language sql stable security definer set search_path = '' as $$
  select f.nome, f.pranzo,
         count(*) filter (where x.stato = 'confermata'),
         count(p.id) filter (where x.stato = 'confermata'),
         count(*) filter (where x.stato = 'confermata' and x.mezza_giornata)
  from public.settimane s
  join public.edizioni e on e.id = s.edizione_id and e.oratorio_id = private.mio_oratorio()
  join public.iscrizioni_settimane x on x.settimana_id = s.id
  join public.iscrizioni i on i.id = x.iscrizione_id and i.stato = 'confermata'
  join public.fasce f on f.id = i.fascia_id
  left join public.presenze p on p.ragazzo_id = i.ragazzo_id and p.data = p_data
  where p_data between s.data_inizio and s.data_fine
    and private.ha_permesso('pasti.leggi')
  group by f.nome, f.pranzo, f.ordine
  order by f.ordine;
$$;

create or replace function public.esigenze_alimentari(p_data date default current_date)
returns table (nome text, cognome text, fascia text, allergie text, intolleranze text, presente boolean)
language sql stable security definer set search_path = '' as $$
  select r.nome, r.cognome, f.nome, d.allergie, d.intolleranze, p.id is not null
  from public.settimane s
  join public.edizioni e on e.id = s.edizione_id and e.oratorio_id = private.mio_oratorio()
  join public.iscrizioni_settimane x on x.settimana_id = s.id and x.stato = 'confermata' and not x.mezza_giornata
  join public.iscrizioni i on i.id = x.iscrizione_id and i.stato = 'confermata'
  join public.fasce f on f.id = i.fascia_id
  join public.ragazzi r on r.id = i.ragazzo_id
  join public.ragazzi_dati_sanitari d on d.ragazzo_id = r.id
  left join public.presenze p on p.ragazzo_id = r.id and p.data = p_data
  where p_data between s.data_inizio and s.data_fine
    and (coalesce(trim(d.allergie), '') <> '' or coalesce(trim(d.intolleranze), '') <> '')
    and private.ha_permesso('pasti.leggi')
  order by f.ordine, r.cognome, r.nome;
$$;
revoke all on function public.pasti_del_giorno(date), public.esigenze_alimentari(date) from public, anon;
grant execute on function public.pasti_del_giorno(date), public.esigenze_alimentari(date) to authenticated;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.tribu           enable row level security;
alter table public.tribu_ragazzi   enable row level security;
alter table public.tribu_animatori enable row level security;
alter table public.presenze        enable row level security;

-- tribù: i nomi li vedono tutti (anche i genitori), le gestisce tribu.gestisci
create policy tribu_leggi on public.tribu for select to authenticated
  using ((select private.edizione_del_mio_oratorio(edizione_id)));
create policy tribu_ins on public.tribu for insert to authenticated
  with check ((select private.ha_permesso('tribu.gestisci')) and (select private.edizione_del_mio_oratorio(edizione_id)));
create policy tribu_upd on public.tribu for update to authenticated
  using ((select private.ha_permesso('tribu.gestisci')) and (select private.edizione_del_mio_oratorio(edizione_id)));
create policy tribu_del on public.tribu for delete to authenticated
  using ((select private.ha_permesso('tribu.gestisci')) and (select private.edizione_del_mio_oratorio(edizione_id)));

create policy tribu_ragazzi_leggi on public.tribu_ragazzi for select to authenticated
  using ((select private.e_mia_iscrizione(iscrizione_id))
         or (select private.ha_permesso('tribu.gestisci')) or (select private.ha_permesso('presenze.registra'))
         or (select private.ha_permesso('persone.leggi')));
create policy tribu_ragazzi_ins on public.tribu_ragazzi for insert to authenticated
  with check ((select private.ha_permesso('tribu.gestisci')));
create policy tribu_ragazzi_upd on public.tribu_ragazzi for update to authenticated
  using ((select private.ha_permesso('tribu.gestisci')));
create policy tribu_ragazzi_del on public.tribu_ragazzi for delete to authenticated
  using ((select private.ha_permesso('tribu.gestisci')));

create policy tribu_animatori_leggi on public.tribu_animatori for select to authenticated
  using (profilo_id = (select auth.uid())
         or (select private.ha_permesso('tribu.gestisci')) or (select private.ha_permesso('presenze.registra')));
create policy tribu_animatori_ins on public.tribu_animatori for insert to authenticated
  with check ((select private.ha_permesso('tribu.gestisci')));
create policy tribu_animatori_upd on public.tribu_animatori for update to authenticated
  using ((select private.ha_permesso('tribu.gestisci')));
create policy tribu_animatori_del on public.tribu_animatori for delete to authenticated
  using ((select private.ha_permesso('tribu.gestisci')));

create policy presenze_leggi on public.presenze for select to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id))
         or (select private.ha_permesso('presenze.registra')) or (select private.ha_permesso('persone.leggi')));
create policy presenze_ins on public.presenze for insert to authenticated
  with check ((select private.ha_permesso('presenze.registra')));
create policy presenze_upd on public.presenze for update to authenticated
  using ((select private.ha_permesso('presenze.registra')));
create policy presenze_del on public.presenze for delete to authenticated
  using ((select private.ha_permesso('presenze.registra')));

-- chi registra le presenze o gestisce le tribù vede l'anagrafica di base dei ragazzi
-- e le loro iscrizioni (non i contatti né i dati sanitari)
create policy ragazzi_leggi_staff_estivo on public.ragazzi for select to authenticated
  using ((select private.ha_permesso('presenze.registra')) or (select private.ha_permesso('tribu.gestisci')));
create policy iscrizioni_leggi_staff_estivo on public.iscrizioni for select to authenticated
  using (((select private.ha_permesso('presenze.registra')) or (select private.ha_permesso('tribu.gestisci')))
         and (select private.edizione_del_mio_oratorio(edizione_id)));
create policy isc_settimane_leggi_staff_estivo on public.iscrizioni_settimane for select to authenticated
  using ((select private.ha_permesso('presenze.registra')) or (select private.ha_permesso('tribu.gestisci')));
create policy isc_attivita_leggi_staff_estivo on public.iscrizioni_attivita for select to authenticated
  using ((select private.ha_permesso('presenze.registra')) or (select private.ha_permesso('tribu.gestisci')));
-- chi gestisce le tribù vede i profili degli animatori da assegnare
create policy profili_leggi_tribu on public.profili for select to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('tribu.gestisci')));

revoke all on all tables in schema public from anon;

-- Telefoni ed email dei genitori: solo a chi gestisce le iscrizioni (segreteria e don),
-- non a tutti quelli che vedono l'anagrafica (es. coordinatori).
drop policy contatti_leggi on public.contatti;
create policy contatti_leggi on public.contatti for select to authenticated
  using ((select private.e_mia_famiglia(famiglia_id)) or (select private.ha_permesso('iscrizioni.gestisci')));
