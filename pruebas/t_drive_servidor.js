const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.evaluate(() => { window.google = { accounts: { oauth2: { initCodeClient: o => ({ requestCode: () => setTimeout(() => o.callback({ code: '4/CODIGO-de-prueba' }), 10) }) } } };
    window._serv = { conectado: false, llamadas: [] };
    window._fn = async (accion, extra) => { _serv.llamadas.push(accion); if (accion === 'driveEstado') return { drive: { disponible: true, conectado: _serv.conectado } };
      if (accion === 'driveConectar') { _serv.conectado = true; return { drive: { disponible: true, conectado: true } }; }
      if (accion === 'driveSubir') { if (!_serv.conectado) throw new Error('DRIVE_SIN_CONECTAR'); return { url: 'https://lh3.googleusercontent.com/d/SERV' + _serv.llamadas.length }; } }; });
  await pg.addScriptTag({ url: '/drive-cliente.js' });
  await pg.evaluate(() => DriveCliente.usarServidor(_fn));
  const p = pg.evaluate(() => DriveCliente.subir('data:image/jpeg;base64,/9j/AAAA', 'foto.jpg'));
  await pg.waitForTimeout(300); await pg.click('[data-si]');
  console.log('1ra:', await p);
  console.log('2da sin cartel:', await pg.evaluate(() => DriveCliente.subir('data:image/jpeg;base64,/9j/AAAA', 'foto.jpg')), '| cartel visible:', await pg.$('[data-si]') !== null);
  // otra sesión (recarga): el permiso sigue en el servidor
  await pg.evaluate(() => DriveCliente.usarServidor(_fn));
  console.log('tras recargar:', await pg.evaluate(() => DriveCliente.subir('data:image/png;base64,iVBOR', 'logo-1')));
  console.log('llamadas:', await pg.evaluate(() => _serv.llamadas.join(',')), 'errores', errs); await b.close();
})();
