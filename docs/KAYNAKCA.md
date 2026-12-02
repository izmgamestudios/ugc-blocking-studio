# Kaynakça

## Birincil kaynak — çekim teknikleri

Vineyard, J. (2010). *Sinemada Çekim Teknikleri: Her Sinemacının Bilmesi Gereken Kamera Hareketleri* (G. Rızaoğlu, Çev.; J. Cruz, Çiz.). İstanbul: İstanbul Organizasyon. ISBN 978-605-61751-2-1.

Özgün eser: Vineyard, J. *Setting Up Your Shots: Great Camera Moves Every Filmmaker Should Know* (2. baskı). Studio City, CA: Michael Wiese Productions.

### Projede nasıl kullanıldı

| Ne | Nerede | Kaynaktan alınan |
|---|---|---|
| Teknik kütüphanesi (48 teknik, 8 bölüm) | `src/lib/techniques.ts`, Çekim → Teknik kütüphanesi (`L`) | Teknik adları, bölüm düzeni, Türkçe baskıdaki sayfa numaraları |
| Uygulanabilir teknikler (25 adet, ▶) | Aynı dosyadaki `recipe` fonksiyonları | Tekniğin tanımı; kamera konumu, hedef ve odak uzaklığı hesapları bu projeye aittir |
| Şablonlar (5 sekans) | `src/lib/templates.ts`, Çekim → Şablonlar | Her adım bir tekniğe ve sayfasına atıf yapar |
| Shot notları | Teknikten üretilen her shot’ın `notes` alanı | `(Vineyard, Sinemada Çekim Teknikleri, s. N)` atfı |

- Açıklamalar (“Nedir?”) ve UGC uyarlamaları bu proje için **yeniden yazılmış kısa özetlerdir**; eserden alıntı yapılmamıştır.
- Greybox ortamının simüle edemediği teknikler (netlik, kamera roll, kurgu, ışık efektleri) **referans kartı** (◇) olarak yer alır.
- Kitaptaki film örnekleri, çizimler ve alıştırmalar projeye alınmamıştır. Tamamı için yayınevi baskısına başvurun.

## İkincil kaynak — set verisi

UGC House — Set Bible (2026). Proje içi tasarım kanvası: set ölçüleri, A/B/C açı sistemi, house ışık standardı, güvenlik listeleri. Yapılandırılmış hali: `data/ugc-house.json`.

## Atıf biçimi

Uygulama içinde kısa atıf: **Vineyard, Sinemada Çekim Teknikleri, s. 64**. Tam künye: Çekim → Kaynakça.
