// Aba Colaboradores: todos os cadastrados, em ordem alfabética, com o total e filtro por nome,
// turno e líder. Mostra só nome, turno e líder (nada de saúde nem CPF).
window.SPX = window.SPX || {};
SPX.screens = SPX.screens || {};

SPX.screens.colaboradores = (function () {
  const { esc, normalizar } = SPX.util;
  const { opcoes } = SPX.ui;

  // Marca temporária (7 dias) de quem foi aprovado pela revisão da página reserva.
  const MARCAS = {
    novo: ' <span class="etiqueta etiqueta-novo">novo</span>',
    atualizado: ' <span class="etiqueta etiqueta-atualizado">atualizado</span>'
  };

  function itemLista(c) {
    const turno = c.turno ? 'Turno ' + c.turno : 'Sem turno';
    const lider = c.lider ? 'Líder: ' + c.lider : 'Sem líder informado';
    return '<li><a class="resultado" href="#/ficha/' + c.id_colaborador + '">' +
      '<span class="resultado-nome">' + esc(c.nome) + (MARCAS[c.marca] || '') + '</span>' +
      '<span class="resultado-info">' + esc(turno) + ' · ' + esc(lider) + '</span>' +
    '</a></li>';
  }

  // Monta a lista agrupada pela primeira letra (A, B, C...), já na ordem que veio do banco.
  function listaAgrupada(lista) {
    let atual = '';
    return lista.map(function (c) {
      const inicial = (normalizar(c.nome).charAt(0) || '#').toUpperCase();
      const cabecalho = inicial !== atual ? '<li class="letra" aria-hidden="true">' + esc(inicial) + '</li>' : '';
      atual = inicial;
      return cabecalho + itemLista(c);
    }).join('');
  }

  function textoTotal(n) {
    if (n === 0) return 'Nenhum colaborador cadastrado ainda.';
    return n === 1 ? '1 colaborador cadastrado' : n + ' colaboradores cadastrados';
  }

  function desenhar(raiz, todos) {
    const lideres = Array.from(new Set(todos.map(c => c.lider).filter(Boolean)))
      .sort((a, b) => normalizar(a).localeCompare(normalizar(b), 'pt-BR'));

    raiz.innerHTML =
      '<section class="tela-colaboradores">' +
        '<h2>Colaboradores</h2>' +
        '<div class="colab-topo">' +
          '<p id="colab-total" class="colab-total">' + esc(textoTotal(todos.length)) + '</p>' +
          '<div id="colab-revisao" class="sino-lugar"></div>' +
        '</div>' +
        '<form id="colab-filtros" class="colab-filtros" autocomplete="off" onsubmit="return false">' +
          '<div><label class="campo-rotulo" for="colab-nome">Filtrar pelo nome</label>' +
            '<input id="colab-nome" class="campo" type="search" placeholder="Digite parte do nome"></div>' +
          '<div><label class="campo-rotulo" for="colab-turno">Turno</label>' +
            '<select id="colab-turno" class="campo">' + opcoes(SPX.regras.TURNOS, '', 'Todos') + '</select></div>' +
          '<div><label class="campo-rotulo" for="colab-lider">Líder</label>' +
            '<select id="colab-lider" class="campo">' + opcoes(lideres, '', 'Todos') + '</select></div>' +
        '</form>' +
        '<p id="colab-dica" class="dica" aria-live="polite"></p>' +
        '<ul id="colab-lista" class="colab-lista"></ul>' +
      '</section>';

    const campoNome = raiz.querySelector('#colab-nome');
    const campoTurno = raiz.querySelector('#colab-turno');
    const campoLider = raiz.querySelector('#colab-lider');
    const dica = raiz.querySelector('#colab-dica');
    const lista = raiz.querySelector('#colab-lista');

    function filtrar() {
      const nome = normalizar(campoNome.value);
      const turno = campoTurno.value;
      const lider = campoLider.value;
      const achados = todos.filter(c =>
        (!nome || normalizar(c.nome).indexOf(nome) >= 0) &&
        (!turno || c.turno === turno) &&
        (!lider || c.lider === lider)
      );
      lista.innerHTML = listaAgrupada(achados);
      const filtrando = nome || turno || lider;
      if (!todos.length) dica.textContent = '';
      else if (!achados.length) dica.textContent = 'Nenhum colaborador com esse filtro.';
      else if (filtrando) dica.textContent = 'Mostrando ' + achados.length + ' de ' + todos.length + '.';
      else dica.textContent = '';
    }

    mostrarRevisao(raiz.querySelector('#colab-revisao'));
    raiz.querySelector('#colab-filtros').addEventListener('input', filtrar);
    raiz.querySelector('#colab-filtros').addEventListener('change', filtrar);
    filtrar();
  }

  const ICONE_SINO = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/>' +
    '<path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';

  function plural(n, um, varios) {
    return '<strong>' + n + '</strong> ' + (n === 1 ? um : varios);
  }

  // Só para responsável: sino ao lado do total. Ao tocar, mostra quantos novos e quantas
  // atualizações vieram da página reserva, com o botão "Exibir" que leva à revisão.
  function mostrarRevisao(lugar) {
    if (!SPX.pode('responsavel')) return;
    SPX.data.contarPendencias().then(function (c) {
      const novos = c.novos || 0;
      const edicoes = c.edicoes || 0;
      const total = novos + edicoes;
      lugar.innerHTML =
        '<button class="sino" type="button" aria-expanded="false" aria-controls="sino-painel" ' +
          'aria-label="Revisão: ' + total + (total === 1 ? ' item esperando' : ' itens esperando') + '">' +
          ICONE_SINO + (total ? '<span class="sino-numero">' + total + '</span>' : '') +
        '</button>' +
        '<div id="sino-painel" class="sino-painel oculto">' +
          (total
            ? '<p>' + plural(novos, 'novo colaborador', 'novos colaboradores') + '</p>' +
              '<p>' + plural(edicoes, 'atualização', 'atualizações') + '</p>' +
              '<a class="botao" href="#/revisao">Exibir</a>'
            : '<p>Nada esperando revisão.</p>') +
        '</div>';

      const botao = lugar.querySelector('.sino');
      const painel = lugar.querySelector('.sino-painel');
      function abrirPainel(sim) {
        painel.classList.toggle('oculto', !sim);
        botao.setAttribute('aria-expanded', String(sim));
      }
      botao.addEventListener('click', function () { abrirPainel(painel.classList.contains('oculto')); });
      // Fecha ao tocar fora ou com Esc; quando a tela muda, o ouvinte se remove sozinho.
      function fora(evento) {
        if (!document.body.contains(lugar)) { document.removeEventListener('click', fora); document.removeEventListener('keydown', fora); return; }
        if (evento.type === 'keydown' ? evento.key === 'Escape' : !lugar.contains(evento.target)) abrirPainel(false);
      }
      document.addEventListener('click', fora);
      document.addEventListener('keydown', fora);
    }).catch(function () { /* sem a contagem, a lista continua */ });
  }

  function abrir(raiz) {
    raiz.innerHTML = SPX.ui.mensagemInfo('Carregando colaboradores…');
    SPX.data.listarColaboradores()
      .then(todos => desenhar(raiz, todos))
      .catch(erro => { raiz.innerHTML = SPX.ui.mensagemErro(erro.message); });
  }

  return abrir;
})();
