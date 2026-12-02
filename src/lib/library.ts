// src/lib/library.ts
// Low-poly prop library. Each preset is a few primitives authored in meters (origin = bbox bottom-center),
// normalized at load so the prop can be resized freely while keeping its proportions per axis.

export type PartShape = 'box' | 'cyl' | 'sphere';
export type CylAxis = 'y' | 'x' | 'z';

export interface PresetPart {
  shape: PartShape;
  /** Center, normalized to bbox: x,z ∈ [-0.5, 0.5], y ∈ [-0.5, 0.5]. */
  pos: [number, number, number];
  /** Size as a fraction of the bbox, in world axes. */
  size: [number, number, number];
  axis?: CylAxis;
  /** Lighter / darker tone hint for greybox shading. */
  tone?: 'light' | 'dark' | 'accent';
}

export type PresetCategory =
  | 'Oturma'
  | 'Masa'
  | 'Mutfak'
  | 'Yatak odası'
  | 'Banyo'
  | 'Ofis'
  | 'Aydınlatma'
  | 'Dekor'
  | 'Mimari'
  | 'Stüdyo';

export type Mount = 'floor' | 'ceiling' | 'wall';

export interface PropPreset {
  id: string;
  name: string;
  category: PresetCategory;
  size: [number, number, number];
  parts: PresetPart[];
  mount: Mount;
  /** Bottom height above floor for wall-mounted items (m). */
  elevation?: number;
}

export const CATEGORIES: PresetCategory[] = ['Oturma', 'Masa', 'Mutfak', 'Yatak odası', 'Banyo', 'Ofis', 'Aydınlatma', 'Dekor', 'Mimari', 'Stüdyo'];

/** Layer id each category lands on by default. */
export const CATEGORY_LAYER: Record<PresetCategory, string> = {
  Oturma: 'mobilya',
  Masa: 'mobilya',
  Mutfak: 'mobilya',
  'Yatak odası': 'mobilya',
  Banyo: 'mobilya',
  Ofis: 'mobilya',
  Aydınlatma: 'aydinlatma',
  Dekor: 'dekor',
  Mimari: 'mimari',
  Stüdyo: 'studyo',
};

type RawPart = [PartShape, [number, number, number], [number, number, number], { axis?: CylAxis; tone?: PresetPart['tone'] }?];

function preset(
  id: string,
  name: string,
  category: PresetCategory,
  size: [number, number, number],
  raw: RawPart[],
  mount: Mount = 'floor',
  elevation?: number,
): PropPreset {
  const [W, H, D] = size;
  const parts = raw.map(([shape, c, s, o]) => ({
    shape,
    pos: [c[0] / W, c[1] / H - 0.5, c[2] / D] as [number, number, number],
    size: [s[0] / W, s[1] / H, s[2] / D] as [number, number, number],
    axis: o?.axis,
    tone: o?.tone,
  }));
  return { id, name, category, size, parts, mount, elevation };
}

const B = 'box' as const;
const C = 'cyl' as const;
const S = 'sphere' as const;

function sofa(id: string, name: string, W: number): PropPreset {
  const arm = Math.min(0.2, W * 0.16);
  const inner = W - arm * 2;
  return preset(id, name, 'Oturma', [W, 0.85, 0.95], [
    [B, [0, 0.15, 0.02], [inner, 0.22, 0.86]],
    [B, [0, 0.32, 0.06], [inner, 0.12, 0.78], { tone: 'light' }],
    [B, [0, 0.58, -0.36], [inner, 0.54, 0.22]],
    [B, [-(W - arm) / 2, 0.31, 0], [arm, 0.62, 0.95]],
    [B, [(W - arm) / 2, 0.31, 0], [arm, 0.62, 0.95]],
  ]);
}

const legs4 = (x: number, z: number, h: number, t = 0.05): RawPart[] =>
  [[-x, -z], [x, -z], [-x, z], [x, z]].map(([a, b]) => [B, [a, h / 2, b], [t, h, t], { tone: 'dark' }] as RawPart);

export const PRESETS: PropPreset[] = [
  // Oturma
  sofa('sofa-3', "Kanepe 3'lü", 2.2),
  sofa('sofa-2', "Kanepe 2'li", 1.7),
  sofa('armchair', 'Koltuk', 0.85),
  preset('sofa-l', 'L kanepe', 'Oturma', [2.6, 0.85, 1.7], [
    [B, [0, 0.15, -0.38], [2.4, 0.22, 0.86]],
    [B, [0.82, 0.15, 0.42], [0.76, 0.22, 0.86]],
    [B, [0, 0.32, -0.34], [2.4, 0.12, 0.78], { tone: 'light' }],
    [B, [0.82, 0.32, 0.42], [0.76, 0.12, 0.86], { tone: 'light' }],
    [B, [0.1, 0.58, -0.74], [2.4, 0.54, 0.22]],
    [B, [-1.2, 0.31, -0.38], [0.2, 0.62, 0.86]],
  ]),
  preset('pouf', 'Puf', 'Oturma', [0.55, 0.42, 0.55], [[C, [0, 0.21, 0], [0.55, 0.42, 0.55], { tone: 'light' }]]),
  preset('bench', 'Bank', 'Oturma', [1.2, 0.45, 0.4], [[B, [0, 0.42, 0], [1.2, 0.06, 0.4]], [B, [0, 0.47, 0], [1.16, 0.04, 0.36], { tone: 'light' }], ...legs4(0.52, 0.14, 0.39)]),

  // Masa
  preset('coffee-round', 'Sehpa yuvarlak', 'Masa', [0.8, 0.42, 0.8], [
    [C, [0, 0.39, 0], [0.8, 0.06, 0.8]],
    [C, [0, 0.18, 0], [0.12, 0.36, 0.12], { tone: 'dark' }],
    [C, [0, 0.02, 0], [0.4, 0.04, 0.4], { tone: 'dark' }],
  ]),
  preset('coffee-rect', 'Sehpa dikdörtgen', 'Masa', [1.1, 0.4, 0.6], [[B, [0, 0.37, 0], [1.1, 0.06, 0.6]], ...legs4(0.5, 0.25, 0.34)]),
  preset('dining-rect', 'Yemek masası', 'Masa', [1.8, 0.75, 0.9], [[B, [0, 0.725, 0], [1.8, 0.05, 0.9]], ...legs4(0.82, 0.38, 0.7, 0.07)]),
  preset('dining-round', 'Yuvarlak masa', 'Masa', [1.2, 0.75, 1.2], [
    [C, [0, 0.725, 0], [1.2, 0.05, 1.2]],
    [C, [0, 0.36, 0], [0.14, 0.68, 0.14], { tone: 'dark' }],
    [C, [0, 0.02, 0], [0.55, 0.04, 0.55], { tone: 'dark' }],
  ]),
  preset('chair', 'Sandalye', 'Masa', [0.45, 0.9, 0.5], [
    [B, [0, 0.45, 0.02], [0.45, 0.05, 0.45]],
    [B, [0, 0.7, -0.22], [0.45, 0.45, 0.04]],
    ...legs4(0.19, 0.19, 0.43, 0.04),
  ]),
  preset('stool', 'Bar taburesi', 'Masa', [0.4, 0.75, 0.4], [
    [C, [0, 0.725, 0], [0.4, 0.05, 0.4]],
    [C, [0, 0.36, 0], [0.06, 0.7, 0.06], { tone: 'dark' }],
    [C, [0, 0.015, 0], [0.36, 0.03, 0.36], { tone: 'dark' }],
  ]),

  // Mutfak
  preset('island', 'Mutfak adası', 'Mutfak', [2.4, 0.92, 1.0], [[B, [0, 0.44, 0], [2.3, 0.88, 0.9]], [B, [0, 0.9, 0], [2.4, 0.04, 1.0], { tone: 'light' }]]),
  preset('kitchen-run', 'Tezgah + üst dolap', 'Mutfak', [3.0, 2.3, 0.65], [
    [B, [0, 0.44, 0], [3.0, 0.88, 0.6], { tone: 'accent' }],
    [B, [0, 0.9, 0.01], [3.0, 0.04, 0.63], { tone: 'light' }],
    [B, [0, 1.95, -0.15], [3.0, 0.7, 0.35], { tone: 'accent' }],
    [B, [0.6, 0.93, 0.05], [0.5, 0.02, 0.4], { tone: 'dark' }],
  ]),
  preset('fridge', 'Buzdolabı', 'Mutfak', [0.7, 1.9, 0.7], [[B, [0, 0.95, 0], [0.7, 1.9, 0.68], { tone: 'light' }], [B, [0.28, 1.2, 0.35], [0.03, 0.5, 0.03], { tone: 'dark' }]]),
  preset('cutting-board', 'Kesme tahtası', 'Mutfak', [0.45, 0.03, 0.3], [[B, [0, 0.015, 0], [0.45, 0.03, 0.3]]]),

  // Yatak odası
  preset('bed-double', 'Çift kişilik yatak', 'Yatak odası', [1.8, 1.1, 2.1], [
    [B, [0, 0.15, 0.04], [1.8, 0.3, 2.04]],
    [B, [0, 0.39, 0.06], [1.7, 0.18, 1.94], { tone: 'light' }],
    [B, [0, 0.55, -1.01], [1.8, 1.1, 0.08]],
    [B, [-0.42, 0.53, -0.76], [0.6, 0.12, 0.36], { tone: 'light' }],
    [B, [0.42, 0.53, -0.76], [0.6, 0.12, 0.36], { tone: 'light' }],
    [B, [0, 0.5, 0.36], [1.74, 0.06, 1.3]],
  ]),
  preset('bed-single', 'Tek kişilik yatak', 'Yatak odası', [1.0, 1.0, 2.05], [
    [B, [0, 0.15, 0.04], [1.0, 0.3, 2.0]],
    [B, [0, 0.38, 0.05], [0.92, 0.16, 1.9], { tone: 'light' }],
    [B, [0, 0.5, -0.99], [1.0, 1.0, 0.07]],
    [B, [0, 0.51, -0.74], [0.6, 0.11, 0.34], { tone: 'light' }],
  ]),
  preset('nightstand', 'Komodin', 'Yatak odası', [0.45, 0.5, 0.4], [[B, [0, 0.25, 0], [0.45, 0.5, 0.4]], [B, [0, 0.3, 0.205], [0.3, 0.02, 0.01], { tone: 'dark' }]]),
  preset('wardrobe', 'Gardırop', 'Yatak odası', [1.6, 2.2, 0.6], [[B, [-0.4, 1.1, 0], [0.79, 2.2, 0.6]], [B, [0.4, 1.1, 0], [0.79, 2.2, 0.6]]]),

  // Banyo
  preset('vanity-double', 'Çift lavabo tezgah', 'Banyo', [1.6, 0.85, 0.55], [
    [B, [0, 0.4, 0], [1.6, 0.8, 0.55]],
    [B, [0, 0.82, 0], [1.6, 0.04, 0.55], { tone: 'light' }],
    [C, [-0.4, 0.85, 0.03], [0.4, 0.06, 0.32], { tone: 'light' }],
    [C, [0.4, 0.85, 0.03], [0.4, 0.06, 0.32], { tone: 'light' }],
  ]),
  preset('bathtub', 'Küvet', 'Banyo', [1.7, 0.6, 0.75], [[B, [0, 0.3, 0], [1.7, 0.6, 0.75], { tone: 'light' }], [B, [0, 0.59, 0], [1.5, 0.02, 0.55], { tone: 'dark' }]]),
  preset('shower', 'Duş kabini', 'Banyo', [0.9, 2.0, 0.9], [[B, [0, 0.03, 0], [0.9, 0.06, 0.9], { tone: 'light' }], [B, [0, 1.0, 0.44], [0.9, 1.94, 0.02], { tone: 'light' }], [B, [0.44, 1.0, 0], [0.02, 1.94, 0.9], { tone: 'light' }]]),

  // Ofis
  preset('desk', 'Çalışma masası', 'Ofis', [1.6, 0.75, 0.75], [[B, [0, 0.725, 0], [1.6, 0.05, 0.75]], [B, [-0.77, 0.35, 0], [0.04, 0.7, 0.7], { tone: 'dark' }], [B, [0.77, 0.35, 0], [0.04, 0.7, 0.7], { tone: 'dark' }]]),
  preset('office-chair', 'Ofis sandalyesi', 'Ofis', [0.6, 1.05, 0.6], [
    [C, [0, 0.03, 0], [0.6, 0.05, 0.6], { tone: 'dark' }],
    [C, [0, 0.25, 0], [0.06, 0.4, 0.06], { tone: 'dark' }],
    [B, [0, 0.48, 0], [0.5, 0.08, 0.5]],
    [B, [0, 0.8, -0.22], [0.46, 0.5, 0.06]],
  ]),
  preset('monitor', 'Monitör', 'Ofis', [0.62, 0.5, 0.2], [[B, [0, 0.33, 0], [0.62, 0.36, 0.03], { tone: 'dark' }], [B, [0, 0.1, 0.02], [0.05, 0.2, 0.05], { tone: 'dark' }], [B, [0, 0.01, 0.03], [0.22, 0.02, 0.16], { tone: 'dark' }]]),
  preset('bookshelf', 'Kitaplık', 'Ofis', [1.0, 2.0, 0.32], [
    [B, [-0.485, 1.0, 0], [0.03, 2.0, 0.32]],
    [B, [0.485, 1.0, 0], [0.03, 2.0, 0.32]],
    ...[0.015, 0.5, 1.0, 1.5, 1.985].map((y) => [B, [0, y, 0], [1.0, 0.03, 0.32]] as RawPart),
    [B, [0, 1.0, -0.155], [1.0, 2.0, 0.01], { tone: 'dark' }],
    [B, [-0.2, 0.64, 0], [0.4, 0.25, 0.24], { tone: 'light' }],
    [B, [0.25, 1.14, 0], [0.3, 0.25, 0.24], { tone: 'light' }],
  ]),
  preset('tv-unit', 'TV ünitesi + TV', 'Ofis', [1.8, 1.25, 0.4], [[B, [0, 0.2, 0], [1.8, 0.4, 0.4]], [B, [0, 0.82, -0.12], [1.25, 0.72, 0.05], { tone: 'dark' }]]),

  // Aydınlatma (visual props — add a Practical light for actual light)
  preset('floor-lamp', 'Zemin lambası', 'Aydınlatma', [0.4, 1.6, 0.4], [
    [C, [0, 0.015, 0], [0.3, 0.03, 0.3], { tone: 'dark' }],
    [C, [0, 0.66, 0], [0.03, 1.3, 0.03], { tone: 'dark' }],
    [C, [0, 1.45, 0], [0.4, 0.3, 0.4], { tone: 'light' }],
  ]),
  preset('pendant', 'Sarkıt lamba', 'Aydınlatma', [0.45, 0.9, 0.45], [[C, [0, 0.6, 0], [0.02, 0.6, 0.02], { tone: 'dark' }], [C, [0, 0.15, 0], [0.45, 0.3, 0.45], { tone: 'light' }]], 'ceiling'),
  preset('table-lamp', 'Masa lambası', 'Aydınlatma', [0.28, 0.5, 0.28], [[C, [0, 0.12, 0], [0.16, 0.24, 0.16]], [C, [0, 0.38, 0], [0.28, 0.24, 0.28], { tone: 'light' }]]),

  // Dekor
  preset('plant', 'Saksı bitki', 'Dekor', [0.45, 1.0, 0.45], [[C, [0, 0.17, 0], [0.36, 0.34, 0.36], { tone: 'light' }], [S, [0, 0.68, 0], [0.45, 0.6, 0.45], { tone: 'accent' }]]),
  preset('olive-tree', 'Zeytin ağacı', 'Dekor', [0.7, 1.8, 0.7], [
    [C, [0, 0.2, 0], [0.45, 0.4, 0.45], { tone: 'light' }],
    [C, [0, 0.8, 0], [0.06, 0.8, 0.06], { tone: 'dark' }],
    [S, [0, 1.45, 0], [0.7, 0.7, 0.7], { tone: 'accent' }],
  ]),
  preset('rug', 'Halı', 'Dekor', [2.4, 0.02, 1.7], [[B, [0, 0.01, 0], [2.4, 0.02, 1.7], { tone: 'light' }]]),
  preset('mirror-round', 'Yuvarlak ayna', 'Dekor', [0.8, 0.8, 0.04], [[C, [0, 0.4, 0], [0.8, 0.8, 0.04], { axis: 'z', tone: 'light' }]], 'wall', 1.1),
  preset('art-frame', 'Tablo / baskı', 'Dekor', [0.7, 0.5, 0.03], [[B, [0, 0.25, 0], [0.7, 0.5, 0.03], { tone: 'light' }]], 'wall', 1.3),
  preset('vase', 'Vazo', 'Dekor', [0.16, 0.3, 0.16], [[C, [0, 0.15, 0], [0.16, 0.3, 0.16], { tone: 'accent' }]]),

  // Mimari
  preset('door', 'Kapı', 'Mimari', [0.9, 2.1, 0.1], [
    [B, [0, 1.025, 0], [0.82, 2.05, 0.04], { tone: 'light' }],
    [B, [-0.43, 1.05, 0], [0.04, 2.1, 0.1], { tone: 'dark' }],
    [B, [0.43, 1.05, 0], [0.04, 2.1, 0.1], { tone: 'dark' }],
    [B, [0, 2.08, 0], [0.9, 0.04, 0.1], { tone: 'dark' }],
  ]),
  preset('window', 'Pencere', 'Mimari', [1.2, 1.4, 0.12], [
    [B, [0, 0.02, 0.02], [1.3, 0.04, 0.16], { tone: 'light' }],
    [B, [-0.58, 0.7, 0], [0.04, 1.4, 0.12], { tone: 'dark' }],
    [B, [0.58, 0.7, 0], [0.04, 1.4, 0.12], { tone: 'dark' }],
    [B, [0, 1.38, 0], [1.2, 0.04, 0.12], { tone: 'dark' }],
    [B, [0, 0.7, 0], [0.03, 1.4, 0.06], { tone: 'dark' }],
  ], 'wall', 0.9),
  preset('wall-segment', 'Duvar parçası', 'Mimari', [2.0, 2.7, 0.1], [[B, [0, 1.35, 0], [2.0, 2.7, 0.1]]]),
  preset('column', 'Kolon', 'Mimari', [0.4, 2.7, 0.4], [[B, [0, 1.35, 0], [0.4, 2.7, 0.4]]]),

  // Stüdyo
  preset('paper-backdrop', 'Kağıt fon', 'Stüdyo', [2.8, 2.7, 1.6], [
    [C, [-1.38, 1.35, -0.75], [0.04, 2.7, 0.04], { tone: 'dark' }],
    [C, [1.38, 1.35, -0.75], [0.04, 2.7, 0.04], { tone: 'dark' }],
    [C, [0, 2.6, -0.75], [2.72, 0.1, 0.1], { axis: 'x', tone: 'dark' }],
    [B, [0, 1.3, -0.74], [2.72, 2.6, 0.02], { tone: 'accent' }],
    [B, [0, 0.005, 0.05], [2.72, 0.01, 1.5], { tone: 'accent' }],
  ]),
  preset('product-table', 'Ürün masası', 'Stüdyo', [0.8, 0.75, 0.8], [[C, [0, 0.725, 0], [0.8, 0.05, 0.8]], [C, [0, 0.36, 0], [0.12, 0.7, 0.12], { tone: 'dark' }], [C, [0, 0.76, 0], [0.4, 0.02, 0.4], { tone: 'light' }]]),
  preset('softbox', 'Softbox (görsel)', 'Stüdyo', [0.6, 1.9, 0.6], [[C, [0, 0.8, 0], [0.04, 1.6, 0.04], { tone: 'dark' }], [B, [0, 1.7, 0], [0.6, 0.4, 0.25], { tone: 'light' }], [C, [0, 0.02, 0], [0.6, 0.04, 0.6], { tone: 'dark' }]]),
  preset('tripod', 'Tripod + kamera', 'Stüdyo', [0.5, 1.6, 0.5], [[C, [0, 0.75, 0], [0.04, 1.5, 0.04], { tone: 'dark' }], [B, [0, 1.52, 0], [0.18, 0.12, 0.12], { tone: 'dark' }], [C, [0, 0.02, 0], [0.5, 0.04, 0.5], { tone: 'dark' }]]),
  preset('product-box', 'Ürün kutusu', 'Stüdyo', [0.15, 0.25, 0.15], [[B, [0, 0.125, 0], [0.15, 0.25, 0.15], { tone: 'light' }]]),
  preset('product-bottle', 'Ürün şişe', 'Stüdyo', [0.08, 0.25, 0.08], [[C, [0, 0.1, 0], [0.08, 0.2, 0.08], { tone: 'light' }], [C, [0, 0.225, 0], [0.03, 0.05, 0.03], { tone: 'dark' }]]),
];

export const PRESET_MAP: Record<string, PropPreset> = Object.fromEntries(PRESETS.map((p) => [p.id, p]));
