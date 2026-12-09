const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const llamadas = [];
  await pg.route(/googleapis\.com/, r => { const u = r.request().url(); llamadas.push(r.request().method() + ' ' + u.replace(/\?.*/, '')); 
    if (/upload/.test(u)) return r.fulfill({ contentType: 'application/json', body: '{"id":"ARCHIVO123456"}' });
    if (/permissions/.test(u)) return r.fulfill({ contentType: 'application/json', body: '{"id":"p"}' });
    if (r.request().method() === 'POST') return r.fulfill({ contentType: 'application/json', body: '{"id":"CARPETA98765"}' });
    return r.fulfill({ contentType: 'application/json', body: '{"id":"CARPETA98765","trashed":false}' }); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.evaluate(() => { window.GOOGLE_CLIENT_ID = 'x.apps.googleusercontent.com'; window.google = { accounts: { oauth2: { initTokenClient: o => ({ requestAccessToken: () => setTimeout(() => o.callback({ access_token: 'TOK', expires_in: 3600 }), 10) }) } } }; });
  await pg.addScriptTag({ url: '/drive-cliente.js' });
  const p = pg.evaluate(() => DriveCliente.subir('data:image/jpeg;base64,/9j/AAAA', 'f.jpg'));
  await pg.waitForTimeout(300); await pg.click('[data-si]');
  console.log('url:', await p); console.log('2da (sin cartel):', await pg.evaluate(() => DriveCliente.subir('data:image/jpeg;base64,/9j/AAAA', 'g.jpg')));
  console.log(llamadas.join('\n')); console.log('errores', errs); await b.close();
})();
