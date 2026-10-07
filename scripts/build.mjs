import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises';
const assets={};
for(const [name,type]of [['index.html','text/html'],['styles.css','text/css'],['app.js','text/javascript'],['chart.js','text/javascript'],['events.js','text/javascript'],['data.js','text/javascript'],['catalogue.js','text/javascript']])assets['/'+name]={body:await readFile('src/'+name,'utf8'),type:type+'; charset=utf-8'};
const modules=await Promise.all(['catalogue','data','snapshot'].map(async name=>(await readFile('src/'+name+'.js','utf8')).replace(/^export /gm,'')));
const worker=(await readFile('worker/index.js','utf8')).replace(/^import .*;\r?\n/gm,'');
await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js',modules.join('\n')+'\nconst ASSETS = '+JSON.stringify(assets)+';\n'+worker);
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
console.log('Built a self-contained Worker with '+Object.keys(assets).length+' browser assets.');
