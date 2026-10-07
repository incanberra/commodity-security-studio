import { CATALOGUE, SOURCE_URL, API_BASE } from '../src/catalogue.js';
import { parseCSV, normaliseRows } from '../src/data.js';
import { SNAPSHOT } from '../src/snapshot.js';
import { ASSETS } from '../src/assets.js';
const headers = {
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'strict-origin-when-cross-origin',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com; form-action 'self'",
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
};
const json=value=>new Response(JSON.stringify(value),{headers:{...headers,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
async function getData(request,ctx){
  const force=new URL(request.url).searchParams.get('refresh')==='1';
  const cache=typeof caches!=='undefined'?caches.default:null;
  const key=new Request(new URL('/__imf_monthly_cache_v1',request.url));
  if(cache&&!force){const found=await cache.match(key);if(found){const data=await found.json();return json({...data,cached:true});}}
  try{
    const codes=CATALOGUE.map(s=>s.id).join('+');
    const url=API_BASE+'G001.'+codes+'.USD+INDEX.M';
    const response=await fetch(url,{headers:{Accept:'application/vnd.sdmx.data+csv;version=2.0'},signal:AbortSignal.timeout(45000)});
    if(!response.ok)throw new Error('IMF response '+response.status);
    const series=normaliseRows(parseCSV(await response.text()),CATALOGUE);
    if(series.some(s=>!s.points.length))throw new Error('IMF returned incomplete commodity coverage');
    const data={series,retrievedAt:new Date().toISOString(),sourceUrl:SOURCE_URL,apiUrl:url,dataset:'IMF.RES:PCPS(9.0.0)',frequency:'M',snapshot:false,fallback:false,cached:false};
    if(cache){const task=cache.put(key,new Response(JSON.stringify(data),{headers:{'Cache-Control':'public, max-age=21600','Content-Type':'application/json'}}));if(ctx?.waitUntil)ctx.waitUntil(task);else await task;}
    return json(data);
  }catch{return json({...SNAPSHOT,snapshot:true,fallback:true,cached:false,warning:'The live IMF request failed. This is the verified bundled IMF snapshot; check the retrieval date.'});}
}
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{...headers,Allow:'GET, HEAD'}});
    if(url.pathname==='/api/snapshot')return json({...SNAPSHOT,snapshot:true,fallback:false,cached:false});
    if(url.pathname==='/api/data')return getData(request,ctx);
    const path=url.pathname==='/'?'/index.html':url.pathname;
    const asset=ASSETS[path];
    if(!asset)return new Response('Not found',{status:404,headers});
    return new Response(request.method==='HEAD'?null:asset.body,{headers:{...headers,'Content-Type':asset.type,'Cache-Control':path.endsWith('.html')?'no-cache':'public, max-age=300'}});
  },
};
