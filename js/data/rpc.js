// Chamada às funções do banco (RPC) com tratamento de erro padrão.
// Erros viram Error com mensagem pronta para mostrar na tela.
window.SPX = window.SPX || {};

SPX.rpc = (function () {
  function traduzir(erro) {
    if (!erro) return 'Erro desconhecido.';
    if (erro.code === '42501') return 'Sem permissão para esta ação.';
    return erro.message || 'Erro desconhecido.';
  }

  // Banco fora do ar (pausado, caído ou sem rede): status 0 ou 5xx, ou falha de conexão.
  function foraDoAr(resposta) {
    const msg = (resposta.error && resposta.error.message) || '';
    return resposta.status === 0 || resposta.status >= 500 || /failed to fetch|networkerror|load failed/i.test(msg);
  }

  function avisar(fora) {
    if (SPX.app && SPX.app.avisarForaDoAr) SPX.app.avisarForaDoAr(fora);
  }

  const MENSAGEM_FORA = 'O sistema está fora do ar agora. Se precisar, use a página reserva.';

  return function (nome, args) {
    return SPX.db.rpc(nome, args || {}).then(
      function (resposta) {
        if (resposta.error && foraDoAr(resposta)) { avisar(true); throw new Error(MENSAGEM_FORA); }
        avisar(false);
        if (resposta.error) throw new Error(traduzir(resposta.error));
        return resposta.data;
      },
      function () { avisar(true); throw new Error(MENSAGEM_FORA); }
    );
  };
})();
