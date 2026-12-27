/**
 * Moteur partagé — Potluck 31 décembre 2026 (Chez Marie-Ève Bellavance & Jason Lavallée)
 * Zéro authentification : sélection du prénom/nom en un clic + sauvegarde locale + pont Google Sheets live.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'potluck_marie_2026_state_v1';
  const USER_KEY = 'potluck_marie_2026_user_v1';
  const API_URL_KEY = 'potluck_marie_2026_api_url_v1';

  const SHEET_URL = 'https://docs.google.com/spreadsheets/d/1ucCo6Rnk6Cadyxseqx_6omBaNFkJVEoLBfdM3o29TkI/edit';
  const DRIVE_FOLDER_URL = 'https://drive.google.com/drive/folders/1tOgc-CSU4a57CAX6qIBj75xDqmjQeggG';

  const CATEGORIES = [
    { id: 'Entrée', label: 'Entrées & Bouchées', emoji: '🧀' },
    { id: 'Plat principal', label: 'Plats principaux', emoji: '🍲' },
    { id: 'Accompagnement', label: 'Accompagnements & Salades', emoji: '🥗' },
    { id: 'Dessert', label: 'Desserts & Sucreries', emoji: '🍰' },
    { id: 'Breuvage', label: 'Boissons & Cocktails', emoji: '🥂' },
    { id: 'Accueil & Logistique', label: 'Logistique & Surprise', emoji: '🎉' }
  ];

  const COMMON_ALLERGENS = [
    { id: 'Arachides', emoji: '🥜', label: 'Arachides' },
    { id: 'Noix', emoji: '🌰', label: 'Noix / Amandes' },
    { id: 'Produits laitiers', emoji: '🧀', label: 'Produits laitiers' },
    { id: 'Œufs', emoji: '🥚', label: 'Œufs' },
    { id: 'Gluten', emoji: '🌾', label: 'Gluten / Blé' },
    { id: 'Soya', emoji: '🫘', label: 'Soya' },
    { id: 'Fruits de mer', emoji: '🦐', label: 'Poissons / Fruits de mer' },
    { id: 'Sésame', emoji: '🥯', label: 'Sésame' },
    { id: 'Moutarde', emoji: '🟡', label: 'Moutarde' },
    { id: 'Très épicé 🌶️', emoji: '🌶️', label: 'Très épicé 🔥' }
  ];

  const RSVP_OPTIONS = [
    'Oui 🎉',
    'Peut-être (dernière minute 🙃)',
    'Oui (fin de rhume 🤧)',
    'Hôte / Hôtesse 🏠',
    'Ne peut pas venir 😢'
  ];

  // Vignettes humoristiques SVG intégrées (pour mettre une image drôle même sans photo!)
  const FUNNY_PRESETS = [
    {
      id: 'preset:chili',
      label: 'Chili Nucléaire 🌶️',
      bg: 'linear-gradient(135deg,#b91c1c,#f97316)',
      emoji: '🌶️🔥🧯',
      caption: 'Alerte SOPFEU!'
    },
    {
      id: 'preset:potato',
      label: 'Salade Légendaire 🥔',
      bg: 'linear-gradient(135deg,#ca8a04,#84cc16)',
      emoji: '🥔🥗✨',
      caption: '100% approuvé matante'
    },
    {
      id: 'preset:host',
      label: 'Chez Marie-Ève & Jason 🏠',
      bg: 'linear-gradient(135deg,#15803d,#b91c1c)',
      emoji: '🎄🥂🏠',
      caption: 'Fin 2026 → Début 2026(7)!'
    },
    {
      id: 'preset:iga',
      label: 'Acheté au IGA (Chut!) 🤫',
      bg: 'linear-gradient(135deg,#2563eb,#7c3aed)',
      emoji: '🛒🤫🍽️',
      caption: 'Transféré dans mon Tupperware'
    },
    {
      id: 'preset:grandma',
      label: 'Recette Secrète 👵',
      bg: 'linear-gradient(135deg,#9d174d,#ec4899)',
      emoji: '👵❤️🥧',
      caption: 'Fait avec amour (et du beurre)'
    },
    {
      id: 'preset:dessert',
      label: 'Coma de Sucre 🍰',
      bg: 'linear-gradient(135deg,#c026d3,#f43f5e)',
      emoji: '🍰🍫🎉',
      caption: 'Résolutions remises au 2 janv.'
    },
    {
      id: 'preset:drinks',
      label: 'Bulles & Jus Festif 🥂',
      bg: 'linear-gradient(135deg,#0f766e,#06b6d4)',
      emoji: '🥂🍾🧊',
      caption: 'À la bonne vôtre!'
    },
    {
      id: 'preset:surprise',
      label: 'Mystère de dernière minute 🙃',
      bg: 'linear-gradient(135deg,#4f46e5,#f59e0b)',
      emoji: '🎁🙃❓',
      caption: 'Suspense jusqu’au 31!'
    }
  ];

  const FUNNY_IDEAS = [
    { title: 'Trempette chaude au fromage qui rend heureux', category: 'Entrée', note: 'Avertissement : provoque des discussions autour du bol pendant 45 minutes.' },
    { title: 'Tourtière du Lac (ou presque, jugement interdit)', category: 'Plat principal', note: 'Servie avec du ketchup maison ou du Heinz selon votre camp politique.' },
    { title: 'Saucisses cocktail sauce mystérieuse', category: 'Entrée', note: 'Personne ne connaît la recette, tout le monde en mange 18.' },
    { title: 'Bûche de Noël sauvée de justesse', category: 'Dessert', note: 'Achetée avec fierté, saupoudrée de sucre à glacer pour faire « fait maison ».' },
    { title: 'Plateau de crudités (pour se donner bonne conscience)', category: 'Accompagnement', note: 'Principalement là pour décorer à côté du chili d’Éric.' },
    { title: 'Punch des Fêtes (version avec & sans bulles)', category: 'Breuvage', note: 'Pour survivre jusqu’à minuit — et passer ENFIN en 2027!' },
    { title: 'Sucre à la crème niveau diabète joyeux', category: 'Dessert', note: 'Un carré = énergie jusqu’au 3 janvier.' },
    { title: 'Nachos gratinés de survie', category: 'Entrée', note: 'Parfait pour éteindre l’incendie du chili muy picante 🧯.' }
  ];

  const FAMILY_PHOTOS = [
    { src: '../assets/photos/sapin.jpg', caption: 'Toute la belle gang au Royaume du Père Noël 🎅🎄' },
    { src: '../assets/photos/noel5.jpg', caption: 'Les sourires du temps des Fêtes — Noël 2026 ✨' },
    { src: '../assets/photos/noel4.jpg', caption: 'Les enfants devant le sapin (énergie niveau 1000!) 🎁' },
    { src: '../assets/photos/noel3.jpg', caption: 'La famille + le chandail du Grinch approuvé 💚' },
    { src: '../assets/photos/noel1.jpg', caption: 'La relève au complet avec le Père Noël ❄️' },
    { src: '../assets/photos/cover.jpg', caption: 'Nos hôtes vedettes : Marie-Ève & Jason 🥂💍' }
  ];

  const DEFAULT_GUESTS = [
    'Marie-Ève Bellavance',
    'Jason Lavallée',
    'Éric Lessard',
    'Ève Tétreault',
    'Roxanne Rondeau',
    'Cathy Lévesque',
    'Charles Bellavance',
    'Élodie Verville',
    'Eric Fortin',
    'Erine-cath Lconte',
    'Guillaume Hamelin',
    'L-Eve MP',
    'Lisamarie Prlx',
    'Lysa Lavallee',
    'Marie-Hélène Bilodeau',
    'Xavier Bellavance',
    'Yan Boucher'
  ];

  const DEFAULT_STATE = {
    eventInfo: {
      title: 'Soirée Potluck du 31 décembre 2026',
      hosts: 'Chez Marie-Ève Bellavance & Jason Lavallée (Shannon)',
      dateISO: '2026-12-31T23:59:59-05:00',
      subtitle: 'Pour fêter la fin de 2026 et le début de 2027 (promis Marie-Ève, on ne recommence pas 2026 😂!)',
      motto: '« Si vous oubliez ce n’est pas grave, c’est rare qu’il en manque 😂! » — Marie-Ève'
    },
    guests: DEFAULT_GUESTS.slice(),
    allergies: [
      {
        id: 'alg-james',
        person: 'James (fils de Marie-Ève)',
        allergens: ['Arachides', 'Noix'],
        severity: 'Haute vigilance ⚠️',
        note: 'Allergies à confirmer/ajuster par Marie-Ève! Cliquez sur « Modifier » pour cocher la liste exacte de James.'
      }
    ],
    dishes: [
      {
        id: 'dish-1',
        author: 'Marie-Ève Bellavance',
        rsvp: 'Hôte / Hôtesse 🏠',
        category: 'Accueil & Logistique',
        title: 'La maison, le sapin & l’ambiance du 31!',
        servings: 'Toute la gang',
        allergens: [],
        note: 'Bienvenue à la maison pour fêter la fin de 2026 et le début de 2026 (heu… 2027 😂)!',
        photo: 'preset:host',
        reactions: { miam: 4, haha: 7, feu: 1, extincteur: 0 },
        updatedAt: '2026-12-27 17:16'
      },
      {
        id: 'dish-2',
        author: 'Ève Tétreault',
        rsvp: 'Oui (fin de rhume 🤧)',
        category: 'Accompagnement',
        title: 'Salade de patate!!',
        servings: '8-10 personnes',
        allergens: ['Œufs', 'Moutarde'],
        note: 'Même si on a une fin de rhume :/ (promis, protocole sanitaire de la NASA!)',
        photo: 'preset:potato',
        reactions: { miam: 5, haha: 3, feu: 0, extincteur: 0 },
        updatedAt: '2026-12-27 17:18'
      },
      {
        id: 'dish-3',
        author: 'Éric Lessard',
        rsvp: 'Oui 🎉',
        category: 'Plat principal',
        title: 'Chili muy picante',
        servings: '10-12 courageux',
        allergens: ['Très épicé 🌶️'],
        note: 'Déconseillé aux détenteurs d’hémorroïdes 😂🔥 (lait froid fortement recommandé).',
        photo: 'preset:chili',
        reactions: { miam: 3, haha: 8, feu: 6, extincteur: 5 },
        updatedAt: '2026-12-27 17:18'
      },
      {
        id: 'dish-4',
        author: 'Roxanne Rondeau',
        rsvp: 'Peut-être (dernière minute 🙃)',
        category: 'Accueil & Logistique',
        title: 'Surprise de dernière minute',
        servings: 'À confirmer',
        allergens: [],
        note: 'Ça va être à la dernière minute qu’on pourra dire oui ou non 🙃 — on vous garde une assiette!',
        photo: 'preset:surprise',
        reactions: { miam: 1, haha: 3, feu: 0, extincteur: 0 },
        updatedAt: '2026-12-27 17:26'
      }
    ],
    pinLock: '' // Optionnel : si Marie-Ève veut verrouiller les plats des autres
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function getApiUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromParam = params.get('api');
      if (fromParam) {
        localStorage.setItem(API_URL_KEY, fromParam);
        return fromParam;
      }
      return localStorage.getItem(API_URL_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function setApiUrl(url) {
    try {
      if (url && url.trim()) localStorage.setItem(API_URL_KEY, url.trim());
      else localStorage.removeItem(API_URL_KEY);
    } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return clone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return {
        eventInfo: parsed.eventInfo || clone(DEFAULT_STATE.eventInfo),
        guests: Array.isArray(parsed.guests) && parsed.guests.length ? parsed.guests : clone(DEFAULT_GUESTS),
        allergies: Array.isArray(parsed.allergies) ? parsed.allergies : clone(DEFAULT_STATE.allergies),
        dishes: Array.isArray(parsed.dishes) ? parsed.dishes : clone(DEFAULT_STATE.dishes),
        pinLock: parsed.pinLock || ''
      };
    } catch (_) {
      return clone(DEFAULT_STATE);
    }
  }

  function saveState(state) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
  }

  function getCurrentUser() {
    try { return localStorage.getItem(USER_KEY) || ''; } catch (_) { return ''; }
  }

  function setCurrentUser(name) {
    try {
      if (name) localStorage.setItem(USER_KEY, name.trim());
      else localStorage.removeItem(USER_KEY);
    } catch (_) {}
  }

  // Normalisation douce pour comparer allergènes (ex: "Noix / Amandes" vs "Noix")
  function normalizeStr(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }

  function checkDishAgainstAllergies(dish, allergies) {
    const dishAlgs = (dish.allergens || []).map(normalizeStr);
    const conflicts = [];
    (allergies || []).forEach(profile => {
      const hits = [];
      (profile.allergens || []).forEach(a => {
        const na = normalizeStr(a);
        if (!na) return;
        const matched = dishAlgs.some(da => da.includes(na) || na.includes(da));
        if (matched) hits.push(a);
      });
      if (hits.length) {
        conflicts.push({ person: profile.person, allergens: hits, severity: profile.severity });
      }
    });
    return {
      safeForAll: conflicts.length === 0,
      safeForJames: !conflicts.some(c => normalizeStr(c.person).includes('james')),
      conflicts
    };
  }

  function getPotluckDiagnosis(dishes) {
    const counts = { 'Entrée': 0, 'Plat principal': 0, 'Accompagnement': 0, 'Dessert': 0, 'Breuvage': 0 };
    dishes.forEach(d => {
      if (counts[d.category] !== undefined) counts[d.category]++;
    });
    const alerts = [];
    if (counts['Dessert'] === 0) alerts.push('🚨 Zéro dessert inscrit! On va-tu mettre une chandelle dans le chili d’Éric?');
    if (counts['Entrée'] === 0) alerts.push('🧀 Aucune entrée pour grignoter avant souper — qui sauve l’apéro?');
    if (counts['Breuvage'] === 0) alerts.push('🥂 Pas encore de breuvages inscrits (à moins qu’on boive la neige de Shannon!).');
    if (counts['Plat principal'] >= 1 && counts['Dessert'] >= 1 && counts['Entrée'] >= 1) {
      alerts.push('🏆 Table de champions! Le buffet commence à ressembler à un vrai party du 31!');
    }
    const potatoCount = dishes.filter(d => normalizeStr(d.title).includes('patate')).length;
    if (potatoCount >= 2) {
      alerts.push(`🥔 Alerte familiale : déjà ${potatoCount} plats de patates! On ouvre une cantine?`);
    }
    if (!alerts.length) {
      alerts.push('🎄 Bon départ! Il reste de la place pour les entrées, desserts et breuvages!');
    }
    return { counts, alerts };
  }

  // Compression photo client-side (garde les fichiers légers pour localStorage / Google Sheets)
  function compressImageFile(file, maxWidth, quality) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const scale = Math.min(1, (maxWidth || 640) / Math.max(img.width, img.height));
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality || 0.72));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function exportCSV(state) {
    const headers = ['Participant', 'RSVP', 'Catégorie', 'Plat', 'Portions', 'Allergènes', 'Note / Blague'];
    const esc = v => '"' + String(v || '').replace(/"/g, '""') + '"';
    const lines = [headers.map(esc).join(',')];
    state.dishes.forEach(d => {
      lines.push([
        d.author, d.rsvp, d.category, d.title, d.servings,
        (d.allergens || []).join(' ; ') || 'Aucun', d.note
      ].map(esc).join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Potluck_31_Dec_2026_MarieEve.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // Sync distante optionnelle avec Google Apps Script Web App
  async function syncPull() {
    const url = getApiUrl();
    if (!url) return null;
    try {
      const res = await fetch(url, { method: 'GET' });
      const data = await res.json();
      if (data && data.ok) {
        const current = loadState();
        const merged = {
          ...current,
          dishes: data.dishes && data.dishes.length ? data.dishes : current.dishes,
          allergies: data.allergies && data.allergies.length ? data.allergies : current.allergies,
          guests: data.guests && data.guests.length ? Array.from(new Set([...data.guests, ...current.guests])) : current.guests
        };
        saveState(merged);
        return merged;
      }
    } catch (e) {
      console.warn('Google Sheets sync pull error:', e);
    }
    return null;
  }

  async function syncPush(action, payload) {
    const url = getApiUrl();
    if (!url) return false;
    try {
      await fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, ...payload })
      });
      return true;
    } catch (e) {
      console.warn('Google Sheets sync push error:', e);
      return false;
    }
  }

  function getPreset(photoValue) {
    if (!photoValue || !String(photoValue).startsWith('preset:')) return null;
    return FUNNY_PRESETS.find(p => p.id === photoValue) || null;
  }

  function formatCountdown() {
    const target = new Date('2027-01-01T00:00:00-05:00').getTime();
    const now = Date.now();
    const diff = Math.max(0, target - now);
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);
    return { days, hours, mins, secs, done: diff === 0 };
  }

  function resetDemo() {
    const fresh = clone(DEFAULT_STATE);
    saveState(fresh);
    return fresh;
  }

  global.PotluckCore = {
    SHEET_URL,
    DRIVE_FOLDER_URL,
    CATEGORIES,
    COMMON_ALLERGENS,
    RSVP_OPTIONS,
    FUNNY_PRESETS,
    FUNNY_IDEAS,
    FAMILY_PHOTOS,
    loadState,
    saveState,
    getCurrentUser,
    setCurrentUser,
    getApiUrl,
    setApiUrl,
    checkDishAgainstAllergies,
    getPotluckDiagnosis,
    compressImageFile,
    exportCSV,
    syncPull,
    syncPush,
    getPreset,
    formatCountdown,
    resetDemo,
    uid: prefix => (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    escapeHtml: s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]))
  };
})(window);
