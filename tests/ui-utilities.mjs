import assert from 'node:assert/strict';
import {normalizeSearch,matchesWords} from '../src/search.ts';
import {makeCsv} from '../src/csv.ts';
assert.equal(normalizeSearch('İSTANBUL IĞDIR ŞÜPHELİ ÇELMAK'),'istanbul igdir supheli celmak');
assert.ok(matchesWords('Şüpheli Alacak İstanbul TR-001','supheli istanbul'));
assert.ok(matchesWords('Ali ŞEN Bursa','bursa sen'));assert.ok(!matchesWords('Ali ŞEN Bursa','ankara'));
const csv=makeCsv(['Cari','Tutar'],[['=HYPERLINK("unsafe")',10.25],['A;B\nC',-1],['+CMD',0],['normal',null]]);
assert.ok(csv.startsWith('\uFEFF'));assert.ok(csv.includes('"\'=HYPERLINK'));assert.ok(csv.includes('"10,25"'));assert.ok(csv.includes('"A;B\nC"'));assert.ok(csv.includes('"-1"'));assert.ok(csv.includes('"\'+CMD"'));
console.log('PASS: Turkish/plain search, word order, CSV escaping, decimal format, formula protection');

// Removing a method must drop ALL of its installments, preserve other methods,
// and never bring discarded dates/amounts back when the method is reselected.
const {addPaymentMethod,removePaymentMethod}=await import('../src/paymentSelection.ts');
const original=[{paymentType:'CREDIT_CARD',dueDate:'2026-12-01',amount:3},{paymentType:'CHECK',dueDate:'2027-01-01',amount:1},{paymentType:'CREDIT_CARD',dueDate:'2027-02-01',amount:2}];
const withoutCard=removePaymentMethod(original,'CREDIT_CARD');
assert.deepEqual(withoutCard,[original[1]]);
assert.equal(original.length,3);
const reselected=addPaymentMethod(withoutCard,'CREDIT_CARD','2027-03-01',0);
assert.deepEqual(reselected,[original[1],{paymentType:'CREDIT_CARD',dueDate:'2027-03-01',amount:0}]);
assert.deepEqual(addPaymentMethod(reselected,'CREDIT_CARD','2027-04-01',9),reselected);
assert.deepEqual(removePaymentMethod(withoutCard,'CHECK'),[]);
console.log('PASS: payment method removal clears all installments, preserves other methods and reselects with fresh values');

const {shipmentQuantityTotals}=await import('../src/shipmentQuantities.ts');
assert.deepEqual(shipmentQuantityTotals([{quantity:1,unit:'Adet'},{quantity:2,unit:'ADET'},{quantity:0.1,unit:'kg'},{quantity:0.2,unit:'KG'}]),[{unit:'ADET',quantity:3},{unit:'KG',quantity:0.3}]);
console.log('PASS: shipment quantity totals preserve distinct units and decimal precision');

const {businessToday}=await import('../src/businessDate.ts');
assert.equal(businessToday(new Date('2026-11-28T21:30:00Z')),'2026-11-29');
assert.equal(businessToday(new Date('2026-11-28T20:59:59Z')),'2026-11-28');
assert.equal(businessToday(new Date('2026-02-28T22:00:00Z')),'2026-03-01');
console.log('PASS: business dates follow Istanbul at midnight and month boundaries');

const {distributedPaymentTypes}=await import('../src/paymentSelection.ts');
const methods=[{paymentType:'CREDIT_CARD',dueDate:'2026-12-01',amount:1},{paymentType:'CREDIT_CARD',dueDate:'2026-12-02',amount:1},{paymentType:'CHECK',dueDate:'2026-12-03',amount:1}];
assert.deepEqual(distributedPaymentTypes(methods,1),['CREDIT_CARD','CHECK']);
assert.deepEqual(distributedPaymentTypes(methods,4),['CREDIT_CARD','CHECK','CREDIT_CARD','CHECK']);
assert.deepEqual(distributedPaymentTypes([],0),['CHECK']);
assert.equal(distributedPaymentTypes(methods,999).length,24);
console.log('PASS: equal distribution preserves all selected payment methods and row limits');

const {instrumentScope,updateInstrumentFinder}=await import('../src/instrumentFinder.ts');
assert.equal(instrumentScope(new URLSearchParams()),'ACTION');
assert.equal(instrumentScope(new URLSearchParams('siparis=SAT-001')),'ALL');
const finder=new URLSearchParams('filtre=COLLECTED&ara=test&cari=Firma&vadeBaslangic=2026-01-01');
const changedFinder=updateInstrumentFinder(finder,'filtre','BOUNCED');
assert.equal(changedFinder.get('ara'),'test');assert.equal(changedFinder.get('cari'),'Firma');assert.equal(changedFinder.get('vadeBaslangic'),'2026-01-01');
assert.equal(instrumentScope(changedFinder),'BOUNCED');assert.equal(finder.get('filtre'),'COLLECTED');
const clearedQuery=updateInstrumentFinder(new URLSearchParams('siparis=SAT-001&filtre=ALL'),'ara','');assert.equal(clearedQuery.has('siparis'),false);assert.equal(clearedQuery.has('ara'),false);
console.log('PASS: instrument search links include history; changing status preserves finder filters');

const {remainingQuantity}=await import('../server/quantities.ts');
assert.equal(remainingQuantity(0.3,0.1),0.2);assert.equal(remainingQuantity(0.3,0.1+0.2),0);assert.equal(remainingQuantity(0.8,0.1+0.7),0);
assert.equal(remainingQuantity(0.3,0.2),0.1);assert.equal(remainingQuantity(1e-9,0),1e-9);assert.equal(remainingQuantity(10,11),0);
console.log('PASS: decimal shipment remainders retain real fractions and remove floating-point residue');

const {shipmentEditValues}=await import('../src/shipmentFormState.ts');
const shipmentDefaults=shipmentEditValues({driverName:'Registered driver',recipientName:'Registered recipient',vehiclePlate:'10 TEST',dispatchNumber:'DOC-1'},'2026-11-28');
assert.equal(shipmentDefaults.driverName,'Registered driver');assert.equal(shipmentDefaults.recipientName,'Registered recipient');assert.equal(shipmentDefaults.dispatchNumber,'DOC-1');assert.equal(shipmentDefaults.actualDate,'2026-11-28');
assert.equal(shipmentEditValues({actualDate:'2026-11-20'},'2026-11-28').actualDate,'2026-11-20');
assert.deepEqual(shipmentEditValues({},'2026-11-28'),{vehiclePlate:'',driverName:'',recipientName:'',dispatchNumber:'',actualDate:'2026-11-28'});
console.log('PASS: shipment display and submission share stored names, document number and delivery date');

const {returnTotal}=await import('../src/returnMath.ts');
assert.equal(returnTotal(Array.from({length:3},()=>({lineTotal:0.02,quantity:2,returnQuantity:0.5}))),0.03);
assert.equal(returnTotal([{lineTotal:100,quantity:2,returnQuantity:1}]),50);
console.log('PASS: return preview rounds each line to cents exactly like the server');

const {transactionTypeLabel}=await import('../src/transactionLabels.ts');
assert.equal(transactionTypeLabel('SALE'),'Sipariş borcu');assert.equal(transactionTypeLabel('EXCHANGE_DIFFERENCE'),'Kur farkı');assert.equal(transactionTypeLabel('UNKNOWN'),'Diğer cari hareket');
console.log('PASS: sale debt, exchange differences and unknown ledger types are not mislabeled as collections');

const finance=await import('../src/customerFinance.ts');
assert.equal(finance.canReadCustomerHistory({role:'SALES',permissions:['CUSTOMERS']}),true);
assert.equal(finance.canReadCustomerHistory({role:'SHIPPING',permissions:['CUSTOMERS']}),false);
assert.equal(finance.remainingScheduleAmount({amount:10,paidAmount:4}),6);
assert.equal(finance.isOpenCustomerSchedule({amount:10,paidAmount:4,status:'PARTIAL',saleStatus:'APPROVED'}),true);
assert.equal(finance.isOpenCustomerSchedule({amount:10,status:'PENDING',saleStatus:'DRAFT'}),false);
for(const transactionType of ['SALE_RETURN','OPENING','ADVANCE_ADJUSTMENT','EXCHANGE_DIFFERENCE'])assert.equal(finance.isReceivedPayment({transactionType,credit:10}),false);
assert.equal(finance.isReceivedPayment({transactionType:'CARD_RECEIPT',credit:10}),true);
console.log('PASS: remaining customer dues, draft exclusion, financial read permissions and genuine payment classification');

const auditLabels=await import('../src/auditPresentation.ts');
const serverSource=(await import('node:fs')).readFileSync(new URL('../server/index.ts',import.meta.url),'utf8');
for(const match of serverSource.matchAll(/audit\(\s*[^,]+,\s*["']([A-Z_]+)/g))assert.ok(auditLabels.auditActionLabels[match[1]],'Missing readable audit label: '+match[1]);
assert.equal(auditLabels.auditActionLabel('NEW_UNKNOWN_ACTION'),'NEW_UNKNOWN_ACTION');assert.equal(auditLabels.auditEntityLabel('receipt'),'Tahsilat');
console.log('PASS: all current audit actions have readable Turkish labels; unknown codes remain visible');

assert.equal(finance.isReceivedPayment({transactionType:'BANK_RECEIPT',credit:4,isReversed:1}),false);
console.log('PASS: reversed collections cannot remain in the last-payment summary');

const openingValues=await import('../src/openingBalanceValues.ts');
for(const amount of [0.01,0.5,0.99,-0.01,-0.5,-0.99])assert.equal(openingValues.isZeroOpeningBalance(amount),false);
assert.equal(openingValues.isZeroOpeningBalance(0.004),true);
assert.equal(openingValues.parseOpeningAmount('0,50'),0.5);
assert.equal(openingValues.parseOpeningAmount('-0.01'),-0.01);
assert.equal(openingValues.parseOpeningAmount('1.234,56'),1234.56);
assert.equal(openingValues.parseOpeningAmount('1e999'),'invalid');
console.log('PASS: imported sub-lira debts and advances retain cents; overflowing amounts rejected');

const {hasIncompleteSplitPayment}=await import('../src/paymentSelection.ts');
const unfinished=[{paymentType:'CHECK',dueDate:'',amount:0}];
assert.equal(hasIncompleteSplitPayment('SPLIT',false,unfinished),true);
assert.equal(hasIncompleteSplitPayment('SPLIT',true,unfinished),false);
assert.equal(hasIncompleteSplitPayment('SPLIT',true,[]),false);
assert.equal(hasIncompleteSplitPayment('SPLIT',false,[{paymentType:'CASH',dueDate:'2026-11-20',amount:0.01}]),false);
console.log('PASS: full advance funding does not require zero-value split installments; partial funding still requires dates and positive amounts.');

const {filterShipments}=await import('../src/shipmentFilters.ts');
const shipments=[{id:1,number:'SVK-001',saleNumber:'SAT-001',customerName:'İŞ TARIM',status:'DELIVERED',plannedDate:'2026-11-01',actualDate:'2026-11-20',vehiclePlate:'10 ABC 10'},{id:2,number:'SVK-002',saleNumber:'SAT-002',customerName:'Örnek',status:'PLANNED',plannedDate:'2026-11-10'}];
assert.deepEqual(filterShipments(shipments,new URLSearchParams('ara=is+abc&durum=DELIVERED')).map(x=>x.id),[1]);
assert.deepEqual(filterShipments(shipments,new URLSearchParams('baslangic=2026-11-15&bitis=2026-11-25')).map(x=>x.id),[1]);
assert.deepEqual(filterShipments(shipments,new URLSearchParams('durum=OPEN')).map(x=>x.id),[2]);
assert.deepEqual(filterShipments(shipments,new URLSearchParams('kayit=2')).map(x=>x.id),[2]);
assert.equal(filterShipments(shipments,new URLSearchParams('baslangic=2026-12-01&bitis=2026-11-01')).length,0);
console.log('PASS: shipment search, status and record filters share results; delivered date drives date filters and reversed ranges return no records.');

const {scopeNavigationHref}=await import('../src/scopeNavigation.ts');
const changedScope=new URL(scopeNavigationHref('http://local/sevkiyatlar?scope=TEST&kayit=7&saleId=9&kopya=8&customerId=2&scheduleId=4&siparis=SAT-1&sayfa=3&page=5&ara=tarim&baslangic=2026-01-01#sevkiyat-listesi'));
assert.equal(changedScope.pathname,'/sevkiyatlar');assert.equal(changedScope.search,'?ara=tarim&baslangic=2026-01-01');assert.equal(changedScope.hash,'#sevkiyat-listesi');
console.log('PASS: changing real/test scope clears old record selections and pagination while retaining reusable search/date filters.');
