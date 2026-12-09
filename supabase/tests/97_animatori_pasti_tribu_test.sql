-- Test: pasti divisi per tribù e candidature animatori solo dalla 1ª superiore.
\set QUIET on
create function pg_temp.come(p_uid text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p_uid, false); execute 'set role authenticated'; end $$;
create function pg_temp.verifica(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'TEST FALLITO: %', msg; end if; raise notice 'ok - %', msg; end $$;
create function pg_temp.deve_fallire(sql text, msg text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then raise notice 'ok - %', msg; return; end;
  raise exception 'TEST FALLITO (doveva dare errore): %', msg;
end $$;
select (now() at time zone 'Europe/Rome')::date as oggi \gset
select id as ed, anno from edizioni order by anno desc limit 1 \gset

-- ---------- pasti per tribù ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000c1');  -- cuoco
select pg_temp.verifica((select sum(iscritti) from pasti_per_tribu(:'oggi')) = (select sum(iscritti) from pasti_del_giorno(:'oggi')),
  'cuoco: le porzioni per tribù tornano con il totale per fascia');
select pg_temp.verifica((select count(*) = 1 from pasti_per_tribu(:'oggi') where tribu = 'Apache' and in_bianco = 1),
  'cuoco: Luca (in bianco) è contato nella sua tribù');
select pg_temp.verifica((select tribu = 'Apache' from esigenze_alimentari(:'oggi') where nome = 'Luca'),
  'cuoco: nell''elenco esigenze c''è la tribù');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000e1');  -- ingresso
select pg_temp.verifica((select count(*) = 0 from pasti_per_tribu(:'oggi')), 'ingresso: non vede i pasti');
reset role;

-- ---------- candidature: solo dalla 1ª superiore ----------
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b2', 'medie@test.it');
select pg_temp.come('00000000-0000-0000-0000-0000000000b2');
select pg_temp.deve_fallire(format($q$insert into candidature_animatori (edizione_id, profilo_id, nome, cognome, data_nascita, telefono,
  genitore_nome, genitore_telefono, autorizzazione_genitore) values (%L, auth.uid(), 'Ugo', 'Medie', make_date(%s - 14, 3, 1), '333', 'P', '3', true)$q$, :'ed', :anno),
  'ragazzo di 3ª media: candidatura rifiutata');
insert into candidature_animatori (edizione_id, profilo_id, nome, cognome, data_nascita, telefono, genitore_nome, genitore_telefono, autorizzazione_genitore)
  values (:'ed', auth.uid(), 'Ugo', 'Superiori', make_date(:anno - 15, 12, 31), '333', 'P', '3', true);
select pg_temp.verifica((select count(*) = 1 from candidature_animatori where profilo_id = auth.uid()), 'ragazzo di 1ª superiore: candidatura accettata');
reset role;
