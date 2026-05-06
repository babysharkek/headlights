(async () => {
  if (typeof BareMux === 'undefined') return;
  try {
    const wispUrl = (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/wisp/';
    const conn = new BareMux.BareMuxConnection('/assets/transport/bare-worker.js');
    const current = await conn.getTransport().catch(() => null);
    if (!current || current === 'null') {
      await conn.setTransport('/assets/transport/epoxy.js', [{ wisp: wispUrl }]);
    }
  } catch (e) {
    console.warn('[Transport] EPOXY init failed, standard proxy active:', e.message);
  }
})();
