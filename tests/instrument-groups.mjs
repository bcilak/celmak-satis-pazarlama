import assert from 'node:assert/strict';
import {instrumentGroupKey} from '../src/instrumentFinder.ts';
const customer={customerId:10,customerName:'Aynı firma adı'};
assert.notEqual(instrumentGroupKey(customer),instrumentGroupKey({...customer,legacy:1}));
assert.notEqual(instrumentGroupKey({...customer,legacy:1}),instrumentGroupKey({...customer,customerId:11,legacy:1}));
assert.equal(instrumentGroupKey({...customer,saleId:42}),instrumentGroupKey({...customer,saleId:42,legacy:1}));
assert.notEqual(instrumentGroupKey({customerName:'İsimsiz kod',legacy:1}),instrumentGroupKey({customerName:'İsimsiz kod'}));
console.log('PASS: legacy and advance instruments remain separate; same-name customers use IDs and order groups remain stable.');
