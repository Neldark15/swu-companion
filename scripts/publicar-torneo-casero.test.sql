-- Prueba de integración en PostgreSQL con el esquema Holocron y una cuenta admin.
-- La transacción descarta incluso las publicaciones de prueba que sí se aceptan.
begin;
do $prueba$
declare
  actor uuid;
  otro uuid;
  denegado boolean := false;
  id_local text := 'prueba-casero-' || gen_random_uuid();
  nombre_c text := 'Invitado ' || id_local;
  codigo text := 'CAS-' || upper(substr(md5(id_local),1,12));
  acta jsonb;
  invalida jsonb;
  respuesta jsonb;
  evento uuid;
begin
  if has_function_privilege('anon','public.publicar_torneo_casero(jsonb)','execute')
      or not has_function_privilege('authenticated','public.publicar_torneo_casero(jsonb)','execute') then
    raise exception 'Permisos incorrectos';
  end if;
  select id into strict actor from public.profiles where role='admin' limit 1;
  acta := jsonb_build_object('id',id_local,'name',id_local,'status','finished','format','premier',
    'matchType','bo3','createdAt',1795226400000,'maxRounds',2,
    'players',jsonb_build_array(
      jsonb_build_object('id','a','name','Vinculado','supabaseUserId',actor,'points',999),
      jsonb_build_object('id','b','name','Invitado B'),
      jsonb_build_object('id','c','name',nombre_c)),
    'rounds','[
      {"number":1,"completed":true,"pairings":[
        {"player1Id":"a","player2Id":"b","result":{"winnerId":"a","score":[2,1]}},
        {"player1Id":"c","player2Id":null,"result":{"winnerId":"c","score":[2,0]}}]},
      {"number":2,"completed":true,"pairings":[
        {"player1Id":"a","player2Id":"c","result":{"winnerId":null,"score":[1,1]}},
        {"player1Id":"b","player2Id":null,"result":{"winnerId":"b","score":[2,0]}}]}]'::jsonb);
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{}',true);
  if public.publicar_torneo_casero(acta)->'ok' is distinct from 'false'::jsonb then
    raise exception 'Se permitió publicar sin sesión';
  end if;
  for otro in select id from public.profiles where id<>actor loop
    perform set_config('request.jwt.claim.sub',otro::text,true);
    if public.puede_operar_torneo() is not true then
      denegado := public.publicar_torneo_casero(acta)->'ok' = 'false'::jsonb;
      exit;
    end if;
  end loop;
  if denegado is not true then raise exception 'Se requiere un usuario sin permisos de operador'; end if;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  -- Un error en el último cruce revierte también las primeras rondas.
  invalida := jsonb_set(acta,'{rounds,1,pairings,1,result,score}','[0,2]');
  if public.publicar_torneo_casero(invalida)->'ok' is distinct from 'false'::jsonb
      or exists (select 1 from public.official_events where code=codigo) then
    raise exception 'El acta inválida se guardó parcialmente';
  end if;
  invalida := jsonb_set(acta,'{rounds,1,pairings,1}',acta#>'{rounds,1,pairings,0}');
  if public.publicar_torneo_casero(invalida)->'ok' is distinct from 'false'::jsonb then
    raise exception 'Jugador repetido en una ronda';
  end if;
  invalida := jsonb_set(acta,'{status}','"active"');
  if public.publicar_torneo_casero(invalida)->'ok' is distinct from 'false'::jsonb then
    raise exception 'Publicó un torneo en curso';
  end if;

  respuesta := public.publicar_torneo_casero(acta);
  if respuesta is distinct from jsonb_build_object('ok',true,'code',codigo) then
    raise exception 'Falló la publicación: %',respuesta;
  end if;
  select id into strict evento from public.official_events where code=codigo and organizer_id=actor
    and fuente='casero' and status='finished' and premios_en is not null
    and date=to_timestamp(1795226400) and max_rounds=2 and current_round=2;
  if (select count(*) from public.tournament_rounds where event_id=evento and completed_at is not null)<>2
      or (select count(*) from public.tournament_pairings where event_id=evento)<>4
      or (select count(*) from public.tournament_pairings where event_id=evento and score='BYE'
          and player2_standing is null and winner_standing=player1_standing)<>2 then
    raise exception 'Rondas o descansos incorrectos';
  end if;
  if not exists (select 1 from public.tournament_pairings where event_id=evento and winner_id=actor
      and reported_by=actor and winner_standing=player1_standing and score='2-1')
     or not exists (select 1 from public.tournament_pairings where event_id=evento and score='1-1'
      and winner_standing is null and player2_standing is not null) then
    raise exception 'Pareo con invitado o empate incorrecto';
  end if;
  if not exists (select 1 from public.tournament_standings where event_id=evento and user_id=actor
      and points=4 and puesto=2 and match_wins=1 and match_draws=1 and match_losses=0
      and game_wins=3 and game_losses=2 and byes=0 and omw_pct=.58 and gw_pct=.60)
     or not exists (select 1 from public.tournament_standings where event_id=evento and player_name=nombre_c
      and user_id is null and puesto=1 and byes=1 and omw_pct=.67 and gw_pct=.75) then
    raise exception 'Cómputo de clasificación incorrecto';
  end if;
  if not exists (select 1 from public.ranking_unificado(to_timestamp(1795226400),to_timestamp(1795226401),null)
      where clave='nombre:'||lower(nombre_c) and puntos_torneo=4 and torneos=1 and amistosas=0) then
    raise exception 'El rating histórico no recibió el resultado del invitado';
  end if;
  if exists (select 1 from public.tournament_results where tournament_name=id_local) then
    raise exception 'Se duplicaron los registros de recompensas';
  end if;
  if public.publicar_torneo_casero(acta||'{"codigoArchivo":"CAS-ignorado","updatedAt":1}') is distinct from respuesta
      or (select count(*) from public.tournament_standings where event_id=evento)<>3
      or (select count(*) from public.tournament_pairings where event_id=evento)<>4 then
    raise exception 'Reintento no idempotente';
  end if;
  if public.publicar_torneo_casero(jsonb_set(acta,'{name}','"Cambiado"'))->'ok' is distinct from 'false'::jsonb then
    raise exception 'Reutilizó el código con acta diferente';
  end if;
  update public.official_events set organizer_id=otro where id=evento;
  if public.publicar_torneo_casero(acta)->'ok' is distinct from 'false'::jsonb then
    raise exception 'Reutilizó el código de otro organizador';
  end if;
  update public.official_events set organizer_id=actor,fuente='challonge' where id=evento;
  if public.publicar_torneo_casero(acta)->'ok' is distinct from 'false'::jsonb then
    raise exception 'Reutilizó el código de otra fuente';
  end if;

  -- Una llave de eliminación reduce la nómina a los ganadores de la ronda previa.
  acta := acta || jsonb_build_object('id',id_local||'-llave','tournamentType','elimination');
  acta := jsonb_set(acta,'{rounds,1,pairings}',
    '[{"player1Id":"c","player2Id":"a","result":{"winnerId":"c","score":[2,0]}}]');
  invalida := jsonb_set(acta,'{rounds,1,pairings,0,player2Id}','"b"');
  if public.publicar_torneo_casero(invalida)->'ok' is distinct from 'false'::jsonb then
    raise exception 'Un eliminado volvió a jugar';
  end if;
  invalida := jsonb_set(acta,'{rounds,1,pairings,0,result}','{"winnerId":null,"score":[1,1]}');
  if public.publicar_torneo_casero(invalida)->'ok' is distinct from 'false'::jsonb then
    raise exception 'Un empate cerró la llave';
  end if;
  invalida := jsonb_set(acta,'{rounds}',jsonb_build_array(acta#>'{rounds,0}')) || '{"maxRounds":1}';
  if public.publicar_torneo_casero(invalida)->'ok' is distinct from 'false'::jsonb then
    raise exception 'Quedaron dos participantes con vida al cerrar';
  end if;
  invalida := jsonb_set(acta,'{rounds,1,pairings}',
    '[{"player1Id":"a","player2Id":null,"result":{"winnerId":"a","score":[2,0]}},
      {"player1Id":"c","player2Id":null,"result":{"winnerId":"c","score":[2,0]}}]');
  if public.publicar_torneo_casero(invalida)->'ok' is distinct from 'false'::jsonb then
    raise exception 'Se añadieron pases libres a una llave completa';
  end if;
  acta := jsonb_set(acta,'{rounds,0,pairings,1}',
    '{"player1Id":"","player2Id":"c","result":{"winnerId":"c","score":[0,1]}}');
  respuesta := public.publicar_torneo_casero(acta);
  if respuesta->'ok' is distinct from 'true'::jsonb then raise exception 'Llave válida: %',respuesta; end if;
  if not exists (select 1 from public.tournament_standings s join public.official_events e on e.id=s.event_id
      where e.code=respuesta->>'code' and s.player_name=nombre_c and s.puesto=1 and s.points=6 and s.byes=1 and s.game_wins=4) then
    raise exception 'Ganador incorrecto en eliminación';
  end if;
end;
$prueba$;
rollback;
