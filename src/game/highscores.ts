import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { GameOverCause } from './types';

export interface HighscoreEntry {
  id: string;
  initials: string;
  score: number;
  deliveries: number;
  shiftShort: string;
  rankTitle: string;
}

const STORAGE_KEY = 'space_pizza_arcade_top5_v1';
const HIGHSCORES_COLLECTION = 'highscores';
const GLOBAL_TOP5_CACHE_TTL_MS = 60_000;
const GLOBAL_TOP100_CACHE_TTL_MS = 180_000;

let cachedGlobalTop5: HighscoreEntry[] | null = null;
let lastGlobalTop5FetchMs = 0;

let cachedGlobalTop100: HighscoreEntry[] | null = null;
let lastGlobalTop100FetchMs = 0;

const DEFAULT_HIGHSCORES: HighscoreEntry[] = [
  {
    id: 'seed-1',
    initials: 'LUI',
    score: 5200,
    deliveries: 14,
    shiftShort: 'Schicht 3',
    rankTitle: 'Vakuum-Ass',
  },
  {
    id: 'seed-2',
    initials: 'C64',
    score: 3850,
    deliveries: 10,
    shiftShort: 'Schicht 3',
    rankTitle: 'Turbo-Kurier',
  },
  {
    id: 'seed-3',
    initials: 'ORB',
    score: 2600,
    deliveries: 7,
    shiftShort: 'Schicht 2',
    rankTitle: 'Turbo-Kurier',
  },
  {
    id: 'seed-4',
    initials: 'MAR',
    score: 1650,
    deliveries: 5,
    shiftShort: 'Schicht 2',
    rankTitle: 'Orbit-Bote',
  },
  {
    id: 'seed-5',
    initials: 'PIZ',
    score: 850,
    deliveries: 3,
    shiftShort: 'Schicht 1',
    rankTitle: 'Orbit-Bote',
  },
];

function sanitizeInitials(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  return cleaned.length > 0 ? cleaned : 'PILOT';
}

function sanitizeBoundString(raw: string, maxLen: number, fallback: string): string {
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function generateValidScoreId(): string {
  const rand = Math.random().toString(36).slice(2, 8).replace(/[^a-z0-9]/g, '0');
  return `run-${Date.now()}-${rand}`;
}

function persistLocalBoard(board: HighscoreEntry[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(board.slice(0, 5)));
  } catch {
    // Ignore storage quota errors in restricted iframe sandboxes
  }
}

function mergeWithSeeds(remoteEntries: HighscoreEntry[], maxEntries: number): HighscoreEntry[] {
  const combined = [...remoteEntries];
  if (combined.length < 5) {
    for (const seed of DEFAULT_HIGHSCORES) {
      if (combined.length >= 5) break;
      combined.push(seed);
    }
  }
  return combined.sort((a, b) => b.score - a.score).slice(0, maxEntries);
}

function parseRemoteDoc(id: string, data: Record<string, unknown>): HighscoreEntry | null {
  if (typeof data.initials !== 'string' || typeof data.score !== 'number') {
    return null;
  }
  return {
    id,
    initials: sanitizeInitials(data.initials),
    score: Math.round(data.score),
    deliveries: typeof data.deliveries === 'number' ? Math.round(data.deliveries) : 0,
    shiftShort:
      typeof data.shiftShort === 'string'
        ? sanitizeBoundString(data.shiftShort, 24, 'S1')
        : 'S1',
    rankTitle:
      typeof data.rankTitle === 'string'
        ? sanitizeBoundString(data.rankTitle, 40, 'ORBIT-BOTE')
        : 'ORBIT-BOTE',
  };
}

export function loadHighscores(): HighscoreEntry[] {
  if (cachedGlobalTop5 && cachedGlobalTop5.length > 0) {
    return cachedGlobalTop5;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_HIGHSCORES];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...DEFAULT_HIGHSCORES];
    }
    const valid = parsed
      .filter(
        (item): item is HighscoreEntry =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as HighscoreEntry).initials === 'string' &&
          typeof (item as HighscoreEntry).score === 'number'
      )
      .slice(0, 5);
    return valid.length > 0 ? valid : [...DEFAULT_HIGHSCORES];
  } catch {
    return [...DEFAULT_HIGHSCORES];
  }
}

export function isTop5Score(score: number, board?: HighscoreEntry[]): boolean {
  if (score <= 0) return false;
  const list = board ?? loadHighscores();
  if (list.length < 5) return true;
  return score > list[list.length - 1].score;
}

export function isTop100Score(score: number, top100Board?: HighscoreEntry[] | null): boolean {
  if (score <= 0) return false;
  const list = top100Board ?? cachedGlobalTop100;
  if (!list || list.length < 100) return true;
  return score > list[list.length - 1].score;
}

export function saveHighscore(
  entry: Omit<HighscoreEntry, 'id'>,
  explicitId?: string
): {
  board: HighscoreEntry[];
  savedId: string;
} {
  const cleanInitials = sanitizeInitials(entry.initials);
  const savedId = explicitId ?? generateValidScoreId();
  const fullEntry: HighscoreEntry = {
    ...entry,
    id: savedId,
    initials: cleanInitials,
    score: Math.max(1, Math.min(250000, Math.round(entry.score))),
    deliveries: Math.max(0, Math.min(500, Math.round(entry.deliveries))),
    shiftShort: sanitizeBoundString(entry.shiftShort, 24, 'S1 · Orbit'),
    rankTitle: sanitizeBoundString(entry.rankTitle, 40, 'ORBIT-BOTE'),
  };
  const nextTop5 = [...loadHighscores(), fullEntry]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  cachedGlobalTop5 = nextTop5;
  persistLocalBoard(nextTop5);

  if (cachedGlobalTop100) {
    cachedGlobalTop100 = [...cachedGlobalTop100, fullEntry]
      .sort((a, b) => b.score - a.score)
      .slice(0, 100);
  }
  return { board: nextTop5, savedId };
}

/**
 * Fetches the worldwide Top 5 from Firestore using a bounded 5-document single-field query
 * (no composite index required, cached 60s to keep read usage ultra-low).
 */
export async function fetchGlobalHighscores(forceRefresh = false): Promise<HighscoreEntry[]> {
  const now = Date.now();
  if (!forceRefresh && cachedGlobalTop5 && now - lastGlobalTop5FetchMs < GLOBAL_TOP5_CACHE_TTL_MS) {
    return cachedGlobalTop5;
  }

  try {
    const q = query(
      collection(db, HIGHSCORES_COLLECTION),
      where('score', '>', 0),
      orderBy('score', 'desc'),
      limit(5)
    );
    const snap = await getDocs(q);
    const remote: HighscoreEntry[] = [];
    snap.forEach((docSnap) => {
      const parsed = parseRemoteDoc(docSnap.id, docSnap.data());
      if (parsed) remote.push(parsed);
    });
    const merged = mergeWithSeeds(remote, 5);
    cachedGlobalTop5 = merged;
    lastGlobalTop5FetchMs = now;
    persistLocalBoard(merged);
    return merged;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, HIGHSCORES_COLLECTION);
    } catch {
      // Structured Firestore error already logged; gracefully keep local/cached leaderboard
    }
    return loadHighscores();
  }
}

/**
 * Lazy-loaded worldwide Top 100 query (only invoked on click or Top-100 modal open,
 * cached 3 minutes to keep Firestore read consumption minimal).
 */
export async function fetchGlobalTop100(forceRefresh = false): Promise<HighscoreEntry[]> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedGlobalTop100 &&
    now - lastGlobalTop100FetchMs < GLOBAL_TOP100_CACHE_TTL_MS
  ) {
    return cachedGlobalTop100;
  }

  try {
    const q = query(
      collection(db, HIGHSCORES_COLLECTION),
      where('score', '>', 0),
      orderBy('score', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    const remote: HighscoreEntry[] = [];
    snap.forEach((docSnap) => {
      const parsed = parseRemoteDoc(docSnap.id, docSnap.data());
      if (parsed) remote.push(parsed);
    });
    const merged = mergeWithSeeds(remote, 100);
    cachedGlobalTop100 = merged;
    lastGlobalTop100FetchMs = now;
    // Also keep Top 5 synced for free!
    cachedGlobalTop5 = merged.slice(0, 5);
    lastGlobalTop5FetchMs = now;
    persistLocalBoard(cachedGlobalTop5);
    return merged;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, HIGHSCORES_COLLECTION);
    } catch {
      // Structured Firestore error already logged; gracefully fall back to cached entries
    }
    return cachedGlobalTop100 ?? loadHighscores();
  }
}

/**
 * Submits a validated Top-100 arcade entry to the worldwide Firestore leaderboard,
 * matching every constraint in firebase-blueprint.json and firestore.rules.
 */
export async function submitGlobalHighscore(
  entry: Omit<HighscoreEntry, 'id'>,
  explicitId?: string
): Promise<{ board: HighscoreEntry[]; savedId: string }> {
  const savedId = explicitId ?? generateValidScoreId();
  const payload = {
    initials: sanitizeInitials(entry.initials),
    score: Math.max(1, Math.min(250000, Math.round(entry.score))),
    deliveries: Math.max(0, Math.min(500, Math.round(entry.deliveries))),
    shiftShort: sanitizeBoundString(entry.shiftShort, 24, 'S1 · Orbit'),
    rankTitle: sanitizeBoundString(entry.rankTitle, 40, 'ORBIT-BOTE'),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, HIGHSCORES_COLLECTION, savedId), payload);
    // Invalidate Top-100 cache so opening the Top-100 modal reflects the new global rank
    lastGlobalTop100FetchMs = 0;
    const refreshed = await fetchGlobalHighscores(true);
    return { board: refreshed, savedId };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.CREATE, `${HIGHSCORES_COLLECTION}/${savedId}`);
    } catch {
      // Structured Firestore error already logged; preserve optimistic local board
    }
    return { board: loadHighscores(), savedId };
  }
}

export interface CourierRank {
  title: string;
  badgeColor: string;
  note: string;
}

export function getCourierRank(
  score: number,
  deliveries: number,
  lang: 'de' | 'en' = 'de'
): CourierRank {
  if (deliveries >= 18 || score >= 7500) {
    return {
      title: lang === 'en' ? 'GALACTIC PIZZA GOD' : 'GALAKTISCHER PIZZAGOTT',
      badgeColor: '#e89f38',
      note:
        lang === 'en'
          ? 'Luigi hangs your photo right beside the wood-fired oven!'
          : 'Luigi hängt dein Foto neben den Holzofen!',
    };
  }
  if (deliveries >= 12 || score >= 4500) {
    return {
      title: lang === 'en' ? 'VACUUM ACE' : 'VAKUUM-ASS',
      badgeColor: '#38d9a9',
      note:
        lang === 'en'
          ? 'Faster than the solar wind, cheese still bubbling.'
          : 'Schneller als der Sonnenwind, Käse noch blubbernd.',
    };
  }
  if (deliveries >= 7 || score >= 2400) {
    return {
      title: lang === 'en' ? 'TURBO COURIER' : 'TURBO-KURIER',
      badgeColor: '#5cc8ff',
      note:
        lang === 'en'
          ? 'Steady landings and happy lunar customers.'
          : 'Stabile Landungen und zufriedene Mond-Kunden.',
    };
  }
  if (deliveries >= 3 || score >= 900) {
    return {
      title: lang === 'en' ? 'ORBIT RUNNER' : 'ORBIT-BOTE',
      badgeColor: '#e8e0d2',
      note:
        lang === 'en'
          ? 'Solid shift — the thermo-box did its job.'
          : 'Solide Schicht — die Thermobox hat ihren Dienst getan.',
    };
  }
  return {
    title: lang === 'en' ? 'ZERO-G ROOKIE' : 'SCHWERELOS-AZUBI',
    badgeColor: '#d94b38',
    note:
      lang === 'en'
        ? 'Brake earlier next time and use your thrusters!'
        : 'Nächstes Mal früher abbremsen und die Bremsdüsen nutzen!',
  };
}

export function getLuigiVerdict(
  cause: GameOverCause,
  deliveries: number,
  coldPizzas: number,
  crashes: number,
  policeWarnings = 0,
  policeFines = 0,
  lang: 'de' | 'en' = 'de'
): { headline: string; quote: string } {
  if (lang === 'en') {
    if (cause === 'fired') {
      if (policeWarnings >= 3) {
        return {
          headline: 'LICENSE REVOKED & FIRED!',
          quote: `"${policeWarnings} warnings (${policeFines} Cr fines) — your flight license is gone!"`,
        };
      }
      if (deliveries >= 10) {
        return {
          headline: 'FIRED! 0 STARS',
          quote: `"${coldPizzas} cold pizzas — Space-Yelp tore us apart!"`,
        };
      }
      return {
        headline: 'LUIGI FIRED YOU!',
        quote: `"${coldPizzas} ice-cold pizzas — hand over the keys!"`,
      };
    }

    if (cause === 'stranded_no_fuel') {
      return {
        headline: 'STRANDED — OUT OF TIPS!',
        quote: '"Dry tank and not enough tips (80 Cr) for my tanker truck — end of the line!"',
      };
    }

    if (deliveries >= 10) {
      return {
        headline: 'COMPANY FLEET WRECKED!',
        quote: `"${deliveries} deliveries, but all ${crashes} shuttles are scrap!"`,
      };
    }
    if (deliveries >= 4) {
      return {
        headline: 'ALL SHUTTLES WRECKED!',
        quote: `"${crashes} shuttles trashed — my insurance is furious!"`,
      };
    }
    return {
      headline: 'ORBITAL TOTAL LOSS!',
      quote: '"All 3 shuttles wrecked — Mamma Mia!"',
    };
  }

  if (cause === 'fired') {
    if (policeWarnings >= 3) {
      return {
        headline: 'LAPPEN WEG & GEFEUERT!',
        quote: `„${policeWarnings} Verwarnungen (${policeFines} Cr Busse) — Flugschein weg!“`,
      };
    }
    if (deliveries >= 10) {
      return {
        headline: 'GEFEUERT! 0 STERNE',
        quote: `„${coldPizzas} kalte Pizzen — Space-Yelp hat uns zerlegt!“`,
      };
    }
    return {
      headline: 'LUIGI HAT DICH GEFEUERT!',
      quote: `„${coldPizzas} eiskalte Pizzen — Schlüssel abgeben!“`,
    };
  }

  if (cause === 'stranded_no_fuel') {
    return {
      headline: 'LIEGENGEBLIEBEN — PLEITE!',
      quote: '„Kein Tropfen Sprit und keine 80 Cr Trinkgeld für meinen Tankwagen — Endstation!“',
    };
  }

  if (deliveries >= 10) {
    return {
      headline: 'FIRMENFLOTTE SCHROTT!',
      quote: `„${deliveries} Lieferungen, aber alle ${crashes} Shuttles Schrott!“`,
    };
  }
  if (deliveries >= 4) {
    return {
      headline: 'ALLE SHUTTLES ZERLEGT!',
      quote: `„${crashes} Shuttles zerlegt — meine Versicherung tobt!“`,
    };
  }
  return {
    headline: 'TOTALSCHADEN IM ORBIT!',
    quote: '„Alle 3 Shuttles Schrott — Mamma Mia!“',
  };
}
