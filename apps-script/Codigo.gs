// SaúdeSPX — planilha reserva (Google Apps Script, ligado à planilha).
//
// O que faz:
//   * manterAcordado: chama o banco 1 vez por dia, para o Supabase não pausar por falta de uso;
//   * copiarBackup: copia os colaboradores para a planilha (a cada 6 horas);
//   * página reserva (doGet): consulta e cadastro/edição quando o sistema estiver fora do ar.
//     O que for salvo nela vai para a aba "_fila" e, quando o banco responder, segue para a
//     REVISÃO no sistema (enviarFila, a cada 15 minutos). Nada entra direto no sistema.
//
// Configuração (Configurações do projeto > Propriedades do script), nunca no código:
//   SUPABASE_URL     endereço do projeto Supabase
//   SUPABASE_CHAVE   chave publicável (a mesma do site)
//   TOKEN_PLANILHA   código secreto criado no banco (supabase/09_planilha.sql)

const ABA = {
  colaboradores: 'Colaboradores',
  info: 'Info',
  dados: '_dados',
  lideres: '_lideres',
  acessos: '_acessos',
  fila: '_fila'
};

const NIVEIS = ['leitura', 'edicao', 'responsavel'];
const CABECALHO_FILA = ['id', 'tipo', 'id_colaborador', 'base_atualizado_em', 'dados', 'enviado_por', 'enviado_em', 'situacao', 'recebido_em'];

// ---------------------------------------------------------------------------
// Banco
// ---------------------------------------------------------------------------
function config_() {
  const p = PropertiesService.getScriptProperties();
  const c = { url: p.getProperty('SUPABASE_URL'), chave: p.getProperty('SUPABASE_CHAVE'), token: p.getProperty('TOKEN_PLANILHA') };
  if (!c.url || !c.chave || !c.token) throw new Error('Faltam as Propriedades do script (SUPABASE_URL, SUPABASE_CHAVE, TOKEN_PLANILHA).');
  return c;
}

function chamar_(funcao, args) {
  const c = config_();
  const resposta = UrlFetchApp.fetch(c.url.replace(/\/$/, '') + '/rest/v1/rpc/' + funcao, {
    method: 'post',
    contentType: 'application/json',
    headers: { apikey: c.chave },
    payload: JSON.stringify(args || {}),
    muteHttpExceptions: true
  });
  const codigo = resposta.getResponseCode();
  if (codigo >= 300) throw new Error('Banco respondeu ' + codigo + ': ' + resposta.getContentText().slice(0, 200));
  return JSON.parse(resposta.getContentText());
}

// ---------------------------------------------------------------------------
// Gatilhos
// ---------------------------------------------------------------------------
function manterAcordado() {
  chamar_('ping');
}

function copiarBackup() {
  const c = config_();
  const copia = chamar_('planilha_exportar', { p_token: c.token });
  const planilha = SpreadsheetApp.getActive();

  const linhas = copia.colaboradores.map(function (x) {
    return [
      x.id_colaborador, x.nome, x.turno || '', x.tipo_sanguineo || '',
      x.alergia_remedio ? 'Sim' : 'Não', x.alergia_qual || '', x.comorbidades || '',
      x.cpf ? formatarCpf_(x.cpf) : '', x.lider || '',
      (x.contatos || []).map(function (k) { return k.nome + ': ' + k.telefone; }).join(' | ')
    ];
  });
  escrever_(planilha, ABA.colaboradores,
    ['ID', 'Nome', 'Turno', 'Tipo sanguíneo', 'Alergia a remédio', 'Qual remédio', 'Comorbidades', 'CPF', 'Líder', 'Contatos de emergência'],
    linhas, false);
  escrever_(planilha, ABA.dados, ['dados'], copia.colaboradores.map(function (x) { return [JSON.stringify(x)]; }), true);
  escrever_(planilha, ABA.lideres, ['nome', 'turno'], copia.lideres.map(function (l) { return [l.nome, l.turno || '']; }), true);
  escrever_(planilha, ABA.acessos, ['email', 'nome', 'nivel'], copia.acessos.map(function (a) { return [a.email, a.nome || '', a.nivel]; }), true);
  escrever_(planilha, ABA.info, ['Informação', 'Valor'], [
    ['Última cópia do sistema', new Date(copia.gerado_em)],
    ['Colaboradores na cópia', copia.colaboradores.length],
    ['Página reserva (use quando o sistema estiver fora do ar)', 'Abrir a página reserva'],
    ['Aviso', 'Cópia automática. Não edite esta planilha: use a página reserva.']
  ], false);
  mostrarLinkDaReserva_(planilha);
  travarTudo_(planilha);
}

// Deixa o link da página reserva clicável na aba Info e coloca essa aba em primeiro, para ser a
// primeira coisa que a pessoa vê ao abrir a planilha.
function mostrarLinkDaReserva_(planilha) {
  const aba = planilha.getSheetByName(ABA.info);
  const url = urlReserva_();
  if (url) {
    aba.getRange(4, 2).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Abrir a página reserva').setLinkUrl(url).build());
  } else {
    aba.getRange(4, 2).setValue('Ainda não publicada: Implantar > Nova implantação > App da Web.');
  }
  aba.setColumnWidth(1, 340);
  aba.setColumnWidth(2, 420);
  planilha.setActiveSheet(aba);
  planilha.moveActiveSheet(1);
}

// Endereço do App da Web publicado (ou, se preferir, a propriedade URL_RESERVA).
function urlReserva_() {
  const propriedade = PropertiesService.getScriptProperties().getProperty('URL_RESERVA');
  if (propriedade) return propriedade;
  try { return ScriptApp.getService().getUrl() || ''; } catch (e) { return ''; }
}

// Trava TODAS as abas da planilha (inclusive as que não são do script), a cada cópia.
function travarTudo_(planilha) {
  planilha.getSheets().forEach(proteger_);
}

function enviarFila() {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(20000)) return;
  try {
    const aba = abaFila_();
    const valores = aba.getDataRange().getValues();
    const pendentes = [];
    for (let i = 1; i < valores.length; i++) {
      if (valores[i][7] === 'aguardando') {
        pendentes.push({
          linha: i + 1,
          proposta: {
            id: String(valores[i][0]), tipo: valores[i][1],
            id_colaborador: valores[i][2] === '' ? null : Number(valores[i][2]),
            base_atualizado_em: dataTexto_(valores[i][3]),
            dados: JSON.parse(valores[i][4]),
            enviado_por: valores[i][5], enviado_em: dataTexto_(valores[i][6])
          }
        });
      }
    }
    if (!pendentes.length) return;
    const recebidos = chamar_('planilha_enviar', { p_token: config_().token, p_propostas: pendentes.slice(0, 200).map(function (p) { return p.proposta; }) });
    const agora = new Date();
    pendentes.forEach(function (p) {
      if (recebidos.indexOf(p.proposta.id) >= 0) aba.getRange(p.linha, 8, 1, 2).setValues([['enviado', agora]]);
    });
  } finally {
    trava.releaseLock();
  }
}

// Rodar uma vez, pelo editor, para ligar os gatilhos automáticos.
function instalarGatilhos() {
  ScriptApp.getProjectTriggers().forEach(function (g) {
    if (['manterAcordado', 'copiarBackup', 'enviarFila'].indexOf(g.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(g);
  });
  ScriptApp.newTrigger('manterAcordado').timeBased().everyDays(1).atHour(6).create();
  ScriptApp.newTrigger('copiarBackup').timeBased().everyHours(6).create();
  ScriptApp.newTrigger('enviarFila').timeBased().everyMinutes(15).create();
  abaFila_();
  copiarBackup();
}

// ---------------------------------------------------------------------------
// Página reserva
// ---------------------------------------------------------------------------
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Pagina')
    .setTitle('SaúdeSPX — reserva')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// Quem está usando a página e o que pode fazer (pela cópia da lista de acessos).
function quemSou_() {
  const email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  const linhas = lerAba_(ABA.acessos);
  const achado = linhas.filter(function (l) { return String(l[0]).toLowerCase() === email; })[0];
  return { email: email, nivel: achado ? achado[2] : null, nome: achado ? achado[1] : '' };
}

function pode_(nivel, minimo) {
  return NIVEIS.indexOf(nivel) >= NIVEIS.indexOf(minimo) && NIVEIS.indexOf(nivel) >= 0;
}

function carregar() {
  const eu = quemSou_();
  if (!eu.email) return { erro: 'Entre com a sua conta Google da empresa para usar a página reserva.' };
  if (!pode_(eu.nivel, 'leitura')) return { erro: 'O seu e-mail (' + eu.email + ') não tem acesso ao SaúdeSPX.' };
  const info = lerAba_(ABA.info);
  const fila = lerAba_(ABA.fila);
  return {
    email: eu.email,
    nivel: eu.nivel,
    copiaEm: info.length ? new Date(info[0][1]).toISOString() : null,
    colaboradores: lerAba_(ABA.dados).map(function (l) { return JSON.parse(l[0]); }),
    lideres: lerAba_(ABA.lideres).map(function (l) { return l[0]; }),
    minhasAguardando: fila.filter(function (l) { return l[5] === eu.email && l[7] === 'aguardando'; }).length
  };
}

// Guarda a proposta na fila (nunca na cópia) e tenta enviar na hora, se o banco responder.
function salvarProposta(proposta) {
  const eu = quemSou_();
  if (!pode_(eu.nivel, 'edicao')) throw new Error('O seu nível de acesso não permite cadastrar ou editar.');
  const dados = proposta && proposta.dados;
  if (!dados || String(dados.nome || '').replace(/\s+/g, ' ').trim().length < 2) throw new Error('Informe o nome do colaborador.');
  if (proposta.tipo !== 'novo' && proposta.tipo !== 'edicao') throw new Error('Tipo inválido.');
  if (proposta.tipo === 'edicao' && !(Number(proposta.id_colaborador) > 0)) throw new Error('Colaborador inválido.');

  abaFila_().appendRow([
    Utilities.getUuid(), proposta.tipo,
    proposta.tipo === 'edicao' ? Number(proposta.id_colaborador) : '',
    proposta.base_atualizado_em || '',
    JSON.stringify(dados), eu.email, new Date().toISOString(), 'aguardando', ''
  ]);

  try {
    enviarFila();
  } catch (e) {
    // banco fora do ar: o gatilho de 15 em 15 minutos tenta de novo
  }
  return 'Salvo. Vai para a revisão de um responsável no sistema; se ele estiver fora do ar, segue sozinho quando voltar.';
}

// ---------------------------------------------------------------------------
// Apoio
// ---------------------------------------------------------------------------
function abaFila_() {
  const planilha = SpreadsheetApp.getActive();
  let aba = planilha.getSheetByName(ABA.fila);
  if (!aba) {
    aba = planilha.insertSheet(ABA.fila);
    aba.appendRow(CABECALHO_FILA);
    aba.hideSheet();
    proteger_(aba);
  }
  return aba;
}

function lerAba_(nome) {
  const aba = SpreadsheetApp.getActive().getSheetByName(nome);
  if (!aba || aba.getLastRow() < 2) return [];
  return aba.getRange(2, 1, aba.getLastRow() - 1, aba.getLastColumn()).getValues();
}

// Reescreve a aba inteira, protege contra edição e, se for interna, esconde.
function escrever_(planilha, nome, cabecalho, linhas, oculta) {
  let aba = planilha.getSheetByName(nome) || planilha.insertSheet(nome);
  aba.clearContents();
  aba.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]).setFontWeight('bold');
  if (linhas.length) aba.getRange(2, 1, linhas.length, cabecalho.length).setValues(linhas);
  aba.setFrozenRows(1);
  if (oculta) aba.hideSheet();
  proteger_(aba);
}

// Só o dono da planilha (quem instalou o script) edita; os demais só leem. O Google sempre deixa o
// dono editar, por isso a planilha deve ficar na conta do responsável que cuida dela.
function proteger_(aba) {
  const p = aba.getProtections(SpreadsheetApp.ProtectionType.SHEET)[0] || aba.protect();
  p.setDescription('Cópia automática do SaúdeSPX');
  p.removeEditors(p.getEditors());
  if (p.canDomainEdit()) p.setDomainEdit(false);
}

// A planilha pode transformar texto de data em data de verdade; aqui volta para texto ISO.
function dataTexto_(v) {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : null;
}

function formatarCpf_(c) {
  const d = String(c).replace(/\D/g, '');
  return d.length === 11 ? d.slice(0, 3) + '.' + d.slice(3, 6) + '.' + d.slice(6, 9) + '-' + d.slice(9) : d;
}
