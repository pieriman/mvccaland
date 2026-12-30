import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MVCCA_BASE_URL,
  parseBackdoorApps,
  parseMvccaConfig,
  parseRuotaPhrases,
} from './configService';
import { parseMvccaMuseumData, parseWpMuseumData } from './museumService';

test('MVCCA_BASE_URL uses canonical non-redirecting https://www.mvcca.it origin', () => {
  assert.equal(MVCCA_BASE_URL, 'https://www.mvcca.it');
});

test('parseMvccaConfig extracts theme, urls, logo_url, start_coins, rewards_list, ghigliottina_rounds, and ruota_phrases', () => {
  const cfg = parseMvccaConfig({
    default_theme: 'rally',
    museum_ink_url: 'https://www.mvcca.it/museo-ink/',
    museum_rally_url: '',
    logo_url: 'https://www.mvcca.it/wp-content/uploads/2026/mvcca-logo.png',
    start_coins: 75,
    rewards_list: [
      'turbo1 | Turbo Extra | 30 | boost',
      'hat1 | Corona Doro | 50 | hat',
    ],
    ghigliottina_rounds: [
      'CARTA/PIETRA, INCHIOSTRO/ACQUA, RULLO/PALLA, ROSA/VERDE, STAMPA/FORNO = RISOGRAPH',
    ],
    ruota_phrases: ['GRAFICA | W LA STAMPA RISO'],
    driveSpeed: 1.4,
    timeMode: 'sunset',
  });
  assert.equal(cfg.defaultTheme, 'rally');
  assert.equal(cfg.museumInkUrl, 'https://www.mvcca.it/museo-ink/');
  assert.equal(cfg.museumRallyUrl, '');
  assert.equal(cfg.logoUrl, 'https://www.mvcca.it/wp-content/uploads/2026/mvcca-logo.png');
  assert.equal(cfg.startCoins, 75);
  assert.equal(cfg.rewardsList.length, 2);
  assert.equal(cfg.rewardsList[0].type, 'boost');
  assert.equal(cfg.rewardsList[0].cost, 30);
  assert.equal(cfg.ghigliottinaRounds[0].solution, 'RISOGRAPH');
  assert.deepEqual(cfg.ghigliottinaRounds[0].pairs[0], ['CARTA', 'PIETRA']);
  assert.equal(cfg.ruotaPhrases[0].category, 'GRAFICA');
  assert.equal(cfg.ruotaPhrases[0].phrase, 'W LA STAMPA RISO');
  assert.equal(cfg.driveSpeed, 1.4);
  assert.equal(cfg.timeMode, 'sunset');

  const fallback = parseMvccaConfig({ default_theme: 'unknown' });
  assert.equal(fallback.defaultTheme, 'riso');
  assert.equal(fallback.startCoins, 50);
  assert.equal(fallback.rewardsList.length, 5);
  assert.equal(fallback.museumInkUrl, 'https://www.mvcca.it/museo-3d/');
  assert.equal(fallback.logoUrl, '');
  assert.deepEqual(fallback.appsList, []);
});

test('parseMvccaConfig parses Backdoor apps_list, filters zone nessuna, and falls back to external_apps', () => {
  const fromAppsList = parseMvccaConfig({
    apps_list: [
      {
        id: 101,
        title: 'Camera Analogica',
        url: 'https://www.mvcca.it/apps/camera/',
        pageUrl: 'https://www.mvcca.it/backdoor/camera-analogica/',
        desc: 'Simulatore 35mm',
        emoji: '📷',
        zone: 'piazza',
        inMuseo3d: true,
        authors: ['Classe 5G'],
        image: 'https://www.mvcca.it/uploads/cam.jpg',
      },
      {
        id: 102,
        title: 'Esperimento Segreto',
        url: 'https://www.mvcca.it/apps/segreto/',
        pageUrl: '',
        desc: 'Solo nella grotta',
        emoji: '🕳️',
        zone: 'grotta',
        inMuseo3d: 0,
        authors: '4G',
        image: '',
      },
      {
        id: 103,
        title: 'App Nascosta',
        url: 'https://www.mvcca.it/apps/hidden/',
        zone: 'nessuna',
      },
      {
        id: 104,
        title: 'App Non Sicura',
        url: 'javascript:alert(1)',
        zone: 'piazza',
      },
    ],
    external_apps: 'Fallback App | https://www.mvcca.it/fallback/ | Non deve vincere | 🎮 | piazza',
  });

  assert.equal(fromAppsList.appsList.length, 2);
  assert.equal(fromAppsList.appsList[0].id, '101');
  assert.equal(
    fromAppsList.appsList[0].pageUrl,
    'https://www.mvcca.it/backdoor/camera-analogica/'
  );
  assert.equal(fromAppsList.appsList[0].inMuseo3d, true);
  assert.deepEqual(fromAppsList.appsList[0].authors, ['Classe 5G']);
  assert.equal(fromAppsList.appsList[1].zone, 'grotta');
  assert.equal(fromAppsList.appsList[1].pageUrl, '');
  assert.equal(fromAppsList.appsList[1].url, 'https://www.mvcca.it/apps/segreto/');
  assert.deepEqual(fromAppsList.appsList[1].authors, ['4G']);

  // Fallback to external_apps multiline when apps_list is absent or empty
  const fromLegacy = parseBackdoorApps(
    [],
    [
      'Duolingo MVCCA | https://www.mvcca.it/duolingo/ | Ripassa giocando | 🦉 | piazza',
      'Progetto Grotta | https://www.mvcca.it/grotta/ | Segreto | 🕵️ | grotta',
      'Esclusa | https://www.mvcca.it/no/ | Nascosta | ❌ | nessuna',
    ].join('\n')
  );
  assert.equal(fromLegacy.length, 2);
  assert.equal(fromLegacy[0].title, 'Duolingo MVCCA');
  assert.equal(fromLegacy[0].emoji, '🦉');
  assert.equal(fromLegacy[0].zone, 'piazza');
  assert.equal(fromLegacy[1].zone, 'grotta');

  // Single valid item missing zone or pageUrl must NOT be dropped
  const singleValid = parseBackdoorApps(
    [{ id: 9, title: 'Solo URL', url: 'https://www.mvcca.it/apps/solo/' }],
    ''
  );
  assert.equal(singleValid.length, 1);
  assert.equal(singleValid[0].zone, 'piazza');
  assert.equal(singleValid[0].url, 'https://www.mvcca.it/apps/solo/');
  assert.equal(singleValid[0].pageUrl, '');
});

test('parseRuotaPhrases supports both pipe | and colon : separators', () => {
  const phrases = parseRuotaPhrases(
    [
      'MOTTO: SI SCRIVE MVCCA SI LEGGE MUU',
      'REGOLE | IL COMIC SANS: NO GRAZIE',
      'LAB: PIANO: ULTIMO CORRIDOIO',
    ].join('\n')
  );
  assert.equal(phrases.length, 3);
  assert.deepEqual(phrases[0], {
    category: 'MOTTO',
    phrase: 'SI SCRIVE MVCCA SI LEGGE MUU',
  });
  assert.deepEqual(phrases[1], {
    category: 'REGOLE',
    phrase: 'IL COMIC SANS: NO GRAZIE',
  });
  assert.deepEqual(phrases[2], {
    category: 'LAB',
    phrase: 'PIANO: ULTIMO CORRIDOIO',
  });
});

test('parseMvccaConfig reads WordPress snake_case flags, drive_speed, ink_trails, time_mode, enigma_clues, and signs_text', () => {
  const cfg = parseMvccaConfig({
    drive_speed: '19.5',
    ink_trails: 0,
    time_mode: 'night',
    game_bowling: 0,
    game_barattoli: '1',
    game_ghigliottina: 0,
    game_ruota: 1,
    game_slot: '0',
    game_cavalli: 0,
    game_enigma_a: 1,
    enigma_clues: 'Indizio 1\r\nIndizio 2\r\nIndizio 3',
    signs_text: 'Cartello A\r\nCartello B',
  });

  assert.equal(cfg.driveSpeed, 1.5);
  assert.equal(cfg.trailsEnabled, false);
  assert.equal(cfg.timeMode, 'night');
  assert.equal(cfg.gamesEnabled.bowling, false);
  assert.equal(cfg.gamesEnabled.cans, true);
  assert.equal(cfg.gamesEnabled.ghigliottina, false);
  assert.equal(cfg.gamesEnabled.ruota, true);
  assert.equal(cfg.gamesEnabled.slot, false);
  assert.equal(cfg.gamesEnabled.chianine, false);
  assert.equal(cfg.gamesEnabled.enigma, true);
  assert.deepEqual(cfg.enigmaClues, ['Indizio 1', 'Indizio 2', 'Indizio 3']);
  assert.deepEqual(cfg.signs, ['Cartello A', 'Cartello B']);

  assert.equal(parseMvccaConfig({ drive_speed: '13' }).driveSpeed, 1.0);
});

test('parseWpMuseumData extracts categories, featured images, autori-opera, tags, and acf', () => {
  const cats = [
    { id: 10, name: 'POSTER', slug: 'poster', count: 1 },
    { id: 1, name: 'Senza categoria', slug: 'uncategorized', count: 0 },
  ];
  const posts = [
    {
      id: 42,
      date: '2026-04-01T10:00:00',
      link: 'https://www.mvcca.it/opera-42/',
      title: { rendered: 'Esperimento &amp; Inchiostro' },
      excerpt: { rendered: '<p>Descrizione breve dell&rsquo;opera</p>' },
      content: { rendered: '<p>Testo completo</p>' },
      categories: [10],
      acf: { tecnica: 'Risograph 2 colori', formato: 'A3' },
      _embedded: {
        'wp:featuredmedia': [{ source_url: 'https://www.mvcca.it/img.jpg' }],
        'wp:term': [
          [{ id: 10, taxonomy: 'category', name: 'POSTER', slug: 'poster' }],
          [{ id: 99, taxonomy: 'post_tag', name: 'Rosa' }],
          [{ id: 77, taxonomy: 'autori-opera', name: 'Quinta 25-26' }],
        ],
      },
    },
  ];

  const data = parseWpMuseumData(cats, posts);
  assert.equal(data.source, 'wordpress');
  assert.equal(data.categories.length, 1);
  assert.equal(data.categories[0].name, 'POSTER');
  assert.equal(data.artworks.length, 1);

  const art = data.artworks[0];
  assert.equal(art.title, 'Esperimento & Inchiostro');
  assert.equal(art.excerpt, "Descrizione breve dell'opera");
  assert.equal(art.featuredImageUrl, 'https://www.mvcca.it/img.jpg');
  assert.deepEqual(art.authors, ['Quinta 25-26']);
  assert.deepEqual(art.tags, ['Rosa']);
  assert.deepEqual(art.acfEntries, [
    { key: 'tecnica', value: 'Risograph 2 colori' },
    { key: 'formato', value: 'A3' },
  ]);
});

test('parseMvccaMuseumData parses img3d, imgFull, ratio, categories, authors, and acf', () => {
  const data = parseMvccaMuseumData({
    categories: [{ id: 5, name: 'POSTER', slug: 'poster', count: 1 }],
    posts: [
      {
        id: 99,
        title: 'Manifesto &rsquo;80',
        img3d: 'https://www.mvcca.it/wp-content/uploads/cors-3d.jpg',
        imgFull: 'https://www.mvcca.it/wp-content/uploads/full.jpg',
        ratio: 0.71,
        categories: ['POSTER'],
        authors: ['Quarta 25-26'],
        tags: ['Risograph'],
        content: '<p>Esperimento grafico</p>',
        acf: { tecnica: 'Stampa Riso' },
      },
    ],
  });
  assert.equal(data.source, 'wordpress');
  assert.equal(data.artworks.length, 1);
  assert.equal(data.artworks[0].title, "Manifesto '80");
  assert.equal(data.artworks[0].img3d, 'https://www.mvcca.it/wp-content/uploads/cors-3d.jpg');
  assert.equal(data.artworks[0].imgFull, 'https://www.mvcca.it/wp-content/uploads/full.jpg');
  assert.equal(data.artworks[0].ratio, 0.71);
  assert.deepEqual(data.artworks[0].authors, ['Quarta 25-26']);
  assert.deepEqual(data.artworks[0].categoryNames, ['POSTER']);
});

test('parseMvccaMuseumData and parseWpMuseumData include only main categories (parent === 0) and roll up subcategory posts', () => {
  const mvcca = parseMvccaMuseumData({
    categories: [
      { id: 10, name: 'Editoria', slug: 'editoria', parent: 0, count: 2 },
      { id: 11, name: 'Fanzine', slug: 'fanzine', parent: 10, count: 1 },
      { id: 20, name: 'Poster', slug: 'poster', parent: 0, count: 1 },
      { id: 21, name: 'Serigrafia', slug: 'serigrafia', parent: 20, count: 1 },
    ],
    posts: [
      {
        id: 1,
        title: 'Zine Subcat',
        categories: ['Fanzine'],
        categoryIds: [11],
      },
      {
        id: 2,
        title: 'Serigrafia Subcat',
        categories: ['Serigrafia'],
        categoryIds: [21],
      },
    ],
  });

  assert.deepEqual(
    mvcca.categories.map((c) => c.name),
    ['Editoria', 'Poster']
  );
  assert.deepEqual(mvcca.artworks[0].categoryNames, ['Editoria']);
  assert.deepEqual(mvcca.artworks[1].categoryNames, ['Poster']);

  const wp = parseWpMuseumData(
    [
      { id: 10, name: 'Editoria', slug: 'editoria', parent: 0, count: 2 },
      { id: 11, name: 'Fanzine', slug: 'fanzine', parent: 10, count: 1 },
    ],
    [
      {
        id: 50,
        title: { rendered: 'Opera Sottocategoria' },
        categories: [11],
      },
    ]
  );

  assert.deepEqual(
    wp.categories.map((c) => c.name),
    ['Editoria']
  );
  assert.deepEqual(wp.artworks[0].categoryNames, ['Editoria']);
});

test('parseMvccaMuseumData returns empty/error with zero fake artworks and routes uncategorized posts to Archivio Generale', () => {
  const empty = parseMvccaMuseumData({
    categories: [{ id: 1, name: 'Poster', slug: 'poster', parent: 0, count: 0 }],
    posts: [],
  });
  assert.equal(empty.source, 'empty');
  assert.equal(empty.artworks.length, 0);
  assert.equal(empty.categories.length, 0);
  assert.ok(empty.errorMessage && empty.errorMessage.length > 0);

  const invalid = parseMvccaMuseumData(null);
  assert.equal(invalid.source, 'error');
  assert.equal(invalid.artworks.length, 0);

  const archiveData = parseMvccaMuseumData({
    categories: [{ id: 10, name: 'Editoria', slug: 'editoria', parent: 0, count: 1 }],
    posts: [
      { id: 101, title: 'Opera Mappata', categories: ['Editoria'] },
      { id: 102, title: 'Opera Senza Categoria', categories: [] },
    ],
  });
  assert.equal(archiveData.source, 'wordpress');
  assert.deepEqual(
    archiveData.categories.map((c) => c.name),
    ['Editoria', 'Archivio Generale']
  );
  assert.deepEqual(archiveData.artworks[1].categoryNames, ['Archivio Generale']);
});


