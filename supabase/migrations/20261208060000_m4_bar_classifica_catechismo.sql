-- M4: bar con credito e limiti, classifica live dei capi fascia, catechismo.

-- =====================================================================
-- BAR
-- =====================================================================
alter table public.oratori
  add column bar_modalita text not null default 'credito' check (bar_modalita in ('credito', 'identificazione'));

-- limiti impostati dai genitori (null = nessun limite)
alter table public.ragazzi
  add column bar_limite_giornaliero numeric(6,2) check (bar_limite_giornaliero is null or bar_limite_giornaliero >= 0),
  add column bar_bloccato boolean not null default false;

create table public.bar_prodotti (
  id          uuid primary key default gen_random_uuid(),
  oratorio_id uuid not null references public.oratori(id) on delete cascade,
  nome        text not null,
  categoria   text,
  prezzo      numeric(6,2) not null check (prezzo >= 0),
  attivo      boolean not null default true,
  ordine      smallint not null default 0,
  created_at  timestamptz not null default now()
);
create index bar_prodotti_oratorio_idx on public.bar_prodotti (oratorio_id);

-- un movimento per ogni ricarica (+) o acquisto (-) di un ragazzo
create table public.bar_movimenti (
  id          uuid primary key default gen_random_uuid(),
  ragazzo_id  uuid not null references public.ragazzi(id) on delete cascade,
  tipo        text not null check (tipo in ('ricarica', 'acquisto', 'storno', 'saldo')),
  importo     numeric(8,2) not null check (importo <> 0),
  descrizione text,
  righe       jsonb,                  -- prodotti venduti: [{nome, prezzo, quantita}]
  metodo      text check (metodo in ('contanti','carta','bonifico','satispay','stripe')),
  giorno      date not null default current_date,
  creato_da   uuid references public.profili(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);
create index bar_movimenti_ragazzo_idx on public.bar_movimenti (ragazzo_id, giorno);
create index bar_movimenti_creato_da_idx on public.bar_movimenti (creato_da);

create or replace function private.e_ragazzo_del_mio_oratorio(p_ragazzo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ragazzi r join public.famiglie f on f.id = r.famiglia_id
                 where r.id = p_ragazzo and f.oratorio_id = private.mio_oratorio());
$$;
revoke all on function private.e_ragazzo_del_mio_oratorio(uuid) from public;
grant execute on function private.e_ragazzo_del_mio_oratorio(uuid) to authenticated;

-- saldo, spesa di oggi e limite (per genitori, cassa e segreteria)
create or replace function public.bar_situazione(p_ragazzo uuid)
returns table (saldo numeric, speso_oggi numeric, limite numeric, bloccato boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(m.importo) from public.bar_movimenti m where m.ragazzo_id = r.id), 0),
         coalesce((select -sum(m.importo) from public.bar_movimenti m
                    where m.ragazzo_id = r.id and m.giorno = current_date and m.tipo in ('acquisto', 'storno')), 0),
         r.bar_limite_giornaliero, r.bar_bloccato
  from public.ragazzi r
  where r.id = p_ragazzo
    and (private.e_mio_ragazzo(r.id)
         or ((private.ha_permesso('bar.cassa') or private.ha_permesso('bar.gestisci') or private.ha_permesso('pagamenti.gestisci'))
             and private.e_ragazzo_del_mio_oratorio(r.id)));
$$;

-- la cassa trova il ragazzo dalla tessera: solo nome, classe e situazione del bar
create or replace function public.bar_trova(p_codice text)
returns table (ragazzo_id uuid, nome text, cognome text, classe smallint, saldo numeric, speso_oggi numeric, limite numeric, bloccato boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.nome, r.cognome, r.classe, s.saldo, s.speso_oggi, s.limite, s.bloccato
  from public.ragazzi r
  join public.famiglie f on f.id = r.famiglia_id and f.oratorio_id = private.mio_oratorio()
  cross join lateral public.bar_situazione(r.id) s
  where r.codice_tessera = upper(trim(p_codice))
    and (private.ha_permesso('bar.cassa') or private.ha_permesso('bar.gestisci'));
$$;

-- vendita: prezzi presi dal listino, controllo credito (se modalità credito), limite e blocco
create or replace function public.bar_vendi(p_ragazzo uuid, p_righe jsonb)
returns numeric language plpgsql security definer set search_path = '' as $$
declare
  v_totale numeric := 0;
  v_righe jsonb := '[]'::jsonb;
  v_riga jsonb;
  v_prod public.bar_prodotti;
  v_q int;
  v_sit record;
  v_modalita text;
begin
  if not (private.ha_permesso('bar.cassa') or private.ha_permesso('bar.gestisci')) then
    raise exception 'non hai i permessi per usare la cassa del bar';
  end if;
  if not private.e_ragazzo_del_mio_oratorio(p_ragazzo) then raise exception 'ragazzo non trovato'; end if;
  for v_riga in select * from jsonb_array_elements(p_righe) loop
    select * into v_prod from public.bar_prodotti
      where id = (v_riga->>'prodotto_id')::uuid and oratorio_id = private.mio_oratorio() and attivo;
    if not found then raise exception 'prodotto non disponibile'; end if;
    v_q := greatest(coalesce((v_riga->>'quantita')::int, 1), 1);
    v_totale := v_totale + v_prod.prezzo * v_q;
    v_righe := v_righe || jsonb_build_object('nome', v_prod.nome, 'prezzo', v_prod.prezzo, 'quantita', v_q);
  end loop;
  if v_totale <= 0 then raise exception 'carrello vuoto'; end if;

  select * into v_sit from public.bar_situazione(p_ragazzo);
  select bar_modalita into v_modalita from public.oratori where id = private.mio_oratorio();
  if v_sit.bloccato then raise exception 'acquisti al bar bloccati dai genitori'; end if;
  if v_sit.limite is not null and v_sit.speso_oggi + v_totale > v_sit.limite then
    raise exception 'limite giornaliero superato: restano % euro', greatest(v_sit.limite - v_sit.speso_oggi, 0);
  end if;
  if v_modalita = 'credito' and v_sit.saldo < v_totale then
    raise exception 'credito insufficiente: disponibili % euro', v_sit.saldo;
  end if;

  insert into public.bar_movimenti (ragazzo_id, tipo, importo, descrizione, righe)
  values (p_ragazzo, 'acquisto', -v_totale,
          (select string_agg((r->>'quantita') || '× ' || (r->>'nome'), ', ') from jsonb_array_elements(v_righe) r), v_righe);
  return v_sit.saldo - v_totale;
end $$;

-- ricarica in segreteria: movimento del bar + pagamento in contabilità
create or replace function public.bar_ricarica(p_ragazzo uuid, p_importo numeric, p_metodo text)
returns numeric language plpgsql security definer set search_path = '' as $$
declare v_r public.ragazzi;
begin
  if not (private.ha_permesso('pagamenti.gestisci') or private.ha_permesso('bar.gestisci')) then
    raise exception 'non hai i permessi per ricaricare il credito';
  end if;
  if p_importo is null or p_importo = 0 then raise exception 'importo non valido'; end if;
  select * into v_r from public.ragazzi where id = p_ragazzo;
  if not found or not private.e_ragazzo_del_mio_oratorio(p_ragazzo) then raise exception 'ragazzo non trovato'; end if;
  insert into public.bar_movimenti (ragazzo_id, tipo, importo, descrizione, metodo)
  values (p_ragazzo, case when p_importo > 0 then 'ricarica' else 'saldo' end, p_importo,
          case when p_importo > 0 then 'Ricarica' else 'Restituzione credito' end, p_metodo);
  insert into public.pagamenti (oratorio_id, famiglia_id, importo, metodo, causale, registrato_da)
  values (private.mio_oratorio(), v_r.famiglia_id, p_importo, p_metodo, 'Bar: credito di ' || v_r.nome, auth.uid());
  return (select saldo from public.bar_situazione(p_ragazzo));
end $$;

-- storno di un acquisto (errore in cassa): solo chi gestisce il bar, solo in giornata
create or replace function public.bar_storna(p_movimento uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_m public.bar_movimenti;
begin
  if not private.ha_permesso('bar.gestisci') then raise exception 'solo chi gestisce il bar può stornare'; end if;
  select * into v_m from public.bar_movimenti where id = p_movimento;
  if not found or v_m.tipo <> 'acquisto' or not private.e_ragazzo_del_mio_oratorio(v_m.ragazzo_id) then
    raise exception 'movimento non stornabile';
  end if;
  if exists (select 1 from public.bar_movimenti where tipo = 'storno' and descrizione = 'Storno ' || p_movimento::text) then
    raise exception 'acquisto già stornato';
  end if;
  insert into public.bar_movimenti (ragazzo_id, tipo, importo, descrizione, righe)
  values (v_m.ragazzo_id, 'storno', -v_m.importo, 'Storno ' || p_movimento::text, v_m.righe);
end $$;

revoke all on function public.bar_situazione(uuid), public.bar_trova(text), public.bar_vendi(uuid, jsonb),
  public.bar_ricarica(uuid, numeric, text), public.bar_storna(uuid) from public, anon;
grant execute on function public.bar_situazione(uuid), public.bar_trova(text), public.bar_vendi(uuid, jsonb),
  public.bar_ricarica(uuid, numeric, text), public.bar_storna(uuid) to authenticated;

alter table public.bar_prodotti  enable row level security;
alter table public.bar_movimenti enable row level security;

create policy bar_prodotti_leggi on public.bar_prodotti for select to authenticated
  using (oratorio_id = (select private.mio_oratorio()));
create policy bar_prodotti_ins on public.bar_prodotti for insert to authenticated
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('bar.gestisci')));
create policy bar_prodotti_upd on public.bar_prodotti for update to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('bar.gestisci')));
create policy bar_prodotti_del on public.bar_prodotti for delete to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('bar.gestisci')));

-- i movimenti si scrivono solo con le funzioni qui sopra; si leggono da famiglia, bar e segreteria
create policy bar_movimenti_leggi on public.bar_movimenti for select to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id))
         or (((select private.ha_permesso('bar.gestisci')) or (select private.ha_permesso('pagamenti.gestisci')))
             and (select private.e_ragazzo_del_mio_oratorio(ragazzo_id)))
         or ((select private.ha_permesso('bar.cassa')) and giorno = current_date and creato_da = (select auth.uid())));

-- =====================================================================
-- CLASSIFICA (come OEClassifica / vincioe.it, solo per i capi fascia)
-- =====================================================================
alter table public.edizioni
  add column punti_posizioni jsonb not null default '{"giocone": [100, 80, 60, 40], "piccolo": [50, 40, 30, 20]}';

create table public.punteggi (
  id           uuid primary key default gen_random_uuid(),
  tribu_id     uuid not null references public.tribu(id) on delete cascade,
  data         date not null default current_date,
  tipo_gioco   text not null default 'giocone' check (tipo_gioco in ('giocone', 'piccolo', 'altro')),
  posizione    smallint check (posizione between 1 and 20),
  punti        integer not null check (punti <> 0),    -- negativo = penalità
  nota         text not null check (length(trim(nota)) > 0),
  inserito_da  uuid references public.profili(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);
create index punteggi_tribu_idx on public.punteggi (tribu_id, data);
create index punteggi_inserito_da_idx on public.punteggi (inserito_da);

-- capo fascia oggi, per quella fascia (o per tutte, se l'incarico non indica la fascia)
create or replace function private.e_capo_fascia_di(p_fascia uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assegnazioni_ruolo a
    join public.ruoli_permessi rp on rp.ruolo_id = a.ruolo_id and rp.permesso_codice = 'classifica.gestisci'
    where a.profilo_id = (select auth.uid())
      and (a.valido_dal is null or a.valido_dal <= current_date)
      and (a.valido_al  is null or a.valido_al  >= current_date)
      and (a.fascia_id is null or a.fascia_id = p_fascia)
  );
$$;
create or replace function private.fascia_di_tribu(p_tribu uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select fascia_id from public.tribu where id = p_tribu;
$$;
revoke all on function private.e_capo_fascia_di(uuid), private.fascia_di_tribu(uuid) from public;
grant execute on function private.e_capo_fascia_di(uuid), private.fascia_di_tribu(uuid) to authenticated;

-- chi ha inserito i punti non si può cambiare
create or replace function private.punteggi_autore()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.inserito_da := auth.uid();
  else new.inserito_da := old.inserito_da; new.created_at := old.created_at;
  end if;
  return new;
end $$;
create trigger punteggi_autore before insert or update on public.punteggi
  for each row execute function private.punteggi_autore();

alter table public.punteggi enable row level security;
create policy punteggi_leggi on public.punteggi for select to authenticated
  using ((select private.ha_permesso('classifica.gestisci')));
create policy punteggi_ins on public.punteggi for insert to authenticated
  with check ((select private.e_capo_fascia_di(private.fascia_di_tribu(tribu_id))));
create policy punteggi_upd on public.punteggi for update to authenticated
  using ((select private.e_capo_fascia_di(private.fascia_di_tribu(tribu_id))))
  with check ((select private.e_capo_fascia_di(private.fascia_di_tribu(tribu_id))));
create policy punteggi_del on public.punteggi for delete to authenticated
  using ((select private.e_capo_fascia_di(private.fascia_di_tribu(tribu_id))));

-- nomi di chi ha inserito i punti (solo nome e cognome, solo per i capi fascia)
create or replace function public.autori_punteggi()
returns table (id uuid, nome text, cognome text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nome, p.cognome from public.profili p
  where p.oratorio_id = private.mio_oratorio() and private.ha_permesso('classifica.gestisci')
    and exists (select 1 from public.punteggi x where x.inserito_da = p.id);
$$;
revoke all on function public.autori_punteggi() from public, anon;
grant execute on function public.autori_punteggi() to authenticated;

-- aggiornamento in tempo reale (solo dove esiste la pubblicazione di Supabase)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.punteggi;
  end if;
end $$;

-- =====================================================================
-- CATECHISMO
-- =====================================================================
create table public.cat_gruppi (
  id            uuid primary key default gen_random_uuid(),
  oratorio_id   uuid not null references public.oratori(id) on delete cascade,
  anno_pastorale text not null,            -- es. 2026/27
  nome          text not null,             -- es. "3ª elementare – martedì"
  classe        smallint check (classe between 1 and 13),
  giorno_orario text,
  sede_id       uuid references public.sedi(id) on delete set null,
  note          text,
  created_at    timestamptz not null default now()
);
create index cat_gruppi_oratorio_idx on public.cat_gruppi (oratorio_id);
create index cat_gruppi_sede_idx on public.cat_gruppi (sede_id);

create table public.cat_catechisti (
  gruppo_id  uuid not null references public.cat_gruppi(id) on delete cascade,
  profilo_id uuid not null references public.profili(id) on delete cascade,
  primary key (gruppo_id, profilo_id)
);
create index cat_catechisti_profilo_idx on public.cat_catechisti (profilo_id);

-- iscrizione al catechismo: qui (e solo qui) i dati sulla scuola
create table public.cat_iscritti (
  gruppo_id  uuid not null references public.cat_gruppi(id) on delete cascade,
  ragazzo_id uuid not null references public.ragazzi(id) on delete cascade,
  scuola     text,
  sezione    text,
  battezzato boolean,
  parrocchia_battesimo text,
  stato      text not null default 'richiesta' check (stato in ('richiesta', 'confermata')),
  created_at timestamptz not null default now(),
  primary key (gruppo_id, ragazzo_id)
);
create index cat_iscritti_ragazzo_idx on public.cat_iscritti (ragazzo_id);

create table public.cat_incontri (
  id         uuid primary key default gen_random_uuid(),
  gruppo_id  uuid not null references public.cat_gruppi(id) on delete cascade,
  data       date not null,
  argomento  text,
  created_at timestamptz not null default now()
);
create index cat_incontri_gruppo_idx on public.cat_incontri (gruppo_id, data);

create table public.cat_presenze (
  incontro_id uuid not null references public.cat_incontri(id) on delete cascade,
  ragazzo_id  uuid not null references public.ragazzi(id) on delete cascade,
  presente    boolean not null default true,
  primary key (incontro_id, ragazzo_id)
);
create index cat_presenze_ragazzo_idx on public.cat_presenze (ragazzo_id);

-- eventi (ritiri, uscite, Comunione, Cresima…) con iscrizione ed eventuale quota
create table public.eventi (
  id             uuid primary key default gen_random_uuid(),
  oratorio_id    uuid not null references public.oratori(id) on delete cascade,
  titolo         text not null,
  descrizione    text,
  luogo          text,
  inizio         timestamptz not null,
  fine           timestamptz,
  prezzo         numeric(6,2) check (prezzo is null or prezzo >= 0),
  posti          integer check (posti is null or posti > 0),
  iscrizioni_fino date,
  iscrizione_aperta boolean not null default true,
  gruppi         uuid[],                   -- null = per tutti i gruppi
  allegati       jsonb not null default '[]',   -- [{nome, url}] (es. link a Google Drive)
  created_at     timestamptz not null default now()
);
create index eventi_oratorio_idx on public.eventi (oratorio_id, inizio);

create table public.eventi_iscrizioni (
  evento_id  uuid not null references public.eventi(id) on delete cascade,
  ragazzo_id uuid not null references public.ragazzi(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now(),
  primary key (evento_id, ragazzo_id)
);
create index eventi_iscrizioni_ragazzo_idx on public.eventi_iscrizioni (ragazzo_id);

create or replace function private.e_mio_gruppo(p_gruppo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cat_catechisti c where c.gruppo_id = p_gruppo and c.profilo_id = (select auth.uid()))
         and private.ha_permesso('catechismo.gruppo');
$$;
create or replace function private.e_mio_catechizzando(p_ragazzo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cat_iscritti i join public.cat_catechisti c on c.gruppo_id = i.gruppo_id
                 where i.ragazzo_id = p_ragazzo and c.profilo_id = (select auth.uid()))
         and private.ha_permesso('catechismo.gruppo');
$$;
create or replace function private.gruppo_di_incontro(p_incontro uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select gruppo_id from public.cat_incontri where id = p_incontro;
$$;
create or replace function private.gruppo_del_mio_oratorio(p_gruppo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cat_gruppi g where g.id = p_gruppo and g.oratorio_id = private.mio_oratorio());
$$;
create or replace function private.evento_aperto(p_evento uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.eventi e where e.id = p_evento and e.oratorio_id = private.mio_oratorio()
                 and e.iscrizione_aperta and (e.iscrizioni_fino is null or e.iscrizioni_fino >= current_date)
                 and (e.posti is null or (select count(*) from public.eventi_iscrizioni x where x.evento_id = e.id) < e.posti));
$$;
revoke all on function private.e_mio_gruppo(uuid), private.e_mio_catechizzando(uuid), private.gruppo_di_incontro(uuid),
  private.gruppo_del_mio_oratorio(uuid), private.evento_aperto(uuid) from public;
grant execute on function private.e_mio_gruppo(uuid), private.e_mio_catechizzando(uuid), private.gruppo_di_incontro(uuid),
  private.gruppo_del_mio_oratorio(uuid), private.evento_aperto(uuid) to authenticated;

-- i genitori non confermano da soli l'iscrizione al catechismo
create or replace function private.cat_iscritti_controlla()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.ha_permesso('catechismo.gestisci') then
    new.stato := case when tg_op = 'UPDATE' then old.stato else 'richiesta' end;
  end if;
  return new;
end $$;
create trigger cat_iscritti_controlla before insert or update on public.cat_iscritti
  for each row execute function private.cat_iscritti_controlla();

alter table public.cat_gruppi        enable row level security;
alter table public.cat_catechisti    enable row level security;
alter table public.cat_iscritti      enable row level security;
alter table public.cat_incontri      enable row level security;
alter table public.cat_presenze      enable row level security;
alter table public.eventi            enable row level security;
alter table public.eventi_iscrizioni enable row level security;

-- gruppi ed eventi: li vede tutto l'oratorio (i genitori scelgono dove iscrivere)
create policy cat_gruppi_leggi on public.cat_gruppi for select to authenticated
  using (oratorio_id = (select private.mio_oratorio()));
create policy cat_gruppi_ins on public.cat_gruppi for insert to authenticated
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('catechismo.gestisci')));
create policy cat_gruppi_upd on public.cat_gruppi for update to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('catechismo.gestisci')));
create policy cat_gruppi_del on public.cat_gruppi for delete to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('catechismo.gestisci')));

create policy cat_catechisti_leggi on public.cat_catechisti for select to authenticated
  using ((select private.gruppo_del_mio_oratorio(gruppo_id)));
create policy cat_catechisti_ins on public.cat_catechisti for insert to authenticated
  with check ((select private.ha_permesso('catechismo.gestisci')) and (select private.gruppo_del_mio_oratorio(gruppo_id)));
create policy cat_catechisti_del on public.cat_catechisti for delete to authenticated
  using ((select private.ha_permesso('catechismo.gestisci')) and (select private.gruppo_del_mio_oratorio(gruppo_id)));

create policy cat_iscritti_leggi on public.cat_iscritti for select to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id)) or (select private.e_mio_gruppo(gruppo_id))
         or ((select private.ha_permesso('catechismo.gestisci')) and (select private.gruppo_del_mio_oratorio(gruppo_id))));
create policy cat_iscritti_ins on public.cat_iscritti for insert to authenticated
  with check ((select private.gruppo_del_mio_oratorio(gruppo_id))
              and ((select private.e_mio_ragazzo(ragazzo_id)) or (select private.ha_permesso('catechismo.gestisci'))));
create policy cat_iscritti_upd on public.cat_iscritti for update to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id)) or (select private.ha_permesso('catechismo.gestisci')));
create policy cat_iscritti_del on public.cat_iscritti for delete to authenticated
  using (((select private.e_mio_ragazzo(ragazzo_id)) and stato = 'richiesta') or (select private.ha_permesso('catechismo.gestisci')));

create policy cat_incontri_leggi on public.cat_incontri for select to authenticated
  using ((select private.e_mio_gruppo(gruppo_id))
         or ((select private.ha_permesso('catechismo.gestisci')) and (select private.gruppo_del_mio_oratorio(gruppo_id)))
         or exists (select 1 from public.cat_iscritti i where i.gruppo_id = cat_incontri.gruppo_id and (select private.e_mio_ragazzo(i.ragazzo_id))));
create policy cat_incontri_ins on public.cat_incontri for insert to authenticated
  with check ((select private.e_mio_gruppo(gruppo_id))
              or ((select private.ha_permesso('catechismo.gestisci')) and (select private.gruppo_del_mio_oratorio(gruppo_id))));
create policy cat_incontri_upd on public.cat_incontri for update to authenticated
  using ((select private.e_mio_gruppo(gruppo_id)) or (select private.ha_permesso('catechismo.gestisci')));
create policy cat_incontri_del on public.cat_incontri for delete to authenticated
  using ((select private.e_mio_gruppo(gruppo_id)) or (select private.ha_permesso('catechismo.gestisci')));

create policy cat_presenze_leggi on public.cat_presenze for select to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id)) or (select private.e_mio_gruppo(private.gruppo_di_incontro(incontro_id)))
         or (select private.ha_permesso('catechismo.gestisci')));
create policy cat_presenze_ins on public.cat_presenze for insert to authenticated
  with check ((select private.e_mio_gruppo(private.gruppo_di_incontro(incontro_id))) or (select private.ha_permesso('catechismo.gestisci')));
create policy cat_presenze_upd on public.cat_presenze for update to authenticated
  using ((select private.e_mio_gruppo(private.gruppo_di_incontro(incontro_id))) or (select private.ha_permesso('catechismo.gestisci')));
create policy cat_presenze_del on public.cat_presenze for delete to authenticated
  using ((select private.e_mio_gruppo(private.gruppo_di_incontro(incontro_id))) or (select private.ha_permesso('catechismo.gestisci')));

create policy eventi_leggi on public.eventi for select to authenticated
  using (oratorio_id = (select private.mio_oratorio()));
create policy eventi_ins on public.eventi for insert to authenticated
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('catechismo.gestisci')));
create policy eventi_upd on public.eventi for update to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('catechismo.gestisci')));
create policy eventi_del on public.eventi for delete to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('catechismo.gestisci')));

create policy eventi_isc_leggi on public.eventi_iscrizioni for select to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id)) or (select private.ha_permesso('catechismo.gestisci'))
         or (select private.e_mio_catechizzando(ragazzo_id)));
create policy eventi_isc_ins on public.eventi_iscrizioni for insert to authenticated
  with check (((select private.e_mio_ragazzo(ragazzo_id)) and (select private.evento_aperto(evento_id)))
              or (select private.ha_permesso('catechismo.gestisci')));
create policy eventi_isc_del on public.eventi_iscrizioni for delete to authenticated
  using (((select private.e_mio_ragazzo(ragazzo_id)) and (select private.evento_aperto(evento_id)))
         or (select private.ha_permesso('catechismo.gestisci')));

-- i catechisti vedono nome e cognome dei ragazzi dei propri gruppi (niente contatti né dati sanitari)
create policy ragazzi_leggi_catechisti on public.ragazzi for select to authenticated
  using ((select private.e_mio_catechizzando(id)));

grant select, insert, update, delete on all tables in schema public to authenticated;
