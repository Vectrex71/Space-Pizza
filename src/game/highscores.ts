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

export function loadHighscores(): HighscoreEntry[] {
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

export function saveHighscore(entry: Omit<HighscoreEntry, 'id'>): {
  board: HighscoreEntry[];
  savedId: string;
} {
  const cleanInitials = entry.initials
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .padEnd(3, 'A')
    .slice(0, 3);
  const savedId = `run-${Date.now()}`;
  const fullEntry: HighscoreEntry = {
    ...entry,
    id: savedId,
    initials: cleanInitials,
  };
  const next = [...loadHighscores(), fullEntry]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors in restricted iframe sandboxes
  }
  return { board: next, savedId };
}

export interface CourierRank {
  title: string;
  badgeColor: string;
  note: string;
}

export function getCourierRank(score: number, deliveries: number): CourierRank {
  if (deliveries >= 18 || score >= 7500) {
    return {
      title: 'GALAKTISCHER PIZZAGOTT',
      badgeColor: '#e89f38',
      note: 'Luigi hängt dein Foto neben den Holzofen!',
    };
  }
  if (deliveries >= 12 || score >= 4500) {
    return {
      title: 'VAKUUM-ASS',
      badgeColor: '#38d9a9',
      note: 'Schneller als der Sonnenwind, Käse noch blubbernd.',
    };
  }
  if (deliveries >= 7 || score >= 2400) {
    return {
      title: 'TURBO-KURIER',
      badgeColor: '#5cc8ff',
      note: 'Stabile Landungen und zufriedene Mond-Kunden.',
    };
  }
  if (deliveries >= 3 || score >= 900) {
    return {
      title: 'ORBIT-BOTE',
      badgeColor: '#e8e0d2',
      note: 'Solide Schicht — die Thermobox hat ihren Dienst getan.',
    };
  }
  return {
    title: 'SCHWERELOS-AZUBI',
    badgeColor: '#d94b38',
    note: 'Nächstes Mal früher abbremsen und die Bremsdüsen nutzen!',
  };
}

export function getLuigiVerdict(
  cause: GameOverCause,
  deliveries: number,
  coldPizzas: number,
  crashes: number,
  policeWarnings = 0,
  policeFines = 0
): { headline: string; quote: string } {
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
