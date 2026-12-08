-- Test M1: configurazione dell'estate, iscrizioni, costi, lista d'attesa.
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

-- ---------- il don configura l'estate ----------
select pg_temp.come('00000000-0000-0000-0000-00000000000d');
insert into edizioni (oratorio_id, anno, nome, stato)
  select id, 2027, 'Oratorio estivo 2027', 'aperta' from oratori returning id as ed \gset
insert into settimane (edizione_id, numero, nome, data_inizio, data_fine, capienza, piedibus_attivo) values
  (:'ed', 1, '1ª settimana', '2027-06-14', '2027-06-18', 2, true),
  (:'ed', 2, '2ª settimana', '2027-06-21', '2027-06-25', null, false),
  (:'ed', 6, 'Settembre',    '2027-09-06', '2027-09-10', null, false);
select id as s1 from settimane where numero = 1 \gset
select id as s2 from settimane where numero = 2 \gset
insert into fasce (edizione_id, nome, classe_min, classe_max, pranzo, ordine) values
  (:'ed', '1ª-2ª elementare', 1, 2, 'pasta', 1),
  (:'ed', '3ª-4ª-5ª elementare', 3, 5, 'pasta', 2),
  (:'ed', 'Medie', 6, 8, 'sacco', 3);
insert into attivita (settimana_id, tipo, titolo, data, prezzo) values (:'s1', 'gita', 'Gardaland', '2027-06-17', 35)
  returning id as gita \gset
reset role;

-- ---------- il coordinatore non può configurare ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000c0');
update edizioni set prezzo_settimana = 1;
reset role;
select pg_temp.verifica((select prezzo_settimana = 45 from edizioni), 'coordinatore: non cambia i prezzi');

-- ---------- genitore A: due figli ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select id as fam_a from famiglie limit 1 \gset
select id as luca from ragazzi where nome = 'Luca' \gset
insert into ragazzi (famiglia_id, nome, cognome, sesso, data_nascita, classe)
  values (:'fam_a', 'Sara', 'Rossi', 'F', '2019-05-01', 2) returning id as sara \gset

insert into iscrizioni (edizione_id, ragazzo_id, stato, consensi)
  values (:'ed', :'luca', 'confermata', '{"privacy":true}') returning id as isc_luca \gset
select pg_temp.verifica((select stato = 'richiesta' from iscrizioni where id = :'isc_luca'), 'il genitore non può auto-confermarsi');
select pg_temp.verifica((select f.nome = '3ª-4ª-5ª elementare' from iscrizioni i join fasce f on f.id = i.fascia_id where i.id = :'isc_luca'),
  'fascia assegnata in automatico dalla classe');
insert into iscrizioni_settimane (iscrizione_id, settimana_id, piedibus) values (:'isc_luca', :'s1', true);
insert into iscrizioni_settimane (iscrizione_id, settimana_id, mezza_giornata) values (:'isc_luca', :'s2', true);
insert into iscrizioni_attivita (iscrizione_id, attivita_id) values (:'isc_luca', :'gita');
select pg_temp.deve_fallire(format($q$insert into iscrizioni_settimane (iscrizione_id, settimana_id, piedibus)
  select %L, id, true from settimane where numero = 6$q$, :'isc_luca'), 'piedibus non attivo: rifiutato');

select pg_temp.verifica((select totale = 45 + 30 + 35 and sconto = 0 from costo_iscrizione(:'isc_luca')),
  'costo primo figlio: 45 + 30 (mezza) + 35 (gita) = 110');

insert into iscrizioni (edizione_id, ragazzo_id) values (:'ed', :'sara') returning id as isc_sara \gset
insert into iscrizioni_settimane (iscrizione_id, settimana_id) values (:'isc_sara', :'s1'), (:'isc_sara', :'s2');
select pg_temp.verifica((select totale = 90 - 30 and sconto = 30 from costo_iscrizione(:'isc_sara')),
  'costo secondo figlio: 90 - 30 di sconto fratelli = 60');
select pg_temp.verifica((select f.nome = '1ª-2ª elementare' from iscrizioni i join fasce f on f.id = i.fascia_id where i.id = :'isc_sara'),
  'fascia 1ª-2ª per Sara');
reset role;

-- ---------- capienza: settimana 1 ha 2 posti, sono pieni ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000f2');
select crea_mia_famiglia('Famiglia Verdi') as fam_b \gset
insert into ragazzi (famiglia_id, nome, cognome, sesso, data_nascita, classe)
  values (:'fam_b', 'Marco', 'Verdi', 'M', '2015-01-01', 6) returning id as marco \gset
insert into iscrizioni (edizione_id, ragazzo_id) values (:'ed', :'marco') returning id as isc_marco \gset
insert into iscrizioni_settimane (iscrizione_id, settimana_id) values (:'isc_marco', :'s1');
select pg_temp.verifica((select stato = 'in_attesa' from iscrizioni_settimane where iscrizione_id = :'isc_marco'),
  'settimana piena: lista d''attesa');
select pg_temp.verifica((select count(*) = 1 from iscrizioni), 'altro genitore: vede solo le proprie iscrizioni');
select pg_temp.verifica((select totale = 0 from costo_iscrizione(:'isc_marco')), 'in lista d''attesa non si paga');
reset role;

-- ---------- segreteria conferma e blocca ----------
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
update iscrizioni set stato = 'confermata' where id = :'isc_luca';
select pg_temp.verifica((select confermata_da is not null from iscrizioni where id = :'isc_luca'), 'segreteria: conferma registrata con autore');
update settimane set bloccata = true where id = :'s2';
select pg_temp.verifica((select bloccata from settimane where id = :'s2'), 'segreteria: può bloccare una settimana');
select pg_temp.deve_fallire(format($q$update settimane set capienza = 999 where id = %L$q$, :'s2'), 'segreteria: non può cambiare la capienza');
reset role;

-- ---------- genitore A dopo conferma/blocco ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.deve_fallire(format($q$delete from iscrizioni_settimane where iscrizione_id = %L$q$, :'isc_luca'),
  'iscrizione confermata: il genitore non toglie settimane');
select pg_temp.deve_fallire(format($q$delete from iscrizioni_settimane where iscrizione_id = %L and settimana_id = %L$q$, :'isc_sara', :'s2'),
  'settimana bloccata: il genitore non la toglie');
delete from iscrizioni_settimane where iscrizione_id = :'isc_sara' and settimana_id = :'s1';
select pg_temp.verifica((select count(*) = 1 from iscrizioni_settimane where iscrizione_id = :'isc_sara'),
  'settimana aperta: il genitore può toglierla');
reset role;

-- ---------- iscrizioni chiuse ----------
update edizioni set stato = 'chiusa';
select pg_temp.come('00000000-0000-0000-0000-0000000000f2');
insert into ragazzi (famiglia_id, nome, cognome, sesso, data_nascita, classe)
  values (:'fam_b', 'Anna', 'Verdi', 'F', '2018-01-01', 3) returning id as anna \gset
select pg_temp.deve_fallire(format($q$insert into iscrizioni (edizione_id, ragazzo_id) values (%L, %L)$q$, :'ed', :'anna'),
  'estate chiusa: niente nuove iscrizioni online');
reset role;
update edizioni set stato = 'aperta';
