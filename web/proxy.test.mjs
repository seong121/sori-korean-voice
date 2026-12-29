import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from './api/[route].mjs';
function response() { return { headers: {}, setHeader(k,v) { this.headers[k]=v; }, status(n) { this.code=n; return this; }, json(v) { this.body=v; return this; }, send(v) { this.body=v; return this; } }; }
test('proxy forwards only supported model routes with its server-only key', async () => {
  const original=globalThis.fetch;
  const before={url:process.env.SORI_BACKEND_URL,key:process.env.SORI_BRIDGE_TOKEN};
  process.env.SORI_BACKEND_URL='https://bridge.example'; process.env.SORI_BRIDGE_TOKEN='test-private-bridge';
  globalThis.fetch=async (url,options)=>{
    assert.ok(['https://bridge.example/listen','https://bridge.example/speak'].includes(url.href)); assert.equal(options.headers['X-Sori-Bridge'],'test-private-bridge');
    assert.ok(Buffer.isBuffer(options.body));
    if(url.pathname==='/speak')assert.equal(JSON.parse(options.body),'안녕하세요');
    return new Response(JSON.stringify({text:'안녕하세요',model:'large-v3-turbo'}),{headers:{'Content-Type':'application/json'}});
  };
  try {
    let res=response(); await handler({url:'/api/listen',method:'POST',headers:{'x-sori':'1'},body:Buffer.alloc(64000)},res);
    assert.equal(res.code,200); assert.equal(JSON.parse(res.body).model,'large-v3-turbo');
    assert.ok(!res.body.toString().includes('test-private-bridge'));
    res=response(); await handler({url:'/api/speak',method:'POST',headers:{'x-sori':'1'},body:'안녕하세요'},res); assert.equal(res.code,200);
    res=response(); await handler({url:'/api/unknown',method:'GET',headers:{}},res); assert.equal(res.code,404);
    res=response(); await handler({url:'/api/listen',method:'POST',headers:{},body:Buffer.alloc(10)},res); assert.equal(res.code,403);
    res=response(); await handler({url:'/api/listen',method:'POST',headers:{'x-sori':'1'},body:Buffer.alloc(1920001)},res); assert.equal(res.code,413);
  } finally {
    globalThis.fetch=original;
    if(before.url===undefined)delete process.env.SORI_BACKEND_URL;else process.env.SORI_BACKEND_URL=before.url;
    if(before.key===undefined)delete process.env.SORI_BRIDGE_TOKEN;else process.env.SORI_BRIDGE_TOKEN=before.key;
  }
});
