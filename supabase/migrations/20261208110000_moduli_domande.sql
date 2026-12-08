-- Moduli in stile Google Forms: domande configurabili e risposte salvate insieme alla firma.
--
-- campi: [{ "id": "c1", "tipo": "breve" | "paragrafo" | "scelta" | "caselle" | "tendina" | "data" | "si_no"
--           | "accetto" | "titolo", "etichetta": "...", "descrizione": "...", "obbligatorio": true,
--           "opzioni": ["..."] }]
-- "titolo" è solo un'intestazione di sezione (nessuna risposta). "accetto" è una casella da spuntare
-- (es. "Ho letto l'informativa"): se obbligatoria va spuntata.

alter table public.moduli drop constraint if exists moduli_testo_check;
alter table public.moduli alter column testo set default '';
alter table public.moduli
  add column campi jsonb not null default '[]'::jsonb check (jsonb_typeof(campi) = 'array');

alter table public.moduli_firme
  add column campi_firmati jsonb not null default '[]'::jsonb,
  add column risposte      jsonb not null default '{}'::jsonb check (jsonb_typeof(risposte) = 'object');

-- nuova versione anche quando cambiano le domande
create or replace function private.moduli_versione()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.testo is distinct from old.testo or new.titolo is distinct from old.titolo or new.campi is distinct from old.campi then
    new.versione := old.versione + 1;
  else
    new.versione := old.versione;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- le risposte obbligatorie devono esserci (firma online); su carta le raccoglie il foglio
create or replace function private.risposte_complete(p_campi jsonb, p_risposte jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select not exists (
    select 1 from jsonb_array_elements(p_campi) c
    where coalesce((c->>'obbligatorio')::boolean, false)
      and c->>'tipo' <> 'titolo'
      and (
        not (p_risposte ? (c->>'id'))
        or p_risposte->(c->>'id') = 'null'::jsonb
        or p_risposte->(c->>'id') = '""'::jsonb
        or p_risposte->(c->>'id') = '[]'::jsonb
        or (c->>'tipo' = 'accetto' and p_risposte->(c->>'id') <> 'true'::jsonb)
      )
  );
$$;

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
    new.campi_firmati := m.campi;
    new.risposte := coalesce(new.risposte, '{}'::jsonb);
    new.firmata_at := now();
    new.revocata_at := null;
    new.registrata_da := (select auth.uid());
    if new.modo = 'online' then
      new.firmatario_profilo := (select auth.uid());
      if not private.risposte_complete(m.campi, new.risposte) then
        raise exception 'rispondi a tutte le domande obbligatorie';
      end if;
    else
      new.firmatario_profilo := null;
    end if;
    return new;
  end if;
  if (new.modulo_id, new.ragazzo_id, new.versione, new.titolo_firmato, new.testo_firmato, new.firmatario_nome,
      new.firmatario_profilo, new.modo, new.registrata_da, new.firmata_at, new.campi_firmati, new.risposte)
     is distinct from
     (old.modulo_id, old.ragazzo_id, old.versione, old.titolo_firmato, old.testo_firmato, old.firmatario_nome,
      old.firmatario_profilo, old.modo, old.registrata_da, old.firmata_at, old.campi_firmati, old.risposte) then
    raise exception 'una firma non si modifica: si può solo revocare';
  end if;
  return new;
end;
$$;
