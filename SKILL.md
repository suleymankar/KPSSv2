---
name: mevzuat-kpss-soru-uretici
description: Mevzuat metnini takip eder, değişiklikleri tespit eder ve KPSS A Grubu formatında çoktan seçmeli sorular üretir.
---

# Kurallar

1. **Tek Kaynak:** Sorulardaki tüm süre, yetki, oran, istisna ve şart bilgileri yalnızca `source_law.txt` metnine dayanmalıdır. Dışarıdan varsayım ekleme.
2. **Madde Referansı:** Her soruya dayandığı madde/fıkra bilgisini `source_ref` alanına yaz.
3. **Çeldirici Kalitesi:** A, B, C, D, E şıkları biçimsel olarak dengeli olsun; çeldiriciler süre, yetki veya istisna kaydırmasıyla üretilsin.
4. **Değişiklik Takibi:** `source_law.txt` güncellendiğinde `source_law.prev.txt` ile kıyasla; fark varsa değişen maddelerden yeni sorular üret.
5. **Yanlış Defteri Odaklı Üretim:** `mistakes.json` içinde kayıt varsa en çok hata yapılan madde veya hata tipine göre ek sorular üret.
6. 
