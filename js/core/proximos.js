// Distância e ordem dos hospitais e UPAs mais próximos. Tudo é calculado no aparelho:
// a localização da pessoa não sai daqui.
window.SPX = window.SPX || {};

SPX.proximos = (function () {
  const RAIO_TERRA_METROS = 6371000;
  const paraRadianos = (graus) => graus * Math.PI / 180;

  // Distância em linha reta, em metros (fórmula de haversine).
  function distancia(lat1, lng1, lat2, lng2) {
    const a = Math.sin(paraRadianos(lat2 - lat1) / 2) ** 2 +
      Math.cos(paraRadianos(lat1)) * Math.cos(paraRadianos(lat2)) * Math.sin(paraRadianos(lng2 - lng1) / 2) ** 2;
    return 2 * RAIO_TERRA_METROS * Math.asin(Math.sqrt(a));
  }

  // Os mais próximos de (lat, lng), do mais perto para o mais longe, com "metros" em cada um.
  // tipo: 'Hospital', 'UPA' ou vazio (todos).
  function maisProximos(lista, lat, lng, opcoes) {
    const limite = (opcoes && opcoes.limite) || 5;
    const tipo = opcoes && opcoes.tipo;
    if (!isFinite(Number(lat)) || !isFinite(Number(lng))) return [];
    return lista
      .filter(l => !tipo || l.tipo === tipo)
      .map(l => Object.assign({}, l, { metros: distancia(Number(lat), Number(lng), l.lat, l.lng) }))
      .sort((a, b) => a.metros - b.metros)
      .slice(0, limite);
  }

  // 850 m, 3,4 km, 12 km.
  function formatarDistancia(metros) {
    if (metros < 1000) return Math.round(metros / 10) * 10 + ' m';
    const km = metros / 1000;
    return (km < 10 ? km.toFixed(1) : String(Math.round(km))).replace('.', ',') + ' km';
  }

  return { distancia, maisProximos, formatarDistancia };
})();
