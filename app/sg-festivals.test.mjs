import test from 'node:test';
import assert from 'node:assert/strict';
import {sgFestivals,publicHolidayOn,festivalsOn} from './sg-festivals.mjs';

test('2026 Singapore calendar: gazetted holidays with in-lieu Mondays, festivals and observances',()=>{
 const y=sgFestivals(2026),on=d=>y.filter(r=>r.date===d).map(r=>r.name);
 assert.equal(y.filter(r=>r.holiday).length,14);// 11 holidays + 3 in lieu
 assert.equal(publicHolidayOn('2026-11-09').name,'Deepavali (in lieu)');assert.equal(publicHolidayOn('2026-11-10'),null);
 assert.deepEqual(on('2026-02-16'),['Chinese New Year’s Eve']);
 assert.deepEqual(on('2026-09-25'),['Mid-Autumn Festival']);
 assert.deepEqual(on('2026-10-31'),['Halloween']);
 assert.deepEqual(on('2026-05-10'),['Mother’s Day']);assert.deepEqual(on('2026-06-21'),['Father’s Day']);
 assert.deepEqual(on('2026-04-05'),['Easter Sunday','Qingming Festival']);
 assert.deepEqual(festivalsOn('2026-12-25').map(r=>r.holiday),[true]);
});
test('2027 uses the MOM list; later years fall back to fixed holidays and computed festivals',()=>{
 assert.equal(publicHolidayOn('2027-02-08').name,'Chinese New Year (in lieu)');assert.equal(publicHolidayOn('2027-10-28').name,'Deepavali');
 const y=sgFestivals(2028);
 assert.ok(y.some(r=>r.holiday&&r.name==='Chinese New Year'&&r.date==='2028-01-26'));
 assert.ok(y.some(r=>r.holiday&&r.name==='Good Friday'&&r.date==='2028-04-14'));
 assert.ok(!y.some(r=>r.name==='Deepavali'));// not guessed before MOM publishes it
});
