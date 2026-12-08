-- Test M6: moduli firmati, attestazioni.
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

select id as luca from ragazzi where nome = 'Luca' \gset
select id as orat from oratori limit 1 \gset

select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.deve_fallire(format($q$insert into moduli (oratorio_id, titolo, testo) values (%L, 'x', 'y')$q$, :'orat'), 'genitore: non crea moduli');
reset role;

select pg_temp.come('00000000-0000-0000-0000-00000000005e');  -- segreteria
insert into moduli (oratorio_id, titolo, testo, obbligatorio) values (:'orat', 'Patto educativo', 'Testo v1', true) returning id as modulo \gset
reset role;

-- firma online non ancora attivata
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select count(*) = 1 from moduli), 'genitore: vede i moduli');
select pg_temp.deve_fallire(format($q$insert into moduli_firme (modulo_id, ragazzo_id, firmatario_nome, modo) values (%L, %L, 'Mario Rossi', 'online')$q$, :'modulo', :'luca'),
  'firma online rifiutata finché non è attivata');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.deve_fallire('select imposta_moduli_online(true)', 'genitore: non attiva la firma online');
reset role;
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
select imposta_moduli_online(true);
select pg_temp.verifica((select moduli_online from dati_ente()), 'segreteria: attiva la firma online');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
insert into moduli_firme (modulo_id, ragazzo_id, firmatario_nome, modo, testo_firmato, titolo_firmato, versione)
  values (:'modulo', :'luca', 'Mario Rossi', 'online', 'testo falso', 'x', 99) returning id as firma \gset
select pg_temp.verifica((select testo_firmato = 'Testo v1' and versione = 1 and firmatario_profilo = auth.uid() from moduli_firme where id = :'firma'),
  'il testo firmato è quello vero del modulo, con chi ha firmato');
select pg_temp.deve_fallire(format($q$update moduli_firme set testo_firmato = 'altro' where id = %L$q$, :'firma'), 'una firma non si modifica');
select pg_temp.deve_fallire(format($q$insert into moduli_firme (modulo_id, ragazzo_id, firmatario_nome, modo) values (%L, %L, 'Mario Rossi', 'carta')$q$, :'modulo', :'luca'),
  'genitore: non registra firme su carta');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f2');
select pg_temp.verifica((select count(*) = 0 from moduli_firme), 'altro genitore: non vede le firme altrui');
select pg_temp.deve_fallire(format($q$insert into moduli_firme (modulo_id, ragazzo_id, firmatario_nome, modo) values (%L, %L, 'X', 'online')$q$, :'modulo', :'luca'),
  'altro genitore: non firma per figli altrui');
reset role;

select pg_temp.come('00000000-0000-0000-0000-00000000005e');
update moduli set testo = 'Testo v2' where id = :'modulo';
select pg_temp.verifica((select versione = 2 from moduli where id = :'modulo'), 'nuovo testo = nuova versione');
insert into moduli_firme (modulo_id, ragazzo_id, firmatario_nome, modo) values (:'modulo', :'luca', 'Anna Rossi', 'carta');
select pg_temp.verifica((select count(*) = 2 and bool_or(modo = 'carta' and versione = 2 and registrata_da = auth.uid()) from moduli_firme),
  'segreteria: registra la firma su carta della nuova versione');
update moduli_firme set revocata_at = now() where id = :'firma';
select pg_temp.verifica((select revocata_at is not null from moduli_firme where id = :'firma'), 'segreteria: revoca una firma');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000a1');  -- animatore
select pg_temp.verifica((select count(*) = 0 from moduli_firme), 'animatore: nessuna firma');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select moduli_online from dati_ente()), 'genitore: sa se la firma online è attiva');
reset role;
