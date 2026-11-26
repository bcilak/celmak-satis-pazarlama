/** Turkish searches accept both accented and plain keyboard input. */
export const normalizeSearch = (value:string) => value.toLocaleLowerCase('tr-TR').replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
export const matchesWords = (value:string,query:string) => {const haystack=normalizeSearch(value);return normalizeSearch(query).trim().split(/\s+/).filter(Boolean).every(word=>haystack.includes(word));};
