// Endereço da página reserva (Google Apps Script > Implantar > App da Web), usada quando o sistema
// estiver fora do ar. Pode ficar aqui: a página só abre para quem entra com a conta Google da empresa
// e tem acesso ao SaúdeSPX. Vazio = o aviso de queda aparece sem o link.
window.SPX = window.SPX || {};

SPX.reserva = { url: '' };
