// Dates are mapped to months because the price observations are monthly averages.
export const EVENTS = [
  {
    id: "china-wto",
    date: "2001-12",
    label: "China joins WTO",
    source: "https://www.wto.org/english/thewto_e/acc_e/a1_chine_e.htm",
  },
  {
    id: "lehman",
    date: "2008-09",
    label: "Lehman Brothers collapse",
    source:
      "https://www.federalreservehistory.org/essays/support-for-specific-institutions",
  },
  {
    id: "covid",
    date: "2020-03",
    label: "COVID-19 pandemic",
    source:
      "https://www.who.int/news-room/speeches/item/who-director-general-s-opening-remarks-at-the-media-briefing-on-covid-19---11-march-2020",
  },
  {
    id: "ukraine",
    date: "2022-02",
    label: "Russia invades Ukraine",
    source:
      "https://ukraine.un.org/en/173250-statement-secretary-general-%E2%80%93-ukraine",
  },
  {
    id: "iran-strikes",
    date: "2026-02",
    label: "US attacks Iran",
    source:
      "https://www.dvidshub.net/news/559169/us-forces-launch-operation-epic-fury",
  },
];
export const DEFAULT_EVENT_IDS = ["covid", "ukraine"];
export function normaliseEventIds(ids) {
  return [
    ...new Set(
      (Array.isArray(ids) ? ids : DEFAULT_EVENT_IDS).filter((id) =>
        EVENTS.some((e) => e.id === id),
      ),
    ),
  ];
}
export function visibleEvents(settings, start, end) {
  return settings.events
    ? EVENTS.filter(
        (e) =>
          normaliseEventIds(settings.eventIds).includes(e.id) &&
          e.date >= start &&
          e.date <= end,
      )
    : [];
}
