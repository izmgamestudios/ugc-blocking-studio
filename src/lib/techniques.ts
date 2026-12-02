// src/lib/techniques.ts
// Shot technique library. Technique names and page numbers follow:
//   Vineyard, J. (2010). Sinemada Çekim Teknikleri (G. Rızaoğlu, Çev.). İstanbul Organizasyon.
//   Original: Setting Up Your Shots (2nd ed.). Michael Wiese Productions.
// Descriptions and UGC tips are our own short paraphrases, not quotations. See docs/KAYNAKCA.md.
import type { Aspect, CameraEntity, CameraMove, CamKey, ShotSize, Vec3 } from '../types';
import { add, norm, scale } from './math';
import { distanceForFrame, SHOT_FRAME_HEIGHT } from './lens';
import { bakeKeys } from './shots';

export const SOURCE = {
  short: 'Vineyard, Sinemada Çekim Teknikleri',
  citation:
    'Vineyard, J. (2010). Sinemada Çekim Teknikleri (G. Rızaoğlu, Çev.; J. Cruz, Çiz.). İstanbul: İstanbul Organizasyon. ISBN 978-605-61751-2-1. Özgün eser: Setting Up Your Shots (2. baskı). Studio City, CA: Michael Wiese Productions.',
} as const;

export type Chapter =
  | 'Temel'
  | 'Kompozisyon'
  | 'Vinç'
  | 'Hareket'
  | 'Bakış açısı'
  | 'Kamera'
  | 'Kurgu'
  | 'Muhtelif';

export const CHAPTERS: Chapter[] = ['Temel', 'Kompozisyon', 'Vinç', 'Hareket', 'Bakış açısı', 'Kamera', 'Kurgu', 'Muhtelif'];

/** Where the technique starts from: camera pose, subject and room limits. */
export interface RecipeCtx {
  position: Vec3;
  target: Vec3;
  focalMm: number;
  aspect: Aspect;
  /** Highest allowed camera y (wall height minus clearance). */
  maxY: number;
}

export interface RecipeResult {
  size: ShotSize;
  move: CameraMove;
  duration: number;
  keyframes: CamKey[];
}

export interface Technique {
  id: string;
  /** Name as used in the Turkish edition. */
  name: string;
  /** Common international term. */
  aka?: string;
  chapter: Chapter;
  /** Page in the Turkish edition (2010). */
  page: number;
  /** One-sentence paraphrase of what it is. */
  summary: string;
  /** How to use it in a 9:16 UGC shoot. */
  ugc: string;
  /** Present when the studio can build the shot; otherwise a reference card. */
  recipe?: (ctx: RecipeCtx) => RecipeResult;
}

// ---------- geometry helpers ----------

const flatDir = (from: Vec3, to: Vec3): Vec3 => {
  const d = norm([to[0] - from[0], 0, to[2] - from[2]]);
  return Number.isFinite(d[0]) && (d[0] !== 0 || d[2] !== 0) ? d : [0, 0, 1];
};

const clampY = (y: number, ctx: RecipeCtx) => Math.max(0.2, Math.min(ctx.maxY, y));

/** Camera position that frames the target at `size` along the current camera direction. */
function framePos(ctx: RecipeCtx, size: ShotSize, focal: number, y?: number): Vec3 {
  const dir = flatDir(ctx.target, ctx.position);
  const dist = Math.max(0.25, distanceForFrame(SHOT_FRAME_HEIGHT[size], focal, ctx.aspect));
  const p = add(ctx.target, scale(dir, dist));
  return [p[0], clampY(y ?? ctx.position[1], ctx), p[2]];
}

const key = (t: number, position: Vec3, target: Vec3, focalMm: number, rollDeg = 0): CamKey => ({ t, position, target, focalMm, rollDeg });

/** Bake a preset move from a start pose into keyframes (camera entity is left untouched). */
function baked(start: { position: Vec3; target: Vec3; focalMm: number }, ctx: RecipeCtx, size: ShotSize, move: CameraMove, amount: number, duration: number): RecipeResult {
  const cam: CameraEntity = { id: 'tmp', type: 'camera', name: 'tmp', ...start, aspect: ctx.aspect };
  const keyframes = bakeKeys({ id: 'tmp', cameraId: 'tmp', title: '', size, move, amount, duration, notes: '' }, cam).map((k) => ({
    ...k,
    position: [k.position[0], clampY(k.position[1], ctx), k.position[2]] as Vec3,
  }));
  return { size, move, duration, keyframes };
}

function still(position: Vec3, target: Vec3, focal: number, size: ShotSize, duration: number): RecipeResult {
  return { size, move: 'static', duration, keyframes: [key(0, position, target, focal)] };
}

// ---------- catalogue ----------

export const TECHNIQUES: Technique[] = [
  // Temel sinema teknikleri
  {
    id: 'pan', name: 'Pan', chapter: 'Temel', page: 12,
    summary: 'Kamera yerinde durup yatay eksende sağa ya da sola döner.',
    ugc: 'Tezgahtaki ürün dizisini tek tek göstermek ya da creator’ı yürürken kadrajda tutmak için.',
    recipe: (c) => baked({ position: framePos(c, 'MS', 35), target: c.target, focalMm: 35 }, c, 'MS', 'pan-right', 30, 3),
  },
  {
    id: 'tilt', name: 'Tilt', chapter: 'Temel', page: 13,
    summary: 'Kamera yerinde durup dikey eksende aşağı ya da yukarı döner.',
    ugc: 'Uzun bir şişeyi ya da outfit’i alttan üste taramak için; 9:16 kadraj dikey hareketi sever.',
    recipe: (c) => {
      const p = framePos(c, 'MS', 35);
      const lo: Vec3 = [c.target[0], Math.max(0.05, c.target[1] - 0.5), c.target[2]];
      const hi: Vec3 = [c.target[0], c.target[1] + 0.3, c.target[2]];
      return { size: 'MS', move: 'static', duration: 3, keyframes: [key(0, p, lo, 35), key(3, p, hi, 35)] };
    },
  },
  {
    id: 'dolly', name: 'Dolly, Takip Kamerası', aka: 'Dolly / tracking', chapter: 'Temel', page: 14,
    summary: 'Kameranın kendisi mekanda yatay olarak ilerler; izleyici yürüyormuş gibi hisseder.',
    ugc: 'Gimbal ile yavaş ilerleme: sahneye “içeri giriyoruz” duygusu verir.',
    recipe: (c) => baked({ position: framePos(c, 'WS', 24), target: c.target, focalMm: 24 }, c, 'WS', 'dolly-in', 1.0, 4),
  },
  {
    id: 'zoom', name: 'Zoom', chapter: 'Temel', page: 17,
    summary: 'Kamera yerinden kıpırdamadan odak uzaklığı değişir; göz bunu yapamadığı için yapay hissettirir.',
    ugc: 'Telefonda dijital zoom kaliteyi düşürür; mümkünse 2× lense geç ya da dolly kullan.',
    recipe: (c) => {
      const p = framePos(c, 'WS', 24);
      return { size: 'WS', move: 'static', duration: 3, keyframes: [key(0, p, c.target, 24), key(3, p, c.target, 60)] };
    },
  },
  {
    id: 'framing', name: 'Çerçeveleme Türleri', aka: 'Shot sizes', chapter: 'Temel', page: 20,
    summary: 'Genel, orta ve yakın plan gibi çekim ölçeklerinin dili.',
    ugc: 'Studio’daki WS/MS/CU/ECU seçimi bu ölçeklere karşılık gelir; her sahnede en az iki ölçek kullan.',
  },

  // Kompozisyon
  {
    id: 'camera-height', name: 'Kamera Yüksekliği', chapter: 'Kompozisyon', page: 24,
    summary: 'Kameranın yüksekliği, kadrajda neyin görünüp neyin saklandığını ve sahnenin anlamını belirler.',
    ugc: 'Eller + ürün için göğüs hizası (~120 cm), yüz için göz hizası (~150 cm) — house A/B standardı.',
  },
  {
    id: 'low-angle', name: 'Dramatik Açı (alt açı)', aka: 'Low angle', chapter: 'Kompozisyon', page: 25,
    summary: 'Alttan bakan kamera nesneyi daha büyük ve güçlü gösterir.',
    ugc: 'Ürünü “kahraman” yapmak için: telefonu tezgah seviyesine indir, hafif yukarı bak.',
    recipe: (c) => still(framePos(c, 'MS', 24, Math.max(0.25, c.target[1] - 0.45)), c.target, 24, 'MS', 3),
  },
  {
    id: 'high-angle', name: 'Dramatik Açı (üst açı)', aka: 'High angle', chapter: 'Kompozisyon', page: 25,
    summary: 'Üstten bakan kamera konuyu küçültür, izleyiciyi yukarıda konumlar.',
    ugc: 'Masa üstü düzenini ya da “ne aldım” serimini göstermek için.',
    recipe: (c) => still(framePos(c, 'MS', 24, c.target[1] + 1.1), c.target, 24, 'MS', 3),
  },
  {
    id: 'birds-eye', name: 'Kuş Bakışı', aka: "Bird's-eye / overhead", chapter: 'Kompozisyon', page: 25,
    summary: 'Kamera konunun tam tepesinden aşağı bakar.',
    ugc: 'Flat-lay, unboxing, tarif adımları: C açısının (overhead) temeli.',
    recipe: (c) => {
      const lift = distanceForFrame(SHOT_FRAME_HEIGHT.OVERHEAD, 50, c.aspect);
      const p: Vec3 = [c.target[0], clampY(c.target[1] + lift, c), c.target[2] + 0.06];
      return still(p, c.target, 50, 'OVERHEAD', 3);
    },
  },
  {
    id: 'axis', name: 'Aks Çizgisi', aka: '180° rule', chapter: 'Kompozisyon', page: 26,
    summary: 'Kesmeler boyunca kameranın konuya göre aynı tarafta kalmasıyla yön sürekliliği korunur.',
    ugc: 'A/B/C kameralarını planda aynı yarı düzlemde tut; ürün bir planda sağa, diğerinde sola bakmasın.',
  },
  {
    id: 'dutch', name: 'Eğik Açı', aka: 'Dutch tilt', chapter: 'Kompozisyon', page: 27,
    summary: 'Kamera hafifçe yana yatırılarak gerilim ve tedirginlik eklenir.',
    ugc: 'Telefonu 10–15° yatır; kısa vurgu planlarında kullan, uzun konuşmalarda yorar.',
    recipe: (c) => ({ size: 'MS', move: 'static', duration: 3, keyframes: [key(0, framePos(c, 'MS', 35), c.target, 35, 12)] }),
  },
  {
    id: 'ecu', name: 'Aşırı Yakın Plan', aka: 'Extreme close-up', chapter: 'Kompozisyon', page: 28,
    summary: 'Küçük bir ayrıntı tüm kadrajı kaplar ve dikkati tamamen ona yöneltir.',
    ugc: 'Doku, damla, etiket, dikiş: “detay / eller” planının en güçlü hali.',
    recipe: (c) => still(framePos(c, 'ECU', 50, c.target[1] + 0.1), c.target, 50, 'ECU', 2),
  },
  {
    id: 'long-take', name: 'Plan Sekans', aka: 'Long take', chapter: 'Kompozisyon', page: 29,
    summary: 'Kesme yapmadan sahnenin uzun bir bölümü tek çekimde akar.',
    ugc: 'Oda turu / “ev turu” videoları; gimbal ile tek akışta tüm seti dolaş.',
    recipe: (c) => baked({ position: framePos(c, 'WS', 24), target: c.target, focalMm: 24 }, c, 'WS', 'orbit-left', 120, 12),
  },
  {
    id: 'deep-staging', name: 'Derinlemesine / Düzlemsel Kompozisyon', aka: 'Deep vs. planar staging', chapter: 'Kompozisyon', page: 30,
    summary: 'Konular kameraya farklı uzaklıklarda dizilerek derinlik ya da tek düzlemde dizilerek sadelik elde edilir.',
    ugc: 'Ön planda ürün, arka planda creator: dikey kadrajda derinlik için en kolay yol.',
  },
  {
    id: 'leading', name: 'Algıyı Yönlendirme', aka: 'Leading lines', chapter: 'Kompozisyon', page: 31,
    summary: 'Uzun çizgiler (masa, tezgah, yol) izleyicinin gözünü belirli bir noktaya taşır.',
    ugc: 'Ada tezgahının çizgisini ürüne doğru kullan; Kılavuz açıkken üçte bir noktasına hizala.',
  },
  {
    id: 'triangle', name: 'Üçlü ve Dörtlü Kompozisyon', chapter: 'Kompozisyon', page: 32,
    summary: 'Göz, üçgen ya da dörtlü gruplanmış nesneler arasında doğal bir denge kurar.',
    ugc: 'Ürün + iki destek prop (vazo, kase) ile üçgen kur.',
  },
  {
    id: 'inner-frame', name: 'Dahili Çerçeve', aka: 'Frame within a frame', chapter: 'Kompozisyon', page: 33,
    summary: 'Kapı, pencere ya da ayna gibi bir çerçeve konuyu kadraj içinde yeniden çerçeveler.',
    ugc: 'Vanity setinde yuvarlak ayna, Giriş’te kapı kasası doğal dahili çerçevedir.',
  },
  {
    id: 'layers', name: 'Katmanlar', aka: 'Foreground / midground / background', chapter: 'Kompozisyon', page: 34,
    summary: 'Ön, orta ve arka plan ayrı bilgiler taşıyacak şekilde düzenlenir.',
    ugc: 'Ön plana bulanık bir bitki ya da kase koy; Katmanlar panelinde dekor katmanı bunun için.',
  },

  // Vinç
  {
    id: 'rise', name: 'Yükselme', aka: 'Pedestal up', chapter: 'Vinç', page: 40,
    summary: 'Kamera konunun karşısında dikey olarak yukarı çıkar.',
    ugc: 'Tezgah seviyesinden başlayıp ürünün üstüne çıkarak “büyük resim”e geç.',
    recipe: (c) => baked({ position: framePos(c, 'MS', 35, Math.max(0.4, c.target[1] - 0.1)), target: c.target, focalMm: 35 }, c, 'MS', 'crane-up', 0.9, 3),
  },
  {
    id: 'descend', name: 'Alçalma', aka: 'Pedestal down', chapter: 'Vinç', page: 41,
    summary: 'Kamera dikey olarak aşağı iner; yerdeki bir şeyi göstermek ya da bir engelin arkasına saklanmak için.',
    ugc: 'Yüzden ürüne inerek “şimdi asıl konuya geçiyoruz” geçişi yap.',
    recipe: (c) => baked({ position: framePos(c, 'MS', 35, c.target[1] + 0.9), target: c.target, focalMm: 35 }, c, 'MS', 'crane-down', 0.8, 3),
  },
  {
    id: 'front-to-top', name: 'Vinç Önden Tepeye', aka: 'Crane front-to-overhead', chapter: 'Vinç', page: 42,
    summary: 'Kamera konunun karşısından başlayıp ileri ve yukarı giderken aşağı döner, sonunda tam tepeden bakar.',
    ugc: 'Ürün reveal’inin en sinematik hali: önden başla, kuş bakışında bitir.',
    recipe: (c) => {
      const start = framePos(c, 'MS', 35, c.target[1] + 0.25);
      const lift = distanceForFrame(SHOT_FRAME_HEIGHT.OVERHEAD, 35, c.aspect);
      const dir = flatDir(c.target, start);
      const top: Vec3 = [c.target[0] + dir[0] * 0.06, clampY(c.target[1] + lift, c), c.target[2] + dir[2] * 0.06];
      return { size: 'OVERHEAD', move: 'crane-up', duration: 4, keyframes: [key(0, start, c.target, 35), key(4, top, c.target, 35)] };
    },
  },
  {
    id: 'crane-reveal', name: 'Vinçle Mekan Gösterme', aka: 'Crane establishing reveal', chapter: 'Vinç', page: 43,
    summary: 'Karakter mekana girerken kamera yükselir ve tüm mekanı gözler önüne serer.',
    ugc: 'Set açılışı: creator kapıdan girerken kamerayı yükselterek odayı tanıt.',
    recipe: (c) => baked({ position: framePos(c, 'WS', 24, 1.2), target: c.target, focalMm: 24 }, c, 'WS', 'crane-up', Math.max(0, c.maxY - 1.3), 4),
  },

  // Hareket
  {
    id: 'character-dolly', name: 'Karakter Dolly', aka: 'Dolly in', chapter: 'Hareket', page: 50,
    summary: 'Genel plandan başlayan kamera ileri itilerek karakterin yakın planına ulaşır ve gerilimi artırır.',
    ugc: 'Hook’tan sonra konuşan creator’a yaklaş: B açısının (MS dolly-in) uzun versiyonu.',
    recipe: (c) => {
      const from = framePos(c, 'WS', 35, 1.5);
      const dWs = distanceForFrame(SHOT_FRAME_HEIGHT.WS, 35, c.aspect);
      const dCu = distanceForFrame(SHOT_FRAME_HEIGHT.MCU, 35, c.aspect);
      return baked({ position: from, target: c.target, focalMm: 35 }, c, 'MCU', 'dolly-in', Math.min(2, dWs - dCu), 5);
    },
  },
  {
    id: 'discovery', name: 'Keşif', aka: 'Reveal from behind', chapter: 'Hareket', page: 51,
    summary: 'Kamera bir engelin arkasından kayarak sahneyi yavaş yavaş açığa çıkarır.',
    ugc: 'Ön plana bir prop (bitki, raf) koy ve yana kayarak ürünü ortaya çıkar.',
    recipe: (c) => baked({ position: framePos(c, 'MS', 35), target: c.target, focalMm: 35 }, c, 'MS', 'truck-right', 0.9, 3),
  },
  {
    id: 'dolly-out-distance', name: 'Dolly Out “Uzaklaşma”', aka: 'Pull back (emotional)', chapter: 'Hareket', page: 52,
    summary: 'Kamera geri çekilerek izleyiciyi duygusal olarak sahneden uzaklaştırır.',
    ugc: 'Kapanış planı: creator son cümlesini söylerken yavaşça geri çekil.',
    recipe: (c) => baked({ position: framePos(c, 'MS', 35, 1.4), target: c.target, focalMm: 35 }, c, 'MS', 'dolly-out', 0.8, 4),
  },
  {
    id: 'reveal-out', name: 'Dolly Out “Sergileme”', aka: 'Pull-back reveal', chapter: 'Hareket', page: 53,
    summary: 'Kamera geri çekildikçe sahnenin asıl bağlamı kademeli olarak ortaya çıkar.',
    ugc: '“Bu krem → aslında tüm rutinim” kurgusu: yakından başla, geri çekilerek seti göster.',
    recipe: (c) => {
      const dCu = distanceForFrame(SHOT_FRAME_HEIGHT.CU, 35, c.aspect);
      const dWs = distanceForFrame(SHOT_FRAME_HEIGHT.WS, 35, c.aspect);
      return baked({ position: framePos(c, 'CU', 35, c.target[1] + 0.15), target: c.target, focalMm: 35 }, c, 'WS', 'dolly-out', Math.min(2.2, dWs - dCu), 4);
    },
  },
  {
    id: 'open-close', name: 'Açılma / Kapanma', aka: 'Additive / subtractive reframe', chapter: 'Hareket', page: 54,
    summary: 'Kamera hareketiyle kadraja yeni bilgi eklenir (açılma) ya da kadrajdan ayrıntı çıkarılır (kapanma).',
    ugc: 'Konuşma sırasında hafif pan ile ikinci ürünü kadraja al.',
  },
  {
    id: 'orbit', name: 'Etrafında Dönme', aka: '360° dolly / orbit', chapter: 'Hareket', page: 58,
    summary: 'Kamera konunun çevresinde döner, sahneye enerji ve devinim katar.',
    ugc: 'Ürün masasında 90–180° orbit; turntable yoksa en kolay “premium” plan.',
    recipe: (c) => baked({ position: framePos(c, 'MS', 35, c.target[1] + 0.35), target: c.target, focalMm: 35 }, c, 'MS', 'orbit-right', 90, 5),
  },
  {
    id: 'depth-truck', name: 'Derinlik Yaratan Kaydırma', aka: 'Lateral track with foreground', chapter: 'Hareket', page: 60,
    summary: 'Kamera aksiyona dik yönde kayar, önden geçen nesneler derinliği vurgular.',
    ugc: 'Önde bulanık bir prop ile yana kay: paralaks ucuz bir sinematik etki.',
    recipe: (c) => baked({ position: framePos(c, 'MS', 35), target: c.target, focalMm: 35 }, c, 'MS', 'truck-left', 0.8, 4),
  },
  {
    id: 'low-dolly', name: 'Dolly Yukarı, Dolly Aşağı', aka: 'Low / high angle dolly', chapter: 'Hareket', page: 61,
    summary: 'Kamera hareket ederken olağandışı alçak ya da yüksek bir açı korunur.',
    ugc: 'Yerden 30 cm yükseklikte ürüne doğru dolly: ayakkabı, halı, ev ürünleri için.',
    recipe: (c) => baked({ position: framePos(c, 'MS', 24, 0.35), target: c.target, focalMm: 24 }, c, 'MS', 'dolly-in', 0.6, 3),
  },
  {
    id: 'vertigo', name: 'Vertigo', aka: 'Dolly zoom', chapter: 'Hareket', page: 64,
    summary: 'Kamera ilerlerken zoom out (ya da geri giderken zoom in) yapılır; konu aynı boyutta kalır, perspektif kayar.',
    ugc: 'Şaşkınlık anı (“fiyatı gördüğümde…”). Telefonda zoom slider + gimbal ile yapılır; kısa tut.',
    recipe: (c) => {
      const f1 = 50;
      const p1 = framePos(c, 'MS', f1);
      const d1 = Math.hypot(p1[0] - c.target[0], p1[2] - c.target[2]);
      const d2 = d1 * 0.55;
      const dir = flatDir(c.target, p1);
      const p2: Vec3 = [c.target[0] + dir[0] * d2, p1[1], c.target[2] + dir[2] * d2];
      return { size: 'MS', move: 'dolly-in', duration: 3, keyframes: [key(0, p1, c.target, f1), key(3, p2, c.target, Math.round(f1 * (d2 / d1)))] };
    },
  },
  {
    id: 'follow', name: 'Takip Kaydırması', aka: 'Follow, subject outpaces camera', chapter: 'Hareket', page: 65,
    summary: 'Kamera uzaklaşan karakteri izler ama karakter daha hızlıdır; sahneyi kapatır.',
    ugc: 'Video bitişi: creator setten çıkarken arkasından yavaşça takip et.',
  },
  {
    id: 'delayed-reveal', name: 'Geciktirilmiş Gösterim', aka: 'Delayed reveal', chapter: 'Hareket', page: 69,
    summary: 'Sahnenin tüm içeriği hemen gösterilmez; ayrıntılar sırayla açılır.',
    ugc: 'Hook kuralı: ürünü ilk saniyede tamamen gösterme; detay → orta → genel sırası merak yaratır.',
  },

  // Bakış açısı
  {
    id: 'pov', name: 'Birinci Göz', aka: 'POV', chapter: 'Bakış açısı', page: 72,
    summary: 'İzleyici, karakterin gördüğünü onun gözünden görür.',
    ugc: '“Benimle hazırlan” videoları: göz hizasından ellere ve ürüne bakan geniş açı.',
    recipe: (c) => {
      const dir = flatDir(c.target, c.position);
      const p: Vec3 = [c.target[0] + dir[0] * 0.45, clampY(c.target[1] + 0.6, c), c.target[2] + dir[2] * 0.45];
      return still(p, c.target, 24, 'CU', 3);
    },
  },
  {
    id: 'reflection', name: 'Yansıma', aka: 'Reflection', chapter: 'Bakış açısı', page: 82,
    summary: 'Ayna ya da parlak yüzeyde görülen görüntü gerçekliği kısa süreliğine bozar.',
    ugc: 'Vanity aynası: creator’ı aynadan çek, kamerayı kadrajdan çıkarmayı unutma.',
  },
  {
    id: 'silhouette', name: 'Siluet', aka: 'Silhouette', chapter: 'Bakış açısı', page: 85,
    summary: 'Çok aydınlık bir fonun önünde konu kararır, yalnızca dış hattı kalır.',
    ugc: 'Balkon kapısı önünde gün ışığına karşı; house key’i kapatıp yalnızca pencere ışığı kullan.',
  },
  {
    id: 'subjective', name: 'Öznel Kamera', aka: 'Body-mounted camera', chapter: 'Bakış açısı', page: 86,
    summary: 'Kamera oyuncunun bedenine bağlanır, onunla birlikte hareket eder.',
    ugc: 'Telefonu göğse ya da bileğe tak: hareketli “bir gün” montajları için.',
  },

  // Kamera teknikleri
  {
    id: 'whip-pan', name: 'Yıldırım Pan', aka: 'Whip pan', chapter: 'Kamera', page: 90,
    summary: 'Kamera bir açıdan diğerine çok hızlı döner, görüntü bulanıklaşır.',
    ugc: 'İki shot’ı birbirine bağlayan geçiş: birinin sonunu, diğerinin başını aynı yöne çevir.',
    recipe: (c) => baked({ position: framePos(c, 'MS', 35), target: c.target, focalMm: 35 }, c, 'MS', 'pan-right', 90, 0.5),
  },
  {
    id: 'crash-zoom', name: 'Şok Zoom', aka: 'Crash zoom', chapter: 'Kamera', page: 91,
    summary: 'Bir nesneye çok hızlı zoom yapılarak dikkat aniden ona çekilir.',
    ugc: 'Hook için ilk 0,5 sn: ürüne vur. Kurguda dijital zoom ile de yapılabilir.',
    recipe: (c) => {
      const p = framePos(c, 'WS', 24);
      return { size: 'CU', move: 'static', duration: 1.5, keyframes: [key(0, p, c.target, 24), key(0.35, p, c.target, 85), key(1.5, p, c.target, 85)] };
    },
  },
  {
    id: 'scan', name: 'Nesneyi Tarama', aka: 'Detail scan', chapter: 'Kamera', page: 92,
    summary: 'Kamera yavaşça konunun üzerinde dolaşır ve onu parça parça tanıtır, sonunda tamamını gösterir.',
    ugc: 'Ürün tanıtımı: dipten başlayıp etikete, en son kapağa yavaşça çık.',
    recipe: (c) => {
      const p = framePos(c, 'CU', 50, c.target[1]);
      const lo: Vec3 = [c.target[0], Math.max(0.05, c.target[1] - 0.25), c.target[2]];
      const hi: Vec3 = [c.target[0], c.target[1] + 0.1, c.target[2]];
      const pLo: Vec3 = [p[0], clampY(p[1] - 0.2, c), p[2]];
      const pHi: Vec3 = [p[0], clampY(p[1] + 0.1, c), p[2]];
      return { size: 'CU', move: 'crane-up', duration: 3, keyframes: [key(0, pLo, lo, 50), key(3, pHi, hi, 50)] };
    },
  },
  {
    id: 'bg-to-fg', name: 'Arkaplandan Ön Plana', aka: 'Background-to-foreground', chapter: 'Kamera', page: 93,
    summary: 'Önce arkadaki aksiyon görülür, sonra netlik öndeki aksiyona geçer.',
    ugc: 'Arkada creator, önde ürün; telefonda dokunarak netlik değiştir. (Greybox netlik simüle etmez.)',
  },
  {
    id: 'rack-focus', name: 'Netlik Geçişi', aka: 'Focus transition', chapter: 'Kamera', page: 95,
    summary: 'Netlik kademeli değiştirilerek sahneye giriş ya da çıkış yapılır.',
    ugc: 'Bulanık başla, ürüne netle: açılış planı için. (Greybox netlik simüle etmez.)',
  },
  {
    id: 'canted-move', name: 'Açı Kaydırma', aka: 'Rolling Dutch', chapter: 'Kamera', page: 99,
    summary: 'Eğik açı sürekli değişerek baş dönmesi etkisi yaratır.',
    ugc: 'Kısa enerji geçişleri için; çok kullanılırsa izleyiciyi yorar.',
    recipe: (c) => {
      const p = framePos(c, 'MS', 35);
      return { size: 'MS', move: 'static', duration: 3, keyframes: [key(0, p, c.target, 35, -10), key(1.5, p, c.target, 35, 10), key(3, p, c.target, 35, -6)] };
    },
  },

  // Kurgu
  {
    id: 'jump-cut', name: 'Zıplayan Kurgu', aka: 'Jump cut', chapter: 'Kurgu', page: 104,
    summary: 'Kesmeler gizlenmez; açı ya da mesafe belirgin biçimde değişerek zamanın atlandığı hissettirilir.',
    ugc: 'Konuşan creator’ın sessizliklerini at; her kesmede 35 → 50 mm gibi hafif ölçek değişimi ekle.',
  },
  {
    id: 'match-cut', name: 'Eşlenik Kurgu', aka: 'Match cut', chapter: 'Kurgu', page: 105,
    summary: 'Hareket ya da şekil üzerinden yapılan kesme, geçişi neredeyse görünmez kılar.',
    ugc: 'Ürünü bir sette kaldır, diğerinde indir: set geçişlerini akıcı yapar.',
  },
  {
    id: 'cut-in', name: 'Zoom In’e Kesme', aka: 'Cut-in / axial cut', chapter: 'Kurgu', page: 115,
    summary: 'Aynı eksende genelden yakına kesmelerle konuya adım adım yaklaşılır.',
    ugc: 'WS → MS → CU aynı yönden: ürünü 3 kesmede “büyüt”. Şablonlar’da hazır.',
  },
  {
    id: 'montage', name: 'Montaj Sekans', aka: 'Montage sequence', chapter: 'Kurgu', page: 117,
    summary: 'Müzikle kurgulanmış kısa görüntüler zamanın geçişini ya da bir süreci özetler.',
    ugc: 'Rutin / tarif videoları: 1–1,5 sn’lik detay planları müziğin vuruşuna kes.',
  },

  // Muhtelif
  {
    id: 'speed', name: 'Ağır Çekim, Hızlı Çekim', aka: 'Slow / fast motion', chapter: 'Muhtelif', page: 131,
    summary: 'Kare hızını değiştirmek hareketi uzatır ya da sıkıştırır.',
    ugc: 'Dökülme, sıçrama, saç savurma için 60/120 fps çek; house standardı 30 fps teslim.',
  },
];

export const TECHNIQUE_MAP: Record<string, Technique> = Object.fromEntries(TECHNIQUES.map((t) => [t.id, t]));

export const cite = (t: Technique): string => `${SOURCE.short}, s. ${t.page}`;
