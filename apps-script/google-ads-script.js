/**
 * Google Ads → Panel de suscripciones (gratis)
 * Pegar en Google Ads: Herramientas › Acciones masivas › Secuencias de comandos › +
 * Programar: "Diariamente". Escribe en la hoja "Ads" de la planilla del panel
 * los números de cada campaña por día (últimos 90 días).
 */
var URL_PLANILLA = 'PEGAR_ACA_LA_URL_DE_LA_PLANILLA_DEL_PANEL';

function main() {
  var ss = SpreadsheetApp.openByUrl(URL_PLANILLA);
  var h = ss.getSheetByName('Ads') || ss.insertSheet('Ads');
  var moneda = AdsApp.currentAccount().getCurrencyCode();
  var hasta = new Date(), desde = new Date(hasta.getTime() - 89 * 864e5);
  var f = function (d) { return Utilities.formatDate(d, AdsApp.currentAccount().getTimeZone(), 'yyyy-MM-dd'); };
  var q = 'SELECT segments.date, campaign.name, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions ' +
          'FROM campaign WHERE segments.date BETWEEN "' + f(desde) + '" AND "' + f(hasta) + '" AND metrics.impressions > 0';
  var filas = [], it = AdsApp.search(q);
  while (it.hasNext()) {
    var r = it.next();
    filas.push([r.segments.date, r.campaign.name, Number(r.metrics.impressions), Number(r.metrics.clicks),
      Math.round(Number(r.metrics.costMicros) / 1e4) / 100, Number(r.metrics.conversions), moneda]);
  }
  filas.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
  h.clearContents();
  h.getRange(1, 1, 1, 7).setValues([['fecha', 'campania', 'impresiones', 'clics', 'costo', 'conversiones', 'moneda']]).setFontWeight('bold');
  h.getRange(1, 9).setValue(Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd HH:mm'));
  if (filas.length) h.getRange(2, 1, filas.length, 7).setNumberFormat('@').setValues(filas.map(function (x) { return x.map(String); }));
  Logger.log(filas.length + ' filas escritas');
}
