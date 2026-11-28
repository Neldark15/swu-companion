-- La publicación recupera el acta del aparato anfitrión. El archivo y el ranking
-- leen las mismas tablas que los torneos llevados en la nube.
alter table public.official_events add column if not exists casero_huella bytea;
comment on column public.official_events.casero_huella is
  'SHA-256 del acta de un casero publicada. Un reintento solo se acepta para el mismo organizador y contenido.';

create or replace function public.publicar_torneo_casero(p_torneo jsonb)
returns jsonb
language plpgsql security definer set search_path = pg_catalog
as $$
declare
  actor uuid := auth.uid();
  id_local text := p_torneo->>'id';
  nombre text := trim(p_torneo->>'name');
  tipo text := coalesce(p_torneo->>'tournamentType', 'swiss');
  formato text := p_torneo->>'format';
  modalidad text := p_torneo->>'matchType';
  fecha timestamptz;
  codigo text;
  huella bytea;
  evento uuid;
  existente public.official_events%rowtype;
  personas jsonb;
  rondas jsonb := p_torneo->'rounds';
  ids jsonb := '{}'::jsonb;
  previstos text[];
  presentes text[];
  avanzan text[];
  jugador record;
  ronda record;
  cruce record;
  fila uuid;
  ronda_id uuid;
  a text; b text; ganador text;
  puntos_a int; puntos_b int;
  descansos int;
  capacidad_llave int := 1;
  descanso_derecho boolean;
begin
  if actor is null or public.puede_operar_torneo() is not true then
    return jsonb_build_object('ok', false, 'error', 'Solo un operador de torneos puede publicar resultados.');
  end if;
  if p_torneo->>'status' is distinct from 'finished' or nullif(trim(id_local),'') is null
      or nullif(nombre,'') is null or tipo not in ('swiss','elimination')
      or formato is null or formato not in ('premier','twin_suns','trilogy','sealed','draft')
      or modalidad is null or modalidad not in ('bo1','bo3')
      or jsonb_typeof(p_torneo->'players') is distinct from 'array'
      or jsonb_typeof(rondas) is distinct from 'array'
      or jsonb_typeof(p_torneo->'createdAt') is distinct from 'number' then
    return jsonb_build_object('ok', false, 'error', 'Se necesita el acta completa de un torneo casero finalizado.');
  end if;
  fecha := to_timestamp((p_torneo->>'createdAt')::numeric / 1000);
  if not isfinite(fecha) or fecha <= 'epoch'::timestamptz then
    raise sqlstate '22023' using message = 'La fecha del torneo no es válida.';
  end if;

  -- Los campos que puede actualizar el anfitrión después de publicar (updatedAt,
  -- codigoArchivo) y los contadores locales derivados no son parte del acta.
  select jsonb_agg(jsonb_build_object('id', j->>'id', 'nombre', trim(j->>'name'),
      'cuenta', nullif(j->>'supabaseUserId','')::uuid) order by orden)
    into personas from jsonb_array_elements(p_torneo->'players') with ordinality p(j, orden);
  if coalesce(jsonb_array_length(personas),0) < 2 or jsonb_array_length(rondas) = 0
      or (p_torneo->>'maxRounds')::int is distinct from jsonb_array_length(rondas) then
    raise sqlstate '22023' using message = 'Faltan jugadores o rondas por completar.';
  end if;
  if exists (select 1 from jsonb_array_elements(personas) j
              where nullif(trim(j->>'id'),'') is null or nullif(j->>'nombre','') is null)
      or exists (select 1 from jsonb_array_elements(personas) j group by j->>'id' having count(*)>1)
      or exists (select 1 from jsonb_array_elements(personas) j group by lower(j->>'nombre') having count(*)>1)
      or exists (select 1 from jsonb_array_elements(personas) j where j->>'cuenta' is not null
                 group by j->>'cuenta' having count(*)>1) then
    raise sqlstate '22023' using message = 'Cada jugador necesita nombre, identidad y una sola plaza.';
  end if;

  codigo := 'CAS-' || upper(substr(md5(id_local),1,12));
  huella := sha256(convert_to(jsonb_build_array(id_local,nombre,formato,modalidad,tipo,
     p_torneo->'createdAt',personas,rondas)::text,'UTF8'));
  -- La restricción UNIQUE(code) serializa incluso dos primeros envíos simultáneos.
  -- premios_en sella un histórico sin reparto: jamás genera XP, sobres ni una
  -- segunda liquidación desde el cron o desde el panel de pendientes.
  insert into public.official_events
    (organizer_id, name, code, status, format, match_type, tournament_type, date,
     max_players, max_rounds, current_round, fuente, premios_en, casero_huella)
  values (actor,nombre,codigo,'finished',formato,modalidad,tipo,fecha,
     jsonb_array_length(personas),jsonb_array_length(rondas),jsonb_array_length(rondas),
     'casero',now(),huella)
  on conflict (code) do nothing returning id into evento;
  if evento is null then
    select * into strict existente from public.official_events where code=codigo;
    if existente.organizer_id=actor and existente.fuente='casero' and existente.casero_huella=huella then
      return jsonb_build_object('ok',true,'code',codigo);
    end if;
    return jsonb_build_object('ok',false,'error','Este código ya está publicado con un acta u organizador diferente.');
  end if;

  for jugador in select j, orden from jsonb_array_elements(personas) with ordinality p(j, orden)
  loop
    insert into public.tournament_standings(event_id,user_id,player_name,seed)
    values(evento,(jugador.j->>'cuenta')::uuid,jugador.j->>'nombre',jugador.orden)
    returning id into fila;
    ids := ids || jsonb_build_object(jugador.j->>'id',fila);
  end loop;
  select array_agg(k) into previstos from jsonb_object_keys(ids) k;
  if tipo='elimination' then
    while capacidad_llave < cardinality(previstos) loop capacidad_llave := capacidad_llave*2; end loop;
  end if;
  for ronda in select r, n from jsonb_array_elements(rondas) with ordinality rs(r,n)
  loop
    if ronda.r->'number' is distinct from to_jsonb(ronda.n)
       or ronda.r->'completed' is distinct from 'true'::jsonb
       or jsonb_typeof(ronda.r->'pairings') is distinct from 'array'
       or jsonb_array_length(ronda.r->'pairings')=0 then
      raise sqlstate '22023' using message = 'Hay una ronda incompleta o fuera de orden.';
    end if;
    -- El aparato no registra horas individuales. Se conserva el inicio desconocido
    -- y la hora en que el archivo da por cerrada la ronda.
    insert into public.tournament_rounds(event_id,round_number,started_at,completed_at)
      values(evento,ronda.n,null,now()) returning id into ronda_id;
    presentes := '{}'::text[]; avanzan := '{}'::text[]; descansos := 0;
    for cruce in select p, n from jsonb_array_elements(ronda.r->'pairings') with ordinality ps(p,n)
    loop
      a := cruce.p->>'player1Id'; b := cruce.p->>'player2Id';
      ganador := cruce.p#>>'{result,winnerId}';
      -- Versiones anteriores dejaban vacía la silla izquierda en algunos pases
      -- de eliminación. Solo se recupera un pase ya resuelto a favor del único
      -- participante; el marcador de una mesa sin rival equivale a 2-0.
      descanso_derecho := tipo='elimination' and a='' and b is not null;
      if descanso_derecho then a := b; b := null; end if;
      if a is null or not (ids ? a) or a=any(presentes)
          or (b is not null and (a=b or not (ids ? b) or b=any(presentes)))
          or not (cruce.p ? 'player2Id') or not coalesce((cruce.p->'result') ? 'winnerId',false)
          or jsonb_typeof(cruce.p#>'{result,score}') is distinct from 'array'
          or jsonb_array_length(cruce.p#>'{result,score}')<>2
          or jsonb_typeof(cruce.p#>'{result,score,0}') is distinct from 'number'
          or jsonb_typeof(cruce.p#>'{result,score,1}') is distinct from 'number'
          or cruce.p#>>'{result,score,0}' !~ '^[0-9]$' or cruce.p#>>'{result,score,1}' !~ '^[0-9]$' then
        raise sqlstate '22023' using message = 'Hay un pareo repetido, sin jugador o sin marcador válido.';
      end if;
      puntos_a := (cruce.p#>>'{result,score,0}')::int; puntos_b := (cruce.p#>>'{result,score,1}')::int;
      if descanso_derecho then
        if ganador is distinct from a or puntos_b<=puntos_a then
          raise sqlstate '22023' using message = 'El pase libre de la llave no tiene un ganador válido.';
        end if;
        puntos_a := 2; puntos_b := 0;
      end if;
      if (tipo='elimination' and ganador is null)
          or (b is null and (puntos_a<>2 or puntos_b<>0))
          or ganador is distinct from (case when puntos_a>puntos_b then a when puntos_b>puntos_a then b end) then
        raise sqlstate '22023' using message = 'El ganador o el descanso no coincide con el marcador.';
      end if;
      presentes := array_append(presentes,a);
      if b is null then descansos := descansos+1; else presentes := array_append(presentes,b); end if;
      if ganador is not null then avanzan := array_append(avanzan,ganador); end if;

      insert into public.tournament_pairings(round_id,event_id,table_number,player1_id,player2_id,
          player1_nombre,player2_nombre,player1_standing,player2_standing,winner_id,winner_standing,score,reported_by,reported_at)
      select ronda_id,evento,cruce.n,izq.user_id,der.user_id,izq.player_name,der.player_name,
             izq.id,der.id,venc.user_id,venc.id,case when b is null then 'BYE' else puntos_a||'-'||puntos_b end,actor,now()
        from public.tournament_standings izq
        left join public.tournament_standings der on der.id=(ids->>b)::uuid
        left join public.tournament_standings venc on venc.id=(ids->>ganador)::uuid
       where izq.id=(ids->>a)::uuid;
      update public.tournament_standings s
         set match_wins=s.match_wins+(res.favor>res.contra)::int,
             match_losses=s.match_losses+(res.favor<res.contra)::int,
             match_draws=s.match_draws+(res.favor=res.contra)::int,
             points=s.points+case when res.favor>res.contra then 3 when res.favor=res.contra then 1 else 0 end,
             game_wins=s.game_wins+res.favor, game_losses=s.game_losses+res.contra,
             byes=s.byes+(b is null)::int
        from (values ((ids->>a)::uuid,puntos_a,puntos_b),((ids->>b)::uuid,puntos_b,puntos_a)) res(id,favor,contra)
       where s.id=res.id;
    end loop;
    if not (previstos <@ presentes and presentes <@ previstos) or descansos <> (case
        when tipo='swiss' then cardinality(previstos)%2
        when ronda.n=1 then capacidad_llave-cardinality(previstos) else 0 end) then
      raise sqlstate '22023' using message = 'Los cruces no cubren a los jugadores de esa ronda.';
    end if;
    if tipo='elimination' then previstos := avanzan; end if;
  end loop;
  if tipo='elimination' and cardinality(previstos)<>1 then
    raise sqlstate '22023' using message = 'La llave de eliminación debe terminar con un único ganador.';
  end if;

  -- sortStandings cuenta cada rival una vez, incluso si hubo revancha. Las
  -- proporciones se ordenan antes de redondearlas al NUMERIC(5,2) de la tabla.
  -- El orden de players (el podio local) decide solo empates exactos.
  with rivales as (
    select player1_standing as jugador,player2_standing as rival from public.tournament_pairings
     where event_id=evento and player2_standing is not null
    union
    select player2_standing,player1_standing from public.tournament_pairings
     where event_id=evento and player2_standing is not null
  ), porcentajes as (
    select s.id,s.seed,s.points,
           coalesce(avg(greatest(.33, o.points::numeric/(3*nullif(o.match_wins+o.match_losses+o.match_draws,0))))
               filter (where o.id is not null),0) as omw,
           coalesce(s.game_wins::numeric/nullif(s.game_wins+s.game_losses,0),0) as gw
      from public.tournament_standings s left join rivales r on r.jugador=s.id
      left join public.tournament_standings o on o.id=r.rival
     where s.event_id=evento group by s.id
  ), tabla as (
    select id, omw, gw, row_number() over(order by points desc,omw desc,gw desc,seed) as puesto from porcentajes
  )
  update public.tournament_standings s set puesto=t.puesto,omw_pct=t.omw,gw_pct=t.gw from tabla t where t.id=s.id;
  return jsonb_build_object('ok',true,'code',codigo);
exception
  -- La subtransacción revierte también la cabecera y todas las rondas si el
  -- último cruce es inválido. No devolver un error a medio guardar.
  when sqlstate '22023' then return jsonb_build_object('ok',false,'error',sqlerrm);
  when data_exception or foreign_key_violation then
    return jsonb_build_object('ok',false,'error','El acta contiene un dato inválido o una cuenta que ya no existe.');
end;
$$;
revoke all on function public.publicar_torneo_casero(jsonb) from public, anon;
grant execute on function public.publicar_torneo_casero(jsonb) to authenticated;
