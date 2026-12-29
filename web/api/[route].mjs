const routes = new Set(['status', 'listen', 'speak', 'reply']);
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const route = new URL(req.url, 'https://sori.invalid').pathname.split('/').pop();
  if (!routes.has(route)) return res.status(404).json({ error: '지원하지 않는 요청입니다.' });
  if (req.method !== (route === 'status' ? 'GET' : 'POST')) return res.status(405).json({ error: '요청 방식을 확인해 주세요.' });
  const base = process.env.SORI_BACKEND_URL, token = process.env.SORI_BRIDGE_TOKEN;
  if (!base || !token) return res.status(503).json({ error: '공유 모델 서버가 아직 연결되지 않았습니다.' });
  if (route !== 'status' && req.headers['x-sori'] !== '1') return res.status(403).json({ error: '허용되지 않은 요청입니다.' });
  try {
    let body;
    if (req.method === 'POST') {
      if (route !== 'listen' && req.body !== undefined) body = Buffer.from(JSON.stringify(req.body));
      else if (Buffer.isBuffer(req.body)) body = req.body;
      else if (typeof req.body === 'string') body = Buffer.from(req.body);
      else if (req.body !== undefined) body = Buffer.from(JSON.stringify(req.body));
      else {
        const chunks = []; let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 1920000) return res.status(413).json({ error: '음성은 30초 이내로 녹음해 주세요.' });
          chunks.push(chunk);
        }
        body = Buffer.concat(chunks);
      }
      if (!body.length || body.length > (route === 'listen' ? 1920000 : 32000)) {
        return res.status(413).json({ error: '요청 크기를 확인해 주세요. 음성은 30초 이내로 보내 주세요.' });
      }
    }
    const upstream = await fetch(new URL('/' + route, base), {
      method: req.method, headers: { 'X-Sori': '1', 'X-Sori-Bridge': token,
        'Content-Type': route === 'listen' ? 'application/octet-stream' : 'application/json' },
      body, signal: AbortSignal.timeout(240000), redirect: 'error',
    });
    const type = upstream.headers.get('content-type') || '';
    if (!type.includes('application/json') && !(route === 'speak' && upstream.ok && type.includes('audio/wav'))) {
      return res.status(503).json({ error: 'Mac 모델 서버 연결이 끊겼습니다. 잠시 후 다시 시도해 주세요.' });
    }
    res.setHeader('Content-Type', type);
    return res.status(upstream.status).send(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    return res.status(503).json({ error: 'Mac 모델 서버에 연결하지 못했어요. 서버가 켜져 있는지 확인해 주세요.' });
  }
}
