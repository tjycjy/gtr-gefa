export const DASHBOARD_LAYOUT_ID = 'aed8c686-dc79-40c1-8bf5-96d7aecaaea6';
export const DEFAULT_WIDGETS = Object.freeze(['welcome','briefing','review','activity','production','contact','premiums']);
export const WIDGET_LABELS = Object.freeze({welcome:'Welcome and daily totals',briefing:'Who to contact this week',review:'Client reviews and practice progress',activity:'Meetings, follow-ups and recent updates',production:'Monthly case and AUM goals',contact:'60-day relationship contact',premiums:'Premium follow-up'});

// Hidden by default since 17 Nov 2026: they repeat Needs you today and the Calendar. A layout saved after
// that (tidied) keeps the owner's own show/hide choices.
export const TIDY_HIDDEN = Object.freeze(['contact','premiums']);
// 17 Nov 2026 (second tidy): the weekly briefing repeats Needs you today, whose See all now shows every item.
export const TIDY_HIDDEN_2 = Object.freeze(['briefing']);
export function normalizeLayout(saved) {
  const wanted = Array.isArray(saved?.order) ? saved.order : DEFAULT_WIDGETS;
  const order = [...new Set(wanted.filter(key => Object.hasOwn(WIDGET_LABELS,key))),...DEFAULT_WIDGETS.filter(key => !wanted.includes(key) && key !== 'briefing')];
  // The weekly briefing (added 27 Oct 2026) joins a saved layout straight after the welcome, not at the bottom.
  if (!order.includes('briefing')) order.splice(order.indexOf('welcome')+1,0,'briefing');
  const hidden = Array.isArray(saved?.hidden) ? [...new Set(saved.hidden.filter(key => Object.hasOwn(WIDGET_LABELS,key) && key !== 'welcome'))] : [];
  const add=saved?.tidied===2?[]:saved?.tidied?TIDY_HIDDEN_2:[...TIDY_HIDDEN,...TIDY_HIDDEN_2];
  return {order,hidden:[...new Set([...hidden,...add])],tidied:2};
}
export function moveWidget(layout,key,direction) {
  const next=normalizeLayout(layout),from=next.order.indexOf(key),to=from+direction;
  if(from<0||to<0||to>=next.order.length)return next;
  [next.order[from],next.order[to]]=[next.order[to],next.order[from]];
  return next;
}
