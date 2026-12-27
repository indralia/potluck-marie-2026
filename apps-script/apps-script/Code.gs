/**
 * Pont Google Apps Script — Potluck 31 décembre 2026 (Chez Marie-Ève & Jason)
 * Feuille liée : https://docs.google.com/spreadsheets/d/1ucCo6Rnk6Cadyxseqx_6omBaNFkJVEoLBfdM3o29TkI/edit
 *
 * DÉPLOIEMENT EN 3 CLICS (Zéro authentification requise pour les invités) :
 * 1. Ouvrir le Google Sheet -> Extensions -> Apps Script
 * 2. Coller tout ce fichier et enregistrer
 * 3. Déployer -> Nouveau déploiement -> Application Web
 *    - Exécuter en tant que : Moi (therealericlessard@gmail.com)
 *    - Qui a accès : Tout le monde
 * 4. Copier l'URL /exec et la coller dans le paramètre ?api=URL ou dans la config de la page.
 */

const SPREADSHEET_ID = '1ucCo6Rnk6Cadyxseqx_6omBaNFkJVEoLBfdM3o29TkI';
const PHOTOS_FOLDER_ID = '1b3F1B3QmA90KTgwPT4TpLnkjXL3r7p4z';

function getSS() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function readTable(sheetName) {
  const sh = getSS().getSheetByName(sheetName);
  if (!sh) return [];
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0];
  return values.slice(1).filter(r => r.some(c => String(c).trim() !== '')).map(row => {
    const o = {};
    headers.forEach((h, i) => { o[h] = row[i]; });
    return o;
  });
}

function doGet(e) {
  try {
    const dishesRaw = readTable('Plats');
    const allergiesRaw = readTable('Allergies');
    const guestsRaw = readTable('Invites');

    const dishes = dishesRaw.map(r => {
      let reactions = { miam: 0, haha: 0, feu: 0, extincteur: 0 };
      try { if (r['Réactions JSON']) reactions = JSON.parse(r['Réactions JSON']); } catch (_) {}
      const allergensStr = String(r['Allergènes'] || '');
      const allergens = allergensStr && allergensStr !== 'Aucun'
        ? allergensStr.split(',').map(s => s.trim()).filter(Boolean)
        : [];
      return {
        id: String(r['ID'] || ''),
        author: String(r['Participant'] || ''),
        rsvp: String(r['RSVP'] || 'Oui 🎉'),
        category: String(r['Catégorie'] || 'Plat principal'),
        title: String(r['Plat / Recette'] || ''),
        servings: String(r['Portions'] || ''),
        allergens,
        note: String(r['Note / Blague'] || ''),
        photo: String(r['Photo / Badge'] || ''),
        reactions,
        updatedAt: String(r['Modifié le'] || '')
      };
    });

    const allergies = allergiesRaw.map(r => ({
      id: String(r['ID'] || ''),
      person: String(r['Personne'] || ''),
      allergens: String(r['Allergènes / Intolérances'] || '').split(',').map(s => s.trim()).filter(Boolean),
      severity: String(r['Sévérité'] || 'Haute vigilance ⚠️'),
      note: String(r['Précautions / Notes'] || '')
    }));

    const guests = guestsRaw.map(r => String(r['Nom'] || '')).filter(Boolean);

    return jsonOut({ ok: true, dishes, allergies, guests, ts: new Date().toISOString() });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const payload = JSON.parse(e.postData.contents || '{}');
    const action = payload.action;
    const ss = getSS();

    if (action === 'saveDish') {
      const sh = ss.getSheetByName('Plats');
      const d = payload.dish;
      const rows = sh.getDataRange().getValues();
      const rowData = [
        d.id,
        d.author,
        d.rsvp || 'Oui 🎉',
        d.category || 'Plat principal',
        d.title || '',
        d.servings || '',
        (d.allergens && d.allergens.length) ? d.allergens.join(', ') : 'Aucun',
        d.note || '',
        d.photo || '',
        JSON.stringify(d.reactions || { miam: 0, haha: 0, feu: 0, extincteur: 0 }),
        new Date().toISOString().slice(0, 16).replace('T', ' ')
      ];
      let foundRow = -1;
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(d.id)) { foundRow = i + 1; break; }
      }
      if (foundRow > 0) {
        sh.getRange(foundRow, 1, 1, rowData.length).setValues([rowData]);
      } else {
        sh.appendRow(rowData);
      }
      ensureGuest(ss, d.author, d.rsvp);
      return jsonOut({ ok: true, id: d.id });
    }

    if (action === 'deleteDish') {
      const sh = ss.getSheetByName('Plats');
      const rows = sh.getDataRange().getValues();
      for (let i = rows.length - 1; i >= 1; i--) {
        if (String(rows[i][0]) === String(payload.id)) {
          sh.deleteRow(i + 1);
          break;
        }
      }
      return jsonOut({ ok: true });
    }

    if (action === 'saveAllergy') {
      const sh = ss.getSheetByName('Allergies');
      const a = payload.allergy;
      const rows = sh.getDataRange().getValues();
      const rowData = [
        a.id,
        a.person,
        (a.allergens || []).join(', '),
        a.severity || 'Haute vigilance ⚠️',
        a.note || ''
      ];
      let foundRow = -1;
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(a.id)) { foundRow = i + 1; break; }
      }
      if (foundRow > 0) {
        sh.getRange(foundRow, 1, 1, rowData.length).setValues([rowData]);
      } else {
        sh.appendRow(rowData);
      }
      return jsonOut({ ok: true, id: a.id });
    }

    if (action === 'deleteAllergy') {
      const sh = ss.getSheetByName('Allergies');
      const rows = sh.getDataRange().getValues();
      for (let i = rows.length - 1; i >= 1; i--) {
        if (String(rows[i][0]) === String(payload.id)) {
          sh.deleteRow(i + 1);
          break;
        }
      }
      return jsonOut({ ok: true });
    }

    if (action === 'addGuest') {
      ensureGuest(ss, payload.name, 'En attente');
      return jsonOut({ ok: true });
    }

    if (action === 'uploadPhoto') {
      const p = payload.photo || {};
      if (p.dataUrl && String(p.dataUrl).indexOf('base64,') !== -1) {
        const parts = String(p.dataUrl).split('base64,');
        const mimeMatch = parts[0].match(/data:([^;]+);/);
        const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        const bytes = Utilities.base64Decode(parts[1]);
        const safeAuthor = String(p.author || 'Invite').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
        const fileName = 'Party31Dec_' + safeAuthor + '_' + new Date().getTime() + '.jpg';
        const blob = Utilities.newBlob(bytes, mime, fileName);
        const folder = DriveApp.getFolderById(PHOTOS_FOLDER_ID);
        const file = folder.createFile(blob);
        if (p.caption) file.setDescription((p.author || '') + ' : ' + p.caption);
        return jsonOut({ ok: true, fileId: file.getId(), url: file.getUrl() });
      }
      return jsonOut({ ok: false, error: 'Image vide' });
    }

    return jsonOut({ ok: false, error: 'Action inconnue: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function ensureGuest(ss, name, rsvp) {
  if (!name) return;
  const sh = ss.getSheetByName('Invites');
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === String(name).trim().toLowerCase()) {
      if (rsvp) sh.getRange(i + 1, 3).setValue(rsvp);
      return;
    }
  }
  sh.appendRow([name, 'Invité(e)', rsvp || 'Oui 🎉', 'Ajouté depuis le site']);
}
