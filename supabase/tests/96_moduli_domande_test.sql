-- Test: moduli con domande stile Google Forms.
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
update oratori set moduli_online = true;

select pg_temp.come('00000000-0000-0000-0000-00000000005e');
insert into moduli (oratorio_id, titolo, campi) values (:'orat', 'Iscrizione catechismo',
  '[{"id":"scuola","tipo":"breve","etichetta":"Scuola","obbligatorio":true},
    {"id":"sez","tipo":"titolo","etichetta":"Autorizzazioni"},
    {"id":"uscite","tipo":"si_no","etichetta":"Uscite","obbligatorio":true},
    {"id":"priv","tipo":"accetto","etichetta":"Ho letto l''informativa","obbligatorio":true},
    {"id":"note","tipo":"paragrafo","etichetta":"Note"}]') returning id as modulo \gset
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.deve_fallire(format($q$insert into moduli_firme (modulo_id, ragazzo_id, firmatario_nome, modo, risposte)
  values (%L, %L, 'Mario Rossi', 'online', '{"scuola":"Manzoni","uscite":true,"priv":false}')$q$, :'modulo', :'luca'),
  'informativa non spuntata: firma rifiutata');
select pg_temp.deve_fallire(format($q$insert into moduli_firme (modulo_id, ragazzo_id, firmatario_nome, modo, risposte)
  values (%L, %L, 'Mario Rossi', 'online', '{"scuola":"","uscite":true,"priv":true}')$q$, :'modulo', :'luca'),
  'risposta obbligatoria vuota: firma rifiutata');
insert into moduli_firme (modulo_id, ragazzo_id, firmatario_nome, modo, risposte)
  values (:'modulo', :'luca', 'Mario Rossi', 'online', '{"scuola":"Manzoni","uscite":false,"priv":true}') returning id as firma \gset
select pg_temp.verifica((select risposte->>'scuola' = 'Manzoni' and jsonb_array_length(campi_firmati) = 5 from moduli_firme where id = :'firma'),
  'risposte e domande salvate con la firma');
select pg_temp.deve_fallire(format($q$update moduli_firme set risposte = '{}' where id = %L$q$, :'firma'), 'le risposte firmate non si modificano');
reset role;

select pg_temp.come('00000000-0000-0000-0000-00000000005e');
update moduli set campi = campi || '[{"id":"tel","tipo":"breve","etichetta":"Telefono"}]' where id = :'modulo';
select pg_temp.verifica((select versione = 2 from moduli where id = :'modulo'), 'nuova domanda = nuova versione');
insert into moduli_firme (modulo_id, ragazzo_id, firmatario_nome, modo) values (:'modulo', :'luca', 'Anna Rossi', 'carta');
select pg_temp.verifica((select count(*) = 2 from moduli_firme where modulo_id = :'modulo'), 'su carta non servono le risposte online');
reset role;
