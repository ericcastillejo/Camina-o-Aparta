(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CaminaMaps = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const GAME_CONFIG = {
    ARENA_WIDTH: 960,
    ARENA_HEIGHT: 1520,
    START_LINE_Y: 1380,
    SPAWN_Y: 1425,
    FINISH_LINE_Y: 190,
    GUARDIAN_X: 480,
    GUARDIAN_Y: 92,
    PLAYER_RADIUS: 18,
    PLAYER_SPEED: 102, // Moviment pausat i tàctic (px/s)
    TICK_MS: 40,
    COUNTDOWN_MS: 3000,
    RED_REACTION_GRACE_MS: 240,
    CAUGHT_IMMUNITY_MS: 1000,
    MAX_PLAYERS_PER_ROOM: 16,
    SLAP_RANGE: 76,
    SLAP_STUN_MS: 2000,
    SLAP_COOLDOWN_MS: 10000,
    SLIPPERY_SPEED_MULT: 1.12,
    SLIPPERY_ACCEL: 7.5,
    SLIPPERY_DAMPING: 3.6,
    SLIPPERY_SLIDE_STOP_SPEED: 8,
    SLIPPERY_RED_CATCH_SPEED: 20,
    STICKY_SPEED_MULT: 0.46
  };

  const DIFFICULTIES = {
    facil: {
      id: 'facil',
      nom: 'Fàcil',
      descripcio: 'Menys obstacles, semàfor més previsible i més marge de reacció.',
      badge: '🟢',
      matchDurationMs: 4 * 60 * 1000, // 4 min
      playerSpeed: 108,
      redGraceMs: 400,
      warningMs: 1500,
      greenMinMs: 2600,
      greenMaxMs: 4900,
      greenFakeChance: 0.08,
      redMinMs: 1200,
      redMaxMs: 2400,
      obstacleLanes: 5,
      minObstacles: 10,
      obstaclePad: 52
    },
    mitja: {
      id: 'mitja',
      nom: 'Mitjà',
      descripcio: 'Ritme equilibrat, obstacles variats i canvis de llum inesperats.',
      badge: '🟡',
      matchDurationMs: 150 * 1000, // 2 min 30 s
      playerSpeed: 102,
      redGraceMs: 260,
      warningMs: 1200,
      greenMinMs: 2000,
      greenMaxMs: 4400,
      greenFakeChance: 0.24,
      redMinMs: 1550,
      redMaxMs: 3350,
      obstacleLanes: 7,
      minObstacles: 12,
      obstaclePad: 42
    },
    pro: {
      id: 'pro',
      nom: 'Pro',
      descripcio: 'Molts obstacles, girs sobtats, ràfegues curtes i reacció gairebé instantània.',
      badge: '🔴',
      matchDurationMs: 60 * 1000, // 1 min
      playerSpeed: 96,
      redGraceMs: 120,
      warningMs: 850,
      greenMinMs: 1400,
      greenMaxMs: 3100,
      greenFakeChance: 0.42,
      redMinMs: 1850,
      redMaxMs: 3850,
      obstacleLanes: 8,
      minObstacles: 17,
      obstaclePad: 32
    }
  };

  function getDifficultyConfig(diffId) {
    return DIFFICULTIES[diffId] || DIFFICULTIES.mitja;
  }

  const CHARACTER_OPTIONS = {
    suitColors: [
      { id: 'verd', nom: 'Verd Clàssic', primary: '#0f766e', secondary: '#14b8a6', trim: '#f8fafc' },
      { id: 'vermell', nom: 'Vermell Càrmes', primary: '#b91c1c', secondary: '#ef4444', trim: '#fef2f2' },
      { id: 'blau', nom: 'Blau Elèctric', primary: '#1d4ed8', secondary: '#3b82f6', trim: '#eff6ff' },
      { id: 'groc', nom: 'Or Olímpic', primary: '#b45309', secondary: '#f59e0b', trim: '#fffbeb' },
      { id: 'lila', nom: 'Lila Neó', primary: '#6d28d9', secondary: '#8b5cf6', trim: '#f5f3ff' },
      { id: 'rosa', nom: 'Rosa Fúcsia', primary: '#be185d', secondary: '#ec4899', trim: '#fdf2f8' },
      { id: 'negre', nom: 'Negre Tàctic', primary: '#1e293b', secondary: '#475569', trim: '#38bdf8' },
      { id: 'taronja', nom: 'Taronja Foc', primary: '#c2410c', secondary: '#f97316', trim: '#fff7ed' }
    ],
    hairStyles: [
      { id: 'curt', nom: 'Curt' },
      { id: 'punxes', nom: 'Punxes' },
      { id: 'llarg', nom: 'Llarg' },
      { id: 'arrissat', nom: 'Arrissat' },
      { id: 'cua', nom: 'Cua alta' },
      { id: 'rapat', nom: 'Rapat' }
    ],
    hairColors: [
      { id: 'negre', nom: 'Negre', hex: '#1c1917' },
      { id: 'castany', nom: 'Castany', hex: '#5c3a21' },
      { id: 'ros', nom: 'Ros', hex: '#eab308' },
      { id: 'pelroig', nom: 'Pèl-roig', hex: '#b91c1c' },
      { id: 'blanc', nom: 'Plata', hex: '#e2e8f0' },
      { id: 'blau', nom: 'Cian', hex: '#0ea5e9' }
    ],
    accessories: [
      { id: 'cap', nom: 'Sense accessori' },
      { id: 'gorra', nom: 'Gorra' },
      { id: 'ulleres', nom: 'Ulleres de sol' },
      { id: 'cinta', nom: 'Cinta esportiva' },
      { id: 'auriculars', nom: 'Auriculars' },
      { id: 'bufanda', nom: 'Bufanda' }
    ],
    skinTones: [
      { id: 'clar', hex: '#fbd3b8' },
      { id: 'mitja', hex: '#e5a97e' },
      { id: 'daurat', hex: '#c68642' },
      { id: 'fosc', hex: '#8d5524' }
    ]
  };

  const MAPS = [
    {
      id: 'futbol',
      nom: 'Futbol',
      subtitol: 'Estadi Metropolità',
      descripcio: 'Gespa professional amb tanques publicitàries, barreres de tirs lliures i banquetes.',
      vigilant: {
        id: 'mbappe',
        nom: 'Kylian Mbappé',
        rol: 'Vigilant de l’Estadi',
        fraseVerda: 'Regateja cap a la porteria!',
        fraseVermella: 'VAR activat! Ni un moviment!'
      },
      palette: {
        skyTop: '#0b192c',
        skyBottom: '#163859',
        groundA: '#1c7c3c',
        groundB: '#166a32',
        groundPattern: 'pitch',
        wallColor: '#0f2942',
        accent: '#22c55e',
        finishColor: '#ffffff',
        particle: 'confetti'
      },
      obstacleTypes: [
        { type: 'tanca_pub', label: 'Tanca LED', w: 128, h: 36, style: 'ledger' },
        { type: 'barrera_faltes', label: 'Barrera de faltes', w: 96, h: 38, style: 'mannequins' },
        { type: 'porteria_mini', label: 'Miniporteria', w: 108, h: 48, style: 'goal' },
        { type: 'banqueta', label: 'Banqueta tècnica', w: 120, h: 46, style: 'bench' },
        { type: 'caixes_pilotes', label: 'Carretó i cons', w: 66, h: 48, style: 'crates_ball' }
      ]
    },
    {
      id: 'politica',
      nom: 'Política',
      subtitol: 'Plaça Institucional',
      descripcio: 'Llambordes oficials amb faristols, tanques policials, columnes de marbre i podis.',
      vigilant: {
        id: 'sanchez',
        nom: 'Pedro Sánchez',
        rol: 'Vigilant Institucional',
        fraseVerda: 'Aprofita el torn de paraula...',
        fraseVermella: 'Silenci a la cambra! Quiet!'
      },
      palette: {
        skyTop: '#1e293b',
        skyBottom: '#475569',
        groundA: '#cbd5e1',
        groundB: '#94a3b8',
        groundPattern: 'cobble',
        wallColor: '#334155',
        accent: '#ef4444',
        finishColor: '#b91c1c',
        particle: 'dust'
      },
      obstacleTypes: [
        { type: 'faristol', label: 'Faristol oficial', w: 72, h: 48, style: 'podium' },
        { type: 'tanca_seguretat', label: 'Tanca de seguretat', w: 132, h: 34, style: 'metal_barrier' },
        { type: 'columna_marbre', label: 'Columna de marbre', w: 68, h: 64, style: 'marble_pillar' },
        { type: 'urna_podi', label: 'Bloc institucional', w: 106, h: 52, style: 'stone_block' },
        { type: 'jardinera', label: 'Jardinera blindada', w: 112, h: 46, style: 'planter' }
      ]
    },
    {
      id: 'anime',
      nom: 'Anime',
      subtitol: 'Districte Emmurallat',
      descripcio: 'Carrers de pedra emmurallats amb carros de subministraments, barricades i runes.',
      vigilant: {
        id: 'eren',
        nom: 'Eren Yeager',
        rol: 'Vigilant de la Muralla',
        fraseVerda: 'Avança cap a la llibertat!',
        fraseVermella: 'T’observo des de la muralla!'
      },
      palette: {
        skyTop: '#2c1810',
        skyBottom: '#8c4a27',
        groundA: '#a89078',
        groundB: '#8f7760',
        groundPattern: 'stone_tiles',
        wallColor: '#574637',
        accent: '#10b981',
        finishColor: '#166534',
        particle: 'embers'
      },
      obstacleTypes: [
        { type: 'mur_pedra', label: 'Mur de Shiganshina', w: 134, h: 50, style: 'stone_wall' },
        { type: 'carro_fusta', label: 'Carro de subministraments', w: 110, h: 52, style: 'wood_cart' },
        { type: 'barricada_legio', label: 'Barricada tàctica', w: 100, h: 40, style: 'spiked_barricade' },
        { type: 'caixes_gas', label: 'Dipòsits de gas', w: 76, h: 48, style: 'supply_crates' },
        { type: 'pilar_fanal', label: 'Pilar i fanal', w: 64, h: 60, style: 'lantern_pillar' }
      ]
    },
    {
      id: 'youtube',
      nom: 'YouTube',
      subtitol: 'Plató de Creadors',
      descripcio: 'Estudi de gravació amb focus LED, escriptoris RGB, panells acústics i caixes d’unboxing.',
      vigilant: {
        id: 'thegrefg',
        nom: 'TheGrefg',
        rol: 'Vigilant del Directe',
        fraseVerda: 'Puja el comptador i corre!',
        fraseVermella: 'Càmera enfocant! Congelat!'
      },
      palette: {
        skyTop: '#160926',
        skyBottom: '#3b0764',
        groundA: '#1e1b2e',
        groundB: '#28233d',
        groundPattern: 'studio_grid',
        wallColor: '#120f1d',
        accent: '#ef4444',
        finishColor: '#f43f5e',
        particle: 'sparks'
      },
      obstacleTypes: [
        { type: 'taula_stream', label: 'Escriptori RGB', w: 124, h: 50, style: 'stream_desk' },
        { type: 'panell_acustic', label: 'Mur acústic', w: 116, h: 38, style: 'acoustic_wall' },
        { type: 'focus_tripode', label: 'Torre de focus', w: 66, h: 56, style: 'studio_light' },
        { type: 'caixes_paquets', label: 'Caixes d’unboxing', w: 88, h: 52, style: 'cardboard_stack' },
        { type: 'barrera_plato', label: 'Separador Croma', w: 128, h: 34, style: 'chroma_barrier' }
      ]
    },
    {
      id: 'calamar',
      nom: 'El Joc del Calamar',
      subtitol: 'Pati Clàssic',
      descripcio: 'L’arena original de sorra ocra, murs de formigó i blocs geomètrics emblemàtics.',
      vigilant: {
        id: 'younghee',
        nom: 'Nina Young-hee',
        rol: 'Vigilant Original',
        fraseVerda: 'Mugunghwa kkochi pieotseumnida...',
        fraseVermella: 'Eliminació detectada!'
      },
      palette: {
        skyTop: '#38bdf8',
        skyBottom: '#bae6fd',
        groundA: '#d6a56d',
        groundB: '#c59058',
        groundPattern: 'sand',
        wallColor: '#9a7352',
        accent: '#ec4899',
        finishColor: '#be185d',
        particle: 'dust'
      },
      obstacleTypes: [
        { type: 'mur_formigo', label: 'Mur de formigó', w: 132, h: 48, style: 'concrete_wall' },
        { type: 'bloc_triangle', label: 'Monòlit geomètric', w: 82, h: 58, style: 'squid_monolith' },
        { type: 'caixa_regal', label: 'Caixa amb llaç rosa', w: 94, h: 50, style: 'squid_box' },
        { type: 'barrera_metall', label: 'Tanca metàl·lica', w: 118, h: 34, style: 'metal_barrier' },
        { type: 'pilar_arena', label: 'Torre de càmera', w: 66, h: 58, style: 'camera_pillar' }
      ]
    },
    {
      id: 'nadal',
      nom: 'Nadal',
      subtitol: 'Vila del Pol Nord',
      descripcio: 'Neu glaçada amb arbres decorats, regals gegants, trineus i murs de gel.',
      vigilant: {
        id: 'pare_noel',
        nom: 'Pare Noel',
        rol: 'Vigilant del Nadal',
        fraseVerda: 'Ho, ho, ho! Camina cap al trineu!',
        fraseVermella: 'Llista de dolents! No et moguis!'
      },
      palette: {
        skyTop: '#0f172a',
        skyBottom: '#1e3a5f',
        groundA: '#e2f1ff',
        groundB: '#cbdcf0',
        groundPattern: 'snow',
        wallColor: '#93c5fd',
        accent: '#dc2626',
        finishColor: '#dc2626',
        particle: 'snow'
      },
      obstacleTypes: [
        { type: 'regal_gegant', label: 'Regals gegants', w: 94, h: 52, style: 'gift_box' },
        { type: 'avet_nadal', label: 'Avet decorat', w: 72, h: 66, style: 'xmas_tree' },
        { type: 'trineu_fusta', label: 'Trineu carregat', w: 120, h: 50, style: 'sleigh' },
        { type: 'mur_gel', label: 'Mur de gel', w: 130, h: 42, style: 'ice_wall' },
        { type: 'bastons_caramel', label: 'Tanca de caramel', w: 108, h: 36, style: 'candy_fence' }
      ]
    },
    {
      id: 'stranger',
      nom: 'Stranger Things',
      subtitol: 'Hawkins · Món del Revés',
      descripcio: 'Asfalt esquerdat amb boira carmesí, lianes orgàniques, barrils de laboratori i cotxes.',
      vigilant: {
        id: 'demogorgon',
        nom: 'Demogorgon',
        rol: 'Monstre del Món del Revés',
        fraseVerda: 'El portal s’obre... aprofita!',
        fraseVermella: 'T’ha sentit! Queda’t immòbil!'
      },
      palette: {
        skyTop: '#09040c',
        skyBottom: '#3b0a18',
        groundA: '#1c1926',
        groundB: '#14111c',
        groundPattern: 'upside_down',
        wallColor: '#450a0a',
        accent: '#f43f5e',
        finishColor: '#e11d48',
        particle: 'spores'
      },
      obstacleTypes: [
        { type: 'cotxe_policia', label: 'Cotxe d’Hawkins', w: 132, h: 56, style: 'police_car' },
        { type: 'barril_lab', label: 'Barrils del Laboratori', w: 80, h: 50, style: 'hazard_barrels' },
        { type: 'massa_lianes', label: 'Mur de lianes', w: 122, h: 46, style: 'vine_mass' },
        { type: 'caixes_arcade', label: 'Màquines Arcade', w: 92, h: 52, style: 'arcade_cabs' },
        { type: 'tanca_electrificada', label: 'Tanca rovellada', w: 118, h: 36, style: 'rust_fence' }
      ]
    },
    {
      id: 'esports_ia',
      nom: 'Neo-eSports & IA',
      subtitol: 'Arena Cyber-Streaming',
      descripcio: 'Escenari futurista d’eSports i IA amb racks de servidors, barreres hologràfiques i nuclis quàntics.',
      vigilant: {
        id: 'aria_ia',
        nom: 'A.R.I.A. (Àrbitre IA)',
        rol: 'Sentinella Cibernètica',
        fraseVerda: 'Escàner en espera... avança!',
        fraseVermella: 'Làser biomètric actiu! Quiet!'
      },
      palette: {
        skyTop: '#030712',
        skyBottom: '#0f172a',
        groundA: '#0b1120',
        groundB: '#111c33',
        groundPattern: 'cyber_grid',
        wallColor: '#1e293b',
        accent: '#06b6d4',
        finishColor: '#06b6d4',
        particle: 'neon'
      },
      obstacleTypes: [
        { type: 'rack_servidors', label: 'Racks d’IA', w: 108, h: 54, style: 'server_rack' },
        { type: 'barrera_holo', label: 'Barrera hologràfica', w: 130, h: 34, style: 'holo_barrier' },
        { type: 'cabina_pro', label: 'Cabina Pro-Gaming', w: 112, h: 52, style: 'gaming_pod' },
        { type: 'bloc_quantum', label: 'Nucli quàntic', w: 72, h: 62, style: 'quantum_core' },
        { type: 'pantalla_led', label: 'Monòlit LED gegant', w: 124, h: 42, style: 'led_monolith' }
      ]
    }
  ];

  function getMapById(mapId) {
    return MAPS.find((m) => m.id === mapId) || MAPS[0];
  }

  function sanitizeCharacter(raw = {}) {
    const validSuit = CHARACTER_OPTIONS.suitColors.some((c) => c.id === raw.suitColor)
      ? raw.suitColor
      : CHARACTER_OPTIONS.suitColors[0].id;
    const validHairStyle = CHARACTER_OPTIONS.hairStyles.some((h) => h.id === raw.hairStyle)
      ? raw.hairStyle
      : CHARACTER_OPTIONS.hairStyles[0].id;
    const validHairColor = CHARACTER_OPTIONS.hairColors.some((h) => h.id === raw.hairColor)
      ? raw.hairColor
      : CHARACTER_OPTIONS.hairColors[0].id;
    const validAccessory = CHARACTER_OPTIONS.accessories.some((a) => a.id === raw.accessory)
      ? raw.accessory
      : 'cap';
    const validSkin = CHARACTER_OPTIONS.skinTones.some((s) => s.id === raw.skinTone)
      ? raw.skinTone
      : CHARACTER_OPTIONS.skinTones[0].id;

    let dorsalNum = parseInt(String(raw.dorsal ?? '').replace(/\D/g, ''), 10);
    if (Number.isNaN(dorsalNum) || dorsalNum < 1 || dorsalNum > 999) {
      dorsalNum = Math.floor(Math.random() * 456) + 1;
    }
    const dorsal = String(dorsalNum).padStart(3, '0');

    return {
      suitColor: validSuit,
      dorsal,
      hairStyle: validHairStyle,
      hairColor: validHairColor,
      accessory: validAccessory,
      skinTone: validSkin
    };
  }

  return {
    GAME_CONFIG,
    DIFFICULTIES,
    CHARACTER_OPTIONS,
    MAPS,
    getMapById,
    getDifficultyConfig,
    sanitizeCharacter
  };
});
