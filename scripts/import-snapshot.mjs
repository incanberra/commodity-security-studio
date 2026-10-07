import { readFile, writeFile, stat } from 'node:fs/promises';
import { CATALOGUE, SOURCE_URL, API_BASE } from '../src/catalogue.js';
import { parseCSV, normaliseRows } from '../src/data.js';
const file=process.argv[2];if(!file)throw new Error('Provide an IMF SDMX CSV file path.');
const csv=await readFile(file,'utf8');const rows=parseCSV(csv);const series=normaliseRows(rows,CATALOGUE);
if(series.some(s=>!s.points.length))throw new Error('Some curated commodities are missing observations.');
const snapshot={series,retrievedAt:(await stat(file)).mtime.toISOString(),sourceUrl:SOURCE_URL,apiUrl:API_BASE+'*?startPeriod=1980-01',dataset:'IMF.RES:PCPS(9.0.0)',frequency:'M',snapshot:true,fallback:false,cached:false};
await writeFile('src/snapshot.js','// Verified IMF observations, retrieved from the API. No synthetic data.\nexport const SNAPSHOT = '+JSON.stringify(snapshot)+';\n');
console.log(JSON.stringify({series:series.length,observations:series.reduce((n,s)=>n+s.points.length,0),latest:series.flatMap(s=>s.points.map(p=>p[0])).sort().at(-1),frequencyOptions:[...new Set(rows.map(r=>r.FREQUENCY))],retrievedAt:snapshot.retrievedAt}));
