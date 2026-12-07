-- Ottimizzazioni suggerite dall'advisor di Supabase:
-- 1) le policy "for all" si sommavano a quelle di lettura su SELECT (doppia valutazione):
--    le separiamo in insert / update / delete;
-- 2) indici sulle chiavi esterne mancanti.

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('sedi',                 'sedi_scrivi',
        $q$oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('configurazione.gestisci'))$q$),
      ('ruoli',                'ruoli_scrivi',
        $q$oratorio_id = (select private.mio_oratorio()) and (select private.ha_permesso('ruoli.gestisci'))$q$),
      ('ruoli_permessi',       'ruoli_permessi_scrivi',
        $q$(select private.ha_permesso('ruoli.gestisci')) and exists (select 1 from public.ruoli r where r.id = ruolo_id and r.oratorio_id = (select private.mio_oratorio()))$q$),
      ('assegnazioni_ruolo',   'assegnazioni_scrivi',
        $q$(select private.ha_permesso('ruoli.gestisci')) and exists (select 1 from public.ruoli r where r.id = ruolo_id and r.oratorio_id = (select private.mio_oratorio()))$q$),
      ('famiglie_account',     'famiglie_account_staff',
        $q$(select private.ha_permesso('iscrizioni.gestisci'))$q$),
      ('contatti',             'contatti_scrivi',
        $q$(select private.e_mia_famiglia(famiglia_id)) or (select private.ha_permesso('iscrizioni.gestisci'))$q$),
      ('ragazzi',              'ragazzi_scrivi',
        $q$(select private.e_mia_famiglia(famiglia_id)) or (select private.ha_permesso('iscrizioni.gestisci'))$q$),
      ('ragazzi_dati_sanitari','sanitari_scrivi',
        $q$(select private.e_mio_ragazzo(ragazzo_id)) or (select private.ha_permesso('dati_sanitari.leggi'))$q$)
    ) as v(tabella, policy, cond)
  loop
    execute format('drop policy %I on public.%I', t.policy, t.tabella);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', t.policy || '_ins', t.tabella, t.cond);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', t.policy || '_upd', t.tabella, t.cond, t.cond);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', t.policy || '_del', t.tabella, t.cond);
  end loop;
end $$;

create index if not exists famiglie_created_by_idx on public.famiglie (created_by);
create index if not exists ragazzi_dati_sanitari_updated_by_idx on public.ragazzi_dati_sanitari (updated_by);
