/**
 * Pont Google Apps Script — Potluck 31 décembre 2026 (Chez Marie-Ève & Jason)
 * Feuille liée : https://docs.google.com/spreadsheets/d/1ucCo6Rnk6Cadyxseqx_6omBaNFkJVEoLBfdM3o29TkI/edit
 * Dossier Photos : https://drive.google.com/drive/folders/1b3F1B3QmA90KTgwPT4TpLnkjXL3r7p4z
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
    const photosRaw = readTable('Photos');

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

    const photos = photosRaw.map(r => {
      let reactions = { heart: 1, haha: 0, fire: 0 };
      try { if (r['ReactionsJSON']) reactions = JSON.parse(r['ReactionsJSON']); } catch (_) {}
      return {
        id: String(r['ID'] || ''),
        author: String(r['Auteur'] || 'Invité(e)'),
        caption: String(r['Legende'] || ''),
        tag: String(r['Tag'] || '🎉 Party du 31'),
        fileId: String(r['FileId'] || ''),
        dataUrl: String(r['ImageUrl'] || ''),
        driveUrl: String(r['DriveUrl'] || ''),
        reactions,
        createdAt: String(r['Date'] || '')
      };
    }).reverse();

    return jsonOut({ ok: true, dishes, allergies, guests, photos, ts: new Date().toISOString() });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const payload = JSON.parse(e.postData.contents || '{}');
    const action = payload.action;
    const ss = getSS();

    if (action === 'saveDish') {
      const sh = ss.getSheetByName('Plats');
      const d = payload.dish;
      let photoVal = d.photo || '';
      // Si c'est une photo uploadée en base64, on l'enregistre dans Drive pour ne pas dépasser la limite de cellule Sheets (50k chars)!
      if (String(photoVal).indexOf('data:image') === 0 && String(photoVal).indexOf('base64,') !== -1) {
        const saved = saveBase64ToDrive(photoVal, 'Plat_' + (d.author || 'Invite'), (d.author || '') + ' - ' + (d.title || ''));
        if (saved) photoVal = saved.imageUrl;
      }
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
        photoVal,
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
      return jsonOut({ ok: true, id: d.id, photo: photoVal });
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
        const saved = saveBase64ToDrive(p.dataUrl, 'Party31Dec_' + (p.author || 'Invite'), (p.author || '') + ' : ' + (p.caption || ''));
        if (!saved) return jsonOut({ ok: false, error: 'Impossible de sauvegarder dans Drive' });
        let sh = ss.getSheetByName('Photos');
        if (!sh) {
          sh = ss.insertSheet('Photos');
          sh.appendRow(['ID', 'Auteur', 'Legende', 'Tag', 'FileId', 'ImageUrl', 'DriveUrl', 'ReactionsJSON', 'Date']);
        }
        sh.appendRow([
          p.id || ('pic-' + Date.now()),
          p.author || 'Invité(e)',
          p.caption || '',
          p.tag || '🎉 Party du 31',
          saved.fileId,
          saved.imageUrl,
          saved.driveUrl,
          JSON.stringify(p.reactions || { heart: 1, haha: 0, fire: 0 }),
          p.createdAt || new Date().toISOString().slice(0, 16).replace('T', ' ')
        ]);
        return jsonOut({ ok: true, fileId: saved.fileId, imageUrl: saved.imageUrl, driveUrl: saved.driveUrl });
      }
      return jsonOut({ ok: false, error: 'Image vide' });
    }

    if (action === 'reactPhoto') {
      const sh = ss.getSheetByName('Photos');
      if (sh) {
        const rows = sh.getDataRange().getValues();
        for (let i = 1; i < rows.length; i++) {
          if (String(rows[i][0]) === String(payload.id)) {
            let rx = { heart: 1, haha: 0, fire: 0 };
            try { if (rows[i][7]) rx = JSON.parse(rows[i][7]); } catch (_) {}
            const k = payload.key || 'heart';
            rx[k] = (rx[k] || 0) + 1;
            sh.getRange(i + 1, 8).setValue(JSON.stringify(rx));
            break;
          }
        }
      }
      return jsonOut({ ok: true });
    }

    if (action === 'deletePhoto') {
      const sh = ss.getSheetByName('Photos');
      if (sh) {
        const rows = sh.getDataRange().getValues();
        for (let i = rows.length - 1; i >= 1; i--) {
          if (String(rows[i][0]) === String(payload.id)) {
            const fileId = String(rows[i][4] || '');
            if (fileId) {
              try { DriveApp.getFileById(fileId).setTrashed(true); } catch (_) {}
            }
            sh.deleteRow(i + 1);
            break;
          }
        }
      }
      return jsonOut({ ok: true });
    }

    return jsonOut({ ok: false, error: 'Action inconnue: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function saveBase64ToDrive(dataUrl, prefix, description) {
  const parts = String(dataUrl).split('base64,');
  const mimeMatch = parts[0].match(/data:([^;]+);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const ext = mime.indexOf('png') !== -1 ? 'png' : 'jpg';
  const bytes = Utilities.base64Decode(parts[1]);
  const safePrefix = String(prefix || 'Photo').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  const fileName = safePrefix + '_' + new Date().getTime() + '.' + ext;
  const blob = Utilities.newBlob(bytes, mime, fileName);
  const folder = DriveApp.getFolderById(PHOTOS_FOLDER_ID);
  const file = folder.createFile(blob);
  if (description) file.setDescription(description);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const fileId = file.getId();
  return {
    fileId: fileId,
    imageUrl: 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200',
    driveUrl: file.getUrl()
  };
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
