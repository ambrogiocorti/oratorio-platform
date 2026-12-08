-- Test M2: pagamenti, ricevute, tessere, candidature animatori.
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
select f.id as fam_a from famiglie f where nome = 'Famiglia Rossi' \gset
select id as luca from ragazzi where nome = 'Luca' \gset

-- ---------- segreteria: pagamento, ricevuta, tessera ----------
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
select pg_temp.verifica((select dovuto = 110 + 45 - 30 and pagato = 0 from saldo_famiglia(:'fam_a', :'ed')),
  'saldo famiglia: Luca 110 + Sara 15 (45 - 30 sconto)');
insert into pagamenti (oratorio_id, famiglia_id, edizione_id, importo, metodo)
  select oratorio_id, :'fam_a', :'ed', 100, 'contanti' from famiglie where id = :'fam_a' returning id as pag1 \gset
insert into pagamenti (oratorio_id, famiglia_id, edizione_id, importo, metodo)
  select oratorio_id, :'fam_a', :'ed', 25, 'satispay' from famiglie where id = :'fam_a' returning id as pag2 \gset
select pg_temp.verifica((select da_pagare = 0 from saldo_famiglia(:'fam_a', :'ed')), 'saldo a zero dopo i pagamenti');
select pg_temp.verifica(emetti_ricevuta(:'pag1', 'Laura Rossi') = 1, 'prima ricevuta: numero 1');
select pg_temp.verifica(emetti_ricevuta(:'pag2') = 2, 'seconda ricevuta: numero 2');
select pg_temp.verifica(emetti_ricevuta(:'pag1') = 1, 'ricevuta già emessa: stesso numero');
select pg_temp.deve_fallire(format($q$update pagamenti set importo = 1 where id = %L$q$, :'pag1'),
  'pagamento con ricevuta: importo non modificabile');
update ragazzi set codice_tessera = ' 04a1b2c3 ' where id = :'luca';
select pg_temp.verifica((select codice_tessera = '04A1B2C3' from ragazzi where id = :'luca'), 'tessera abbinata (normalizzata)');
reset role;

-- ---------- genitore: vede i propri pagamenti, non tocca la tessera ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select count(*) = 2 from pagamenti), 'genitore: vede i propri pagamenti');
update ragazzi set codice_tessera = 'HACK' where id = :'luca';
select pg_temp.verifica((select codice_tessera = '04A1B2C3' from ragazzi where id = :'luca'), 'genitore: non cambia la tessera');
select pg_temp.deve_fallire(format($q$insert into pagamenti (oratorio_id, famiglia_id, importo, metodo)
  select oratorio_id, %L, 1000, 'contanti' from famiglie where id = %L$q$, :'fam_a', :'fam_a'),
  'genitore: non può registrare pagamenti');
select pg_temp.deve_fallire(format($q$select emetti_ricevuta(%L)$q$, :'pag1'), 'genitore: non emette ricevute');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f2');
select pg_temp.verifica((select count(*) = 0 from pagamenti), 'altro genitore: non vede pagamenti altrui');
reset role;

-- ---------- candidature animatori ----------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'ragazzo16@test.it', '{"nome":"Pietro","cognome":"Neri"}');
select pg_temp.come('00000000-0000-0000-0000-0000000000b1');
select pg_temp.deve_fallire(format($q$insert into candidature_animatori (edizione_id, profilo_id, nome, cognome, data_nascita, telefono)
  values (%L, auth.uid(), 'Pietro', 'Neri', current_date - interval '16 years', '333')$q$, :'ed'),
  'minorenne senza autorizzazione del genitore: rifiutata');
insert into candidature_animatori (edizione_id, profilo_id, nome, cognome, data_nascita, telefono,
  genitore_nome, genitore_telefono, autorizzazione_genitore, stato)
  values (:'ed', auth.uid(), 'Pietro', 'Neri', current_date - interval '16 years', '333', 'Paolo Neri', '334', true, 'approvata')
  returning id as cand \gset
select pg_temp.verifica((select stato = 'inviata' from candidature_animatori where id = :'cand'), 'candidato: non può auto-approvarsi');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000c0');
select approva_candidatura(:'cand');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000b1');
select pg_temp.verifica((select exists (select 1 from assegnazioni_ruolo a join ruoli r on r.id = a.ruolo_id
  where a.profilo_id = auth.uid() and r.codice = 'animatore')), 'candidatura approvata: ruolo animatore attivo');
select pg_temp.verifica((select count(*) = 0 from ragazzi_dati_sanitari), 'nuovo animatore: nessun dato sanitario');
reset role;
