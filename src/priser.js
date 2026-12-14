// Fyller inn priser fra Google Sheets-dataene (src/data/forsikringsdata.json).
// Forsikringssider merkes med <main data-forsikring="reise">, og tabellen havner i
// <div data-pristabell data-anbefalt="If" data-variant="..."></div>.
import data from './data/forsikringsdata.json';

const kr = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const MND = ['jan.', 'feb.', 'mars', 'april', 'mai', 'juni', 'juli', 'aug.', 'sep.', 'okt.', 'nov.', 'des.'];
const dato = (s) => {
  const m = /^(\d{4})-(\d{1,2})/.exec(s || '');
  return m ? `${MND[Number(m[2]) - 1]} ${m[1]}` : (s || '');
};
const norm = (s) => String(s || '').toLowerCase().replace(/forsikring|\s+/g, '').trim();
let tabellNr = 0;
const nyId = () => `tabell-${++tabellNr}`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const slug = (s) => s.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const kjente = new Set((data.selskaper || []).map((s) => s.id));
const selskapLenke = (navn) => (kjente.has(slug(navn)) ? `<a href="/selskaper/${slug(navn)}">${esc(navn)}</a>` : esc(navn));

// Antall selskaper på forsiden
const selskaper = new Set(Object.values(data.priser).flat().map((p) => p.selskap));
document.querySelectorAll('[data-antall-selskaper]').forEach((el) => {
  if (selskaper.size) el.innerHTML = `${selskaper.size}<small> selskaper</small>`;
});

const main = document.querySelector('[data-forsikring]');
const alle = (main && data.priser[main.dataset.prisFra || main.dataset.forsikring]) || [];

// «Et godt valg»-boksen øverst på siden
main?.querySelectorAll('.rec-box').forEach((boks) => {
  const navn = norm(boks.querySelector('.rec-box-name')?.textContent);
  const prisEl = boks.querySelector('.rec-box-price');
  const treff = alle.find((p) => norm(p.selskap) === navn);
  if (!prisEl) return;
  if (!treff) { prisEl.textContent = 'Pris kommer'; return; }
  prisEl.classList.remove('placeholder');
  prisEl.innerHTML = `fra ${kr(treff.pris)} kr/mnd<span class="pris-hentet">${esc(treff.produkt)} · hentet ${esc(dato(treff.hentet))}${treff.bekreftet ? '' : ' · ikke bekreftet'}</span>`;
});

// Pristabell, billigst først, med anbefalt selskap uthevet
main?.querySelectorAll('[data-pristabell]').forEach((plass) => {
  const variant = plass.dataset.variant || main.dataset.prisVariant;
  const liste = variant ? alle.filter((p) => p.variant === variant) : alle;
  const anbefalt = norm(plass.dataset.anbefalt);
  if (!liste.length) {
    plass.innerHTML = '<p class="tips">Vi har ikke hentet priser for denne ennå.</p>';
    return;
  }
  const rader = liste.map((p) => {
    const godt = anbefalt && norm(p.selskap) === anbefalt;
    return `<tr${godt ? ' class="anbefalt"' : ''}>
      <td class="selskap">${selskapLenke(p.selskap)}${godt ? ' <span class="godt-valg">Et godt valg</span>' : ''}</td>
      <td>${esc(p.produkt)}${p.bekreftet ? '' : ' <span class="ubekreftet">(ikke bekreftet)</span>'}</td>
      <td>${kr(p.pris)} kr</td>
      <td>${kr(p.pris * 12)} kr</td>
      <td>${esc(dato(p.hentet))}</td>
      <td>${p.lenke ? `<a href="${esc(p.lenke)}" target="_blank" rel="noopener noreferrer">Til selskapet <span aria-hidden="true">↗</span></a>` : ''}</td>
    </tr>`;
  }).join('');
  const id = nyId();
  plass.innerHTML = `<div class="pristabell-wrap" role="region" tabindex="0" aria-labelledby="${id}"><table class="pristabell">
      <caption id="${id}" class="visually-hidden">Priser per selskap, billigst først</caption>
      <thead><tr><th scope="col">Selskap</th><th scope="col">Produkt</th><th scope="col">Per måned</th><th scope="col">Per år</th><th scope="col">Hentet</th><th scope="col"><span class="visually-hidden">Lenke</span></th></tr></thead>
      <tbody>${rader}</tbody></table></div>
    <p class="pris-disclaimer"><strong>Din pris blir en annen.</strong> Prisene er tilbud hentet for <a href="/#h-profil">én bestemt profil</a>. Forsikringspriser er personlige og avhenger blant annet av alder, bosted og skadehistorikk.</p>`;
});

// Kilder (kredittkort, fagforeninger) som dekker forsikringen, med lenke til vilkårene
const kilder = (data.kilder || []).filter((k) => !k.id.startsWith('eksempel') && !k.navn.startsWith('['));
const DATO = (s) => (s ? s.split('-').reverse().join('.') : '');
document.querySelectorAll('[data-korttabell]').forEach((plass) => {
  const liste = kilder
    .filter((k) => k.type === (plass.dataset.type || 'kort') && k.dekker.includes(plass.dataset.dekker))
    .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));
  if (!liste.length) { plass.innerHTML = '<p class="tips">Vi har ikke samlet vilkår for dette ennå.</p>'; return; }
  const erKort = (plass.dataset.type || 'kort') === 'kort';
  const rader = liste.map((k) => `<tr>
      <td class="selskap">${esc(k.navn)}</td>
      <td class="vilkar">${esc(k.vilkar)}</td>
      <td>${k.lenke ? `<a href="${esc(k.lenke)}" target="_blank" rel="noopener noreferrer">Vilkår <span aria-hidden="true">↗</span></a>` : ''}</td>
    </tr>`).join('');
  const sist = liste.map((k) => k.sistSjekket).filter(Boolean).sort().pop();
  const id = nyId();
  plass.innerHTML = `<div class="pristabell-wrap" role="region" tabindex="0" aria-labelledby="${id}"><table class="pristabell korttabell">
      <caption id="${id}" class="visually-hidden">${erKort ? 'Kredittkort med forsikring og hva de krever' : 'Fagforeninger med forsikring i medlemskapet'}</caption>
      <thead><tr><th scope="col">${erKort ? 'Kort' : 'Fagforening'}</th><th scope="col">${erKort ? 'Hva kortet krever og dekker' : 'Hva som følger med'}</th><th scope="col"><span class="visually-hidden">Lenke</span></th></tr></thead>
      <tbody>${rader}</tbody></table></div>
    <p class="pris-disclaimer"><strong>Les alltid vilkårene.</strong> Dette er et sammendrag${sist ? `, sjekket ${DATO(sist)}` : ''}. Vilkårene endres, og det er de som gjelder.${erKort ? '' : ' Er du ikke med i listen, følger det trolig ingen slik forsikring med medlemskapet ditt.'}</p>`;
});
