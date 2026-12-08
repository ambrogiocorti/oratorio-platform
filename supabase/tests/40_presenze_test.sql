-- Test M3: tribù, presenze, uscite anticipate, pasti.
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

select id as ed from edizioni limit 1 \gset
select id as s1 from settimane where numero = 1 \gset
select id as luca from ragazzi where nome = 'Luca' \gset
select id as isc_luca from iscrizioni where ragazzo_id = :'luca' \gset
select id as fascia from fasce where nome = '3ª-4ª-5ª elementare' \gset
-- la settimana 1 diventa "oggi" per i test sui pasti
update settimane set data_inizio = current_date - 1, data_fine = current_date + 3 where id = :'s1';
update iscrizioni_settimane set stato = 'confermata' where iscrizione_id = :'isc_luca';

-- ---------- coordinatore: tribù ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000c0');
insert into tribu (edizione_id, fascia_id, squadra, nome) values (:'ed', :'fascia', 'rossi', 'Apache') returning id as tr \gset
insert into tribu_ragazzi (tribu_id, iscrizione_id) values (:'tr', :'isc_luca');
insert into tribu_animatori (tribu_id, settimana_id, profilo_id, incarico)
  values (:'tr', :'s1', '00000000-0000-0000-0000-0000000000b1', 'capo tribù');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000c0');
select pg_temp.verifica((select count(*) = 0 from contatti), 'coordinatore: non vede i telefoni dei genitori');
reset role;
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
select pg_temp.verifica((select count(*) > 0 from contatti), 'segreteria: vede i contatti');
reset role;

-- ---------- genitore: vede la tribù del figlio ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select t.nome = 'Apache' from tribu_ragazzi tr join tribu t on t.id = tr.tribu_id), 'genitore: vede la tribù del figlio');
select pg_temp.deve_fallire(format($q$insert into presenze (ragazzo_id) values (%L)$q$, :'luca'), 'genitore: non registra presenze');
reset role;

-- ---------- animatore e capo tribù: niente presenze (le prende la segreteria all'ingresso) ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000b1');
select pg_temp.deve_fallire(format($q$insert into presenze (ragazzo_id) values (%L)$q$, :'luca'), 'animatore: non registra presenze');
reset role;

-- ---------- ingresso: ingresso e uscita anticipata ----------
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'ingresso@test.it');
select private.nomina_ruolo('ingresso@test.it', 'ingresso');
select pg_temp.come('00000000-0000-0000-0000-0000000000e1');
select pg_temp.verifica((select id = :'luca'::uuid from ragazzi where codice_tessera = '04A1B2C3'), 'ingresso: trova il ragazzo dalla tessera');
select pg_temp.verifica((select count(*) = 0 from contatti), 'ingresso: niente telefoni dei genitori');
select pg_temp.verifica((select count(*) = 0 from ragazzi_dati_sanitari), 'ingresso: nessun dato sanitario');
insert into presenze (ragazzo_id) values (:'luca') returning id as pres \gset
select pg_temp.deve_fallire(format($q$insert into presenze (ragazzo_id) values (%L)$q$, :'luca'), 'doppio ingresso nello stesso giorno: rifiutato');
select pg_temp.deve_fallire(format($q$update presenze set uscita_anticipata_at = now() where id = %L$q$, :'pres'),
  'uscita anticipata senza indicare chi ritira: rifiutata');
select pg_temp.verifica((select count(*) >= 1 from delegati_ritiro(:'luca')), 'ingresso: vede chi può ritirare (solo nomi)');
update presenze set uscita_anticipata_at = now(), ritirato_da = 'Laura Rossi (madre)' where id = :'pres';
select pg_temp.verifica((select uscita_registrata_da = '00000000-0000-0000-0000-0000000000e1'::uuid from presenze where id = :'pres'),
  'uscita anticipata registrata con autore');
select pg_temp.verifica((select count(*) = 0 from pasti_del_giorno()), 'ingresso: non vede i pasti');
reset role;

-- ---------- cuoco: pasti e solo allergie ----------
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'cuoco@test.it');
select private.nomina_ruolo('cuoco@test.it', 'cuoco');
select pg_temp.come('00000000-0000-0000-0000-0000000000c1');
select pg_temp.verifica((select presenti = 1 and pranzo = 'pasta' from pasti_del_giorno() where fascia = '3ª-4ª-5ª elementare'),
  'cuoco: conteggio pasti per fascia');
select pg_temp.verifica((select allergie = 'arachidi' and presente from esigenze_alimentari()), 'cuoco: vede le allergie di chi mangia');
select pg_temp.verifica((select count(*) = 0 from ragazzi_dati_sanitari), 'cuoco: nessun altro dato sanitario');
select pg_temp.verifica((select count(*) = 0 from ragazzi), 'cuoco: nessuna anagrafica');
reset role;
