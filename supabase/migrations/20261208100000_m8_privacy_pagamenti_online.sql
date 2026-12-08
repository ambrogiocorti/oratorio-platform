-- M8: privacy (informativa pubblica, richieste degli interessati) e predisposizione dei pagamenti online.

insert into public.permessi (codice, descrizione) values
  ('privacy.gestisci', 'Gestire le richieste privacy (accesso, rettifica, cancellazione)')
on conflict (codice) do nothing;

insert into public.ruoli_permessi (ruolo_id, permesso_codice)
select r.id, 'privacy.gestisci' from public.ruoli r
where r.codice in ('don', 'segreteria') and r.di_sistema
on conflict do nothing;

alter table public.oratori
  add column privacy_email      text,      -- contatto per le richieste privacy
  add column pagamenti_online   boolean not null default false;   -- si accende quando l'account è collegato

-- riferimento del pagamento online (es. sessione Stripe), per non registrarlo due volte
alter table public.pagamenti add column riferimento_esterno text;
create unique index pagamenti_riferimento_esterno_idx on public.pagamenti (riferimento_esterno) where riferimento_esterno is not null;

-- =====================================================================
-- Informativa: leggibile anche senza accesso (solo dati pubblici dell'ente)
-- =====================================================================
create or replace function public.informativa_privacy()
returns table (oratorio text, ente_nome text, ente_codice_fiscale text, ente_indirizzo text, privacy_email text)
language sql stable security definer set search_path = '' as $$
  select o.nome, o.ente_nome, o.ente_codice_fiscale, o.ente_indirizzo, o.privacy_email
  from public.oratori o order by o.created_at limit 1;
$$;
revoke all on function public.informativa_privacy() from public;
grant execute on function public.informativa_privacy() to anon, authenticated;

-- =====================================================================
-- Richieste degli interessati (art. 15-22 GDPR)
-- =====================================================================
create table public.richieste_privacy (
  id          uuid primary key default gen_random_uuid(),
  oratorio_id uuid not null references public.oratori(id) on delete cascade,
  profilo_id  uuid references public.profili(id) on delete set null default auth.uid(),
  tipo        text not null check (tipo in ('accesso', 'rettifica', 'cancellazione', 'opposizione', 'altro')),
  testo       text,
  stato       text not null default 'aperta' check (stato in ('aperta', 'chiusa')),
  risposta    text,
  gestita_da  uuid references public.profili(id) on delete set null,
  created_at  timestamptz not null default now(),
  chiusa_at   timestamptz
);
create index richieste_privacy_oratorio_idx on public.richieste_privacy (oratorio_id, created_at desc);
create index richieste_privacy_profilo_idx on public.richieste_privacy (profilo_id);
create index richieste_privacy_gestita_da_idx on public.richieste_privacy (gestita_da);

create or replace function private.prima_di_richiesta_privacy()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.profilo_id := (select auth.uid());
    new.stato := 'aperta';
    new.risposta := null;
    new.gestita_da := null;
    new.chiusa_at := null;
  else
    if (new.profilo_id, new.tipo, new.testo, new.oratorio_id, new.created_at)
       is distinct from (old.profilo_id, old.tipo, old.testo, old.oratorio_id, old.created_at) then
      raise exception 'la richiesta non si modifica';
    end if;
    new.gestita_da := (select auth.uid());
    new.chiusa_at := case when new.stato = 'chiusa' then coalesce(old.chiusa_at, now()) end;
  end if;
  return new;
end;
$$;
create trigger richieste_privacy_prima before insert or update on public.richieste_privacy
  for each row execute function private.prima_di_richiesta_privacy();

alter table public.richieste_privacy enable row level security;
create policy richieste_privacy_leggi on public.richieste_privacy for select to authenticated
  using (profilo_id = (select auth.uid())
         or (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('privacy.gestisci'))));
create policy richieste_privacy_ins on public.richieste_privacy for insert to authenticated
  with check (oratorio_id = (select private.mio_oratorio()));
create policy richieste_privacy_upd on public.richieste_privacy for update to authenticated
  using (oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('privacy.gestisci')))
  with check (oratorio_id = (select private.mio_oratorio()));

-- chi gestisce le richieste vede nome ed email di chi le ha fatte
create or replace function public.richieste_privacy_elenco()
returns table (id uuid, tipo text, testo text, stato text, risposta text, created_at timestamptz, chiusa_at timestamptz,
               nome text, email text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.tipo, r.testo, r.stato, r.risposta, r.created_at, r.chiusa_at,
         trim(coalesce(p.nome, '') || ' ' || coalesce(p.cognome, '')), p.email
  from public.richieste_privacy r left join public.profili p on p.id = r.profilo_id
  where r.oratorio_id = private.mio_oratorio() and private.ha_permesso('privacy.gestisci')
  order by r.stato, r.created_at desc;
$$;
revoke all on function public.richieste_privacy_elenco() from public, anon;
grant execute on function public.richieste_privacy_elenco() to authenticated;

grant select, insert, update on public.richieste_privacy to authenticated;

-- pagamenti online: lettura dell'interruttore per le famiglie
create or replace function public.pagamenti_online_attivi()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select o.pagamenti_online from public.oratori o where o.id = private.mio_oratorio()), false);
$$;
revoke all on function public.pagamenti_online_attivi() from public, anon;
grant execute on function public.pagamenti_online_attivi() to authenticated;
