export const companies={
 CELMAK:{name:'ÇELMAK',legalName:'Çelmak Agricultural Machinery',address:'İbirler Mahallesi, Tavşantepe Mevkii, Ayvatlar / Altıeylül / Balıkesir / Türkiye',tax:''},
 CELPA:{name:'ÇELPA',legalName:'ÇELPA Makine Pazarlama Ltd. Şti.',address:'Yeni Sanayi Sitesi 48. Sokak No:5, Karesi / Balıkesir / Türkiye',tax:'Karesi V.D. 3370362901'},
} as const;
export type Company=keyof typeof companies;
