// Lager selskaper.html (oversikt) og selskaper/<id>.html (ett per selskap) fra
// src/data/forsikringsdata.json. Kjøres automatisk før «vite build».
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';

const data = JSON.parse(await readFile('src/data/forsikringsdata.json', 'utf8'));

const FORSIKRING = {
  bil: ['Bilforsikring', '/forsikringer/bilforsikring'],
  innbo: ['Innboforsikring', '/forsikringer/innboforsikring'],
  reise: ['Reiseforsikring', '/forsikringer/reiseforsikring'],
  barne: ['Barneforsikring', '/forsikringer/barneforsikring'],
  liv: ['Livsforsikring', '/forsikringer/livsforsikring'],
  helse: ['Helseforsikring', '/forsikringer/helseforsikring'],
  ulykke: ['Ulykkesforsikring', '/forsikringer/ulykkesforsikring'],
  dyr: ['Dyreforsikring', '/forsikringer/dyreforsikring'],
  sykkel: ['Sykkelforsikring', '/forsikringer/sykkelforsikring'],
  ufore: ['Uføreforsikring', '/forsikringer/uforeforsikring'],
  hus: ['Husforsikring', '/forsikringer/husforsikring'],
  hytte: ['Hytteforsikring', '/forsikringer/hytteforsikring'],
  spark: ['Elsparkesykkelforsikring', '/forsikringer/elsparkesykkelforsikring'],
};
const VARIANT = { ansvar: 'ansvar', delkasko: 'delkasko', kasko: 'kasko', behandling: 'behandling', uforhet: 'uføre', kritisk_sykdom: 'kritisk sykdom', hund: 'hund', katt: 'katt' };
const forsNavn = (id) => FORSIKRING[id]?.[0] ?? data.forsikringer.find((f) => f.id === id)?.navn ?? id;
const forsSide = (id) => FORSIKRING[id]?.[1] ?? null;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const kr = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const MND = ['jan.', 'feb.', 'mars', 'april', 'mai', 'juni', 'juli', 'aug.', 'sep.', 'okt.', 'nov.', 'des.'];
const dato = (s) => { const m = /^(\d{4})-(\d{1,2})/.exec(s || ''); return m ? `${MND[Number(m[2]) - 1]} ${m[1]}` : esc(s); };
const slug = (s) => s.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const domene = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

const FOOTER_TXT = '© 2026 dekket.info. All rights reserved. Uavhengig og laget med KI, ikke finansiell rådgivning. dekket.info selger ikke forsikring.';

function side({ tittel, beskrivelse, kanonisk, innhold }) {
  return `<!DOCTYPE html>
<html lang="nb">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(tittel)} | dekket.info</title>
  <meta name="description" content="${esc(beskrivelse)}" />
  <link rel="canonical" href="https://dekket.info${kanonisk}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/style.css" />
  <link rel="icon" type="image/png" sizes="32x32" href="/images/favicon-32x32.png">
</head>
<body>
  <!-- Generert av scripts/lag-selskapssider.mjs. Ikke rediger for hånd. -->
  <header class="site-header">
    <div class="container site-header-inner">
      <a href="/" class="logo" aria-label="dekket.info forside">dekket<span class="logo-dot">.info</span></a>
      <nav class="site-nav" aria-label="Hovedmeny">
        <div class="meny-lenker" id="hovedmeny">
          <a href="/forsikringer">Alle forsikringer</a>
          <a href="/selskaper" aria-current="page">Selskaper</a>
          <a href="/om">Om</a>
        </div>
        <a href="/finn-forsikringer" class="btn">Finn forsikringer</a>
        <button type="button" class="meny-knapp" aria-expanded="false" aria-controls="hovedmeny"><span class="visually-hidden">Meny</span><span class="meny-ikon" aria-hidden="true"></span></button>
      </nav>
    </div>
  </header>

  <main class="page">
${innhold}
  </main>

  <footer class="site-footer">
    <div class="container">
      <a href="/" class="logo">dekket<span class="logo-dot">.info</span></a>
      <div class="links"><a href="/forsikringer">Alle forsikringer</a><a href="/selskaper">Selskaper</a><a href="/om">Om</a></div>
      <p>${FOOTER_TXT}</p>
    </div>
  </footer>
</body>
</html>
`;
}

// Plassering per forsikring (og variant): 1 = billigst
function plassering(fid, variant, selskap) {
  const liste = (data.priser[fid] || []).filter((p) => (p.variant || null) === (variant || null));
  const billigst = new Map();
  for (const p of liste) if (!billigst.has(p.selskap) || p.pris < billigst.get(p.selskap)) billigst.set(p.selskap, p.pris);
  const sortert = [...billigst.entries()].sort((a, b) => a[1] - b[1]);
  return { plass: sortert.findIndex(([s]) => s === selskap) + 1, av: sortert.length };
}

const DISCLAIMER = `<p class="pris-disclaimer"><strong>Din pris blir en annen.</strong> Prisene er tilbud hentet for <a href="/#h-profil">én bestemt profil</a>. Forsikringspriser er personlige og avhenger blant annet av alder, bosted og skadehistorikk.</p>`;

await rm('selskaper', { recursive: true, force: true });
await mkdir('selskaper', { recursive: true });

const oversikt = [];
for (const s of data.selskaper) {
  const rader = Object.entries(data.priser)
    .flatMap(([fid, liste]) => liste.filter((p) => slug(p.selskap) === s.id).map((p) => ({ fid, ...p })))
    .sort((a, b) => forsNavn(a.fid).localeCompare(forsNavn(b.fid), 'nb') || a.pris - b.pris);
  const forsikringer = [...new Set(rader.map((r) => r.fid))];
  oversikt.push({ s, antall: forsikringer.length, navnene: forsikringer.map(forsNavn) });

  const tabell = rader.length ? `<div class="pristabell-wrap"><table class="pristabell">
      <caption class="visually-hidden">Priser hos ${esc(s.navn)}</caption>
      <thead><tr><th scope="col">Forsikring</th><th scope="col">Produkt</th><th scope="col">Per måned</th><th scope="col">Per år</th><th scope="col">Plass</th><th scope="col">Hentet</th></tr></thead>
      <tbody>${rader.map((r) => {
        const { plass, av } = plassering(r.fid, r.variant, r.selskap);
        const lenke = forsSide(r.fid);
        const navn = forsNavn(r.fid) + (r.variant && VARIANT[r.variant] ? `, ${VARIANT[r.variant]}` : '');
        return `<tr${plass === 1 && av > 1 ? ' class="anbefalt"' : ''}>
        <td class="selskap">${lenke ? `<a href="${lenke}">${esc(navn)}</a>` : esc(navn)}</td>
        <td>${esc(r.produkt)}${r.bekreftet ? '' : ' <span class="ubekreftet">(ikke bekreftet)</span>'}</td>
        <td>${kr(r.pris)} kr</td>
        <td>${kr(r.pris * 12)} kr</td>
        <td>${av > 1 ? `${plass} av ${av}${plass === 1 ? ' <span class="godt-valg">Billigst</span>' : ''}` : '–'}</td>
        <td>${dato(r.hentet)}</td>
      </tr>`;
      }).join('')}</tbody></table></div>
    ${DISCLAIMER}` : '<p class="tips">Vi har ikke hentet priser fra dette selskapet ennå.</p>';

  const innhold = `    <nav class="breadcrumb" aria-label="Brødsmuler"><a href="/">Hjem</a><span class="sep">/</span><a href="/selskaper">Selskaper</a><span class="sep">/</span><span class="current">${esc(s.navn)}</span></nav>

    <section class="hero">
      <p class="eyebrow">Forsikringsselskap</p>
      <h1>${esc(s.navn)}</h1>
      ${s.beskrivelse ? `<p>${esc(s.beskrivelse)}</p>` : ''}
      ${s.nettside ? `<p style="margin-top:20px;"><a href="${esc(s.nettside)}" target="_blank" rel="noopener noreferrer">${esc(domene(s.nettside))} <span aria-hidden="true">↗</span></a></p>` : ''}
    </section>

    <section class="seo-section">
      <h2>Priser hos ${esc(s.navn)}</h2>
      <p>Kolonnen «Plass» viser hvor ${esc(s.navn)} havner blant selskapene vi har priser fra, der 1 er billigst.</p>
      ${tabell}
    </section>

    <div class="ins-cta">
      <div>
        <h2>Har du forsikring hos ${esc(s.navn)}?</h2>
        <p>Sjekk om du betaler for mye, og om kredittkortet, fagforeningen eller jobben allerede dekker noe av det samme.</p>
      </div>
      <a href="/finn-forsikringer" class="cta-white">Finn forsikringer →</a>
    </div>`;

  await writeFile(`selskaper/${s.id}.html`, side({
    tittel: `${s.navn}: priser og forsikringer`,
    beskrivelse: `Se hva ${s.navn} tar for forsikringene sine, og hvordan prisene står seg mot andre selskaper.`,
    kanonisk: `/selskaper/${s.id}`,
    innhold,
  }), 'utf8');
}

const kort = oversikt.map(({ s, antall, navnene }) => `        <a href="/selskaper/${s.id}" class="linkcard"><span class="title">${esc(s.navn)}</span><span class="sub">${antall ? `Priser på ${antall} ${antall === 1 ? 'forsikring' : 'forsikringer'}` : 'Ingen priser ennå'}</span></a>`).join('\n');

await writeFile('selskaper.html', side({
  tittel: 'Forsikringsselskaper',
  beskrivelse: 'Oversikt over forsikringsselskapene vi har priser fra, og hva de tilbyr.',
  kanonisk: '/selskaper',
  innhold: `    <nav class="breadcrumb" aria-label="Brødsmuler"><a href="/">Hjem</a><span class="sep">/</span><span class="current">Selskaper</span></nav>

    <section class="hero">
      <h1>Forsikringsselskaper</h1>
      <p>Selskapene vi har hentet priser fra. Velg et selskap for å se prisene deres og hvordan de står seg mot de andre.</p>
    </section>

    <section class="seo-section">
      <div class="grid">
${kort}
      </div>
    </section>

    <div class="ins-cta">
      <div>
        <h2>Hvilke forsikringer trenger du?</h2>
        <p>Kryss av det som gjelder deg, og se hva du bør ha, om du betaler for mye og om noe er dobbelt.</p>
      </div>
      <a href="/finn-forsikringer" class="cta-white">Finn forsikringer →</a>
    </div>`,
}), 'utf8');

// Sitemap med alle sider som faktisk finnes
const { readdir } = await import('node:fs/promises');
const forsikringssider = (await readdir('forsikringer')).filter((f) => f.endsWith('.html')).map((f) => '/forsikringer/' + f.replace('.html', ''));
const urler = ['/', '/finn-forsikringer', '/forsikringer', ...forsikringssider, '/selskaper', ...data.selskaper.map((s) => '/selskaper/' + s.id), '/om'];
await writeFile('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urler.map((u) => `  <url><loc>https://dekket.info${u}</loc></url>`).join(String.fromCharCode(10))}
</urlset>
`, 'utf8');

console.log(`Lagde selskaper.html, ${data.selskaper.length} selskapssider og sitemap med ${urler.length} adresser.`);
