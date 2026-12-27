import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {Module} from 'node:module';
import {build} from 'esbuild';
import ts from 'typescript';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {reportTabs} from '../src/reportNavigation.ts';
const params='market=FOREIGN&from=2026-02-01&to=2026-11-30&includePending=true';
const tabs=reportTabs(params,'ALL');
assert.ok(tabs.some(t=>t.key==='products'));assert.ok(tabs.some(t=>t.key==='machine'));
for(const tab of tabs){const u=new URL(tab.to,'http://local');assert.equal(u.searchParams.get('market'),'FOREIGN');assert.equal(u.searchParams.get('from'),'2026-02-01');assert.equal(u.searchParams.get('to'),'2026-11-30');}
assert.ok(!reportTabs('', 'SPARE_PART').some(t=>['machine','doubtful'].includes(t.key)));
assert.ok(reportTabs('market=DOMESTIC','FOREIGN').every(t=>new URL(t.to,'http://local').searchParams.get('market')==='FOREIGN'));
// Ensure both distinct pages stay wired into the actual application router.
const source=ts.createSourceFile('App.tsx',readFileSync('src/App.tsx','utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const routes=new Map();
function visit(node){if(ts.isJsxSelfClosingElement(node)&&node.tagName.getText(source)==='Route'){
 const attrs=node.attributes.properties;const path=attrs.find(a=>ts.isJsxAttribute(a)&&a.name.getText(source)==='path');
 const element=attrs.find(a=>ts.isJsxAttribute(a)&&a.name.getText(source)==='element');
 if(path?.initializer&&ts.isStringLiteral(path.initializer))routes.set(path.initializer.text,element?.getText(source)||'');
 }ts.forEachChild(node,visit);}
visit(source);assert.match(routes.get('/raporlar'),/ProductSalesReport/);assert.match(routes.get('/raporlar/bayi-model'),/MachineReport/);
const row={customerId:7,customerCode:'MUS-7',customerName:'Dealer fixture',isDealer:1,isForeign:1,country:'Almanya',productId:9,productCode:'MODEL-9',productName:'Report machine fixture',productGroup:'Römork',unit:'Adet',orderKind:'MACHINE',isCustom:0,quantity:10,returnedQuantity:2,shippedQuantity:4,tryTotal:800,orderCount:1,saleIds:'12'};
const fixture={from:'2026-02-01',to:'2026-11-30',includePending:true,rows:[row]};
const result=await build({stdin:{contents:"export {MachineReport} from './src/OrderTools';export {ProductSalesReport} from './src/ProductSalesReport';export {RecordNavigationProvider} from './src/RecordLink';export {ReportTabs} from './src/UnbackedReport';",resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react-dom','react-router-dom'],loader:{'.jpg':'dataurl'},define:{'import.meta.env':'{}'},plugins:[{name:'report-fixture',setup(build){build.onLoad({filter:/useRemoteResource\.ts$/},()=>({contents:`export function useRemoteResource(path){globalThis.__reportRequest=path;return {data:path?${JSON.stringify(fixture)}:null,error:'',loading:false,reload(){}};}`,loader:'ts'}));}}]});
const compiled=new Module(resolve('tests/report-render.cjs'));compiled.filename=resolve('tests/report-render.cjs');compiled.paths=Module._nodeModulePaths(process.cwd());compiled._compile(result.outputFiles[0].text,compiled.filename);
const {MachineReport,ProductSalesReport,RecordNavigationProvider,ReportTabs}=compiled.exports;
const user={id:5,name:'Admin',role:'ADMIN',email:'cigdem@celmak.com',responsibilityScope:'ALL'};
const render=(Component,url,account=user)=>renderToStaticMarkup(createElement(MemoryRouter,{initialEntries:[url]},createElement(RecordNavigationProvider,{user:account},createElement(Component))));
const models=render(MachineReport,'/raporlar/bayi-model?'+params);
assert.ok(models.includes('<h1>Bayi / model raporu</h1>'));assert.ok(models.includes('Model bazında toplam'));assert.ok(models.includes('Bayi bazında dağılım'));assert.ok(models.includes('Report machine fixture'));assert.ok(models.includes('Teslim bekleyen'));assert.ok(models.includes('CSV indir'));assert.match(globalThis.__reportRequest,/orderKind=MACHINE/);assert.match(globalThis.__reportRequest,/from=2026-02-01/);
const dealers=render(MachineReport,'/raporlar/bayi-model?'+params+'&reportView=dealers');
assert.ok(dealers.includes('Dealer fixture'));assert.ok(dealers.includes('Teslim bekleyen'));assert.match(dealers,/>6<\/a>/);assert.match(dealers,/>8<\/a>/);
const products=render(ProductSalesReport,'/raporlar?'+params);assert.ok(products.includes('<h1>Ürün ve sipariş raporu</h1>'));assert.ok(products.includes('Report machine fixture'));
const restricted=render(ReportTabs,'/raporlar?orderKind=SPARE_PART',{...user,role:'SALES',responsibilityScope:'SPARE_PART'});assert.ok(!restricted.includes('Bayi / model raporu'));assert.ok(restricted.includes('Ürün / sipariş raporu'));assert.ok(restricted.includes('Yedek parça raporu'));
delete globalThis.__reportRequest;
console.log('PASS: both report routes and rendered screens preserved, date/market filters, model/dealer views, shipment remainders, CSV and scoped tabs.');
