// Dates are mapped to months because the price observations are monthly averages.
export const EVENTS = [
  {id:'oil-embargo',date:'1973-10',label:'Arab oil embargo',source:'https://www.federalreservehistory.org/essays/oil-shock-of-1973-74'},
  {id:'iran-oil',date:'1979-01',label:'Iranian oil output collapse',source:'https://www.federalreservehistory.org/essays/oil-shock-of-1978-79'},
  {id:'kuwait',date:'1990-08',label:'Iraq invades Kuwait',source:'https://www.un.org/depts/oip/background/chron.html'},
  {id:'china-wto',date:'2001-12',label:'China joins WTO',source:'https://www.wto.org/english/thewto_e/acc_e/a1_chine_e.htm'},
  {id:'lehman',date:'2008-09',label:'Lehman Brothers bankruptcy',source:'https://www.federalreservehistory.org/essays/support-for-specific-institutions'},
  {id:'fukushima',date:'2011-03',label:'Fukushima nuclear accident',source:'https://www.iaea.org/newscenter/news/nuclear-safety-conference-opens-vienna'},
  {id:'paris',date:'2016-11',label:'Paris Agreement enters force',source:'https://unfccc.int/process/the-paris-agreement/status-of-ratification'},
  {id:'us-china-tariffs',date:'2018-07',label:'US Section 301 China tariffs',source:'https://ustr.gov/about-us/policy-offices/press-office/press-releases/2018/june/ustr-issues-tariffs-chinese-products'},
  {id:'covid',date:'2020-03',label:'WHO declares COVID-19 pandemic',source:'https://www.who.int/news-room/speeches/item/who-director-general-s-opening-remarks-at-the-media-briefing-on-covid-19---11-march-2020'},
  {id:'negative-wti',date:'2020-04',label:'WTI futures settle below zero',source:'https://www.cftc.gov/PressRoom/PressReleases/8315-20'},
  {id:'suez',date:'2021-03',label:'Ever Given blocks Suez Canal',source:'https://www.imo.org/en/MediaCentre/SecretaryGeneral/Pages/MV-Ever-Given-incident.aspx'},
  {id:'ukraine',date:'2022-02',label:'Russia invades Ukraine',source:'https://ukraine.un.org/en/173250-statement-secretary-general-%E2%80%93-ukraine'},
  {id:'grain-start',date:'2022-07',label:'Black Sea grain deal signed',source:'https://www.un.org/en/black-sea-grain-initiative/faq'},
  {id:'grain-end',date:'2023-07',label:'Black Sea grain deal expires',source:'https://www.un.org/en/black-sea-grain-initiative/faq'},
  {id:'red-sea',date:'2023-12',label:'Maersk pauses Red Sea transits',source:'https://www.maersk.com/news/articles/2023/12/15/maersk-operations-through-red-sea-gulf-of-aden'}
];
export const DEFAULT_EVENT_IDS = ['covid','ukraine'];
export function normaliseEventIds(ids){return [...new Set((Array.isArray(ids)?ids:DEFAULT_EVENT_IDS).filter(id=>EVENTS.some(e=>e.id===id)))];}
export function visibleEvents(settings,start,end){return settings.events?EVENTS.filter(e=>normaliseEventIds(settings.eventIds).includes(e.id)&&e.date>=start&&e.date<=end):[];}
