import type { ShiftConfig, UpgradeOption } from './shifts';
import type { DeliveryBanner, PlatformDef } from './types';

export type Language = 'de' | 'en';

const LANG_STORAGE_KEY = 'space_pizza_lang_v1';

function readInitialLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'de') return saved;
  } catch {
    // Ignore storage errors in sandboxed iframes
  }
  return 'de';
}

let currentLanguage: Language = typeof window !== 'undefined' ? readInitialLanguage() : 'de';

export function getLanguage(): Language {
  return currentLanguage;
}

export function setLanguage(lang: Language): void {
  currentLanguage = lang;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
}

export function getBannerText(
  banner: DeliveryBanner,
  lang: Language
): { title: string; detail: string; bonusText?: string } {
  if (lang === 'en') {
    return {
      title: banner.titleEn ?? banner.title,
      detail: banner.detailEn ?? banner.detail,
      bonusText: banner.bonusTextEn ?? banner.bonusText,
    };
  }
  return {
    title: banner.title,
    detail: banner.detail,
    bonusText: banner.bonusText,
  };
}

const PLATFORM_NAMES_EN: Record<number, string> = {
  1: 'Pizzeria',
  7: 'Comet Terrace',
  2: 'Satellite Alpha',
  3: 'Solar Deck East',
  4: 'Astro Yard North',
  5: 'Comms Tower Zenith',
  6: 'Crater Lounge Deep',
  8: 'Fuel Station',
  9: 'Orbital Garage',
};

export function getPlatformName(pad: PlatformDef, lang: Language): string {
  if (lang === 'en') {
    return PLATFORM_NAMES_EN[pad.id] ?? pad.name;
  }
  return pad.name;
}

export function getOrderPizzaName(pizzaName: string, lang: Language): string {
  if (lang === 'de') return pizzaName;
  if (pizzaName.startsWith('VIP-Doppel: ')) {
    return `VIP Double: ${pizzaName.slice('VIP-Doppel: '.length)}`;
  }
  if (pizzaName === 'Familien-Calzone (Fragil)') {
    return 'Family Calzone (Fragile)';
  }
  return pizzaName;
}

const SHIFT_EN_TITLES: Record<ShiftConfig['id'], { title: string; short: string; summary: string }> = {
  standard: {
    title: 'Standard Orbit',
    short: 'Orbit',
    summary: 'Balanced gravity, active fuel station (TANK), and steady orbital traffic.',
  },
  lunar: {
    title: 'Lunar Low-G',
    short: 'Lunar',
    summary: 'Lunar low gravity (68%): your ship floats more lightly and glides farther. VIP double orders and fragile calzones are now active!',
  },
  storm: {
    title: 'Solar Wind Storm',
    short: 'Storm',
    summary: 'Watch out for solar wind! Periodic gusts push your flight path sideways — counter-steer with your familiar flight controls.',
  },
  night: {
    title: 'Night Shift & Heavy-G',
    short: 'Night',
    summary: 'Darkness & Heavy-G! The sector is darkened (onboard headlights active), heavier gravity (118%), and glowing meteors cross the orbit!',
  },
  drift: {
    title: 'Drifting Platforms',
    short: 'Drift',
    summary: 'Watch out for moving platforms! P2 (Satellite Alpha) rises & falls and P5 (Radio Tower) slides sideways — magnetic clamps lock you steadily on touchdown!',
  },
};

export function getShiftDisplay(
  shift: ShiftConfig,
  lang: Language
): { name: string; shortName: string; summary: string } {
  if (lang === 'de') {
    return {
      name: shift.name,
      shortName: shift.shortName,
      summary: shift.summary,
    };
  }
  const en = SHIFT_EN_TITLES[shift.id];
  return {
    name: `Shift ${shift.index} · ${en.title}`,
    shortName: `S${shift.index} · ${en.short}`,
    summary: en.summary,
  };
}

const UPGRADE_COPY: Record<
  Language,
  Record<
    UpgradeOption['id'],
    { title: string; effect: string; detail: string; tagLabel: string }
  >
> = {
  de: {
    brakeBoost: {
      title: 'Turbo-Bremsdüsen',
      effect: '+22% Schub & Gegenschub',
      detail: 'Stärkeres Abbremsen & mehr Auftrieb.',
      tagLabel: 'ANTRIEB',
    },
    thermoBox: {
      title: 'Isolier-Thermobox',
      effect: '+20% Lieferzeit & Trinkgeld',
      detail: 'Mehr Zeit-Reserve & höheres Trinkgeld.',
      tagLabel: 'THERMO',
    },
    reinforcedHull: {
      title: 'Titan-Rumpf',
      effect: '100% Rumpf & -25% Schaden',
      detail: 'Sofort-Reparatur & stabilere Hülle.',
      tagLabel: 'PANZERUNG',
    },
    fuelSaver: {
      title: 'Öko-Reaktor',
      effect: '-25% Treibstoffverbrauch',
      detail: 'Mehr Reichweite · schneller tanken.',
      tagLabel: 'REAKTOR',
    },
  },
  en: {
    brakeBoost: {
      title: 'Turbo Brake Thrusters',
      effect: '+22% Lift & Retro Thrust',
      detail: 'Stronger braking & faster climb.',
      tagLabel: 'THRUST',
    },
    thermoBox: {
      title: 'Insulated Thermo-Box',
      effect: '+20% Delivery Time & Tips',
      detail: 'Extra delivery window & bigger tips.',
      tagLabel: 'THERMO',
    },
    reinforcedHull: {
      title: 'Titanium Hull',
      effect: '100% Hull & -25% Damage',
      detail: 'Instant hull repair & tougher plating.',
      tagLabel: 'ARMOR',
    },
    fuelSaver: {
      title: 'Eco Reactor',
      effect: '-25% Fuel Burn',
      detail: 'Longer range · faster refueling.',
      tagLabel: 'REACTOR',
    },
  },
};

export function getUpgradeDisplay(
  id: UpgradeOption['id'],
  lang: Language
): { title: string; effect: string; detail: string; tagLabel: string } {
  return UPGRADE_COPY[lang][id];
}

export const COLD_PIZZA_REVIEWS: Record<Language, string[]> = {
  de: [
    '„Kälter als der Pluto! Nie wieder!“',
    '„Der Käse ist zu Eis gefroren!“',
    '„Mein Mikrowellen-Reaktor streikt — 1 Stern!“',
    '„Die Salami klirrt wie Mondglas!“',
    '„Luigi, dein Bote parkt wohl im Nebel!“',
    '„Bestellt: Heiss. Geliefert: Tiefkühl!“',
  ],
  en: [
    '"Colder than Pluto! Never again!"',
    '"The cheese froze solid!"',
    '"My microwave reactor is down — 1 star!"',
    '"The salami clinks like moon glass!"',
    '"Luigi, your courier must be parked in a nebula!"',
    '"Ordered: Hot. Delivered: Deep-frozen!"',
  ],
};

export const UI_COPY = {
  de: {
    webglTitle: '3D-Ansicht unterbrochen',
    webglDesc: 'Der WebGL-Kontext wurde pausiert. Lade die Ansicht neu, um weiterzufliegen.',
    reload: 'Neu laden',
    kbRequiredBadge: 'NUR FÜR DESKTOP',
    kbNoTouch: 'KEIN MOBILE',
    kbHeading: 'NICHT FÜR MOBILE GEDACHT',
    kbDesc:
      'Space Pizza ist nicht für Smartphones oder Tablets gedacht und benötigt eine Tastatur sowie einen Desktop-Bildschirm.',
    kbHintPrefix: 'Bitte rufe',
    kbHintSuffix:
      'auf einem PC oder Mac in einem Desktop-Browser auf, um deine Schicht zu starten.',
    kbKeysMove: 'W A S D / PFEILE',
    kbKeysThrust: 'LEERTASTE = SCHUB',
    maxAltitude: '▲ MAX. FLUGHÖHE',
    dangerFloor: '▼ GEFAHRENFELD — HOCHZIEHEN!',
    policeChasing: 'SPACE-POLIZEI JAGT DICH!',
    policeTicketAlert: 'STRAFZETTEL!',
    policeEvadeAlert: 'ABHÄNGEN!',
    approach: 'ANFLUG',
    landingOk: 'LANDUNG OK',
    brakeWarn: 'BREMSEN!',
    missionPickup: '▶ ABHOLEN',
    missionDeliver: '▶ LIEFERN',
    fragileTag: 'FRAGIL',
    warningLabel: 'VERWARNUNG',
    timerTarget: 'ZIEL',
    timerTime: 'ZEIT',
    shipsLabel: 'SCHIFFE',
    shipsTitle: 'Verbleibende Shuttles',
    ratingLabel: 'BEWERTUNG',
    ratingTitle: 'Kundenbewertung',
    hullLabel: 'RUMPF',
    tankLabel: 'TANK',
    refuelingWord: 'TANKEN',
    garPartReady: 'GAR: TEIL DA!',
    garOrderPart: 'GAR: TEIL ORDERN',
    pizzaSingular: 'PIZZA',
    pizzaPlural: 'PIZZEN',
    pizzasLabel: 'PIZZEN',
    shiftLabel: 'SCHICHT',
    scoreLabel: 'SCORE',
    tipsShort: 'TIP',
    cameraExterior: 'Aussenansicht [C]',
    cameraCockpit: 'Cockpit [C]',
    musicOff: 'Musik ausschalten',
    musicOn: 'Musik einschalten',
    musicOnTitle: 'Musik an (Klick zum Ausschalten)',
    musicOffTitle: 'Musik aus (Klick zum Einschalten)',
    unmuteAudio: 'Ton einschalten',
    muteAudio: 'Ton stummschalten',
    pauseTitle: 'Pause [P / ESC]',
    restartTitle: 'Neu starten [R]',
    menuTitle: 'Hauptmenü',
    lookDownTitle: 'Bodenblick gedrückt halten [F / V]',
    switchLangTitle: 'Sprache wechseln (Deutsch / English)',
    // Title overlay
    hallOfFame: 'HALL OF FAME',
    globalTop5: 'WELTWEIT TOP 5',
    viewTop100: 'TOP 100 ANSEHEN',
    globalTop100Title: 'WELTWEITE TOP 100',
    loadingTop100: 'LADE WELTWEITE RANGLISTE...',
    closeLabel: 'SCHLIESSEN',
    newTop100: 'NEUER TOP-100 REKORD!',
    courierLabel: 'KURIER',
    courierMaleAria: 'Männlichen Kurier wählen',
    courierMaleTitle: 'Männlicher Kurier',
    courierFemaleAria: 'Weibliche Kurierin wählen',
    courierFemaleTitle: 'Weibliche Kurierin',
    orderOnePrefix: 'AUFTRAG #1',
    playCta: 'SPIELEN [ENTER]',
    keyThrust: 'SCHUB',
    keyBoost: 'TURBO',
    keySteer: 'STEUERN',
    keyCockpit: 'COCKPIT',
    keyLookDown: 'BODENBLICK',
    arrowKeysLabel: 'Pfeiltasten',
    arrowKeysTitle: 'Pfeiltasten (Links, Hoch, Runter, Rechts)',
    // Upgrade overlay
    gravityBadge: 'GRAVITATION',
    fuelActiveBadge: 'TANKSTELLE AKTIV',
    windBadge: 'SONNENWIND-BÖEN',
    meteorsBadge: 'METEORITEN & NACHT',
    movingPadsBadge: 'BEWEGLICHE PLATTFORMEN',
    pitStopTag: 'BOXENSTOPP',
    menuEsc: 'MENÜ [ESC]',
    shiftBriefingLabel: 'NEU IN DIESER SCHICHT',
    startShiftLabel: 'START-SCHICHT',
    shiftChoices: ['1 ORBIT', '2 MOND', '3 STURM', '4 NACHT', '5 DRIFT'] as readonly string[],
    chooseModule: 'MODUL WÄHLEN',
    installCta: '▶ EINBAUEN',
    // Game Over overlay
    causePolice: (w: number, max: number) => `SPACE-POLIZEI · ${w}/${max} VERWARNUNGEN · LAPPEN WEG`,
    causeYelp: 'SPACE-YELP · 0 / 5 STERNE · KÜNDIGUNG',
    causeNoFuel: 'TANKSTELLE · TANK LEER · KEIN TRINKGELD FÜR NOTTANKUNG',
    causeFleet: 'FIRMENFLOTTE · 0 / 3 SHUTTLES · TOTALSCHADEN',
    courierRankLabel: 'KURIER-RANG',
    policeSpeaker: 'POLIZEI:',
    tankwartSpeaker: 'TANKWART BEN:',
    luigiSpeaker: 'LUIGI:',
    pointsLabel: 'PUNKTE',
    tipsLabel: 'TRINKGELD',
    streakLabel: 'SERIE',
    coldCrashLabel: 'KALT / CRASH',
    policeLabel: 'POLIZEI',
    newTop5: 'NEUER TOP-5 HIGHSCORE!',
    initialsLabel: 'NAME (MAX 8)',
    namePlaceholder: 'NAME EINTIPPEN...',
    letterUpAria: (n: number) => `Zeichen ${n} hoch`,
    letterDownAria: (n: number) => `Zeichen ${n} runter`,
    submitScore: (initials: string) => `EINTRAGEN (${initials})`,
    scoreSaved: '★ HIGHSCORE GESPEICHERT!',
    retryCta: 'NOCHMAL [ENTER]',
    mainMenuEsc: 'HAUPTMENÜ [ESC]',
    pizzasShortWord: 'Pizzen',
    // Pause overlay
    pauseHeading: 'PAUSE',
    resumeCta: 'WEITER [ESC / P]',
    restartCta: 'NEU STARTEN [R]',
    mainMenuCta: 'HAUPTMENÜ',
    // PWA install & offline
    pwaInstallBtn: 'APP INSTALLIEREN',
    pwaInstallTitle: 'Space Pizza als App installieren',
    pwaInstallIosBtn: 'ALS APP SPEICHERN',
    pwaIosTitle: 'ALS APP INSTALLIEREN (iOS)',
    pwaIosStep1: 'Tippe in der Safari-Leiste auf das Teilen-Symbol.',
    pwaIosStep2: 'Scrolle nach unten und tippe auf „Zum Home-Bildschirm“.',
    pwaOfflineBanner: 'OFFLINE-MODUS · LOKALE DATEN AKTIV',
  },
  en: {
    webglTitle: '3D View Interrupted',
    webglDesc: 'The WebGL context was paused. Reload the view to keep flying.',
    reload: 'Reload',
    kbRequiredBadge: 'DESKTOP ONLY',
    kbNoTouch: 'NO MOBILE',
    kbHeading: 'NOT BUILT FOR MOBILE',
    kbDesc:
      'Space Pizza is not intended for smartphones or tablets and requires a keyboard and a desktop screen.',
    kbHintPrefix: 'Please open',
    kbHintSuffix:
      'in a desktop browser on your PC or Mac to launch your delivery shift.',
    kbKeysMove: 'W A S D / ARROWS',
    kbKeysThrust: 'SPACE = THRUST',
    maxAltitude: '▲ MAX ALTITUDE',
    dangerFloor: '▼ DANGER FIELD — PULL UP!',
    policeChasing: 'SPACE POLICE IN PURSUIT!',
    policeTicketAlert: 'TICKET LOCK!',
    policeEvadeAlert: 'EVADE!',
    approach: 'APPROACH',
    landingOk: 'LANDING OK',
    brakeWarn: 'BRAKE!',
    missionPickup: '▶ PICKUP',
    missionDeliver: '▶ DELIVER',
    fragileTag: 'FRAGILE',
    warningLabel: 'WARNING',
    timerTarget: 'DEST',
    timerTime: 'TIME',
    shipsLabel: 'SHIPS',
    shipsTitle: 'Remaining Shuttles',
    ratingLabel: 'RATING',
    ratingTitle: 'Customer Rating',
    hullLabel: 'HULL',
    tankLabel: 'FUEL',
    refuelingWord: 'FUELING',
    garPartReady: 'GAR: PART READY!',
    garOrderPart: 'GAR: ORDER PART',
    pizzaSingular: 'PIZZA',
    pizzaPlural: 'PIZZAS',
    pizzasLabel: 'PIZZAS',
    shiftLabel: 'SHIFT',
    scoreLabel: 'SCORE',
    tipsShort: 'TIP',
    cameraExterior: 'Chase View [C]',
    cameraCockpit: 'Cockpit [C]',
    musicOff: 'Turn music off',
    musicOn: 'Turn music on',
    musicOnTitle: 'Music on (click to mute)',
    musicOffTitle: 'Music off (click to enable)',
    unmuteAudio: 'Unmute audio',
    muteAudio: 'Mute audio',
    pauseTitle: 'Pause [P / ESC]',
    restartTitle: 'Restart [R]',
    menuTitle: 'Main Menu',
    lookDownTitle: 'Hold to look down [F / V]',
    switchLangTitle: 'Switch language (Deutsch / English)',
    // Title overlay
    hallOfFame: 'HALL OF FAME',
    globalTop5: 'GLOBAL TOP 5',
    viewTop100: 'VIEW TOP 100',
    globalTop100Title: 'WORLDWIDE TOP 100',
    loadingTop100: 'LOADING GLOBAL LEADERBOARD...',
    closeLabel: 'CLOSE',
    newTop100: 'NEW TOP 100 RECORD!',
    courierLabel: 'COURIER',
    courierMaleAria: 'Select male courier',
    courierMaleTitle: 'Male Courier',
    courierFemaleAria: 'Select female courier',
    courierFemaleTitle: 'Female Courier',
    orderOnePrefix: 'ORDER #1',
    playCta: 'PLAY [ENTER]',
    keyThrust: 'THRUST',
    keyBoost: 'TURBO',
    keySteer: 'STEER',
    keyCockpit: 'COCKPIT',
    keyLookDown: 'LOOK DOWN',
    arrowKeysLabel: 'Arrow keys',
    arrowKeysTitle: 'Arrow keys (Left, Up, Down, Right)',
    // Upgrade overlay
    gravityBadge: 'GRAVITY',
    fuelActiveBadge: 'FUEL STATION ACTIVE',
    windBadge: 'SOLAR WIND GUSTS',
    meteorsBadge: 'METEORS & NIGHT',
    movingPadsBadge: 'MOVING PLATFORMS',
    pitStopTag: 'PIT STOP',
    menuEsc: 'MENU [ESC]',
    shiftBriefingLabel: 'NEW IN THIS SHIFT',
    startShiftLabel: 'START SHIFT',
    shiftChoices: ['1 ORBIT', '2 LUNAR', '3 STORM', '4 NIGHT', '5 DRIFT'] as readonly string[],
    chooseModule: 'CHOOSE MODULE',
    installCta: '▶ INSTALL',
    // Game Over overlay
    causePolice: (w: number, max: number) => `SPACE POLICE · ${w}/${max} WARNINGS · LICENSE REVOKED`,
    causeYelp: 'SPACE-YELP · 0 / 5 STARS · FIRED',
    causeNoFuel: 'FUEL STATION · OUT OF FUEL · NOT ENOUGH TIPS FOR REFUEL',
    causeFleet: 'COMPANY FLEET · 0 / 3 SHUTTLES · TOTAL LOSS',
    courierRankLabel: 'COURIER RANK',
    policeSpeaker: 'POLICE:',
    tankwartSpeaker: 'BEN (FUEL):',
    luigiSpeaker: 'LUIGI:',
    pointsLabel: 'SCORE',
    tipsLabel: 'TIPS',
    streakLabel: 'STREAK',
    coldCrashLabel: 'COLD / CRASH',
    policeLabel: 'POLICE',
    newTop5: 'NEW TOP-5 HIGHSCORE!',
    initialsLabel: 'NAME (MAX 8)',
    namePlaceholder: 'TYPE YOUR NAME...',
    letterUpAria: (n: number) => `Character ${n} up`,
    letterDownAria: (n: number) => `Character ${n} down`,
    submitScore: (initials: string) => `SUBMIT (${initials})`,
    scoreSaved: '★ HIGHSCORE SAVED!',
    retryCta: 'PLAY AGAIN [ENTER]',
    mainMenuEsc: 'MAIN MENU [ESC]',
    pizzasShortWord: 'Pizzas',
    // Pause overlay
    pauseHeading: 'PAUSED',
    resumeCta: 'RESUME [ESC / P]',
    restartCta: 'RESTART [R]',
    mainMenuCta: 'MAIN MENU',
    // PWA install & offline
    pwaInstallBtn: 'INSTALL APP',
    pwaInstallTitle: 'Install Space Pizza as an App',
    pwaInstallIosBtn: 'INSTALL ON iOS',
    pwaIosTitle: 'INSTALL ON iPHONE / iPAD',
    pwaIosStep1: 'Tap the Share button in the Safari toolbar.',
    pwaIosStep2: 'Scroll down and tap "Add to Home Screen".',
    pwaOfflineBanner: 'OFFLINE MODE · CACHED DATA ACTIVE',
  },
} as const;
