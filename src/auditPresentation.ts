export const auditActionLabels:Record<string,string>={
 EXPORT_FILE_RENAMED:'İhracat dosyasının adı değiştirildi',
 USER_DISPLAY_NAME_CHANGED:'Kullanıcının görünen adı düzeltildi',
 QUOTE_CREATED:'Teklif hazırlandı',QUOTE_REVISED:'Teklifin yeni sürümü hazırlandı',QUOTE_STATUS_CHANGED:'Teklifin durumu değiştirildi',QUOTE_CONVERTED:'Teklif siparişe dönüştürüldü',SALE_FROM_QUOTE:'Sipariş tekliften oluşturuldu',
 SALE_FORM_NAME_UPDATED:'Sipariş formundaki isim değiştirildi',
 EXPORT_SETTINGS_UPDATED:'İhracat firma ve şablon ayarları güncellendi',EXPORT_FILE_CREATED:'İhracat dosyası oluşturuldu',EXPORT_FILE_ORDERS_LINKED:'İhracat dosyasına sipariş bağlandı',EXPORT_DOCUMENT_SAVED:'İhracat belgesi taslak sürümü kaydedildi',EXPORT_DOCUMENT_ISSUE:'İhracat belgesi kesinleştirildi',EXPORT_DOCUMENT_CANCEL:'İhracat belgesi iptal edildi',PRODUCT_TECHNICAL_UPDATED:'Ürün teknik kartı güncellendi',PRODUCT_PHOTO_ADDED:'Ürüne görsel eklendi',PRODUCT_PHOTO_RESTORED:'Ürün görseli yeniden etkinleştirildi',PRODUCT_PHOTO_UPDATED:'Ürün görsel bilgileri değiştirildi',

 SPARE_SALE_ACTIVATED:'Yedek parça siparişi onaysız kesinleştirildi',SHIPMENT_DETAILS_UPDATED:'Sevkiyat belge bilgileri güncellendi',SALE_RESPONSIBILITY_CHANGED:'Sipariş sorumlusu değiştirildi',DIRECT_SALE_ACTIVATED:'Onay gerektirmeyen sipariş kesinleştirildi',SALE_CREATED:'Sipariş oluşturuldu',SALE_UPDATED:'Sipariş güncellendi',SALE_SUBMITTED:'Sipariş onaya gönderildi',
 APPROVAL_APPROVED:'Sipariş onaylandı',APPROVAL_REJECTED:'Sipariş reddedildi',APPROVAL_REVISION_REQUESTED:'Düzeltme istendi',
 ACCESS_DENIED:'Yetkisiz erişim engellendi',MODULE_ACCESS_DENIED:'Ekran erişimi engellendi',
 FOREIGN_COLLECTION_EXPECTATION_UPDATED:'Yurt dışı tahsilat beklentisi güncellendi',
 FOREIGN_PAYMENT_DATES_UPDATED:"Yurt dışı ödeme tarihleri güncellendi",
  CUSTOMER_AGRO_SOURCE_CHANGED:'Cari Agro edinme kaynağı değiştirildi',
 CUSTOMER_TEST_STATUS_CHANGED:'Cari test durumu değiştirildi',CUSTOMER_CREATED:'Cari açıldı',CUSTOMER_UPDATED:'Cari güncellendi',CUSTOMER_DELETED:'Cari pasife alındı',CUSTOMER_NOTE_UPDATED:'Cari notu güncellendi',CUSTOMER_PURCHASING_SYNCED:'Cari satınalmadan güncellendi',PURCHASING_SUPPLIERS_SYNCED:'Satınalmadan tedarikçiler aktarıldı',
 OPENING_BALANCE_POSTED:'Açılış bakiyesi işlendi',OPENING_BALANCE_CORRECTED:'Açılış bakiyesi düzeltildi',ADVANCE_BALANCE_ADJUSTED:'Avans bakiyesi düzeltildi',
 SALE_AMENDED:'Sipariş revize edildi',SALE_REVISION_SUBMITTED:'Sipariş revizyonu onaya gönderildi',SALE_REVISION_DECIDED:'Sipariş revizyon kararı verildi',
 SALE_RETURN_CREATED:'Sipariş iadesi alındı',SALE_OVERPAYMENT_CREDITED:'Fazla ödeme cari alacak / avans olarak kaydedildi',
 RECEIPT_CREATED:'Tahsilat kaydedildi',RECEIPT_CORRECTED:'Tahsilat düzeltildi',RECEIPT_REVERSED:'Tahsilat iptal edildi',
 SHIPMENT_CREATED:'Sevkiyat oluşturuldu',SHIPMENT_STATUS_CHANGED:'Sevkiyat durumu değiştirildi',
 INSTRUMENT_RECEIVED:'Çek / senet teslim alındı',LEGACY_INSTRUMENT_RECEIVED:'Eski dönem çek / senedi girildi',INSTRUMENT_DETAILS_UPDATED:'Çek / senet bilgileri güncellendi',INSTRUMENT_STATUS_CHANGED:'Çek / senet durumu değiştirildi',
 INSTRUMENT_ENDORSED:'Çek / senet ciro edildi',INSTRUMENT_ENDORSEMENT_REVERSED:'Çek / senet cirosu geri alındı',INSTRUMENT_DISCOUNTED:'Çek / senet iskonto edildi',CHECK_ADVANCE_CREATED:'Çek / senet avansı kaydedildi',
 PART_DEMO_REMOVED:'Örnek yedek parça katalogdan kaldırıldı',PART_CATALOG_UPDATED:'Parça katalog referansı güncellendi',PART_CREATED:'Yedek parça oluşturuldu',CUSTOM_PRODUCT_CREATED:'Özel ürün oluşturuldu',EXCHANGE_DIFFERENCE_CALCULATED:'Kur farkı hesaplandı',
 E_DOCUMENT_QUEUED:'e-Belge işleme alındı',RECONCILIATION_CREATED:'Mutabakat kaydedildi',CONFIGURATION_CHANGED:'Sistem ayarları değiştirildi',
 LOGIN_SUCCESS:'Oturum açıldı',PASSWORD_CHANGED:'Parola değiştirildi',USER_CREATED:'Kullanıcı oluşturuldu',USER_UPDATED:'Kullanıcı bilgileri güncellendi',
 USER_PASSWORD_RESET:'Geçici parola verildi',USER_PERMISSIONS_UPDATED:'Kullanıcı yetkileri güncellendi',TWO_FACTOR_ENABLED:'İki aşamalı doğrulama açıldı',PASSKEY_REGISTERED:'Geçiş anahtarı kaydedildi'
};
export function auditActionLabel(code:string){return auditActionLabels[code]||code;}
export function auditEntityLabel(code:string){return ({export_file:'İhracat dosyası',export_document:'İhracat belgesi',company:'Şirket',sale:'Sipariş',customer:'Cari',shipment:'Sevkiyat',receipt:'Tahsilat',user:'Kullanıcı',product:'Ürün',negotiable_instrument:'Çek / senet',check_advance:'Çek / senet avansı',sale_return:'Sipariş iadesi',route:'Erişim',configuration:'Ayar',reconciliation:'Mutabakat',e_document:'e-Belge',purchasing_sync:'Satınalma aktarımı'} as Record<string,string>)[code]||code;}
