-- SaúdeSPX — 09: planilha reserva (Google Apps Script) e revisão do que vier dela
--
-- Para quando o sistema cair (por exemplo, o Supabase pausado):
--   * ping: chamada simples que o Apps Script faz todo dia para o banco não ficar parado;
--   * planilha_exportar: o Apps Script copia os colaboradores para a planilha (cópia de segurança);
--   * planilha_enviar: o que for cadastrado ou editado na página reserva chega aqui como PENDÊNCIA.
--     Nada é aplicado sozinho: um responsável revisa, compara com o que já existe e aprova,
--     edita antes de aprovar ou descarta.
-- O Apps Script se identifica com um código secreto guardado no Vault ("token_planilha"),
-- criado pelo painel (veja o fim do arquivo) e nunca escrito neste repositório.
--
-- Também passa a guardar quando e por quem cada colaborador foi alterado (só o responsável vê)
-- e uma marca temporária ("novo" ou "atualizado") para quem foi aprovado pela revisão.
--
-- Depende de: 00 a 08. Rodar no SQL Editor. Pode rodar de novo.

-- ---------------------------------------------------------------------------
-- Última alteração de cada colaborador e marca da revisão
-- ---------------------------------------------------------------------------
alter table public.colaboradores add column if not exists atualizado_em timestamptz;
alter table public.colaboradores add column if not exists atualizado_por text;
alter table public.colaboradores add column if not exists marca text check (marca in ('novo', 'atualizado'));
alter table public.colaboradores add column if not exists marca_em timestamptz;

create or replace function private.registrar_alteracao()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := nullif(private.email_atual(), '');
  return new;
end
$$;

revoke all on function private.registrar_alteracao() from public, anon, authenticated;

drop trigger if exists colaboradores_registrar_alteracao on public.colaboradores;
create trigger colaboradores_registrar_alteracao
  before insert or update on public.colaboradores
  for each row execute function private.registrar_alteracao();

-- Quando e por quem o colaborador foi alterado pela última vez (só responsável).
create or replace function public.ultima_atualizacao(p_id bigint)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.exigir_nivel('responsavel');
  return (select jsonb_build_object('atualizado_em', c.atualizado_em, 'atualizado_por', c.atualizado_por)
            from public.colaboradores c where c.id_colaborador = p_id);
end
$$;

-- Lista da aba Colaboradores: igual à do 06, mais a marca de quem foi aprovado pela revisão
-- nos últimos 7 dias.
create or replace function public.listar_colaboradores()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.exigir_nivel('leitura');
  return coalesce((
    select jsonb_agg(x.j order by x.chave, x.id)
      from (
        select c.id_colaborador as id,
               private.norm(private.decifrar(c.nome)) as chave,
               jsonb_build_object(
                 'id_colaborador', c.id_colaborador,
                 'nome', private.decifrar(c.nome),
                 'turno', c.turno,
                 'lider', (select private.decifrar(l.nome) from public.lideres l where l.id_lider = c.id_lider),
                 'marca', case when c.marca_em > now() - interval '7 days' then c.marca end
               ) as j
          from public.colaboradores c
      ) x
  ), '[]'::jsonb);
end
$$;

-- ---------------------------------------------------------------------------
-- Ping (para o projeto não pausar por falta de uso)
-- ---------------------------------------------------------------------------
create or replace function public.ping()
returns text
language sql stable set search_path = ''
as $$
  select 'ok'::text
$$;

-- ---------------------------------------------------------------------------
-- Código secreto da planilha
-- ---------------------------------------------------------------------------
create or replace function private.token_planilha_ok(p_token text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(length(p_token) >= 32, false)
     and exists (select 1 from vault.decrypted_secrets s
                  where s.name = 'token_planilha' and s.decrypted_secret = p_token)
$$;

create or replace function private.exigir_token_planilha(p_token text)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.token_planilha_ok(p_token) then
    raise exception 'Código da planilha inválido.' using errcode = '42501';
  end if;
end
$$;

revoke all on function private.token_planilha_ok(text) from public, anon, authenticated;
revoke all on function private.exigir_token_planilha(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Cópia para a planilha
-- ---------------------------------------------------------------------------
-- Tudo o que a página reserva precisa: colaboradores completos (com contatos e líder), líderes e
-- quem tem acesso (para a página saber quem pode ver e quem pode propor alteração).
create or replace function public.planilha_exportar(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.exigir_token_planilha(p_token);
  return jsonb_build_object(
    'gerado_em', now(),
    'colaboradores', coalesce((
      select jsonb_agg(x.j order by x.chave, x.id)
        from (
          select c.id_colaborador as id,
                 private.norm(private.decifrar(c.nome)) as chave,
                 private.colaborador_json(c.id_colaborador) || jsonb_build_object(
                   'lider', (select private.decifrar(l.nome) from public.lideres l where l.id_lider = c.id_lider),
                   'atualizado_em', c.atualizado_em,
                   'contatos', coalesce((
                     select jsonb_agg(jsonb_build_object('nome', private.decifrar(k.nome), 'telefone', private.decifrar(k.telefone))
                                      order by k.id_contato)
                       from public.contatos_emergencia k where k.id_colaborador = c.id_colaborador), '[]'::jsonb)
                 ) as j
            from public.colaboradores c
        ) x), '[]'::jsonb),
    'lideres', coalesce((
      select jsonb_agg(jsonb_build_object('id_lider', l.id_lider, 'nome', private.decifrar(l.nome), 'turno', l.turno)
                       order by private.norm(private.decifrar(l.nome)))
        from public.lideres l), '[]'::jsonb),
    'acessos', coalesce((
      select jsonb_agg(jsonb_build_object('email', a.email, 'nome', a.nome, 'nivel', a.nivel) order by a.email)
        from public.acessos a), '[]'::jsonb)
  );
end
$$;

-- ---------------------------------------------------------------------------
-- Pendências (o que veio da página reserva e espera revisão)
-- ---------------------------------------------------------------------------
create table if not exists public.pendencias (
  id bigint generated always as identity primary key,
  origem_id text not null unique,               -- número da proposta na planilha (evita chegar duas vezes)
  tipo text not null check (tipo in ('novo', 'edicao')),
  id_colaborador bigint,                        -- na edição: quem foi editado
  base_atualizado_em timestamptz,               -- versão que a pessoa estava vendo ao editar
  dados bytea not null,                         -- o que foi proposto (cifrado)
  enviado_por text,
  enviado_em timestamptz,
  recebido_em timestamptz not null default now(),
  status text not null default 'pendente' check (status in ('pendente', 'aprovada', 'descartada')),
  resolvido_por text,
  resolvido_em timestamptz
);

alter table public.pendencias enable row level security;

-- Recebe as propostas da planilha. Devolve os números recebidos (inclusive os que já tinham chegado),
-- para a planilha marcar como enviados.
create or replace function public.planilha_enviar(p_token text, p_propostas jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  item jsonb;
  recebidos jsonb := '[]'::jsonb;
  origem text;
  tipo text;
begin
  perform private.exigir_token_planilha(p_token);
  if jsonb_typeof(p_propostas) <> 'array' then raise exception 'Formato inválido.'; end if;
  if jsonb_array_length(p_propostas) > 200 then raise exception 'Mande no máximo 200 por vez.'; end if;

  for item in select * from jsonb_array_elements(p_propostas) loop
    origem := btrim(coalesce(item->>'id', ''));
    tipo := item->>'tipo';
    if origem = '' or length(origem) > 80 or tipo not in ('novo', 'edicao') or jsonb_typeof(item->'dados') <> 'object' then
      continue;
    end if;
    if tipo = 'edicao' and coalesce(item->>'id_colaborador', '') !~ '^\d+$' then
      continue;
    end if;
    insert into public.pendencias (origem_id, tipo, id_colaborador, base_atualizado_em, dados, enviado_por, enviado_em)
    values (
      origem, tipo,
      case when tipo = 'edicao' then (item->>'id_colaborador')::bigint end,
      nullif(item->>'base_atualizado_em', '')::timestamptz,
      private.cifrar((item->'dados')::text),
      left(nullif(btrim(coalesce(item->>'enviado_por', '')), ''), 200),
      nullif(item->>'enviado_em', '')::timestamptz
    )
    on conflict (origem_id) do nothing;
    recebidos := recebidos || to_jsonb(origem);
  end loop;
  return recebidos;
end
$$;

-- Quantas pendências esperam revisão (para o aviso dos responsáveis).
create or replace function public.contar_pendencias()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.exigir_nivel('responsavel');
  return (select jsonb_build_object(
            'novos', count(*) filter (where p.tipo = 'novo'),
            'edicoes', count(*) filter (where p.tipo = 'edicao'))
            from public.pendencias p where p.status = 'pendente');
end
$$;

-- Lista para a revisão: o que foi proposto, como está hoje (na edição), se mudou no sistema depois
-- (conflito) e, nos novos, quem já existe com nome parecido ou com o mesmo CPF.
create or replace function public.listar_pendencias()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.exigir_nivel('responsavel');
  return coalesce((
    select jsonb_agg(item order by ordem_tipo, enviado)
      from (
        select case p.tipo when 'novo' then 0 else 1 end as ordem_tipo,
               coalesce(p.enviado_em, p.recebido_em) as enviado,
               jsonb_build_object(
                 'id', p.id,
                 'tipo', p.tipo,
                 'id_colaborador', p.id_colaborador,
                 'dados', private.decifrar(p.dados)::jsonb,
                 'enviado_por', p.enviado_por,
                 'enviado_em', coalesce(p.enviado_em, p.recebido_em),
                 'atual', case when p.tipo = 'edicao' then (
                   select private.colaborador_json(c.id_colaborador) || jsonb_build_object(
                     'lider', (select private.decifrar(l.nome) from public.lideres l where l.id_lider = c.id_lider),
                     'contatos', coalesce((
                       select jsonb_agg(jsonb_build_object('nome', private.decifrar(k.nome), 'telefone', private.decifrar(k.telefone))
                                        order by k.id_contato)
                         from public.contatos_emergencia k where k.id_colaborador = c.id_colaborador), '[]'::jsonb))
                     from public.colaboradores c where c.id_colaborador = p.id_colaborador) end,
                 'conflito', p.tipo = 'edicao' and exists (
                   select 1 from public.colaboradores c
                    where c.id_colaborador = p.id_colaborador
                      and c.atualizado_em is not null
                      and (p.base_atualizado_em is null or c.atualizado_em > p.base_atualizado_em)),
                 'parecidos', case when p.tipo = 'novo' then coalesce((
                   select jsonb_agg(jsonb_build_object('id_colaborador', s.id_colaborador, 'nome', s.nome, 'turno', s.turno,
                                                       'mesmo_cpf', s.mesmo_cpf))
                     from (
                       select c.id_colaborador, private.decifrar(c.nome) as nome, c.turno,
                              (c.cpf_hash is not null and c.cpf_hash = private.cpf_hash(nullif(private.cpf_digitos(private.decifrar(p.dados)::jsonb->>'cpf'), ''))) as mesmo_cpf,
                              private.norm(private.decifrar(c.nome)) as chave,
                              private.norm(regexp_replace(btrim(coalesce(private.decifrar(p.dados)::jsonb->>'nome', '')), '\s+', ' ', 'g')) as novo
                         from public.colaboradores c
                     ) s
                    where s.mesmo_cpf
                       or (length(s.novo) >= 3 and (position(s.novo in s.chave) > 0 or position(s.chave in s.novo) > 0
                           or private.nomes_parecidos(s.chave, s.novo) or private.nomes_parecidos(s.novo, s.chave)))
                 ), '[]'::jsonb) end
               ) as item
          from public.pendencias p
         where p.status = 'pendente'
      ) t
  ), '[]'::jsonb);
end
$$;

-- Aprova com os dados já revisados (no mesmo formato do cadastro). Passa pelas mesmas regras do
-- cadastro e da edição e deixa a marca "novo" ou "atualizado" por 7 dias.
create or replace function public.aprovar_pendencia(p_id bigint, p_dados jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  p public.pendencias%rowtype;
  r jsonb;
  alvo bigint;
begin
  perform private.exigir_nivel('responsavel');
  select * into p from public.pendencias x where x.id = p_id and x.status = 'pendente' for update;
  if not found then raise exception 'Pendência não encontrada ou já resolvida.'; end if;

  if p.tipo = 'novo' then
    r := public.cadastrar_colaborador(p_dados);
    alvo := (r->>'id_colaborador')::bigint;
    update public.colaboradores set marca = 'novo', marca_em = now() where id_colaborador = alvo;
  else
    if not exists (select 1 from public.colaboradores c where c.id_colaborador = p.id_colaborador) then
      raise exception 'Este colaborador não existe mais no sistema. Descarte a pendência.';
    end if;
    r := public.atualizar_colaborador(p.id_colaborador, p_dados);
    alvo := p.id_colaborador;
    update public.colaboradores set marca = 'atualizado', marca_em = now() where id_colaborador = alvo;
  end if;

  update public.pendencias
     set status = 'aprovada', resolvido_por = private.email_atual(), resolvido_em = now()
   where id = p_id;
  return jsonb_build_object('id_colaborador', alvo);
end
$$;

create or replace function public.descartar_pendencia(p_id bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.exigir_nivel('responsavel');
  update public.pendencias
     set status = 'descartada', resolvido_por = private.email_atual(), resolvido_em = now()
   where id = p_id and status = 'pendente';
  if not found then raise exception 'Pendência não encontrada ou já resolvida.'; end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Permissões: ping aberto; as da planilha valem só com o código secreto; as de revisão, só logado.
-- ---------------------------------------------------------------------------
revoke all on function public.ping() from public;
revoke all on function public.planilha_exportar(text) from public;
revoke all on function public.planilha_enviar(text, jsonb) from public;
revoke all on function public.ultima_atualizacao(bigint) from public, anon;
revoke all on function public.contar_pendencias() from public, anon;
revoke all on function public.listar_pendencias() from public, anon;
revoke all on function public.aprovar_pendencia(bigint, jsonb) from public, anon;
revoke all on function public.descartar_pendencia(bigint) from public, anon;

grant execute on function public.ping() to anon, authenticated;
grant execute on function public.planilha_exportar(text) to anon;
grant execute on function public.planilha_enviar(text, jsonb) to anon;
grant execute on function public.ultima_atualizacao(bigint) to authenticated;
grant execute on function public.contar_pendencias() to authenticated;
grant execute on function public.listar_pendencias() to authenticated;
grant execute on function public.aprovar_pendencia(bigint, jsonb) to authenticated;
grant execute on function public.descartar_pendencia(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Criar o código secreto da planilha (rodar UMA vez no painel; não salvar o resultado em arquivo):
-- ---------------------------------------------------------------------------
-- select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'token_planilha');
-- Para ver e copiar para as Propriedades do script no Apps Script:
-- select decrypted_secret from vault.decrypted_secrets where name = 'token_planilha';
-- Para trocar (se vazar), rode o update e cole o novo valor no Apps Script:
-- select vault.update_secret((select id from vault.secrets where name = 'token_planilha'), encode(extensions.gen_random_bytes(32), 'hex'));
