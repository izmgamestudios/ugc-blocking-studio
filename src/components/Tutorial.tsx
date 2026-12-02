// src/components/Tutorial.tsx
// Step-by-step onboarding card (Yardım → Adım adım eğitim). Opens once on a new browser.
import { useEffect } from 'react';
import { useUi } from '../ui';
import { runCommand } from '../lib/commands';

interface Step {
  title: string;
  body: string;
  keys?: string[];
  /** Optional "try it" action: a command id from the registry. */
  action?: { label: string; command: string };
  /** CSS selector of the UI part this step is about (outlined while the step is open). */
  spot?: string;
}

export const TUTORIAL_STEPS: Step[] = [
  {
    title: 'Hoş geldin — v1.0 Beta',
    body: 'Teknodoz UGC Blocking Studio erken erişimdesin: özellikler hızla gelişiyor, geri bildirimin yön verir. Bu stüdyo bir previz aracı: çekimden önce setin 2D planında ve low-poly 3D modelinde kamera, ışık ve shot’ları planlarsın. UGC House preset’i açık; S1 setleri (Salon, Mutfak, Flex Studio) Set Bible’daki A/B/C işaretleriyle hazır.',
  },
  {
    title: 'Menüler ve arama',
    body: 'Üstteki menüler Blender düzeninde. Her komutun kısayolu menüde sağda yazar. Bir şeyi bulamazsan F3 ile ara; Türkçe karakter yazmasan da bulur (isik → ışık).',
    keys: ['F3', 'F1'],
    action: { label: 'Aramayı aç', command: 'edit.search' },
    spot: '.menus',
  },
  {
    title: 'Paneller ve görünüm',
    body: 'T araç rafını, N sağ paneli, Shift+T kütüphaneyi açıp kapatır. İmleç bir panelin üstündeyken Ctrl+Space o paneli büyütür. Planda tekerlek zoom, Home sığdır.',
    keys: ['T', 'N', 'Ctrl+Space', 'Home'],
    action: { label: 'Planı sığdır', command: 'view.fit' },
    spot: '.workspace',
  },
  {
    title: 'Ekle ve düzenle',
    body: 'Shift+A imlecin olduğu yerde Ekle menüsünü açar: kamera, ışık, creator, prop. Seçili objede G taşı, R döndür, S ölçekle; Q/E 15° döndürür, Shift+D çoğaltır, X siler.',
    keys: ['Shift+A', 'G', 'R', 'S', 'X'],
    action: { label: 'Ekle menüsü', command: 'add.menu' },
    spot: '.tool-shelf',
  },
  {
    title: 'Kamera görünümü',
    body: 'Sağ paneldeki 9:16 önizleme seçili kameranın ya da playhead’deki shot’ın gözünden bakar. Kılavuz üçte bir çizgilerini ve UI güvenli alanlarını gösterir.',
    spot: '.camview',
  },
  {
    title: 'Teknik kütüphanesi',
    body: 'L ile aç. Jeremy Vineyard’ın Sinemada Çekim Teknikleri kitabındaki teknikler sayfa numaralarıyla burada. ▶ işaretli olanlar seçili kameraya tek tıkla keyframe’li shot olarak eklenir; ◇ olanlar çekim ve kurgu için referans kartı.',
    keys: ['L'],
    action: { label: 'Kütüphaneyi aç', command: 'shoot.library' },
  },
  {
    title: 'Şablonlar',
    body: 'Çekim → Şablon menüsünden bir sete hazır sekans ekle: Hook → Demo → CTA, Ürün reveal, Zoom In’e Kesme, Set turu, Rutin montajı. Her şablon yeni bir kamera ve tekniklerden oluşan shot’lar üretir.',
    action: { label: 'Şablonları aç', command: 'shoot.templates' },
  },
  {
    title: 'Medya katmanları',
    body: 'M ile sağ panelde Medya’ya geç: video ekle, webcam aç ya da telefonu QR ile kamera yap. Katmanları üst üste koy, maskele, green screen ya da AI ile arka planı sil. Kompozit kayıt 3D sahne + katmanları WebM olarak indirir.',
    keys: ['M'],
    action: { label: 'Medya panelini aç', command: 'view.media' },
    spot: '.side',
  },
  {
    title: 'Timeline',
    body: 'Space oynatır. ←/→ bir kare, ↑/↓ bir shot atlar. B playhead’de böler, K (ya da I) kameranın o anki konumunu keyframe yazar, Ctrl+J sağdaki klible birleştirir. Klip kenarlarını sürükleyerek kırp.',
    keys: ['Space', 'B', 'K', 'Ctrl+J'],
    spot: '.bottom',
  },
  {
    title: 'Render',
    body: 'F12 o karenin PNG’sini, Ctrl+F12 tüm sekansın MP4’ünü, Shift+F12 plan + shot tablosu + karelerden oluşan storyboard’u üretir. Hepsi tarayıcıda çalışır.',
    keys: ['F12', 'Ctrl+F12', 'Shift+F12'],
  },
  {
    title: 'Hazırsın',
    body: 'Bu eğitime Yardım → Adım adım eğitim ile, tüm kısayollara F1 ile dönebilirsin. İyi çekimler!',
    keys: ['F1'],
  },
];

export function Tutorial() {
  const step = useUi((s) => s.tutorialStep);
  const set = useUi((s) => s.setTutorialStep);
  const s = step === null ? null : TUTORIAL_STEPS[step];

  useEffect(() => {
    if (!s?.spot) return;
    const el = document.querySelector(s.spot);
    el?.classList.add('tour-spot');
    return () => el?.classList.remove('tour-spot');
  }, [s]);

  if (step === null || !s) return null;
  const last = step === TUTORIAL_STEPS.length - 1;

  return (
    <aside className="tour" role="dialog" aria-labelledby="tour-title" aria-describedby="tour-body">
      <div className="tour-head">
        <span className="eyebrow">Eğitim · {step + 1}/{TUTORIAL_STEPS.length}</span>
        <button type="button" className="ghost mini" onClick={() => set(null)} aria-label="Eğitimi kapat">✕</button>
      </div>
      <h3 id="tour-title">{s.title}</h3>
      <p id="tour-body">{s.body}</p>
      {s.keys && (
        <p className="tour-keys">
          {s.keys.map((k) => <kbd key={k}>{k}</kbd>)}
        </p>
      )}
      <div className="tour-progress" aria-hidden="true">
        {TUTORIAL_STEPS.map((_, i) => <span key={i} className={i <= step ? 'on' : ''} />)}
      </div>
      <div className="btns">
        {s.action && (
          <button type="button" onClick={() => runCommand(s.action!.command)}>
            {s.action.label}
          </button>
        )}
        <div className="spacer" />
        <button type="button" disabled={step === 0} onClick={() => set(step - 1)}>Geri</button>
        <button type="button" className="primary" onClick={() => set(last ? null : step + 1)}>
          {last ? 'Bitir' : 'İleri'}
        </button>
      </div>
    </aside>
  );
}
