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
