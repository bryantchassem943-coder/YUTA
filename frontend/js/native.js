/* Application Android (Capacitor) : enregistre le jeton FCM pour les notifications et la sonnerie d'appel. */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  window.LT_NATIVE = true;
  var P = C.Plugins && C.Plugins.PushNotifications;
  if (!P) return;
  var tk = function () { try { return localStorage.getItem('novahub_token'); } catch (e) { return null; } };
  var sent = '';
  P.addListener('registration', function (t) {
    if (!t || !t.value || !tk()) return;
    fetch('/api/push/fcm', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk() }, body: JSON.stringify({ token: t.value }) })
      .then(function (r) { if (r.ok) sent = t.value; }).catch(function () {});
  });
  function start() {
    if (!tk() || sent) return;
    P.checkPermissions().then(function (p) { return p.receive === 'granted' ? p : P.requestPermissions(); })
      .then(function (p) { if (p.receive === 'granted') return P.register(); }).catch(function () {});
  }
  start();
  setInterval(start, 6000);
})();
