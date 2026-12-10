/** Names transcribed from the user's overseas customer list, 10 December 2026. */
export const foreignCustomers = [
  ['AGRIBAU SH. P.K.-KOSOVA','Kosova','AGRIBAU SH. P.K.'],
  ['AGRIKORP-BULGARİSTAN','Bulgaristan','AGRIKORP'],
  ['AGROKONSULT MASHINI EOOD-BULGARİSTAN','Bulgaristan','AGROKONSULT MASHINI EOOD'],
  ['APINA I.K.E. - YUNANİSTAN BAYİSİ','Yunanistan','APINA I.K.E.'],
  ['COGEPRA SARL - FAS BAYİSİ','Fas','COGEPRA SARL'],
  ['DEUS GROUP DOO-KARADAĞ','Karadağ','DEUS GROUP DOO'],
  ['EVRO STİL VELOVSKİ JİMMY(MAKEDONYA)','Makedonya','EVRO STİL VELOVSKİ JİMMY'],
  ['G-TRACK OOD - BULGARİSTAN BAYİSİ','Bulgaristan','G-TRACK OOD'],
  ['GÜNEY AFRİKA BAYİSİ-STAALMEESTER','Güney Afrika','STAALMEESTER'],
  ['IOANNIS KOUVELETSOS - YUNANİSTAN','Yunanistan','IOANNIS KOUVELETSOS'],
  ['ITC ZENICA DOO -BOSNA HERSEK','Bosna Hersek','ITC ZENICA DOO'],
  ['JUGOMETAL DOO-SIRBİSTAN BAYİSİ','Sırbistan','JUGOMETAL DOO'],
  ['LANDMASCHINEN-ALPER ÇELİK-ALMANYA','Almanya','LANDMASCHINEN-ALPER ÇELİK'],
  ['MERTSAN IMPEX MASINI-ROMANYA','Romanya','MERTSAN IMPEX MASINI'],
  ['MS CIRCLE INTERNATIONAL - PAKİSTAN','Pakistan','MS CIRCLE INTERNATIONAL'],
  ['MSK FARM MACHINERY CORPORATION - JAPONYA','Japonya','MSK FARM MACHINERY CORPORATION'],
  ['SOCOOPEC-TUNUS','Tunus','SOCOOPEC'],
  ['STAPRI / AYLA - AZERBAYCAN BAYİSİ','Azerbaycan','STAPRI / AYLA'],
  ['TANTA MOTORS - MISIR','Mısır','TANTA MOTORS'],
  ['BETTER PARTNERS-İNGİLTERE','İngiltere','BETTER PARTNERS'],
  ['VAREX LTD. - BULGARİSTAN BAYİSİ','Bulgaristan','VAREX LTD.'],
  ['SUTTER LANDTECHNIK GMBH -İSVİÇRE','İsviçre','SUTTER LANDTECHNIK GMBH'],
  ['EMSTROYTRANS 20 EOOD-BULGARİSTAN','Bulgaristan','EMSTROYTRANS 20 EOOD'],
  ['CFA TAYLAND HEAVY INDUSTRIAL COMPANY LİMİTED/TAYLAND','Tayland','CFA TAYLAND HEAVY INDUSTRIAL COMPANY LİMİTED'],
  ['TİMOTHY-LİTVANYA','Litvanya','TİMOTHY'],
  ['AGROTRAC-MOLDOVA','Moldova','AGROTRAC'],
  ['POD PROIZVODNJA OPRUGA-HIRVATİSTAN','Hırvatistan','POD PROIZVODNJA OPRUGA'],
  ['CLIENT SALEM AGRO-KIRGIZİSTAN','Kırgızistan','CLIENT SALEM AGRO'],
  ['KUBOTA Research & Development Asia Co., Ltd.','','KUBOTA Research & Development Asia Co., Ltd.'],
  ['FALCON AGRICULTURAL EQUIPMENT LTD - GÜNEY AFRİKA','Güney Afrika','FALCON AGRICULTURAL EQUIPMENT LTD'],
  ['RUN AGRI SERVICES REUNION-AFRİKA','Réunion','RUN AGRI SERVICES REUNION'],
  ['SİAM KUBOTA CORPORATION CO. LTD-TAYLAND','Tayland','SİAM KUBOTA CORPORATION CO. LTD'],
].map(([name,country,alias],index)=>({key:`overseas-20261210-${index+1}`,name,country,alias,isDealer:/BAYİSİ/.test(name)}));

export type ForeignCustomerEntry=(typeof foreignCustomers)[number];
export function customerMarketMatches(customer:{isForeign?:number|boolean},market:string){
  return market==='FOREIGN'?!!customer.isForeign:market==='DOMESTIC'?!customer.isForeign:true;
}
