import test from 'node:test';
import assert from 'node:assert/strict';
import {formatDate,formatDateTime,parseDisplayDate,localiseDatesInText,localiseDatesInHtml,isValidIso} from './dates.mjs';

test('formatDate shows DD/MM/YYYY without timezone drift',()=>{
 assert.equal(formatDate('2026-10-13'),'13/10/2026');assert.equal(formatDate('1993-06-19'),'19/06/1993');
 assert.equal(formatDate('2026-10-12T17:30:00Z'),'13/10/2026');// 01:30 on 13 Oct in Singapore
 assert.equal(formatDate(''),'');assert.equal(formatDate('2026-02-30','—'),'—');
});
test('parseDisplayDate reads DD/MM/YYYY strictly and never as MM/DD',()=>{
 assert.equal(parseDisplayDate('13/10/2026'),'2026-10-13');assert.equal(parseDisplayDate('1/2/2026'),'2026-02-01');
 assert.equal(parseDisplayDate('19-06-1993'),'1993-06-19');assert.equal(parseDisplayDate('10/13/2026'),null);
 assert.equal(parseDisplayDate('31/02/2026'),null);assert.equal(parseDisplayDate('29/02/2028'),'2028-02-29');assert.equal(parseDisplayDate('2026-10-13'),null);
 assert.equal(isValidIso('2027-02-29'),false);
});
test('localisation rewrites readable text and report text, never attributes',()=>{
 assert.equal(localiseDatesInText('Suitability review · 2026-10-13'),'Suitability review · 13/10/2026');
 assert.equal(localiseDatesInHtml('<a data-d="2026-10-13">due 2026-10-13</a>'),'<a data-d="2026-10-13">due 13/10/2026</a>');
});
test('formatDateTime shows DD/MM/YYYY, HH:MM in Singapore time',()=>{assert.equal(formatDateTime('2026-10-19T14:30'),'19/10/2026, 14:30');assert.equal(formatDateTime('2026-10-19T06:30:00Z'),'19/10/2026, 14:30');assert.equal(formatDateTime('2026-10-19'),'19/10/2026');assert.equal(formatDateTime('','Not set'),'Not set')});
test('year countdown resets to 365 (366 in a leap year) on 1 January',async()=>{
 const {yearCountdown}=await import('./dates.mjs');
 assert.deepEqual(yearCountdown('2027-01-01'),{year:2027,left:365,total:365,dayOfYear:1});
 assert.equal(yearCountdown('2026-12-31').left,1);assert.equal(yearCountdown('2026-10-27').left,66);
 assert.equal(yearCountdown('2028-01-01').left,366);
});
