// Henter Google Sheets-arket og skriver src/data/forsikringsdata.json.
//
//   SHEET_ID=<id> node scripts/sync-sheet.mjs   henter fra Google Sheets
//   node scripts/sync-sheet.mjs --fra-mal       bruker CSV-filene i data/mal/
//
// Arket må være delt som «Alle med lenken kan se».
// Ved feil i arket stopper skriptet uten å skrive noe, så siden aldri får halve data.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const FANER = ['Situasjoner', 'Forsikringer', 'Kilder', 'Priser', 'Selskaper'];
const NIVAA = ['lov', 'bor', 'kan'];
const KILDER = ['har_ikke', 'egen', 'kort', 'fagforening', 'jobb', 'vet_ikke'];
const KILDETYPER = ['kort', 'fagforening', 'jobb'];
const UT = 'src/data/forsikringsdata.json';

// ── CSV ─────────────────────────────────────────────────────────
function parseCsv(tekst) {
  tekst = tekst.replace(/^﻿/, '');
  const rader = [];
  let rad = [], felt = '', iAnf = false;
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst[i];
    if (iAnf) {
      if (c === '"' && tekst[i + 1] === '"') { felt += '"'; i++; }
      else if (c === '"') iAnf = false;
      else felt += c;
    } else if (c === '"') iAnf = true;
    else if (c === ',') { rad.push(felt); felt = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && tekst[i + 1] === '\n') i++;
      rad.push(felt); rader.push(rad); rad = []; felt = '';
    } else felt += c;
  }
  if (felt !== '' || rad.length) { rad.push(felt); rader.push(rad); }
  const [hode, ...resten] = rader.filter(r => r.some(f => f.trim() !== ''));
  if (!hode) return [];
  const kol = hode.map(h => h.trim().toLowerCase());
  return resten.map((r, i) => {
    const o = { _rad: i + 2 };
    kol.forEach((k, j) => { if (k) o[k] = (r[j] ?? '').trim(); });
    return o;
  });
}

const VALGFRIE = new Set(['Selskaper']);

async function hentFane(fane, fraMal, sheetId) {
  if (fraMal) {
    try { return parseCsv(await readFile(path.join('data/mal', fane + '.csv'), 'utf8')); }
    catch (e) { if (VALGFRIE.has(fane)) return []; throw e; }
  }
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(fane)}`;
  const res = await fetch(url);
  if (!res.ok && VALGFRIE.has(fane)) return [];
  if (!res.ok) throw new Error(`Fant ikke fanen «${fane}» (HTTP ${res.status}). Er arket delt som «Alle med lenken kan se»?`);
  const tekst = await res.text();
  if (tekst.trimStart().startsWith('<')) throw new Error(`Fikk en innloggingsside i stedet for fanen «${fane}». Del arket som «Alle med lenken kan se».`);
  return parseCsv(tekst);
}

// ── Validering ──────────────────────────────────────────────────
const feil = [];
const f = (fane, rad, msg) => feil.push(`${fane}, rad ${rad}: ${msg}`);
// «1 100», «1,100» og «1100» blir 1100. «12,5» blir 12.5.
const tall = (v) => {
  if (v === '' || v == null) return null;
  let s = String(v).replace(/[\s ]/g, '');
  s = /^\d{1,3}([.,]\d{3})+$/.test(s) ? s.replace(/[.,]/g, '') : s.replace(',', '.');
  return Number(s);
};
const liste = (v) => String(v || '').split(',').map(s => s.trim()).filter(Boolean);
const ja = (v) => !/^(nei|n|false|0)$/i.test(String(v || 'ja').trim());

function krev(fane, rader, kolonner) {
  if (!rader.length) { feil.push(`${fane}: fanen er tom.`); return false; }
  const mangler = kolonner.filter(k => !(k in rader[0]));
  if (mangler.length) { feil.push(`${fane}: mangler kolonne(r) ${mangler.join(', ')}.`); return false; }
  return true;
}

// «naar»: alle | id | a|b (en av) | a+b (alle) | !a (ikke). + binder sterkere enn |.
function parseNaar(uttrykk, sitIds, fane, rad) {
  const u = String(uttrykk || '').trim();
  if (!u || u === 'alle') return [];
  return u.split('|').map(del => del.split('+').map(ledd => {
    const t = ledd.trim(); const ikke = t.startsWith('!'); const id = ikke ? t.slice(1) : t;
    if (!sitIds.has(id)) f(fane, rad, `«naar» viser til situasjonen «${id}», som ikke finnes i Situasjoner.`);
    return ikke ? '!' + id : id;
  }));
}

// ── Hovedløp ────────────────────────────────────────────────────
const fraMal = process.argv.includes('--fra-mal');
const sheetId = process.env.SHEET_ID;
if (!fraMal && !sheetId) { console.error('Sett SHEET_ID, eller kjør med --fra-mal.'); process.exit(1); }

const [sitR, forsR, kildR, prisR, selskR] = await Promise.all(FANER.map(t => hentFane(t, fraMal, sheetId)));

const situasjoner = [];
const sitIds = new Set();
if (krev('Situasjoner', sitR, ['id', 'navn', 'gruppe'])) {
  for (const r of sitR) {
    if (!r.id) { f('Situasjoner', r._rad, 'mangler id.'); continue; }
    if (sitIds.has(r.id)) f('Situasjoner', r._rad, `id «${r.id}» finnes flere ganger.`);
    sitIds.add(r.id);
    situasjoner.push({ id: r.id, navn: r.navn, gruppe: r.gruppe, rekkefolge: tall(r.rekkefolge) ?? r._rad });
  }
  situasjoner.sort((a, b) => a.rekkefolge - b.rekkefolge);
}

const forsikringer = [];
const forsIds = new Set();
if (krev('Forsikringer', forsR, ['id', 'navn', 'nivaa', 'naar', 'hvorfor', 'kilder'])) {
  for (const r of forsR) {
    if (!ja(r.aktiv)) continue;
    if (!r.id || !r.navn) { f('Forsikringer', r._rad, 'mangler id eller navn.'); continue; }
    if (!NIVAA.includes(r.nivaa)) f('Forsikringer', r._rad, `nivaa må være ${NIVAA.join(', ')}, ikke «${r.nivaa}».`);
    const kilder = liste(r.kilder);
    kilder.filter(k => !KILDER.includes(k)).forEach(k => f('Forsikringer', r._rad, `ukjent kilde «${k}». Gyldige: ${KILDER.join(', ')}.`));
    const lav = tall(r.pris_lav), hoy = tall(r.pris_hoy);
    if ([lav, hoy].some(n => n !== null && Number.isNaN(n))) f('Forsikringer', r._rad, 'pris_lav/pris_hoy må være tall.');
    forsIds.add(r.id);
    forsikringer.push({
      id: r.id, navn: r.navn, nivaa: r.nivaa, naar: parseNaar(r.naar, sitIds, 'Forsikringer', r._rad),
      hvorfor: r.hvorfor, kilder, prisLav: lav, prisHoy: hoy, side: r.side || null,
    });
  }
}

const kilder = [];
if (krev('Kilder', kildR, ['id', 'type', 'navn', 'dekker'])) {
  for (const r of kildR) {
    if (!r.id) continue;
    if (r.id.startsWith('eksempel_')) continue;
    if (!KILDETYPER.includes(r.type)) f('Kilder', r._rad, `type må være ${KILDETYPER.join(', ')}, ikke «${r.type}».`);
    const dekker = liste(r.dekker);
    dekker.filter(d => !forsIds.has(d)).forEach(d => f('Kilder', r._rad, `dekker «${d}», som ikke finnes i Forsikringer.`));
    kilder.push({ id: r.id, type: r.type, navn: r.navn, dekker, vilkar: r.vilkar || '', lenke: r.lenke || null, sistSjekket: r.sist_sjekket || null });
  }
}

const priser = {};
if (krev('Priser', prisR, ['forsikring', 'selskap', 'pris_mnd', 'hentet'])) {
  for (const r of prisR) {
    if (!r.forsikring && !r.selskap) continue;
    const pris = tall(r.pris_mnd);
    if (pris === null || Number.isNaN(pris)) { f('Priser', r._rad, `pris_mnd må være et tall, ikke «${r.pris_mnd}».`); continue; }
    (priser[r.forsikring] ||= []).push({
      variant: r.variant || null, selskap: r.selskap, produkt: r.produkt || '', pris,
      profil: r.profil || '', hentet: r.hentet, lenke: r.lenke || null, bekreftet: ja(r.bekreftet),
    });
  }
  for (const l of Object.values(priser)) l.sort((a, b) => a.pris - b.pris);
}

// Selskaper: fra Selskaper-fanen (valgfri) pluss alle selskaper som har priser.
// Google gir den første fanen hvis «Selskaper» ikke finnes, så den må ha kolonnen «nettside».
const slug = (s) => s.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const selskaper = new Map();
if (selskR.length && 'nettside' in selskR[0] && 'navn' in selskR[0]) {
  for (const r of selskR) {
    if (!r.navn || !ja(r.aktiv)) continue;
    selskaper.set(slug(r.navn), { id: slug(r.navn), navn: r.navn, nettside: r.nettside || null, beskrivelse: r.beskrivelse || '' });
  }
}
for (const p of Object.values(priser).flat()) {
  const id = slug(p.selskap);
  if (!selskaper.has(id)) selskaper.set(id, { id, navn: p.selskap, nettside: null, beskrivelse: '' });
}

// Prisspenn: fra Forsikringer-fanen, ellers regnet ut fra Priser (hovedvariant).
for (const fo of forsikringer) {
  const l = (priser[fo.id] || []).filter((p, _, a) => !p.variant || p.variant === a[0].variant);
  if (fo.prisLav === null && l.length) fo.prisLav = Math.min(...l.map(p => p.pris));
  if (fo.prisHoy === null && l.length) fo.prisHoy = Math.max(...l.map(p => p.pris));
}

if (feil.length) {
  console.error(`Fant ${feil.length} feil i arket. Ingenting er oppdatert.\n`);
  feil.forEach(m => console.error('  • ' + m));
  process.exit(1);
}

const data = { oppdatert: new Date().toISOString(), kilde: fraMal ? 'mal' : 'google-sheets', situasjoner, forsikringer, kilder, priser, selskaper: [...selskaper.values()].sort((a, b) => a.navn.localeCompare(b.navn, 'nb')) };
await mkdir(path.dirname(UT), { recursive: true });
await writeFile(UT, JSON.stringify(data, null, 2) + '\n', 'utf8');
const antPriser = Object.values(priser).reduce((n, l) => n + l.length, 0);
console.log(`Skrev ${UT}: ${situasjoner.length} situasjoner, ${forsikringer.length} forsikringsregler, ${kilder.length} kilder, ${antPriser} priser, ${selskaper.size} selskaper.`);
