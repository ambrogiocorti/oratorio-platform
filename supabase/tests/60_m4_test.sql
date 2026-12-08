-- Test M4: bar, classifica dei capi fascia, catechismo.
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
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000ba', 'bar@test.it'),
  ('00000000-0000-0000-0000-0000000000ca', 'catechista@test.it');
select private.nomina_ruolo('bar@test.it', 'barista');
select private.nomina_ruolo('catechista@test.it', 'catechista');

-- ================= BAR =================
select pg_temp.come('00000000-0000-0000-0000-00000000000d');  -- don: listino
insert into bar_prodotti (oratorio_id, nome, prezzo) values (:'orat', 'Ghiacciolo', 1.00) returning id as ghiacciolo \gset
insert into bar_prodotti (oratorio_id, nome, prezzo) values (:'orat', 'Panino', 2.50) returning id as panino \gset
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000ba');  -- barista
select pg_temp.deve_fallire(format($q$insert into bar_prodotti (oratorio_id, nome, prezzo) values (%L, 'X', 1)$q$, :'orat'), 'barista: non cambia il listino');
select pg_temp.verifica((select nome = 'Luca' and saldo = 0 from bar_trova('04a1b2c3')), 'barista: trova il ragazzo dalla tessera');
select pg_temp.deve_fallire(format($q$select bar_vendi(%L, '[{"prodotto_id":"%s"}]')$q$, :'luca', :'ghiacciolo'), 'credito insufficiente: vendita rifiutata');
select pg_temp.verifica((select count(*) = 0 from ragazzi), 'barista: nessuna anagrafica');
select pg_temp.deve_fallire(format($q$select bar_ricarica(%L, 10, 'contanti')$q$, :'luca'), 'barista: non ricarica');
reset role;

select pg_temp.come('00000000-0000-0000-0000-00000000005e');  -- segreteria: ricarica
select pg_temp.verifica((select bar_ricarica(:'luca', 10, 'contanti') = 10), 'segreteria: ricarica 10 euro');
select pg_temp.verifica((select count(*) = 1 from pagamenti where causale like 'Bar:%'), 'ricarica registrata anche nei pagamenti');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f1');  -- genitore: limite 3 euro al giorno
update ragazzi set bar_limite_giornaliero = 3 where id = :'luca';
select pg_temp.deve_fallire(format($q$insert into bar_movimenti (ragazzo_id, tipo, importo) values (%L, 'ricarica', 100)$q$, :'luca'), 'genitore: non si ricarica da solo');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000ba');
select pg_temp.verifica((select bar_vendi(:'luca', format('[{"prodotto_id":"%s","quantita":2}]', :'ghiacciolo')::jsonb) = 8), 'vendita: 2 ghiaccioli, restano 8 euro');
select pg_temp.deve_fallire(format($q$select bar_vendi(%L, '[{"prodotto_id":"%s"}]')$q$, :'luca', :'panino'), 'limite giornaliero del genitore rispettato');
select pg_temp.verifica((select count(*) = 1 from bar_movimenti), 'barista: vede solo le proprie vendite di oggi');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select saldo = 8 and speso_oggi = 2 and limite = 3 from bar_situazione(:'luca')), 'genitore: vede saldo, spesa e limite');
select pg_temp.verifica((select count(*) = 2 from bar_movimenti), 'genitore: vede i movimenti del figlio');
update ragazzi set bar_bloccato = true where id = :'luca';
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000ba');
select pg_temp.deve_fallire(format($q$select bar_vendi(%L, '[{"prodotto_id":"%s"}]')$q$, :'luca', :'ghiacciolo'), 'bar bloccato dai genitori');
reset role;

-- ================= CLASSIFICA =================
select id as tr from tribu where nome = 'Apache' \gset
select pg_temp.come('00000000-0000-0000-0000-0000000000cf');  -- capo fascia
insert into punteggi (tribu_id, tipo_gioco, posizione, punti, nota) values (:'tr', 'giocone', 1, 100, 'Caccia al tesoro');
insert into punteggi (tribu_id, tipo_gioco, punti, nota) values (:'tr', 'altro', -20, 'Penalità ritardo');
select pg_temp.verifica((select sum(punti) = 80 from punteggi), 'capo fascia: inserisce punti e penalità');
select pg_temp.verifica((select inserito_da = auth.uid() from punteggi limit 1), 'punti tracciati con chi li inserisce');
select pg_temp.deve_fallire(format($q$insert into punteggi (tribu_id, punti, nota) values (%L, 10, '')$q$, :'tr'), 'nota obbligatoria');
reset role;
select pg_temp.come('00000000-0000-0000-0000-00000000000d');  -- don
select pg_temp.verifica((select count(*) = 0 from punteggi), 'don: non vede la classifica');
select pg_temp.deve_fallire(format($q$insert into punteggi (tribu_id, punti, nota) values (%L, 10, 'x')$q$, :'tr'), 'don: non inserisce punti');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select count(*) = 0 from punteggi), 'genitore: non vede la classifica');
select pg_temp.verifica((select count(*) = 0 from autori_punteggi()), 'genitore: nessun autore');
reset role;
-- un capo fascia di un'altra fascia non può dare punti a questa tribù
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c2', 'capof2@test.it');
insert into assegnazioni_ruolo (profilo_id, ruolo_id, fascia_id)
  select '00000000-0000-0000-0000-0000000000c2', r.id, f.id from ruoli r, fasce f where r.codice = 'capo_fascia' and f.nome = 'Medie';
select pg_temp.come('00000000-0000-0000-0000-0000000000c2');
select pg_temp.verifica((select count(*) = 2 from punteggi), 'capo fascia: vede la classifica');
select pg_temp.verifica((select count(*) = 1 from autori_punteggi()), 'capo fascia: vede chi ha inserito i punti (solo il nome)');
select pg_temp.deve_fallire(format($q$insert into punteggi (tribu_id, punti, nota) values (%L, 10, 'x')$q$, :'tr'), 'capo fascia di un''altra fascia: niente punti');
reset role;

-- ================= CATECHISMO =================
select pg_temp.come('00000000-0000-0000-0000-00000000005e');  -- segreteria (catechismo.gestisci)
insert into cat_gruppi (oratorio_id, anno_pastorale, nome, classe) values (:'orat', '2026/27', '4ª elementare', 4) returning id as gr \gset
insert into cat_catechisti (gruppo_id, profilo_id) values (:'gr', '00000000-0000-0000-0000-0000000000ca');
insert into eventi (oratorio_id, titolo, inizio, prezzo, posti) values (:'orat', 'Ritiro di Avvento', now() + interval '10 days', 15, 1) returning id as ev \gset
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f1');  -- genitore iscrive Luca
insert into cat_iscritti (gruppo_id, ragazzo_id, scuola, stato) values (:'gr', :'luca', 'Primaria Manzoni', 'confermata');
select pg_temp.verifica((select stato = 'richiesta' from cat_iscritti), 'genitore: iscrizione al catechismo da confermare');
insert into eventi_iscrizioni (evento_id, ragazzo_id) values (:'ev', :'luca');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f2');
select id as marco from ragazzi where nome = 'Marco' \gset
select pg_temp.deve_fallire(format($q$insert into eventi_iscrizioni (evento_id, ragazzo_id) values (%L, %L)$q$, :'ev', :'marco'), 'evento pieno: iscrizione rifiutata');
select pg_temp.deve_fallire(format($q$insert into cat_iscritti (gruppo_id, ragazzo_id) values (%L, %L)$q$, :'gr', :'luca'), 'genitore: non iscrive figli di altri');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000ca');  -- catechista
select pg_temp.verifica((select count(*) = 1 from ragazzi where nome = 'Luca'), 'catechista: vede i ragazzi del suo gruppo');
select pg_temp.verifica((select count(*) = 0 from ragazzi_dati_sanitari), 'catechista: nessun dato sanitario');
select pg_temp.verifica((select count(*) = 0 from contatti), 'catechista: nessun contatto dei genitori');
insert into cat_incontri (gruppo_id, data, argomento) values (:'gr', current_date, 'Il Natale') returning id as inc \gset
insert into cat_presenze (incontro_id, ragazzo_id) values (:'inc', :'luca');
select pg_temp.verifica((select count(*) = 1 from eventi_iscrizioni), 'catechista: vede chi dei suoi va al ritiro');
reset role;
