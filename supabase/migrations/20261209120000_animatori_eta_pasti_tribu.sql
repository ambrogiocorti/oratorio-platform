-- 1. "Fai l'animatore" solo dalla 1ª superiore in su.
--    Per l'estate dell'anno A può candidarsi chi è nato entro il 31/12 dell'anno A-15
--    (per l'estate 2027: nati nel 2012 o prima, cioè chi frequenta almeno la 1ª superiore).
-- 2. Pasti divisi per tribù, per la cucina.

create or replace function private.prima_di_candidatura()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_staff boolean := (select auth.uid()) is null or private.ha_permesso('animatori.gestisci');
  v_anno smallint;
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
    select anno into v_anno from public.edizioni where id = new.edizione_id;
    if extract(year from new.data_nascita) > v_anno - 15 then
      raise exception 'per fare l''animatore devi frequentare almeno la 1ª superiore';
    end if;
    if age(current_date, new.data_nascita) < interval '18 years'
       and (new.genitore_nome is null or new.genitore_telefono is null or not new.autorizzazione_genitore) then
      raise exception 'per i minorenni serve l''autorizzazione di un genitore';
    end if;
  end if;
  return new;
end;
$$;

-- porzioni per tribù (chi non ha ancora una tribù finisce in "Senza tribù")
create or replace function public.pasti_per_tribu(p_data date default current_date)
returns table (fascia text, pranzo text, tribu text, squadra text, iscritti bigint, presenti bigint, mezza_giornata bigint,
               senza_glutine bigint, vegetariani bigint, in_bianco bigint)
language sql stable security definer set search_path = '' as $$
  select f.nome, f.pranzo, coalesce(t.nome, 'Senza tribù'), t.squadra,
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
  left join public.tribu_ragazzi tr on tr.iscrizione_id = i.id
  left join public.tribu t on t.id = tr.tribu_id
  left join public.ragazzi_dati_sanitari d on d.ragazzo_id = i.ragazzo_id
  left join public.pasti_bianco b on b.ragazzo_id = i.ragazzo_id and b.data = p_data
  left join public.presenze p on p.ragazzo_id = i.ragazzo_id and p.data = p_data
  where p_data between s.data_inizio and s.data_fine
    and private.ha_permesso('pasti.leggi')
  group by f.nome, f.pranzo, f.ordine, t.nome, t.squadra, t.ordine
  order by f.ordine, t.ordine nulls last, t.nome;
$$;
revoke all on function public.pasti_per_tribu(date) from public, anon;
grant execute on function public.pasti_per_tribu(date) to authenticated;

-- elenco esigenze: ora con la tribù, per sapere dove portare il piatto
drop function if exists public.esigenze_alimentari(date);
create function public.esigenze_alimentari(p_data date default current_date)
returns table (nome text, cognome text, fascia text, allergie text, intolleranze text,
               senza_glutine boolean, vegetariana boolean, in_bianco boolean, presente boolean, tribu text)
language sql stable security definer set search_path = '' as $$
  select r.nome, r.cognome, f.nome, d.allergie, d.intolleranze,
         coalesce(d.senza_glutine, false), coalesce(d.vegetariana, false),
         b.ragazzo_id is not null, p.id is not null, t.nome
  from public.settimane s
  join public.edizioni e on e.id = s.edizione_id and e.oratorio_id = private.mio_oratorio()
  join public.iscrizioni_settimane x on x.settimana_id = s.id and x.stato = 'confermata' and not x.mezza_giornata
  join public.iscrizioni i on i.id = x.iscrizione_id and i.stato = 'confermata'
  join public.fasce f on f.id = i.fascia_id
  join public.ragazzi r on r.id = i.ragazzo_id
  left join public.tribu_ragazzi tr on tr.iscrizione_id = i.id
  left join public.tribu t on t.id = tr.tribu_id
  left join public.ragazzi_dati_sanitari d on d.ragazzo_id = r.id
  left join public.pasti_bianco b on b.ragazzo_id = r.id and b.data = p_data
  left join public.presenze p on p.ragazzo_id = r.id and p.data = p_data
  where p_data between s.data_inizio and s.data_fine
    and (coalesce(trim(d.allergie), '') <> '' or coalesce(trim(d.intolleranze), '') <> ''
         or d.senza_glutine or d.vegetariana or b.ragazzo_id is not null)
    and private.ha_permesso('pasti.leggi')
  order by f.ordine, t.ordine nulls last, r.cognome, r.nome;
$$;
revoke all on function public.esigenze_alimentari(date) from public, anon;
grant execute on function public.esigenze_alimentari(date) to authenticated;
