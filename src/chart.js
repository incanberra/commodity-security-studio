import { visibleEvents } from './events.js';
export const PALETTES={security:['#17595b','#c3832e','#48749b','#ac546a','#706894','#647c3e'],accessible:['#0072b2','#d55e00','#009e73','#cc79a7','#a66b00','#606b74'],mono:['#142e39','#142e39','#142e39','#142e39','#142e39','#142e39']};
export function chartPalette(settings){return settings.theme==='dark'?(settings.palette==='mono'?Array(6).fill('#e2edef'):['#73c6b7','#efb866','#7eb5e0','#e58fa4','#b6a6e0','#afc987']):(PALETTES[settings.palette]||PALETTES.security);}
export const escapeXML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function dateLabel(date,full=false){return new Date(date+'-01T00:00:00Z').toLocaleDateString('en-AU',{year:'numeric',month:full?'long':'short',timeZone:'UTC'});}
export function numberLabel(n){return Math.abs(n)>=10000?n.toLocaleString('en-AU',{maximumFractionDigits:0}):Math.abs(n)>=100?n.toLocaleString('en-AU',{maximumFractionDigits:1}):n.toLocaleString('en-AU',{maximumFractionDigits:2});}
const wrap=(s,max)=>{const lines=[];let line='';for(const word of String(s||'').split(/\s+/)){if((line+' '+word).trim().length>max&&line){lines.push(line);line='';}line+=(line?' ':'')+word;}if(line)lines.push(line);return lines;};
export function renderChart(data,settings,provenance){
  const W=1200,H=settings.aspect==='square'?1200:settings.aspect==='report'?900:675;
  const dark=settings.theme==='dark',bg=dark?'#102a36':settings.theme==='warm'?'#faf7ef':'#ffffff',ink=dark?'#eaf1f2':'#17333d',muted=dark?'#a2b7bf':'#667a83',grid=dark?'#2e4753':'#e1e7e9';
  const palette=chartPalette(settings);
  const colours=data.series.map((s,i)=>settings.colours[s.id]||palette[i%palette.length]);
  const dashes=settings.palette==='mono'?['','10 5','3 5','14 4 3 4','8 3 2 3','2 3']:['','','','','',''];
  const titleLines=wrap(settings.title||'Commodity prices',64),subtitleLines=wrap(settings.subtitle,112);
  const noteLines=wrap(settings.note,128);
  const allDates=data.series.flatMap(s=>s.points.filter(p=>p.value!==null).map(p=>p.date)),latest=allDates.sort().at(-1), earliest=allDates.sort()[0];
  const sourceLines=[`Source: IMF Primary Commodity Price System · IMF.RES:PCPS(9.0.0) · Monthly averages · Observations ${dateLabel(earliest)}–${dateLabel(latest)}`,
    `Data retrieved ${provenance.retrievedAt.slice(0,10)} (UTC)${provenance.fallback?' · Bundled IMF snapshot; live refresh unavailable':provenance.snapshot?' · Bundled IMF snapshot':' · IMF API'}${settings.smooth>1?' · '+settings.smooth+'-month trailing average':''}`,
    ...(settings.credit?[settings.credit]:[])];
  if(settings.mode==='index')sourceLines.push(`Rebased to ${dateLabel(data.base)} = 100. Nominal benchmark prices and IMF indices; not adjusted for inflation.`);
  else if(settings.mode==='native')sourceLines.push('Nominal benchmark prices / IMF indices; not adjusted for inflation. Missing observations remain gaps.');
  else sourceLines.push((settings.mode==='yoy'?'Change from the same month one year earlier.':'Change from the previous month.')+' Missing observations remain gaps.');
  if(settings.events)sourceLines.push('Event markers are contextual and do not establish causation.');
  const markedEvents=visibleEvents(settings,monthFromNumber(data.start),monthFromNumber(data.end));
  const footerLines=[...noteLines,...sourceLines];
  const legendY=55+titleLines.length*36+(subtitleLines.length?subtitleLines.length*23+12:8);
  const legendRows=Math.ceil(data.series.length/3), top=legendY+legendRows*30+44;
  const left=100,right=settings.endLabels?W-130:W-65,bottom=H-100-footerLines.length*19;
  if(bottom-top<130)throw new Error('There is too much text for this chart format. Shorten the title or note, or use 4:3 / square format.');
  const values=data.series.flatMap(s=>s.points.map(p=>p.value).filter(v=>v!==null));
  const logarithmic=settings.scale==='log';
  if(logarithmic&&values.some(v=>v<=0))throw new Error('Logarithmic charts require positive values. Choose automatic scale for these observations.');
  let min=Math.min(...values),max=Math.max(...values);
  if(settings.scale==='zero'){min=Math.min(0,min);max=Math.max(0,max);}
  if(settings.scale==='manual'){
    min=Number(settings.yMin);max=Number(settings.yMax);
    if(settings.yMin===''||settings.yMax===''||!Number.isFinite(min)||!Number.isFinite(max)||max<=min)throw new Error('Enter valid vertical bounds; the maximum must exceed the minimum.');
  }else if(logarithmic){min=Math.log10(min);max=Math.log10(max);const pad=(max-min||.2)*.08;min-=pad;max+=pad;}
  else{const span=max-min||Math.max(Math.abs(max)*.2,1);min-=span*.08;max+=span*.08;const step=niceStep((max-min)/5);min=Math.floor(min/step)*step;max=Math.ceil(max/step)*step;if(settings.scale==='zero'&&values.every(v=>v>=0))min=0;}
  const x=m=>left+(m-data.start)/Math.max(1,data.end-data.start)*(right-left);
  const y=v=>bottom-((logarithmic?Math.log10(v):v)-min)/(max-min)*(bottom-top);
  const text=(xv,yv,s,size=14,fill=ink,extra='')=>`<text x="${xv}" y="${yv}" fill="${fill}" font-size="${size}" ${extra}>${escapeXML(s)}</text>`;
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${settings.width}" height="${Math.round(settings.width*H/W)}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="chart-title chart-desc"><title id="chart-title">${escapeXML(settings.title||'Commodity prices')}</title><desc id="chart-desc">${escapeXML(data.unit+'; '+data.series.map(s=>s.name).join(', ')+'; monthly IMF data. '+(settings.note||''))}</desc><defs><clipPath id="plot-clip"><rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}"/></clipPath></defs><rect width="${W}" height="${H}" fill="${bg}"/><g font-family="Arial, Helvetica, sans-serif">`;
  svg+=`<rect x="42" y="34" width="5" height="${Math.max(30,titleLines.length*36-5)}" fill="${dark?'#71bdac':'#17595b'}"/>`;
  titleLines.forEach((line,i)=>svg+=text(62,58+i*36,line,30,ink,`font-family="${settings.font==='serif'?'Georgia, serif':'Arial, Helvetica, sans-serif'}" font-weight="${settings.font==='serif'?'400':'600'}"`));
  subtitleLines.forEach((line,i)=>svg+=text(62,64+titleLines.length*36+i*23,line,16,muted));
  data.series.forEach((s,i)=>{const col=i%3,row=Math.floor(i/3),lx=62+col*370,ly=legendY+row*30;svg+=`<line x1="${lx}" x2="${lx+25}" y1="${ly}" y2="${ly}" stroke="${colours[i]}" stroke-width="3" ${dashes[i]?`stroke-dasharray="${dashes[i]}"`:''}/>`+text(lx+34,ly+5,s.name,14,ink);});
  svg+=text(left,top-16,data.unit+(logarithmic?' · log scale':''),13,muted);
  const ticks=logarithmic?Array.from({length:6},(_,i)=>min+(max-min)*i/5):(()=>{const step=niceStep((max-min)/5),arr=[];for(let v=Math.ceil(min/step)*step;v<=max+step*.001;v+=step)arr.push(v);return arr;})();
  ticks.forEach(v=>{const actual=logarithmic?10**v:v,yy=y(actual);if(settings.grid)svg+=`<line x1="${left}" x2="${right}" y1="${yy}" y2="${yy}" stroke="${grid}" stroke-width="1"/>`;svg+=text(left-18,yy+5,numberLabel(actual),13,muted,'text-anchor="end"');});
  const reference=settings.mode==='index'?100:settings.mode==='yoy'||settings.mode==='mom'?0:null;
  if(reference!==null&&y(reference)>=top&&y(reference)<=bottom)svg+=`<line x1="${left}" x2="${right}" y1="${y(reference)}" y2="${y(reference)}" stroke="${muted}" stroke-dasharray="4 5" stroke-opacity=".6"/>`;
  svg+=`<line x1="${left}" x2="${right}" y1="${bottom}" y2="${bottom}" stroke="${grid}"/>`;
  const step=Math.max(1,Math.ceil((data.end-data.start)/6));
  for(let m=data.start;m<=data.end;m+=step){const date=Math.floor(m/12)+'-'+String(m%12+1).padStart(2,'0');svg+=text(x(m),bottom+27,dateLabel(date),12,muted,'text-anchor="middle"');}
  const eventLabels=[];
  // Direct labels run alongside each marker; wrap long names and move close labels down.
  markedEvents.forEach(event=>{
    const m=Number(event.date.slice(0,4))*12+Number(event.date.slice(5))-1,xx=x(m),lines=wrap(event.label,20);
    const width=lines.length*14,height=Math.max(...lines.map(line=>line.length))*7.2+8;
    const options=[xx+8,xx-8-width].filter(lx=>lx>=left&&lx+width<=right);
    let box;
    for(let yy=top+10;yy+height<=bottom-4&&!box;yy+=height+10){
      for(const lx of options){const candidate={x:lx,y:yy,width,height};
        if(!eventLabels.some(other=>candidate.x<other.x+other.width+4&&candidate.x+candidate.width+4>other.x&&candidate.y<other.y+other.height+4&&candidate.y+candidate.height+4>other.y)){box=candidate;break;}
      }
    }
    if(!box)throw new Error('The selected event labels are too close together for this date range. Choose fewer events or shorten the date range.');
    eventLabels.push({...box,id:event.id,label:event.label,lines,xx});
    svg+=`<g data-event="${event.id}"><title>${escapeXML(dateLabel(event.date)+': '+event.label)}</title><line x1="${xx}" x2="${xx}" y1="${top}" y2="${bottom}" stroke="${muted}" stroke-dasharray="3 5" stroke-opacity=".55"/></g>`;
  });
  let endings=[];
  data.series.forEach((s,i)=>{let path='',pen=false;s.points.forEach(p=>{if(p.value===null){pen=false;return;}const m=Number(p.date.slice(0,4))*12+Number(p.date.slice(5))-1;path+=(pen?' L':'M')+x(m).toFixed(2)+' '+y(p.value).toFixed(2);pen=true;});svg+=`<path d="${path}" clip-path="url(#plot-clip)" fill="none" stroke="${colours[i]}" stroke-width="${settings.lineWidth}" stroke-linejoin="round" stroke-linecap="round" ${dashes[i]?`stroke-dasharray="${dashes[i]}"`:''}/>`;const last=s.points.filter(p=>p.value!==null).at(-1);if(last){const m=Number(last.date.slice(0,4))*12+Number(last.date.slice(5))-1,yy=y(last.value);if(yy>=top&&yy<=bottom){svg+=`<circle cx="${x(m)}" cy="${yy}" r="3.5" fill="${colours[i]}"/>`;endings.push({i,value:last.value,date:last.date,m,yy,labelY:yy});}}});
  if(settings.endLabels){endings.sort((a,b)=>a.yy-b.yy);for(let i=0;i<endings.length;i++)endings[i].labelY=Math.max(endings[i].yy,i?endings[i-1].labelY+19:top+5);if(endings.at(-1)?.labelY>bottom){endings.at(-1).labelY=bottom;for(let i=endings.length-2;i>=0;i--)endings[i].labelY=Math.min(endings[i].labelY,endings[i+1].labelY-19);}endings.forEach(e=>{svg+=`<path d="M${x(e.m)+5} ${e.yy} L${right+9} ${e.labelY}" stroke="${colours[e.i]}" stroke-width="1" stroke-opacity=".4" fill="none"/>`+text(right+15,e.labelY+4,numberLabel(e.value),12,colours[e.i],'font-weight="600"');});}
  eventLabels.forEach(event=>{
    svg+=`<g class="event-label" data-event-label="${event.id}" aria-label="${escapeXML(event.label)}">`;
    event.lines.forEach((line,i)=>{const lx=event.x+11+i*14;
      svg+=text(lx,event.y,line,12,muted,`transform="rotate(-90 ${lx} ${event.y})" text-anchor="end" paint-order="stroke" stroke="${bg}" stroke-width="4" stroke-linejoin="round"`);
    });
    svg+='</g>';
  });
  const footerY=H-30-footerLines.length*19;
  svg+=`<line x1="62" x2="${W-62}" y1="${footerY-17}" y2="${footerY-17}" stroke="${grid}"/>`;
  footerLines.forEach((line,i)=>svg+=text(62,footerY+i*19,line,i<noteLines.length?12:10.5,i<noteLines.length?ink:muted));
  svg+='</g></svg>';
  return {svg,eventLabels,plot:{left,right,top,bottom,W,H},latest,colours,clipped:settings.scale==='manual'&&values.some(v=>v<min||v>max)};
}
function monthFromNumber(m){return Math.floor(m/12)+'-'+String(m%12+1).padStart(2,'0');}
function niceStep(n){const power=10**Math.floor(Math.log10(n||1));const fraction=n/power;return (fraction<=1?1:fraction<=2?2:fraction<=2.5?2.5:fraction<=5?5:10)*power;}
