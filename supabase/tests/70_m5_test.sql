-- Test M5: bacheca avvisi, emergenza, diete e "in bianco", deleghe.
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
select famiglia_id as fam from ragazzi where nome = 'Luca' \gset
select id as orat from oratori limit 1 \gset
select (now() at time zone 'Europe/Rome')::date as oggi \gset
select (now() at time zone 'Europe/Rome')::date + 1 as domani \gset
-- la settimana di Luca torna a comprendere oggi (il test 50 l'aveva spostata)
select set_config('request.jwt.claim.sub', '', false);
update settimane set data_inizio = :'oggi'::date - 1, data_fine = :'oggi'::date + 3
  where id in (select x.settimana_id from iscrizioni_settimane x join iscrizioni i on i.id = x.iscrizione_id
               where i.ragazzo_id = :'luca' and x.stato = 'confermata');

-- ================= DELEGHE =================
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.deve_fallire(format($q$insert into contatti (famiglia_id, relazione, nome, cognome, telefono, delegato_ritiro)
  values (%L, 'delegato', 'Nonna', 'Pina', '333', true)$q$, :'fam'), 'delegato senza data di nascita rifiutato');
insert into contatti (famiglia_id, relazione, nome, cognome, telefono, data_nascita, delegato_ritiro)
  values (:'fam', 'delegato', 'Nonna', 'Pina', '3331112222', '1950-03-04', true);
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000e1');  -- ingresso
select pg_temp.verifica((select data_nascita = '1950-03-04' from delegati_ritiro(:'luca') where nome = 'Nonna'),
  'ingresso: vede la data di nascita del delegato per riconoscerlo');
reset role;

-- ================= EMERGENZA =================
select pg_temp.come('00000000-0000-0000-0000-0000000000a1');  -- animatore
select pg_temp.deve_fallire(format($q$select * from contatti_emergenza(%L)$q$, :'luca'), 'animatore: niente pulsante emergenza');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000e1');  -- ingresso
select pg_temp.deve_fallire(format($q$select * from contatti_emergenza(%L)$q$, :'luca'), 'ingresso: niente pulsante emergenza');
reset role;
select pg_temp.come('00000000-0000-0000-0000-00000000005e');  -- segreteria
select pg_temp.verifica((select count(*) >= 2 and bool_or(telefono = '3331112222') from contatti_emergenza(:'luca', 'febbre')),
  'segreteria: telefoni di genitori e delegati');
select pg_temp.verifica((select count(*) = 1 and max(motivo) = 'febbre' from registro_emergenze), 'emergenza registrata con il motivo');
select pg_temp.deve_fallire($q$insert into registro_emergenze (ragazzo_id) select id from ragazzi limit 1$q$, 'registro emergenze non modificabile a mano');
reset role;
select pg_temp.come('00000000-0000-0000-0000-00000000000d');  -- don
select pg_temp.verifica((select count(*) >= 2 from contatti_emergenza(:'luca')), 'don: pulsante emergenza');
reset role;

-- ================= DIETE E BIANCO =================
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
update ragazzi_dati_sanitari set senza_glutine = true where ragazzo_id = :'luca';
insert into pasti_bianco (ragazzo_id, data) values (:'luca', :'domani');
reset role;
update oratori set bianco_entro = '00:00';   -- oggi ormai è tardi
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.deve_fallire(format($q$insert into pasti_bianco (ragazzo_id, data) values (%L, %L)$q$, :'luca', :'oggi'),
  'genitore: bianco per oggi dopo l''orario limite rifiutato');
reset role;
update oratori set bianco_entro = '23:59:59';
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
insert into pasti_bianco (ragazzo_id, data) values (:'luca', :'oggi');
select pg_temp.verifica((select count(*) = 2 from pasti_bianco), 'genitore: bianco per oggi prima dell''orario e per domani');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f2');
select pg_temp.deve_fallire(format($q$insert into pasti_bianco (ragazzo_id, data) values (%L, %L)$q$, :'luca', :'domani'),
  'altro genitore: non chiede il bianco per figli altrui');
select pg_temp.verifica((select count(*) = 0 from pasti_bianco), 'altro genitore: non vede le richieste altrui');
reset role;
update oratori set bianco_entro = '00:00';
select pg_temp.come('00000000-0000-0000-0000-00000000005e');  -- la segreteria può sempre
delete from pasti_bianco where ragazzo_id = :'luca' and data = :'oggi';
insert into pasti_bianco (ragazzo_id, data) values (:'luca', :'oggi');
select pg_temp.verifica((select count(*) = 2 from pasti_bianco), 'segreteria: gestisce il bianco anche dopo l''orario');
reset role;
update oratori set bianco_entro = '09:30';
select pg_temp.come('00000000-0000-0000-0000-0000000000c1');  -- cuoco
select pg_temp.verifica((select senza_glutine and in_bianco from esigenze_alimentari(:'oggi') where nome = 'Luca'),
  'cuoco: vede dieta senza glutine e bianco del giorno');
select pg_temp.verifica((select sum(senza_glutine) = 1 and sum(in_bianco) = 1 from pasti_del_giorno(:'oggi')),
  'cuoco: conteggi diete per fascia');
select pg_temp.verifica((select count(*) = 0 from ragazzi_dati_sanitari), 'cuoco: ancora nessun dato sanitario diretto');
reset role;

-- ================= BACHECA =================
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.deve_fallire(format($q$insert into avvisi (oratorio_id, titolo) values (%L, 'x')$q$, :'orat'), 'genitore: non pubblica avvisi');
reset role;
select pg_temp.come('00000000-0000-0000-0000-00000000005e');  -- segreteria pubblica
insert into avvisi (oratorio_id, titolo, testo, destinatari, richiede_conferma)
  values (:'orat', 'Gita a Gardaland', 'Partenza alle 8', 'famiglie', true) returning id as av_fam \gset
insert into avvisi (oratorio_id, titolo, destinatari) values (:'orat', 'Riunione animatori', 'staff') returning id as av_staff \gset
select id as medie from fasce where nome = 'Medie' \gset
insert into avvisi (oratorio_id, titolo, destinatari, fascia_id) values (:'orat', 'Solo medie', 'famiglie', :'medie');
insert into avvisi (oratorio_id, titolo, destinatari, visibile_fino) values (:'orat', 'Scaduto', 'tutti', current_date - 1);
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f1');  -- genitore di Luca (elementari)
select pg_temp.verifica((select array_agg(titolo order by titolo) = '{"Gita a Gardaland"}' from avvisi),
  'genitore: vede solo gli avvisi per le famiglie della sua fascia, non scaduti');
insert into avvisi_letture (avviso_id) values (:'av_fam');
select pg_temp.deve_fallire(format($q$insert into avvisi_letture (avviso_id) values (%L)$q$, :'av_staff'), 'genitore: non conferma avvisi non suoi');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000a1');  -- animatore
select pg_temp.verifica((select array_agg(titolo) = '{"Riunione animatori"}' from avvisi), 'animatore: vede gli avvisi per lo staff');
select pg_temp.verifica((select count(*) = 0 from avviso_letture(:'av_fam')), 'animatore: non vede chi ha letto');
reset role;
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
select pg_temp.verifica((select count(*) = 4 from avvisi), 'segreteria: vede tutti gli avvisi, anche scaduti');
select pg_temp.verifica((select count(*) filter (where letto_at is not null) = 1
                          and bool_or(profilo_id = '00000000-0000-0000-0000-0000000000f1' and letto_at is not null)
                          and not bool_or(profilo_id = '00000000-0000-0000-0000-0000000000a1')
                         from avviso_letture(:'av_fam')),
  'segreteria: vede chi ha confermato la lettura, solo tra i destinatari');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select canale_whatsapp is null from canali_oratorio()), 'genitore: legge i canali dell''oratorio');
reset role;
