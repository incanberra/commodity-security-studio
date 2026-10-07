import test from 'node:test';
import assert from 'node:assert/strict';
import {EVENTS,normaliseEventIds,visibleEvents} from '../src/events.js';
import {renderChart} from '../src/chart.js';
import {chartData} from '../src/data.js';
import {PRESETS} from '../src/catalogue.js';
import {SNAPSHOT} from '../src/snapshot.js';

test('event selections preserve legacy defaults, explicit empty choices and valid unique IDs',()=>{
  assert.deepEqual(normaliseEventIds(undefined),['covid','ukraine']);
  assert.deepEqual(normaliseEventIds([]),[]);
  assert.deepEqual(normaliseEventIds(['red-sea','unknown','red-sea']),['red-sea']);
  assert.equal(new Set(EVENTS.map(e=>e.id)).size,15);
  assert.ok(EVENTS.every(e=>/^\d{4}-(0[1-9]|1[0-2])$/.test(e.date)&&e.source.startsWith('https://')));
});
test('event markers require enablement, individual selection and an inclusive chart range',()=>{
  const s={events:true,eventIds:['covid','ukraine','red-sea']};
  assert.deepEqual(visibleEvents(s,'2022-02','2023-12').map(e=>e.id),['ukraine','red-sea']);
  assert.deepEqual(visibleEvents({...s,events:false},'1980-01','2026-09'),[]);
  assert.deepEqual(visibleEvents({...s,eventIds:[]},'1980-01','2026-09'),[]);
});
test('selected events render numbered lines and a dated key within every export format',()=>{
  for(const aspect of ['wide','report','square']){
    const settings={ids:PRESETS[0].ids,start:'1980-01',end:'2026-09',mode:'index',base:'',smooth:1,title:'Energy security',aspect,width:2400,font:'sans',theme:'paper',palette:'security',colours:{},scale:'auto',lineWidth:3,endLabels:true,grid:true,events:true,eventIds:EVENTS.map(e=>e.id)};
    const result=renderChart(chartData(SNAPSHOT.series,settings),settings,SNAPSHOT);
    assert.equal((result.svg.match(/data-event=/g)||[]).length,13);
    assert.ok(result.svg.includes('Dec 2023 · Maersk pauses Red Sea transits'));
    assert.ok(!result.svg.includes('data-event="oil-embargo"'));
    assert.ok(result.plot.bottom-result.plot.top>=130);
    const subset=renderChart(chartData(SNAPSHOT.series,settings),{...settings,eventIds:['red-sea']},SNAPSHOT);
    assert.equal((subset.svg.match(/data-event=/g)||[]).length,1);
    assert.ok(!subset.svg.includes('Black Sea grain deal signed'));
  }
});
