-- M5: bacheca avvisi con conferma di lettura, canali di contatto, pulsante emergenza,
-- diete e pasto "in bianco" giorno per giorno, deleghe con data di nascita.

-- =====================================================================
-- Permessi nuovi
-- =====================================================================
insert into public.permessi (codice, descrizione) values
  ('avvisi.gestisci',    'Pubblicare avvisi in bacheca e vedere chi li ha letti'),
  ('emergenza.contatta', 'Pulsante emergenza: telefoni di genitori e delegati di un ragazzo')
on conflict (codice) do nothing;

insert into public.ruoli_permessi (ruolo_id, permesso_codice)
select r.id, p.permesso
from public.ruoli r
join (values
  ('don', 'avvisi.gestisci'), ('don', 'emergenza.contatta'),
  ('segreteria', 'avvisi.gestisci'), ('segreteria', 'emergenza.contatta'),
  ('coordinatore', 'avvisi.gestisci')
) as p(codice, permesso) on p.codice = r.codice and r.di_sistema
on conflict do nothing;

-- =====================================================================
-- Impostazioni dell'oratorio: canali e orario limite per il "bianco"
-- =====================================================================
alter table public.oratori
  add column canale_whatsapp      text,   -- link al canale WhatsApp dell'oratorio
  add column canale_telegram      text,   -- link al canale o al bot Telegram
  add column telefono_segreteria  text,
  add column whatsapp_segreteria  text,   -- numero WhatsApp Business della segreteria
  add column email_segreteria     text,
  add column bianco_entro         time not null default '09:30';

-- =====================================================================
-- Deleghe: data di nascita per riconoscere chi ritira
-- =====================================================================
alter table public.contatti add column data_nascita date;
-- per i nuovi delegati servono telefono e data di nascita (i dati già inseriti restano validi)
alter table public.contatti
  add constraint contatti_delegato_completo
  check (relazione <> 'delegato' or (data_nascita is not null and coalesce(trim(telefono), '') <> '')) not valid;

drop function if exists public.delegati_ritiro(uuid);
create function public.delegati_ritiro(p_ragazzo uuid)
returns table (nome text, cognome text, relazione text, data_nascita date)
language sql stable security definer set search_path = '' as $$
  select c.nome, c.cognome, c.relazione, c.data_nascita
  from public.contatti c
  join public.ragazzi r on r.famiglia_id = c.famiglia_id
  where r.id = p_ragazzo
    and (c.delegato_ritiro or c.relazione in ('madre','padre','tutore'))
    and (private.ha_permesso('presenze.registra') or private.e_mio_ragazzo(p_ragazzo))
  order by c.relazione, c.cognome;
$$;
revoke all on function public.delegati_ritiro(uuid) from public, anon;
grant execute on function public.delegati_ritiro(uuid) to authenticated;

-- =====================================================================
-- Pulsante emergenza: telefoni di genitori e delegati, con registro
-- =====================================================================
create table public.registro_emergenze (
  id          bigint generated always as identity primary key,
  ragazzo_id  uuid not null references public.ragazzi(id) on delete cascade,
  profilo_id  uuid references public.profili(id) on delete set null,
  motivo      text,
  at          timestamptz not null default now()
);
create index registro_emergenze_ragazzo_idx on public.registro_emergenze (ragazzo_id);
create index registro_emergenze_profilo_idx on public.registro_emergenze (profilo_id);
alter table public.registro_emergenze enable row level security;
-- lettura per chi può usare il pulsante; si scrive solo tramite la funzione
create policy registro_emergenze_leggi on public.registro_emergenze for select to authenticated
  using ((select private.ha_permesso('emergenza.contatta')) and (select private.e_ragazzo_del_mio_oratorio(ragazzo_id)));

create or replace function public.contatti_emergenza(p_ragazzo uuid, p_motivo text default null)
returns table (nome text, cognome text, relazione text, telefono text, delegato_ritiro boolean)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.ha_permesso('emergenza.contatta') or not private.e_ragazzo_del_mio_oratorio(p_ragazzo) then
    raise exception 'Non hai i permessi per questa operazione' using errcode = '42501';
  end if;
  insert into public.registro_emergenze (ragazzo_id, profilo_id, motivo)
  values (p_ragazzo, (select auth.uid()), nullif(trim(p_motivo), ''));
  return query
    select c.nome, c.cognome, c.relazione, c.telefono, c.delegato_ritiro
    from public.contatti c
    join public.ragazzi r on r.famiglia_id = c.famiglia_id
    where r.id = p_ragazzo and coalesce(trim(c.telefono), '') <> ''
    order by case c.relazione when 'madre' then 1 when 'padre' then 2 when 'tutore' then 3 else 4 end, c.cognome;
end;
$$;
revoke all on function public.contatti_emergenza(uuid, text) from public, anon;
grant execute on function public.contatti_emergenza(uuid, text) to authenticated;

-- =====================================================================
-- Diete e pasto "in bianco"
-- =====================================================================
alter table public.ragazzi_dati_sanitari
  add column senza_glutine boolean not null default false,
  add column vegetariana   boolean not null default false;

create table public.pasti_bianco (
  ragazzo_id  uuid not null references public.ragazzi(id) on delete cascade,
  data        date not null,
  creato_da   uuid references public.profili(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  primary key (ragazzo_id, data)
);
create index pasti_bianco_data_idx on public.pasti_bianco (data);
create index pasti_bianco_creato_da_idx on public.pasti_bianco (creato_da);

-- il genitore può chiedere (o togliere) il bianco per un giorno futuro,
-- oppure per oggi fino all'orario fissato dal don (ora italiana)
create or replace function private.bianco_aperto(p_data date)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_data > (now() at time zone 'Europe/Rome')::date
      or (p_data = (now() at time zone 'Europe/Rome')::date
          and (now() at time zone 'Europe/Rome')::time < coalesce(
                (select o.bianco_entro from public.oratori o where o.id = private.mio_oratorio()), '09:30'));
$$;
revoke all on function private.bianco_aperto(date) from public;
grant execute on function private.bianco_aperto(date) to authenticated;

alter table public.pasti_bianco enable row level security;
create policy pasti_bianco_leggi on public.pasti_bianco for select to authenticated
  using ((select private.e_mio_ragazzo(ragazzo_id))
         or ((select private.ha_permesso('pasti.leggi')) and (select private.e_ragazzo_del_mio_oratorio(ragazzo_id)))
         or ((select private.ha_permesso('iscrizioni.gestisci')) and (select private.e_ragazzo_del_mio_oratorio(ragazzo_id))));
create policy pasti_bianco_ins on public.pasti_bianco for insert to authenticated
  with check (((select private.e_mio_ragazzo(ragazzo_id)) and private.bianco_aperto(data))
              or ((select private.ha_permesso('iscrizioni.gestisci')) and (select private.e_ragazzo_del_mio_oratorio(ragazzo_id))));
create policy pasti_bianco_del on public.pasti_bianco for delete to authenticated
  using (((select private.e_mio_ragazzo(ragazzo_id)) and private.bianco_aperto(data))
         or ((select private.ha_permesso('iscrizioni.gestisci')) and (select private.e_ragazzo_del_mio_oratorio(ragazzo_id))));

-- orario limite visibile alle famiglie senza dover leggere tutto l'oratorio
create or replace function public.bianco_entro()
returns time language sql stable security definer set search_path = '' as $$
  select o.bianco_entro from public.oratori o where o.id = private.mio_oratorio();
$$;
revoke all on function public.bianco_entro() from public, anon;
grant execute on function public.bianco_entro() to authenticated;

-- pasti del giorno con i conteggi delle diete
drop function if exists public.pasti_del_giorno(date);
create function public.pasti_del_giorno(p_data date default current_date)
returns table (fascia text, pranzo text, iscritti bigint, presenti bigint, mezza_giornata bigint,
               senza_glutine bigint, vegetariani bigint, in_bianco bigint)
language sql stable security definer set search_path = '' as $$
  select f.nome, f.pranzo,
         count(*),
         count(p.id),
         count(*) filter (where x.mezza_giornata),
         count(*) filter (where not x.mezza_giornata and d.senza_glutine),
         count(*) filter (where not x.mezza_giornata and d.vegetariana),
         count(b.ragazzo_id) filter (where not x.mezza_giornata)
  from public.settimane s
  join public.edizioni e on e.id = s.edizione_id and e.oratorio_id = private.mio_oratorio()
  join public.iscrizioni_settimane x on x.settimana_id = s.id and x.stato = 'confermata'
  join public.iscrizioni i on i.id = x.iscrizione_id and i.stato = 'confermata'
  join public.fasce f on f.id = i.fascia_id
  left join public.ragazzi_dati_sanitari d on d.ragazzo_id = i.ragazzo_id
  left join public.pasti_bianco b on b.ragazzo_id = i.ragazzo_id and b.data = p_data
  left join public.presenze p on p.ragazzo_id = i.ragazzo_id and p.data = p_data
  where p_data between s.data_inizio and s.data_fine
    and private.ha_permesso('pasti.leggi')
  group by f.nome, f.pranzo, f.ordine
  order by f.ordine;
$$;

-- elenco per i cuochi: solo chi ha allergie, intolleranze, una dieta o il bianco oggi
drop function if exists public.esigenze_alimentari(date);
create function public.esigenze_alimentari(p_data date default current_date)
returns table (nome text, cognome text, fascia text, allergie text, intolleranze text,
               senza_glutine boolean, vegetariana boolean, in_bianco boolean, presente boolean)
language sql stable security definer set search_path = '' as $$
  select r.nome, r.cognome, f.nome, d.allergie, d.intolleranze,
         coalesce(d.senza_glutine, false), coalesce(d.vegetariana, false),
         b.ragazzo_id is not null, p.id is not null
  from public.settimane s
  join public.edizioni e on e.id = s.edizione_id and e.oratorio_id = private.mio_oratorio()
  join public.iscrizioni_settimane x on x.settimana_id = s.id and x.stato = 'confermata' and not x.mezza_giornata
  join public.iscrizioni i on i.id = x.iscrizione_id and i.stato = 'confermata'
  join public.fasce f on f.id = i.fascia_id
  join public.ragazzi r on r.id = i.ragazzo_id
  left join public.ragazzi_dati_sanitari d on d.ragazzo_id = r.id
  left join public.pasti_bianco b on b.ragazzo_id = r.id and b.data = p_data
  left join public.presenze p on p.ragazzo_id = r.id and p.data = p_data
  where p_data between s.data_inizio and s.data_fine
    and (coalesce(trim(d.allergie), '') <> '' or coalesce(trim(d.intolleranze), '') <> ''
         or d.senza_glutine or d.vegetariana or b.ragazzo_id is not null)
    and private.ha_permesso('pasti.leggi')
  order by f.ordine, r.cognome, r.nome;
$$;
revoke all on function public.pasti_del_giorno(date), public.esigenze_alimentari(date) from public, anon;
grant execute on function public.pasti_del_giorno(date), public.esigenze_alimentari(date) to authenticated;

-- =====================================================================
-- Bacheca avvisi con conferma di lettura
-- =====================================================================
create table public.avvisi (
  id                uuid primary key default gen_random_uuid(),
  oratorio_id       uuid not null references public.oratori(id) on delete cascade,
  titolo            text not null check (length(trim(titolo)) > 0),
  testo             text not null default '',
  link              text,
  -- a chi è rivolto: famiglie, staff (animatori, volontari, segreteria…) o tutti
  destinatari       text not null default 'tutti' check (destinatari in ('tutti', 'famiglie', 'staff')),
  -- filtri facoltativi per le famiglie: solo chi ha un figlio in quella fascia / settimana
  fascia_id         uuid references public.fasce(id) on delete set null,
  settimana_id      uuid references public.settimane(id) on delete set null,
  importante        boolean not null default false,
  richiede_conferma boolean not null default false,
  visibile_fino     date,
  pubblicato_da     uuid references public.profili(id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now()
);
create index avvisi_oratorio_idx on public.avvisi (oratorio_id, created_at desc);
create index avvisi_fascia_idx on public.avvisi (fascia_id);
create index avvisi_settimana_idx on public.avvisi (settimana_id);
create index avvisi_pubblicato_da_idx on public.avvisi (pubblicato_da);

create table public.avvisi_letture (
  avviso_id   uuid not null references public.avvisi(id) on delete cascade,
  profilo_id  uuid not null references public.profili(id) on delete cascade default auth.uid(),
  letto_at    timestamptz not null default now(),
  primary key (avviso_id, profilo_id)
);
create index avvisi_letture_profilo_idx on public.avvisi_letture (profilo_id);

-- l'avviso è rivolto a questa persona?
create or replace function private.avviso_per(p_avviso uuid, p_profilo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.avvisi a
    join public.profili pr on pr.id = p_profilo and pr.oratorio_id = a.oratorio_id
    where a.id = p_avviso
      and (
        -- staff: chi ha un ruolo valido oggi
        (a.destinatari in ('tutti', 'staff') and exists (
          select 1 from public.assegnazioni_ruolo ar
          where ar.profilo_id = p_profilo
            and (ar.valido_dal is null or ar.valido_dal <= current_date)
            and (ar.valido_al is null or ar.valido_al >= current_date)))
        or
        -- famiglie: con un figlio iscritto alla fascia/settimana indicata (se indicata)
        (a.destinatari in ('tutti', 'famiglie') and exists (
          select 1 from public.famiglie_account fa
          where fa.profilo_id = p_profilo
            and (
              (a.fascia_id is null and a.settimana_id is null)
              or exists (
                select 1 from public.ragazzi r
                join public.iscrizioni i on i.ragazzo_id = r.id and i.stato <> 'annullata'
                where r.famiglia_id = fa.famiglia_id
                  and (a.fascia_id is null or i.fascia_id = a.fascia_id)
                  and (a.settimana_id is null or exists (
                    select 1 from public.iscrizioni_settimane x
                    where x.iscrizione_id = i.id and x.settimana_id = a.settimana_id and x.stato <> 'annullata')))
            )))
      )
  );
$$;
revoke all on function private.avviso_per(uuid, uuid) from public;
grant execute on function private.avviso_per(uuid, uuid) to authenticated;

alter table public.avvisi enable row level security;
create policy avvisi_leggi on public.avvisi for select to authenticated
  using (oratorio_id = (select private.mio_oratorio())
         and ((select private.ha_permesso('avvisi.gestisci'))
              or ((visibile_fino is null or visibile_fino >= current_date) and private.avviso_per(id, (select auth.uid())))));
create policy avvisi_ins on public.avvisi for insert to authenticated
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('avvisi.gestisci')));
create policy avvisi_upd on public.avvisi for update to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('avvisi.gestisci')))
  with check (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('avvisi.gestisci')));
create policy avvisi_del on public.avvisi for delete to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('avvisi.gestisci')));

alter table public.avvisi_letture enable row level security;
create policy avvisi_letture_leggi on public.avvisi_letture for select to authenticated
  using (profilo_id = (select auth.uid()));
create policy avvisi_letture_ins on public.avvisi_letture for insert to authenticated
  with check (profilo_id = (select auth.uid()) and private.avviso_per(avviso_id, (select auth.uid())));

-- chi ha letto e chi no (solo per chi pubblica): nomi, mai contatti
create or replace function public.avviso_letture(p_avviso uuid)
returns table (profilo_id uuid, nome text, letto_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select pr.id, trim(coalesce(pr.nome, '') || ' ' || coalesce(pr.cognome, '')), l.letto_at
  from public.avvisi a
  join public.profili pr on pr.oratorio_id = a.oratorio_id
  left join public.avvisi_letture l on l.avviso_id = a.id and l.profilo_id = pr.id
  where a.id = p_avviso
    and a.oratorio_id = private.mio_oratorio()
    and private.ha_permesso('avvisi.gestisci')
    and private.avviso_per(a.id, pr.id)
  order by l.letto_at nulls first, 2;
$$;
revoke all on function public.avviso_letture(uuid) from public, anon;
grant execute on function public.avviso_letture(uuid) to authenticated;

-- canali di contatto dell'oratorio, leggibili da tutti gli utenti dell'oratorio
create or replace function public.canali_oratorio()
returns table (canale_whatsapp text, canale_telegram text, telefono_segreteria text,
               whatsapp_segreteria text, email_segreteria text)
language sql stable security definer set search_path = '' as $$
  select o.canale_whatsapp, o.canale_telegram, o.telefono_segreteria, o.whatsapp_segreteria, o.email_segreteria
  from public.oratori o where o.id = private.mio_oratorio();
$$;
revoke all on function public.canali_oratorio() from public, anon;
grant execute on function public.canali_oratorio() to authenticated;

grant select, insert, update, delete on public.avvisi, public.avvisi_letture, public.pasti_bianco, public.registro_emergenze to authenticated;
revoke insert, update, delete on public.registro_emergenze from authenticated;
