import type {Business, InboxMessage, LoyaltyProgram, Promotion} from '@loyalty/shared';

/**
 * The MVP's data while there is no backend - the business, its program and its promotions will come from the
 * business panel. The colours are taken from the logo.
 */
export const TROLL_KEBAB: Business = {
  id: 'troll-kebab',
  name: 'Troll Kebab',
  tagline: 'Siła smaku!',
  colors: {
    background: '#1E1510',
    surface: '#2B1F18',
    text: '#EAD9AC',
    textMuted: '#A8987A',
    accent: '#D4622F',
    reward: '#6E8B3D',
  },
};

export const PROGRAM: LoyaltyProgram = {
  id: 'troll-kebab-stamps',
  businessId: TROLL_KEBAB.id,
  stampsRequired: 10,
  rewardName: 'mały lawasz',
};

/** where the card is honoured - shown at the bottom of the card screen, a tap opens the map */
export const PLACE = {
  label: 'Dębe Wielkie, ul. Skrzyneckiego 2',
  mapsUrl: 'https://maps.app.goo.gl/DNTZVMPrwJ79A1GYA',
  lat: 52.20007516637047,
  lng: 21.45398503608558,
};

/** the card screen's footer: where the card is honoured (a tap opens the map) and the note on the terms */
export const FOOTER_TEXT = {
  place: `Karta honorowana w punkcie ${PLACE.label}`,
  terms: '*regulamin akcji dostepny u sprzedajacego',
};

/** the till whose QR code the MVP prints (npm run till-qr) */
export const TILL = {businessId: TROLL_KEBAB.id, locationId: 'lokal-1'};

export const PROMOTIONS: Promotion[] = [
  {
    id: 'p1',
    businessId: TROLL_KEBAB.id,
    title: 'Trollowy wtorek',
    body: 'W każdy wtorek kebab XXL w cenie dużego.',
    badge: 'WTOREK',
    validFrom: '2026-11-01',
    validTo: '2026-12-31',
  },
  {
    id: 'p2',
    businessId: TROLL_KEBAB.id,
    title: 'Podwójne pieczątki w weekend',
    body: 'W sobotę i niedzielę za każdy kebab dostajesz dwie pieczątki.',
    badge: 'x2',
    validFrom: '2026-11-20',
    validTo: '2026-12-20',
  },
  {
    id: 'p3',
    businessId: TROLL_KEBAB.id,
    title: 'Zestaw Trolla',
    body: 'Kebab, frytki i napój w niższej cenie niż osobno.',
    badge: 'ZESTAW',
    validFrom: '2026-11-01',
    validTo: '2026-12-15',
  },
];

export const WELCOME_MESSAGE: Omit<InboxMessage, 'id' | 'sentAt' | 'read'> = {
  businessId: TROLL_KEBAB.id,
  title: 'Witaj w Troll Kebab!',
  body: `Przy płaceniu zeskanuj kod przy kasie i odbierz pieczątkę. Zbierz ${PROGRAM.stampsRequired}, a ${PROGRAM.rewardName} jest na nas.`,
};

/** under the stamps and on the reward screen when no promotion runs */
/** export const NO_PROMOTION_TEXT = 'Kebab dla najlepszego klienta :)'; */
export const NO_PROMOTION_TEXT = 'MAŁY LAWASZ :)';
