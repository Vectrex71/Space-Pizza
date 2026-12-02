export const PORTRAITS = {
  koch: '/Koch.jpg',
  kochBoese: '/Koch_Boese.jpg',
  mechaniker: '/Mechaniker.jpg',
  tankwart: '/Tankwart.jpg',
  polizei: '/Polizei.jpg',
  playerM: '/PlayerM.jpg',
  playerF: '/PlayerF.jpg',
} as const;

export const CUSTOMER_PORTRAITS: readonly string[] = [
  '/Kunde01.jpg',
  '/Kunde02.jpg',
  '/Kunde03.jpg',
  '/Kunde04.jpg',
  '/Kunde05.jpg',
  '/Kunde06.jpg',
  '/Kunde07.jpg',
  '/Kunde08.jpg',
  '/Kunde09.jpg',
  '/Kunde10.jpg',
  '/Kunde11.jpg',
  '/Kunde12.jpg',
];

export type PlayerGender = 'm' | 'f';

const PLAYER_GENDER_STORAGE_KEY = 'space_pizza_player_gender';

export function loadPlayerGender(): PlayerGender {
  if (typeof window === 'undefined') return 'm';
  try {
    const saved = window.localStorage.getItem(PLAYER_GENDER_STORAGE_KEY);
    return saved === 'f' ? 'f' : 'm';
  } catch {
    return 'm';
  }
}

export function savePlayerGender(gender: PlayerGender): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLAYER_GENDER_STORAGE_KEY, gender);
  } catch {
    // Ignore storage quota errors
  }
}

export function getPlayerPortrait(gender: PlayerGender): string {
  return gender === 'f' ? PORTRAITS.playerF : PORTRAITS.playerM;
}

/** Pick `count` distinct random customer portrait paths from Kunde01..Kunde12 */
export function pickRandomCustomerPortraits(count: number): string[] {
  const pool = [...CUSTOMER_PORTRAITS];
  const picked: string[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return picked;
}
