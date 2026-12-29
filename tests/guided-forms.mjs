import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Module} from 'node:module';
import {resolve} from 'node:path';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
const result=await build({stdin:{contents:"export {ExportLineEditor,ExportLiveSummary,ExportPackingProgress} from './src/ExportLineEditor';export {GuidedSection} from './src/GuidedForm';export {revealInvalidField,revealSectionLink,focusFormField} from './src/guidedFormBehavior';",resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom','react-router-dom'],define:{'import.meta.env':'{}'}});
const compiled=new Module(resolve('tests/guided-forms.cjs'));compiled.filename=resolve('tests/guided-forms.cjs');compiled.paths=Module._nodeModulePaths(process.cwd());compiled._compile(result.outputFiles[0].text,compiled.filename);
const {ExportLineEditor,ExportLiveSummary,ExportPackingProgress,GuidedSection,revealInvalidField,revealSectionLink,focusFormField}=compiled.exports;
const {emptyProfile,defaultTemplate}=await import('../src/exportTypes.ts');
const {defaultForeignTerms}=await import('../src/foreignPayments.ts');
const line={key:'S1',saleItemId:1,shipmentItemId:null,productId:18,code:'FM 400',name:'Machine',description:'Quoted machine',unit:'Adet',kind:'MACHINE',quantity:null,unitPrice:26555,netKg:20,grossKg:25,hsCode:'8433',serials:['SER-1'],photos:[]};
const payload={type:'PROFORMA',date:'2026-12-27',issuer:emptyProfile(),buyer:{name:'Buyer',address:'Address',country:'Country'},items:[line],packages:[],freight:0,insurance:0,discount:0,template:defaultTemplate('PROFORMA'),paymentTerms:defaultForeignTerms()};
const before=JSON.stringify(payload);
const render=node=>renderToStaticMarkup(createElement(MemoryRouter,null,node));
let html=render(createElement(ExportLineEditor,{line,type:'PROFORMA',currency:'EUR',onChange(){},onRemove(){}}));
assert.ok(html.includes('value="26555"'));assert.ok(html.includes('value="8433"'));assert.ok(html.includes('SER-1'));assert.ok(html.includes('Miktar / fiyat tamamlanacak'));assert.ok(!html.includes('<details class="guided-extra" open'));assert.ok(html.includes('/urunler/18'));assert.ok(!html.includes('<table'));
html=render(createElement(ExportLiveSummary,{payload,currency:'EUR'}));assert.ok(html.includes('Miktar / fiyat tamamlanacak'));assert.ok(!html.includes('€0,00'));
html=render(createElement(ExportLiveSummary,{payload:{...payload,items:[{...line,quantity:2}]},currency:'EUR'}));assert.ok(html.includes('53.110'));
html=render(createElement(ExportLiveSummary,{payload:{...payload,type:'PACKING',packages:[{count:1,grossKg:null}]},currency:'EUR'}));assert.ok(html.includes('Kap sayısı'));assert.ok(html.includes('Henüz girilmedi'));assert.ok(!html.includes('Belge toplamı'));
html=render(createElement(ExportLineEditor,{line,type:'PACKING',currency:'EUR',onChange(){},onRemove(){}}));assert.ok(!html.includes('birim fiyat'));assert.ok(html.includes('HS / GTİP'));
html=render(createElement(GuidedSection,{id:'technical',title:'Technical'},createElement('input',{defaultValue:'kept'})));assert.ok(html.includes('value="kept"'));assert.ok(!html.includes(' open='));assert.equal(JSON.stringify(payload),before);
html=render(createElement(ExportPackingProgress,{payload:{...payload,type:'PACKING',items:[{...line,quantity:10}],packages:[{key:'crate',contents:[{lineKey:'S1',quantity:6}]}]}}));assert.ok(html.includes('4 Adet dağıtılmadı'));assert.ok(html.includes('#belge-paket-crate'));
html=render(createElement(ExportPackingProgress,{payload:{...payload,type:'PACKING',items:[{...line,quantity:10}],packages:[{key:'crate',contents:[{lineKey:'S1',quantity:11}]}]}}));assert.ok(html.includes('1 Adet fazla dağıtıldı'));
html=render(createElement(ExportPackingProgress,{payload:{...payload,type:'PACKING',items:[{...line,quantity:10}],packages:[{key:'crate',contents:[{lineKey:'S1',quantity:10}]}]}}));assert.ok(html.includes('Dağılım tamam'));
const {exportDocumentHints}=await import('../src/exportWorkflow.ts');
const packFixture={...payload,type:'PACKING',shipmentIds:[1],packingConfirmed:true,template:defaultTemplate('PACKING'),items:[{...line,quantity:1,netKg:2,grossKg:3}],packages:[{key:'crate',label:'Sandık',count:123,netKg:132,grossKg:138,contents:[{lineKey:'S1',quantity:1}]}]};
let hints=exportDocumentHints(packFixture,'EUR');assert.ok(hints.some(h=>h.label.includes('132')&&h.label.includes('2')&&h.label.includes('uyuşmuyor')));assert.ok(!hints.some(h=>h.label.includes('banka')));
hints=exportDocumentHints({...packFixture,packages:[{...packFixture.packages[0],netKg:2}]},'EUR');assert.ok(!hints.some(h=>h.label.includes('uyuşmuyor')));
hints=exportDocumentHints({...packFixture,items:[{...packFixture.items[0],grossKg:1}]},'EUR');assert.ok(hints.some(h=>h.label.includes('birim brüt kg')));
const {documentTotals}=await import('../src/exportCalculations.ts');assert.equal(documentTotals(packFixture).netKg,2);assert.equal(documentTotals(packFixture).packageNetKg,132);assert.equal(documentTotals(packFixture).grossKg,138);
// Invalid hidden fields and linked sections must open all enclosing disclosures.
class ElementFixture {constructor(parent=null){this.parentElement=parent;}}
class DetailsFixture extends ElementFixture {open=false;}
const saved={Element:globalThis.Element,HTMLDetailsElement:globalThis.HTMLDetailsElement,window:globalThis.window,document:globalThis.document};
try {globalThis.Element=ElementFixture;globalThis.HTMLDetailsElement=DetailsFixture;const outer=new DetailsFixture(),inner=new DetailsFixture(outer),input=new ElementFixture(inner);revealInvalidField({target:input});assert.ok(outer.open&&inner.open);outer.open=false;inner.open=false;const anchor=new ElementFixture();anchor.closest=()=>({href:'http://localhost/form#technical'});globalThis.window={location:{href:'http://localhost/form',origin:'http://localhost',pathname:'/form'}};globalThis.document={getElementById:()=>inner};revealSectionLink({target:anchor});assert.ok(outer.open&&inner.open);outer.open=false;inner.open=false;let scrolled=false,focused=false;input.scrollIntoView=options=>{assert.equal(options.block,'center');scrolled=true;};input.focus=options=>{assert.ok(options.preventScroll);focused=true;};globalThis.document.getElementById=id=>id==='quote-conversion-reason'?input:null;focusFormField('quote-conversion-reason');assert.ok(scrolled&&focused&&outer.open&&inner.open);focusFormField('missing-field');}finally{for(const [key,value]of Object.entries(saved)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
console.log('PASS guided forms: source values retained, unknown totals and weights explicit, packing excludes prices, technical fields folded without data loss, section and invalid-field links open nested disclosures.');
