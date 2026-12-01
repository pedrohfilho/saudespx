// Aba Emergência: telefones importantes, hospital ou UPA perto (minha localização, base ou outro lugar)
// e quem cuida do sistema. Nenhum dado de pessoa é enviado: só se abre o mapa.
window.SPX = window.SPX || {};
SPX.screens = SPX.screens || {};

SPX.screens.emergencia = (function () {
  const { esc, telefoneParaLink } = SPX.util;

  const TELEFONES = [
    { nome: 'SAMU', numero: '192', descricao: 'Ambulância e atendimento médico de urgência' },
    { nome: 'Bombeiros', numero: '193', descricao: 'Incêndio, resgate e salvamento' },
    { nome: 'Polícia', numero: '190', descricao: 'Polícia Militar' },
    { nome: 'Defesa Civil', numero: '199', descricao: 'Desabamento, alagamento e queda de árvore' },
    { nome: 'Disque-Intoxicação', numero: '0800 722 6001', descricao: 'Intoxicação e envenenamento (24 horas, gratuito)' },
    { nome: 'Polícia Rodoviária Federal', numero: '191', descricao: 'Acidentes em rodovia federal' }
  ];

  function itemTelefone(t) {
    return '<li class="telefone">' +
      '<div class="telefone-dados">' +
        '<span class="telefone-nome">' + esc(t.nome) + ' <span class="telefone-numero">' + esc(t.numero) + '</span></span>' +
        '<span class="telefone-desc">' + esc(t.descricao) + '</span>' +
      '</div>' +
      '<a class="botao" href="tel:' + esc(telefoneParaLink(t.numero)) + '" aria-label="Ligar para ' + esc(t.nome) + ' ' + esc(t.numero) + '">Ligar</a>' +
    '</li>';
  }

  const FILTROS = [['', 'Todos'], ['Hospital', 'Hospitais'], ['UPA', 'UPAs']];
  const LIMITE_LISTA = 6;

  function blocoMapa() {
    return '<section class="bloco">' +
      '<h3>Hospital ou UPA perto</h3>' +
      '<p class="aviso-grave">Em caso grave, ligue primeiro para o SAMU: 192.</p>' +
      '<div class="mapa-acoes">' +
        '<button id="mapa-localizar" class="botao" type="button">Usar minha localização</button>' +
        '<button id="mapa-base" class="botao botao-secundario" type="button">Perto da base</button>' +
      '</div>' +
      '<p id="mapa-origem" class="dica" aria-live="polite"></p>' +
      '<div class="mapa-filtros" role="group" aria-label="Tipo de lugar">' +
        FILTROS.map(f => '<button class="botao botao-secundario" type="button" data-filtro="' + f[0] + '" aria-pressed="false">' + f[1] + '</button>').join('') +
      '</div>' +
      '<ul id="mapa-lista" class="mapa-lista"></ul>' +
      '<p class="dica">A distância é em linha reta, então a rota pode ser maior. Hospitais particulares podem depender do plano. ' +
        'A lista é fixa e pode estar incompleta: confira no mapa. A sua localização só é usada neste aparelho para calcular a distância e não é enviada nem guardada.</p>' +
      '<details class="mapa-outro">' +
        '<summary>Procurar em outro lugar</summary>' +
        '<label class="campo-rotulo" for="mapa-lugar">Bairro ou endereço</label>' +
        '<input id="mapa-lugar" class="campo" placeholder="Ex.: Brotas, Salvador" autocomplete="off">' +
        '<div class="mapa-links">' +
          '<button id="mapa-lugar-hospital" class="botao botao-secundario" type="button">Hospital nesse lugar</button>' +
          '<button id="mapa-lugar-upa" class="botao botao-secundario" type="button">UPA nesse lugar</button>' +
        '</div>' +
        '<div id="mapa-lugar-aviso" class="mapa-retorno" aria-live="polite"></div>' +
      '</details>' +
    '</section>';
  }

  function itemLugar(l) {
    const classe = l.tipo === 'UPA' ? 'tipo-upa' : 'tipo-hospital';
    const ligar = l.telefone
      ? '<a class="botao botao-secundario" href="tel:' + esc(telefoneParaLink(l.telefone)) + '">Ligar</a>'
      : '';
    return '<li class="lugar">' +
      '<div class="lugar-dados">' +
        '<span class="lugar-nome">' + esc(l.nome) + '</span>' +
        '<span class="lugar-info"><span class="tipo-lugar ' + classe + '">' + esc(l.tipo) + '</span> ' +
          esc(SPX.proximos.formatarDistancia(l.metros)) + (l.particular ? ' · particular' : '') + '</span>' +
      '</div>' +
      '<div class="lugar-acoes">' +
        '<a class="botao" href="' + esc(SPX.mapa.rota(l.lat, l.lng)) + '" target="_blank" rel="noopener noreferrer">Rota</a>' +
        ligar +
        '<a class="botao botao-secundario" href="' + esc(SPX.mapa.uber(l.lat, l.lng, l.nome)) + '" target="_blank" rel="noopener noreferrer">Uber</a>' +
      '</div>' +
    '</li>';
  }

  function ligarMapa(raiz) {
    const origemTexto = raiz.querySelector('#mapa-origem');
    const botaoLocal = raiz.querySelector('#mapa-localizar');
    const lista = raiz.querySelector('#mapa-lista');
    const filtros = raiz.querySelectorAll('[data-filtro]');
    // De onde medir: começa pela base e passa para a localização da pessoa quando ela pedir.
    let origem = { lat: SPX.base.lat, lng: SPX.base.lng, rotulo: 'Perto da base (' + SPX.base.nome + ')' };
    let filtro = '';

    function desenhar(aviso) {
      const achados = SPX.proximos.maisProximos(SPX.hospitais, origem.lat, origem.lng, { limite: LIMITE_LISTA, tipo: filtro });
      origemTexto.textContent = aviso ? aviso + ' ' + origem.rotulo : origem.rotulo;
      lista.innerHTML = achados.length ? achados.map(itemLugar).join('') : '<li class="dica">Nenhum lugar na lista.</li>';
      filtros.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.filtro === filtro)); });
    }

    filtros.forEach(function (b) {
      b.addEventListener('click', function () { filtro = b.dataset.filtro; desenhar(); });
    });

    function voltarParaBase(aviso) {
      origem = { lat: SPX.base.lat, lng: SPX.base.lng, rotulo: 'Perto da base (' + SPX.base.nome + ')' };
      desenhar(aviso);
    }

    raiz.querySelector('#mapa-base').addEventListener('click', function () { voltarParaBase(); });

    botaoLocal.addEventListener('click', function () {
      if (!navigator.geolocation) {
        voltarParaBase('Este aparelho não informa a localização.');
        return;
      }
      botaoLocal.disabled = true;
      origemTexto.textContent = 'Procurando a sua localização…';
      navigator.geolocation.getCurrentPosition(function (posicao) {
        botaoLocal.disabled = false;
        origem = { lat: posicao.coords.latitude, lng: posicao.coords.longitude, rotulo: 'Perto de você agora' };
        desenhar();
      }, function (erro) {
        botaoLocal.disabled = false;
        voltarParaBase(erro && erro.code === 1
          ? 'A localização foi bloqueada (libere nas permissões do navegador).'
          : 'Não deu para pegar a localização agora.');
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
    });

    function abrirNoLugar(procurar) {
      const lugar = raiz.querySelector('#mapa-lugar').value.trim();
      const retorno = raiz.querySelector('#mapa-lugar-aviso');
      if (!lugar) {
        retorno.innerHTML = SPX.ui.mensagemErro('Digite o bairro ou o endereço.');
        return;
      }
      retorno.innerHTML = '';
      window.open(SPX.mapa.porLugar(procurar, lugar), '_blank', 'noopener');
    }

    raiz.querySelector('#mapa-lugar-hospital').addEventListener('click', function () { abrirNoLugar('hospital'); });
    raiz.querySelector('#mapa-lugar-upa').addEventListener('click', function () { abrirNoLugar('UPA 24 horas'); });

    desenhar();
  }

  function listaEquipe(titulo, pessoas) {
    if (!pessoas.length) return '';
    return '<h4>' + esc(titulo) + '</h4>' +
      '<ul class="equipe-lista">' + pessoas.map(p => '<li>' + esc(p.nome) + '</li>').join('') + '</ul>';
  }

  // Quem pode ajudar: responsáveis e quem edita. Se a lista não carregar, o resto da aba continua valendo.
  function carregarEquipe(raiz) {
    SPX.data.listarEquipe().then(function (equipe) {
      const responsaveis = equipe.filter(p => p.nivel === 'responsavel');
      const editores = equipe.filter(p => p.nivel === 'edicao');
      if (!responsaveis.length && !editores.length) return;
      raiz.querySelector('#equipe-bloco').innerHTML =
        '<h3>Quem cuida do sistema</h3>' +
        '<p class="dica">Para pedir acesso, corrigir um cadastro ou tirar uma dúvida, fale com um deles.</p>' +
        listaEquipe('Responsáveis (editam, apagam e liberam acessos)', responsaveis) +
        listaEquipe('Também podem editar', editores);
      raiz.querySelector('#equipe-bloco').classList.remove('oculto');
    }).catch(function () { /* sem a lista, a aba segue funcionando */ });
  }

  function abrir(raiz) {
    raiz.innerHTML =
      '<section class="tela-emergencia">' +
        '<h2>Emergência</h2>' +
        '<section class="bloco">' +
          '<h3>Telefones</h3>' +
          '<ul class="telefones">' + TELEFONES.map(itemTelefone).join('') + '</ul>' +
        '</section>' +
        blocoMapa() +
        '<section id="equipe-bloco" class="bloco oculto"></section>' +
      '</section>';

    ligarMapa(raiz);
    carregarEquipe(raiz);
  }

  return abrir;
})();
