import assert from 'node:assert/strict';
import {normalizeSearch,matchesWords} from '../src/search.ts';
import {makeCsv} from '../src/csv.ts';
assert.equal(normalizeSearch('İSTANBUL IĞDIR ŞÜPHELİ ÇELMAK'),'istanbul igdir supheli celmak');
assert.ok(matchesWords('Şüpheli Alacak İstanbul TR-001','supheli istanbul'));
assert.ok(matchesWords('Ali ŞEN Bursa','bursa sen'));assert.ok(!matchesWords('Ali ŞEN Bursa','ankara'));
const csv=makeCsv(['Cari','Tutar'],[['=HYPERLINK("unsafe")',10.25],['A;B\nC',-1],['+CMD',0],['normal',null]]);
assert.ok(csv.startsWith('\uFEFF'));assert.ok(csv.includes('"\'=HYPERLINK'));assert.ok(csv.includes('"10,25"'));assert.ok(csv.includes('"A;B\nC"'));assert.ok(csv.includes('"-1"'));assert.ok(csv.includes('"\'+CMD"'));
console.log('PASS: Turkish/plain search, word order, CSV escaping, decimal format, formula protection');
