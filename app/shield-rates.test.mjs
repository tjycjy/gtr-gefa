import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SHIELD_RATES} from './shield-rates.mjs';
test('bundled Shield rates match data/shield-rates.json',()=>assert.deepEqual(SHIELD_RATES,JSON.parse(readFileSync(new URL('./data/shield-rates.json',import.meta.url)))));
