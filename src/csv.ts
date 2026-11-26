export type CsvCell=string|number|null|undefined;
export function makeCsv(headers:string[],rows:CsvCell[][]) {
  const cell=(value:CsvCell)=>{
    let text=typeof value==='number'?value.toLocaleString('tr-TR',{useGrouping:false,maximumFractionDigits:4}):String(value??'');
    if(typeof value!=='number'&&/^[\s]*[=+@\-\t\r]/.test(text))text="'"+text;
    return '"'+text.replace(/"/g,'""')+'"';
  };
  return '\uFEFF'+[headers,...rows].map(row=>row.map(cell).join(';')).join('\r\n');
}
export function downloadCsv(filename:string,headers:string[],rows:CsvCell[][]){
  const blob=new Blob([makeCsv(headers,rows)],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);
  const anchor=document.createElement('a');anchor.href=url;anchor.download=filename;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
