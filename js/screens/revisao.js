// Revisão (só responsável): cadastros e edições feitos na página reserva (Apps Script) enquanto o
// sistema estava fora do ar. Nada entra sozinho: cada item é aprovado, editado antes de aprovar ou
// descartado. Novo = azul (mostra quem já existe parecido); edição = amarelo (antes x proposto);
// conflito = vermelho (o colaborador mudou no sistema depois da edição na reserva).
window.SPX = window.SPX || {};
SPX.screens = SPX.screens || {};

SPX.screens.revisao = (function () {
  const { esc, normalizar, formatarDataHora } = SPX.util;

  // Acha o líder pelo nome (a página reserva manda o nome, o sistema usa o número).
  function acharLider(lideres, nome) {
    if (!nome) return null;
    return lideres.find(l => normalizar(l.nome) === normalizar(nome)) || null;
  }

  // Dados da proposta no formato do cadastro. liderFaltando: nome de líder que não existe no sistema.
  function paraCadastro(dados, lideres) {
    const lider = acharLider(lideres, dados.lider);
    return {
      liderFaltando: dados.lider && !lider ? dados.lider : null,
      dados: {
        nome: dados.nome || '',
        cpf: dados.cpf || '',
        turno: dados.turno || '',
        tipo_sanguineo: dados.tipo_sanguineo || '',
        alergia_remedio: !!dados.alergia_remedio,
        alergia_qual: dados.alergia_qual || '',
        comorbidades: dados.comorbidades || '',
        id_lider: lider ? lider.id_lider : null,
        contatos: Array.isArray(dados.contatos) ? dados.contatos : []
      }
    };
  }

  function textoContatos(lista) {
    return (lista || []).map(k => k.nome + ' ' + SPX.telefone.formatar(k.telefone)).join('; ');
  }

  // Campos comparados, com o texto que aparece na tela.
  function campos(d) {
    return [
      ['Nome', d.nome || ''],
      ['CPF', d.cpf ? SPX.cpf.formatar(d.cpf) : ''],
      ['Turno', d.turno || ''],
      ['Tipo sanguíneo', d.tipo_sanguineo || ''],
      ['Alergia a remédio', d.alergia_remedio ? 'Sim: ' + (d.alergia_qual || '') : 'Não'],
      ['Comorbidades', d.comorbidades || ''],
      ['Líder', d.lider || ''],
      ['Contatos', textoContatos(d.contatos)]
    ];
  }

  function tabela(antes, depois) {
    const a = antes ? campos(antes) : null;
    const linhas = campos(depois).map(function (campo, i) {
      const valorAntes = antes ? a[i][1] : '';
      const mudou = antes && normalizar(valorAntes) !== normalizar(campo[1]);
      return '<tr' + (mudou ? ' class="mudou"' : '') + '>' +
        '<th scope="row">' + esc(campo[0]) + '</th>' +
        (antes ? '<td data-rotulo="Antes">' + esc(valorAntes || '—') + '</td>' : '') +
        '<td data-rotulo="' + (antes ? 'Proposto' : 'Valor') + '">' + esc(campo[1] || '—') + '</td>' +
      '</tr>';
    }).join('');
    return '<table class="comparacao">' +
      '<thead><tr><th>Campo</th>' + (antes ? '<th>Antes</th><th>Proposto</th>' : '<th>Valor</th>') + '</tr></thead>' +
      '<tbody>' + linhas + '</tbody></table>';
  }

  function blocoParecidos(p) {
    if (!p.parecidos.length) return '<p class="dica">Ninguém com nome parecido ou com o mesmo CPF no sistema.</p>';
    return '<p class="revisao-aviso">Já existe alguém parecido. Confira se não é a mesma pessoa antes de aprovar:</p>' +
      '<ul class="revisao-parecidos">' + p.parecidos.map(x =>
        '<li><a href="#/ficha/' + x.id_colaborador + '" target="_blank" rel="noopener">' + esc(x.nome) + '</a>' +
          (x.turno ? ' · Turno ' + esc(x.turno) : '') + (x.mesmo_cpf ? ' · <strong>mesmo CPF</strong>' : '') + '</li>'
      ).join('') + '</ul>';
  }

  function item(p, lideres) {
    const novo = p.tipo === 'novo';
    const removido = !novo && !p.atual;
    const { liderFaltando } = paraCadastro(p.dados, lideres);
    const etiqueta = novo
      ? '<span class="etiqueta etiqueta-novo">Novo colaborador</span>'
      : '<span class="etiqueta etiqueta-atualizado">Atualização</span>';
    const conflito = p.conflito
      ? ' <span class="etiqueta etiqueta-conflito">Conflito</span>'
      : '';
    return '<li class="revisao-item ' + (novo ? 'tipo-novo' : 'tipo-edicao') + (p.conflito || removido ? ' tem-conflito' : '') + '" data-id="' + p.id + '">' +
      etiqueta + conflito +
      '<h3>' + esc(p.dados.nome || 'Sem nome') + '</h3>' +
      '<p class="dica">Enviado por ' + esc(p.enviado_por || 'desconhecido') + ' em ' + esc(formatarDataHora(p.enviado_em)) + '</p>' +
      (p.conflito ? '<p class="revisao-aviso">Este colaborador foi alterado no sistema depois que a edição foi feita na reserva. Compare com atenção: aprovar troca pelo proposto.</p>' : '') +
      (removido ? '<p class="revisao-aviso">Este colaborador não existe mais no sistema. Descarte este item.</p>' : '') +
      (liderFaltando ? '<p class="revisao-aviso">O líder "' + esc(liderFaltando) + '" não está cadastrado. Use "Editar antes de aprovar" para escolher o líder.</p>' : '') +
      (novo ? blocoParecidos(p) : '') +
      tabela(novo ? null : p.atual, p.dados) +
      '<div class="revisao-acoes">' +
        (removido || liderFaltando ? '' : '<button class="botao" type="button" data-aprovar>Aprovar</button>') +
        (removido ? '' : '<a class="botao botao-secundario" href="#/revisao/' + p.id + '">Editar antes de aprovar</a>') +
        '<button class="botao botao-secundario" type="button" data-descartar>Descartar</button>' +
      '</div>' +
    '</li>';
  }

  function desenharLista(raiz, pendencias, lideres) {
    const novos = pendencias.filter(p => p.tipo === 'novo').length;
    const edicoes = pendencias.length - novos;
    raiz.innerHTML = '<section class="tela-revisao">' +
      '<a class="voltar" href="#/colaboradores">← Voltar a Colaboradores</a>' +
      '<h2>Revisão</h2>' +
      '<p class="dica">Cadastros e edições feitos na página reserva. Nada entra no sistema sem a sua aprovação.</p>' +
      '<div id="revisao-retorno" aria-live="polite"></div>' +
      (pendencias.length
        ? '<p class="colab-total">' + novos + (novos === 1 ? ' novo colaborador' : ' novos colaboradores') + ' e ' +
            edicoes + (edicoes === 1 ? ' atualização' : ' atualizações') + '</p>' +
          '<ul class="revisao-lista">' + pendencias.map(p => item(p, lideres)).join('') + '</ul>'
        : SPX.ui.mensagemInfo('Nada esperando revisão.')) +
      '</section>';

    const retorno = raiz.querySelector('#revisao-retorno');
    raiz.querySelector('.tela-revisao').addEventListener('click', function (evento) {
      const linha = evento.target.closest('.revisao-item');
      if (!linha) return;
      const p = pendencias.find(x => x.id === Number(linha.dataset.id));
      const botao = evento.target.closest('button');
      if (!botao) return;

      let acao = null;
      if (botao.hasAttribute('data-aprovar')) {
        acao = () => SPX.data.aprovarPendencia(p.id, paraCadastro(p.dados, lideres).dados);
      } else if (botao.hasAttribute('data-descartar')) {
        if (!confirm('Descartar "' + (p.dados.nome || 'sem nome') + '"? O que foi enviado pela reserva não entra no sistema.')) return;
        acao = () => SPX.data.descartarPendencia(p.id);
      }
      if (!acao) return;
      botao.disabled = true;
      acao()
        .then(function () {
          if (SPX.app && SPX.app.atualizarRevisao) SPX.app.atualizarRevisao();
          abrir(raiz);
        })
        .catch(function (erro) {
          botao.disabled = false;
          retorno.innerHTML = SPX.ui.mensagemErro(erro.message);
          retorno.scrollIntoView({ block: 'center' });
        });
    });
  }

  function abrir(raiz, idEditar) {
    raiz.innerHTML = SPX.ui.mensagemInfo('Carregando…');
    Promise.all([SPX.data.listarPendencias(), SPX.data.listarLideres()])
      .then(function ([pendencias, lideres]) {
        if (!idEditar) return desenharLista(raiz, pendencias, lideres);
        const p = pendencias.find(x => x.id === idEditar);
        if (!p) {
          raiz.innerHTML = '<a class="voltar" href="#/revisao">← Voltar à revisão</a>' + SPX.ui.mensagemErro('Este item não está mais esperando revisão.');
          return;
        }
        const { dados } = paraCadastro(p.dados, lideres);
        const ficha = { colaborador: Object.assign({ id_colaborador: p.id_colaborador }, dados), contatos: dados.contatos };
        SPX.screens.cadastro(raiz, null, { id: p.id, ficha: ficha });
      })
      .catch(function (erro) {
        raiz.innerHTML = '<a class="voltar" href="#/colaboradores">← Voltar</a>' + SPX.ui.mensagemErro(erro.message);
      });
  }

  return abrir;
})();
