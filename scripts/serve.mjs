import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { ASSETS } from '../src/assets.js';
for(const [name,type]of [['index.html','text/html'],['styles.css','text/css'],['app.js','text/javascript'],['chart.js','text/javascript'],['events.js','text/javascript'],['data.js','text/javascript'],['catalogue.js','text/javascript']])ASSETS['/'+name]={body:await readFile('src/'+name,'utf8'),type:type+'; charset=utf-8'};
const worker=(await import('../worker/index.js')).default;
const server=http.createServer(async(req,res)=>{try{const request=new Request('http://127.0.0.1:4173'+req.url,{method:req.method});const response=await worker.fetch(request);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));}catch{res.writeHead(500);res.end('Local preview error');}});
server.listen(4173,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:4173'));
