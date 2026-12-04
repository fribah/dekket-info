// Fyller inn priser fra Google Sheets-dataene (src/data/forsikringsdata.json).
// Forsikringssider merkes med <main data-forsikring="reise">.
import data from './data/forsikringsdata.json';

const kr = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const MND = ['jan.', 'feb.', 'mars', 'april', 'mai', 'juni', 'juli', 'aug.', 'sep.', 'okt.', 'nov.', 'des.'];
const dato = (s) => {
  const m = /^(\d{4})-(\d{1,2})/.exec(s || '');
  return m ? `${MND[Number(m[2]) - 1]} ${m[1]}` : (s || '');
};
const norm = (s) => String(s || '').toLowerCase().replace(/forsikring|\s+/g, '').trim();
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Antall selskaper på forsiden
const selskaper = new Set(Object.values(data.priser).flat().map((p) => p.selskap));
document.querySelectorAll('[data-antall-selskaper]').forEach((el) => {
  if (selskaper.size) el.innerHTML = `${selskaper.size}<small> selskaper</small>`;
});

const main = document.querySelector('[data-forsikring]');
const id = main?.dataset.forsikring;
const liste = (id && data.priser[id]) || [];

if (main) {
  // Pris på hvert selskapskort: billigste produkt fra det selskapet
  main.querySelectorAll('.provider-card, .rec-box').forEach((kort) => {
    const navn = norm(kort.querySelector('.provider-name, .rec-box-name')?.textContent);
    const prisEl = kort.querySelector('.provider-price, .rec-box-price');
    if (!navn || !prisEl) return;
    const treff = liste.find((p) => norm(p.selskap) === navn);
    if (!treff) { prisEl.textContent = 'Pris kommer'; return; }
    prisEl.classList.remove('placeholder');
    prisEl.innerHTML = `fra ${kr(treff.pris)} kr/mnd<span class="pris-hentet">${esc(treff.produkt)} · hentet ${esc(dato(treff.hentet))}${treff.bekreftet ? '' : ' · ikke bekreftet'}</span>`;
  });

  // Pristabell under selskapskortene
  if (liste.length) {
    const rader = liste.map((p) => `<tr>
      <td class="selskap">${esc(p.selskap)}</td>
      <td>${esc(p.produkt)}${p.bekreftet ? '' : ' <span class="ubekreftet">(ikke bekreftet)</span>'}</td>
      <td>${kr(p.pris)} kr</td>
      <td>${kr(p.pris * 12)} kr</td>
      <td>${esc(dato(p.hentet))}</td>
      <td>${p.lenke ? `<a href="${esc(p.lenke)}" target="_blank" rel="noopener noreferrer">Til selskapet <span aria-hidden="true">↗</span></a>` : ''}</td>
    </tr>`).join('');
    const tabell = document.createElement('div');
    tabell.innerHTML = `<div class="pristabell-wrap"><table class="pristabell">
      <caption class="visually-hidden">Priser per selskap, billigst først</caption>
      <thead><tr><th scope="col">Selskap</th><th scope="col">Produkt</th><th scope="col">Per måned</th><th scope="col">Per år</th><th scope="col">Hentet</th><th scope="col"><span class="visually-hidden">Lenke</span></th></tr></thead>
      <tbody>${rader}</tbody></table></div>
      <p class="pris-disclaimer"><strong>Din pris blir en annen.</strong> Prisene er tilbud hentet for <a href="/#h-profil">én bestemt profil</a>. Forsikringspriser er personlige og avhenger av blant annet alder, bosted og skadehistorikk.</p>`;
    const plass = main.querySelector('[data-pristabell]') || main.querySelector('.provider-grid');
    if (plass) plass.after(tabell);
  }
}
