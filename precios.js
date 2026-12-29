/* La Kumbre — precios de la página de inicio.
   Salen de la base de datos (función "precios" en Supabase), la misma fuente de reservar.html y del bot de WhatsApp.
   Para cambiar un precio se cambia allá, no aquí. Los valores de abajo son solo el respaldo
   por si la base no responde. */
(function () {
  'use strict';
  // tarifas=nuevas trae la tabla de Gustavo (29-dic-2026): total según personas × noches.
  var URL_PRECIOS = 'https://vjatjvkdxuagispadnkk.supabase.co/functions/v1/precios?tarifas=nuevas';
  function respaldo(l) { return l.map(function (t, i) { return { unidades: i + 1, total_cop: t * 1000 }; }); }
  var tabla = respaldo([140, 260, 345, 460, 500, 600, 700, 800]), tablaNomada = respaldo([150, 300, 390, 520, 650, 690, 805, 920]);
  var P = {
    pareja: 260000, refugio1: 140000, refugio2: 115000, refugio3: 100000,
    'noche-romantica': 320000, 'descanso-profundo': 380000,
    'masaje-espalda': 50000, 'masaje-completo': 100000, 'cena-romantica': 80000, 'pedida-mano': 50000,
    'fogata-maridaje': 45000, serenata: 200000, birding: 109000, trekking: 70000, cabalgata: 130000, picnic: 60000
  };
  var nomada = [{ min: 1, max: 2, cop: 150000 }, { min: 3, max: 5, cop: 130000 }, { min: 6, max: null, cop: 115000 }];

  function fmt(n) { return '$ ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function etiqueta(t) {
    if (t.max == null) return t.min + ' noches o más';
    if (t.min === t.max) return t.min + (t.min === 1 ? ' noche' : ' noches');
    return t.min + ' a ' + t.max + ' noches';
  }
  function menor(lista) { return Math.min.apply(null, lista); }

  window.lkPrecio = function (k) { return fmt(P[k]); };
  // Total por noches para una persona: la tabla nueva trae el valor de la estadía completa.
  function filas(t) { return t.map(function (x) { return { label: x.unidades + (x.unidades === 1 ? ' noche' : ' noches'), price: fmt(x.total_cop) }; }); }
  window.lkTabla = function () {
    return tabla && { solo: filas(tabla), grupo: tabla.map(function (x) { return x.unidades + (x.unidades === 1 ? ' persona ' : ' personas ') + fmt(x.total_cop); }).join('; ') };
  };
  window.lkRefugio = function () {
    if (tabla) return filas(tabla);
    return [{ label: '1 noche', price: fmt(P.refugio1) }, { label: '2 noches', price: fmt(P.refugio2) }, { label: '3 noches o más', price: fmt(P.refugio3) }];
  };
  window.lkNomada = function () { if (tablaNomada) return filas(tablaNomada); return nomada.map(function (t) { return { label: etiqueta(t), price: fmt(t.cop) }; }); };
  window.lkDesde = function (plan) {
    var t = plan === 'nomada' ? tablaNomada : tabla;
    if (t) return fmt(menor(t.map(function (x) { return x.total_cop / x.unidades; })));
    return fmt(plan === 'nomada' ? menor(nomada.map(function (t) { return t.cop; })) : menor([P.refugio1, P.refugio2, P.refugio3]));
  };

  function valido(n) { return typeof n === 'number' && n > 0; }
  function aplicar(d) {
    var antes = JSON.stringify([P, nomada, tabla, tablaNomada]);
    if ((d.tabla || []).length === 8 && (d.tabla_nomada || []).length === 8) { tabla = d.tabla; tablaNomada = d.tabla_nomada; }
    var g = (d.glampings || [])[0] || {};
    if (valido(g.precio_noche_cop)) P.pareja = g.precio_noche_cop;
    if (valido(g.tarifa_persona_base_cop)) P.refugio1 = g.tarifa_persona_base_cop;
    if (valido(g.tarifa_persona_media_cop)) P.refugio2 = g.tarifa_persona_media_cop;
    if (valido(g.tarifa_persona_larga_cop)) P.refugio3 = g.tarifa_persona_larga_cop;
    (d.catalogo || []).forEach(function (c) { if (P.hasOwnProperty(c.slug) && valido(c.precio_cop)) P[c.slug] = c.precio_cop; });
    var n = (d.estadias || []).filter(function (t) { return t.plan === 'nomada-digital' && valido(t.precio_noche_cop); })
      .map(function (t) { return { min: t.noches_min, max: t.noches_max, cop: t.precio_noche_cop }; });
    if (n.length) nomada = n;
    return antes !== JSON.stringify([P, nomada, tabla, tablaNomada]);
  }

  fetch(URL_PRECIOS).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) { if (aplicar(d) && window.lkRepintar) window.lkRepintar(); })
    .catch(function (e) { console.warn('Precios: se muestra el respaldo', e); });
})();
