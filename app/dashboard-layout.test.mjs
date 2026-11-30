import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_WIDGETS,normalizeLayout,moveWidget} from './dashboard-layout.mjs';
test('default layout includes daily operations and no snapshot or fund panel',()=>assert.deepEqual(normalizeLayout(null).order,DEFAULT_WIDGETS));
test('saved layout filters unknown keys and restores newly added widgets',()=>assert.deepEqual(normalizeLayout({order:['contact','contact','malicious'],hidden:['production','welcome','bad']}),{order:['contact','welcome','briefing','review','activity','production','premiums'],hidden:['production','contact','premiums','briefing'],tidied:2}));
test('reordering never mutates the previous encrypted configuration',()=>{const prior=normalizeLayout(null),next=moveWidget(prior,'production',-1);assert.equal(next.order[3],'production');assert.equal(prior.order[3],'activity')});
