-- M7: formazione animatori, note sugli animatori (solo se il don le attiva),
-- volontari adulti con turni, oggetti smarriti, sondaggi e feedback.

insert into public.permessi (codice, descrizione) values
  ('animatori.note',     'Scrivere e leggere note e valutazioni sugli animatori (se attivate)'),
  ('volontari.gestisci', 'Organizzare i turni dei volontari adulti'),
  ('smarriti.gestisci',  'Registrare e restituire gli oggetti smarriti'),
  ('sondaggi.gestisci',  'Creare sondaggi e leggere i risultati')
on conflict (codice) do nothing;

insert into public.ruoli_permessi (ruolo_id, permesso_codice)
select r.id, p.permesso
from public.ruoli r
join (values
  ('don', 'animatori.note'), ('don', 'volontari.gestisci'), ('don', 'smarriti.gestisci'), ('don', 'sondaggi.gestisci'),
  ('coordinatore', 'volontari.gestisci'), ('coordinatore', 'sondaggi.gestisci'),
  ('segreteria', 'volontari.gestisci'), ('segreteria', 'smarriti.gestisci'), ('segreteria', 'sondaggi.gestisci'),
  ('ingresso', 'smarriti.gestisci')
) as p(codice, permesso) on p.codice = r.codice and r.di_sistema
on conflict do nothing;

-- il don decide se usare note e valutazioni sugli animatori
alter table public.oratori add column note_animatori_attive boolean not null default false;

-- chi ha un ruolo valido oggi (staff)
create or replace function private.e_staff(p_profilo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assegnazioni_ruolo ar
                 where ar.profilo_id = p_profilo
                   and (ar.valido_dal is null or ar.valido_dal <= current_date)
                   and (ar.valido_al is null or ar.valido_al >= current_date));
$$;
revoke all on function private.e_staff(uuid) from public;
grant execute on function private.e_staff(uuid) to authenticated;

create or replace function private.ha_famiglia(p_profilo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.famiglie_account fa where fa.profilo_id = p_profilo);
$$;
revoke all on function private.ha_famiglia(uuid) from public;
grant execute on function private.ha_famiglia(uuid) to authenticated;

-- volontari adulti (definiti qui perché servono anche alla formazione)
create table public.volontari (
  profilo_id  uuid primary key references public.profili(id) on delete cascade,
  aree        text[] not null default '{}',   -- cucina, bar, pulizie, assistenza, altro
  telefono    text,
  note        text,
  attivo      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- =====================================================================
-- Formazione (senza attestati)
-- =====================================================================
create table public.formazione_incontri (
  id          uuid primary key default gen_random_uuid(),
  oratorio_id uuid not null references public.oratori(id) on delete cascade,
  titolo      text not null check (length(trim(titolo)) > 0),
  descrizione text,
  inizio      timestamptz not null,
  luogo       text,
  per         text not null default 'animatori' check (per in ('animatori', 'volontari', 'tutti')),
  created_at  timestamptz not null default now()
);
create index formazione_incontri_oratorio_idx on public.formazione_incontri (oratorio_id, inizio);

create table public.formazione_presenze (
  incontro_id uuid not null references public.formazione_incontri(id) on delete cascade,
  profilo_id  uuid not null references public.profili(id) on delete cascade,
  primary key (incontro_id, profilo_id)
);
create index formazione_presenze_profilo_idx on public.formazione_presenze (profilo_id);

create or replace function private.incontro_del_mio_oratorio(p_incontro uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.formazione_incontri i where i.id = p_incontro and i.oratorio_id = private.mio_oratorio());
$$;
revoke all on function private.incontro_del_mio_oratorio(uuid) from public;
grant execute on function private.incontro_del_mio_oratorio(uuid) to authenticated;

alter table public.formazione_incontri enable row level security;
create policy formazione_leggi on public.formazione_incontri for select to authenticated
  using (oratorio_id = (select private.mio_oratorio())
         and ((select private.e_staff(auth.uid())) or (select private.ha_permesso('animatori.gestisci'))
              or (per <> 'animatori' and (select private.ha_permesso('volontari.gestisci')))
              or (per <> 'animatori' and exists (select 1 from public.volontari v where v.profilo_id = (select auth.uid())))));
create policy formazione_scrivi on public.formazione_incontri for all to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('animatori.gestisci')))
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('animatori.gestisci')));

alter table public.formazione_presenze enable row level security;
create policy formazione_presenze_leggi on public.formazione_presenze for select to authenticated
  using (profilo_id = (select auth.uid())
         or ((select private.ha_permesso('animatori.gestisci')) and (select private.incontro_del_mio_oratorio(incontro_id))));
create policy formazione_presenze_scrivi on public.formazione_presenze for all to authenticated
  using ((select private.ha_permesso('animatori.gestisci')) and (select private.incontro_del_mio_oratorio(incontro_id)))
  with check ((select private.ha_permesso('animatori.gestisci')) and (select private.incontro_del_mio_oratorio(incontro_id)));

-- =====================================================================
-- Note e valutazioni sugli animatori: solo chi ha animatori.note, solo se attive,
-- mai visibili all'animatore stesso
-- =====================================================================
create table public.note_animatori (
  id          uuid primary key default gen_random_uuid(),
  profilo_id  uuid not null references public.profili(id) on delete cascade,
  testo       text not null check (length(trim(testo)) > 0),
  valutazione smallint check (valutazione between 1 and 5),
  autore      uuid references public.profili(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);
create index note_animatori_profilo_idx on public.note_animatori (profilo_id);
create index note_animatori_autore_idx on public.note_animatori (autore);

create or replace function private.note_animatori_consentite()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.ha_permesso('animatori.note')
     and coalesce((select o.note_animatori_attive from public.oratori o where o.id = private.mio_oratorio()), false);
$$;
revoke all on function private.note_animatori_consentite() from public;
grant execute on function private.note_animatori_consentite() to authenticated;

create or replace function private.profilo_del_mio_oratorio(p_profilo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profili p where p.id = p_profilo and p.oratorio_id = private.mio_oratorio());
$$;
revoke all on function private.profilo_del_mio_oratorio(uuid) from public;
grant execute on function private.profilo_del_mio_oratorio(uuid) to authenticated;

alter table public.note_animatori enable row level security;
create policy note_animatori_tutto on public.note_animatori for all to authenticated
  using ((select private.note_animatori_consentite()) and profilo_id <> (select auth.uid())
         and (select private.profilo_del_mio_oratorio(profilo_id)))
  with check ((select private.note_animatori_consentite()) and profilo_id <> (select auth.uid())
              and (select private.profilo_del_mio_oratorio(profilo_id)) and autore = (select auth.uid()));

-- solo il don (configurazione) attiva o spegne le note
create or replace function public.imposta_note_animatori(p_attive boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.ha_permesso('animatori.note') then
    raise exception 'Non hai i permessi per questa operazione' using errcode = '42501';
  end if;
  update public.oratori set note_animatori_attive = p_attive where id = private.mio_oratorio();
end;
$$;
revoke all on function public.imposta_note_animatori(boolean) from public, anon;
grant execute on function public.imposta_note_animatori(boolean) to authenticated;

-- =====================================================================
-- Volontari adulti e turni
-- =====================================================================
create table public.volontari_turni (
  id          uuid primary key default gen_random_uuid(),
  oratorio_id uuid not null references public.oratori(id) on delete cascade,
  area        text not null check (area in ('cucina', 'bar', 'pulizie', 'assistenza', 'altro')),
  data        date not null,
  ora_inizio  time,
  ora_fine    time,
  posti       smallint not null default 1 check (posti > 0),
  note        text,
  created_at  timestamptz not null default now()
);
create index volontari_turni_oratorio_idx on public.volontari_turni (oratorio_id, data);

create table public.volontari_iscrizioni (
  turno_id    uuid not null references public.volontari_turni(id) on delete cascade,
  profilo_id  uuid not null references public.profili(id) on delete cascade default auth.uid(),
  created_at  timestamptz not null default now(),
  primary key (turno_id, profilo_id)
);
create index volontari_iscrizioni_profilo_idx on public.volontari_iscrizioni (profilo_id);

create or replace function private.turno_del_mio_oratorio(p_turno uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.volontari_turni t where t.id = p_turno and t.oratorio_id = private.mio_oratorio());
$$;
revoke all on function private.turno_del_mio_oratorio(uuid) from public;
grant execute on function private.turno_del_mio_oratorio(uuid) to authenticated;

-- c'è ancora posto e il turno non è passato
create or replace function private.turno_libero(p_turno uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select t.data >= current_date
     and (select count(*) from public.volontari_iscrizioni i where i.turno_id = t.id) < t.posti
  from public.volontari_turni t where t.id = p_turno;
$$;
revoke all on function private.turno_libero(uuid) from public;
grant execute on function private.turno_libero(uuid) to authenticated;

alter table public.volontari enable row level security;
create policy volontari_leggi on public.volontari for select to authenticated
  using (profilo_id = (select auth.uid())
         or ((select private.ha_permesso('volontari.gestisci')) and (select private.profilo_del_mio_oratorio(profilo_id))));
create policy volontari_scrivi on public.volontari for all to authenticated
  using (profilo_id = (select auth.uid())
         or ((select private.ha_permesso('volontari.gestisci')) and (select private.profilo_del_mio_oratorio(profilo_id))))
  with check (profilo_id = (select auth.uid())
         or ((select private.ha_permesso('volontari.gestisci')) and (select private.profilo_del_mio_oratorio(profilo_id))));

alter table public.volontari_turni enable row level security;
create policy turni_leggi on public.volontari_turni for select to authenticated
  using (oratorio_id = (select private.mio_oratorio()));
create policy turni_scrivi on public.volontari_turni for all to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('volontari.gestisci')))
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('volontari.gestisci')));

alter table public.volontari_iscrizioni enable row level security;
create policy turni_isc_leggi on public.volontari_iscrizioni for select to authenticated
  using (profilo_id = (select auth.uid())
         or ((select private.ha_permesso('volontari.gestisci')) and (select private.turno_del_mio_oratorio(turno_id))));
-- ci si iscrive da soli, da volontari registrati, se c'è posto
create policy turni_isc_ins on public.volontari_iscrizioni for insert to authenticated
  with check (
    ((profilo_id = (select auth.uid())
      and exists (select 1 from public.volontari v where v.profilo_id = (select auth.uid()) and v.attivo)
      and (select private.turno_libero(turno_id)))
     or (select private.ha_permesso('volontari.gestisci')))
    and (select private.turno_del_mio_oratorio(turno_id)));
create policy turni_isc_del on public.volontari_iscrizioni for delete to authenticated
  using (profilo_id = (select auth.uid())
         or ((select private.ha_permesso('volontari.gestisci')) and (select private.turno_del_mio_oratorio(turno_id))));

-- posti occupati per turno, senza nomi (per tutti)
create or replace function public.turni_occupati()
returns table (turno_id uuid, iscritti bigint)
language sql stable security definer set search_path = '' as $$
  select t.id, count(i.profilo_id)
  from public.volontari_turni t left join public.volontari_iscrizioni i on i.turno_id = t.id
  where t.oratorio_id = private.mio_oratorio()
  group by t.id;
$$;
revoke all on function public.turni_occupati() from public, anon;
grant execute on function public.turni_occupati() to authenticated;

-- chi gestisce i turni vede nome e telefono dei volontari
create or replace function public.volontari_elenco()
returns table (profilo_id uuid, nome text, cognome text, email text, telefono text, aree text[], note text, attivo boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nome, p.cognome, p.email, coalesce(v.telefono, p.telefono), v.aree, v.note, v.attivo
  from public.volontari v join public.profili p on p.id = v.profilo_id
  where p.oratorio_id = private.mio_oratorio() and private.ha_permesso('volontari.gestisci')
  order by p.cognome, p.nome;
$$;
revoke all on function public.volontari_elenco() from public, anon;
grant execute on function public.volontari_elenco() to authenticated;

-- =====================================================================
-- Oggetti smarriti (niente foto: solo descrizione)
-- =====================================================================
create table public.oggetti_smarriti (
  id            uuid primary key default gen_random_uuid(),
  oratorio_id   uuid not null references public.oratori(id) on delete cascade,
  descrizione   text not null check (length(trim(descrizione)) > 0),
  luogo         text,
  trovato_il    date not null default current_date,
  restituito_il date,
  restituito_a  text,
  registrato_da uuid references public.profili(id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now()
);
create index oggetti_smarriti_oratorio_idx on public.oggetti_smarriti (oratorio_id, trovato_il desc);
create index oggetti_smarriti_registrato_da_idx on public.oggetti_smarriti (registrato_da);

alter table public.oggetti_smarriti enable row level security;
create policy smarriti_leggi on public.oggetti_smarriti for select to authenticated
  using (oratorio_id = (select private.mio_oratorio())
         and (restituito_il is null or (select private.ha_permesso('smarriti.gestisci'))));
create policy smarriti_scrivi on public.oggetti_smarriti for all to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('smarriti.gestisci')))
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('smarriti.gestisci')));

-- =====================================================================
-- Sondaggi e feedback
-- =====================================================================
create table public.sondaggi (
  id           uuid primary key default gen_random_uuid(),
  oratorio_id  uuid not null references public.oratori(id) on delete cascade,
  titolo       text not null check (length(trim(titolo)) > 0),
  descrizione  text,
  destinatari  text not null default 'famiglie' check (destinatari in ('tutti', 'famiglie', 'staff')),
  -- [{ "id": "q1", "testo": "...", "tipo": "voto" | "scelta" | "testo", "opzioni": ["..."] }]
  domande      jsonb not null check (jsonb_typeof(domande) = 'array' and jsonb_array_length(domande) > 0),
  anonimo      boolean not null default true,
  aperto_fino  date,
  settimana_id uuid references public.settimane(id) on delete set null,   -- feedback di fine settimana
  created_by   uuid references public.profili(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);
create index sondaggi_oratorio_idx on public.sondaggi (oratorio_id, created_at desc);
create index sondaggi_settimana_idx on public.sondaggi (settimana_id);
create index sondaggi_created_by_idx on public.sondaggi (created_by);

create table public.sondaggi_risposte (
  sondaggio_id uuid not null references public.sondaggi(id) on delete cascade,
  profilo_id   uuid not null references public.profili(id) on delete cascade default auth.uid(),
  risposte     jsonb not null check (jsonb_typeof(risposte) = 'object'),
  created_at   timestamptz not null default now(),
  primary key (sondaggio_id, profilo_id)
);
create index sondaggi_risposte_profilo_idx on public.sondaggi_risposte (profilo_id);

create or replace function private.sondaggio_per_me(p_sondaggio uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sondaggi s
    where s.id = p_sondaggio and s.oratorio_id = private.mio_oratorio()
      and ((s.destinatari in ('tutti', 'staff') and private.e_staff(auth.uid()))
        or (s.destinatari in ('tutti', 'famiglie') and private.ha_famiglia(auth.uid()))));
$$;
revoke all on function private.sondaggio_per_me(uuid) from public;
grant execute on function private.sondaggio_per_me(uuid) to authenticated;

create or replace function private.sondaggio_aperto(p_sondaggio uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select s.aperto_fino is null or s.aperto_fino >= current_date from public.sondaggi s where s.id = p_sondaggio), false);
$$;
revoke all on function private.sondaggio_aperto(uuid) from public;
grant execute on function private.sondaggio_aperto(uuid) to authenticated;

alter table public.sondaggi enable row level security;
create policy sondaggi_leggi on public.sondaggi for select to authenticated
  using (oratorio_id = (select private.mio_oratorio())
         and ((select private.ha_permesso('sondaggi.gestisci')) or private.sondaggio_per_me(id)));
create policy sondaggi_scrivi on public.sondaggi for all to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('sondaggi.gestisci')))
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('sondaggi.gestisci')));

alter table public.sondaggi_risposte enable row level security;
-- ognuno vede solo la propria risposta; i risultati passano dalla funzione (che rispetta l'anonimato)
create policy risposte_leggi on public.sondaggi_risposte for select to authenticated
  using (profilo_id = (select auth.uid()));
create policy risposte_ins on public.sondaggi_risposte for insert to authenticated
  with check (profilo_id = (select auth.uid()) and private.sondaggio_per_me(sondaggio_id) and private.sondaggio_aperto(sondaggio_id));
create policy risposte_upd on public.sondaggi_risposte for update to authenticated
  using (profilo_id = (select auth.uid()) and private.sondaggio_aperto(sondaggio_id))
  with check (profilo_id = (select auth.uid()));

create or replace function public.sondaggio_risultati(p_sondaggio uuid)
returns table (nome text, risposte jsonb, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select case when s.anonimo then null else trim(p.nome || ' ' || p.cognome) end, r.risposte,
         case when s.anonimo then null else r.created_at end
  from public.sondaggi s
  join public.sondaggi_risposte r on r.sondaggio_id = s.id
  join public.profili p on p.id = r.profilo_id
  where s.id = p_sondaggio and s.oratorio_id = private.mio_oratorio() and private.ha_permesso('sondaggi.gestisci')
  order by r.created_at;
$$;
revoke all on function public.sondaggio_risultati(uuid) from public, anon;
grant execute on function public.sondaggio_risultati(uuid) to authenticated;

grant select, insert, update, delete on
  public.formazione_incontri, public.formazione_presenze, public.note_animatori, public.volontari,
  public.volontari_turni, public.volontari_iscrizioni, public.oggetti_smarriti, public.sondaggi, public.sondaggi_risposte
to authenticated;
