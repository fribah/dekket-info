// Vite-plugin som gir alle sider samme <head>: favikon, delingsbilde (Open Graph),
// strukturert data (schema.org JSON-LD) og skriptet til hamburgermenyen.
// Sidene selv trenger bare <title>, <meta name="description"> og <link rel="canonical">.
import { readFileSync } from 'node:fs';

const SIDE = 'https://dekket.info';
const BILDE = `${SIDE}/images/deling.png`;
const ORG_ID = `${SIDE}/#organisasjon`;
const NETTSTED_ID = `${SIDE}/#nettsted`;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const tekst = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').replace(/&nbsp;/g, ' ').trim();
const slug = (s) => s.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const MENY_SKRIPT = `<script>
document.querySelectorAll('.meny-knapp').forEach(function (b) {
  var m = document.getElementById(b.getAttribute('aria-controls'));
  function sett(apen) { b.setAttribute('aria-expanded', apen); m.classList.toggle('apen', apen); }
  b.addEventListener('click', function () { sett(b.getAttribute('aria-expanded') !== 'true'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && m.classList.contains('apen')) { sett(false); b.focus(); } });
  document.addEventListener('click', function (e) { if (!b.contains(e.target) && !m.contains(e.target)) sett(false); });
});
</script>`;

function brodsmuler(url, h1) {
  const deler = url.replace(SIDE, '').split('/').filter(Boolean);
  const navn = { forsikringer: 'Alle forsikringer', selskaper: 'Selskaper' };
  const liste = [{ name: 'Forside', item: `${SIDE}/` }];
  let sti = '';
  deler.forEach((d, i) => {
    sti += '/' + d;
    liste.push({ name: i === deler.length - 1 ? h1 : (navn[d] || d), item: SIDE + sti });
  });
  return {
    '@type': 'BreadcrumbList', '@id': `${url}#brodsmuler`,
    itemListElement: liste.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: x.item })),
  };
}

function faq(html) {
  const par = [...html.matchAll(/<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>\s*<p[^>]*>([\s\S]*?)<\/p>/g)];
  if (!par.length) return null;
  return {
    '@type': 'FAQPage',
    mainEntity: par.map(([, q, a]) => ({ '@type': 'Question', name: tekst(q), acceptedAnswer: { '@type': 'Answer', text: tekst(a) } })),
  };
}

function schema(html, url, side, data) {
  const tittel = tekst(html.match(/<title>([\s\S]*?)<\/title>/)?.[1]);
  const beskrivelse = tekst(html.match(/<meta name="description" content="([^"]*)"/)?.[1]);
  const h1 = tekst(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]) || tittel;

  const organisasjon = {
    '@type': 'Organization', '@id': ORG_ID, name: 'dekket.info', url: `${SIDE}/`,
    logo: { '@type': 'ImageObject', url: `${SIDE}/images/android-chrome-512x512.png`, width: 512, height: 512 },
    description: 'Uavhengig og gratis oversikt over hvilke forsikringer du trenger, hva de koster og om du har noe dobbelt.',
  };
  const nettsted = { '@type': 'WebSite', '@id': NETTSTED_ID, url: `${SIDE}/`, name: 'dekket.info', inLanguage: 'nb-NO', publisher: { '@id': ORG_ID } };

  let sidetype = 'WebPage';
  const ekstra = [];

  if (side === 'om') sidetype = 'AboutPage';
  if (side === 'forsikringer' || side === 'selskaper') sidetype = 'CollectionPage';

  if (side === 'finn-forsikringer') {
    ekstra.push({
      '@type': 'WebApplication', name: 'Finn forsikringer', url, applicationCategory: 'FinanceApplication',
      operatingSystem: 'Alle', inLanguage: 'nb-NO', isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: 0, priceCurrency: 'NOK' }, provider: { '@id': ORG_ID },
      description: beskrivelse,
    });
  }

  if (side === 'forsikringer') {
    const lenker = [...html.matchAll(/<a href="(\/forsikringer\/[^"]+)" class="card">\s*<h3>([^<]+)<\/h3>/g)];
    ekstra.push({ '@type': 'ItemList', name: 'Forsikringer', itemListElement: lenker.map(([, href, navn], i) => ({ '@type': 'ListItem', position: i + 1, url: SIDE + href, name: navn })) });
  }

  if (side === 'selskaper') {
    ekstra.push({ '@type': 'ItemList', name: 'Forsikringsselskaper', itemListElement: data.selskaper.map((s, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SIDE}/selskaper/${s.id}`, name: s.navn })) });
  }

  // Forsikringsside: produktet med priser fra hvert selskap
  const fid = html.match(/data-forsikring="([^"]+)"/)?.[1];
  if (fid) {
    const kilde = html.match(/data-pris-fra="([^"]+)"/)?.[1] || fid;
    const variant = html.match(/data-pris-variant="([^"]+)"/)?.[1];
    const priser = (data.priser[kilde] || []).filter((p) => !variant || p.variant === variant);
    const produkt = {
      '@type': 'FinancialProduct', '@id': `${url}#produkt`, name: h1, description: beskrivelse, category: 'Forsikring', url,
    };
    if (priser.length) {
      produkt.offers = priser.map((p) => ({
        '@type': 'Offer', name: `${p.produkt} fra ${p.selskap}`, priceCurrency: 'NOK', price: p.pris,
        priceSpecification: { '@type': 'UnitPriceSpecification', price: p.pris, priceCurrency: 'NOK', unitCode: 'MON', unitText: 'per måned' },
        offeredBy: { '@type': 'Organization', name: p.selskap, url: `${SIDE}/selskaper/${slug(p.selskap)}` },
      }));
    }
    ekstra.push(produkt);
  }

  // Selskapsside
  const sid = side.startsWith('selskaper/') ? side.split('/')[1] : null;
  const selskap = sid && data.selskaper.find((s) => s.id === sid);
  if (selskap) {
    ekstra.push({
      '@type': 'InsuranceAgency', '@id': `${url}#selskap`, name: selskap.navn, url: selskap.nettside || url,
      ...(selskap.nettside ? { sameAs: [selskap.nettside] } : {}), ...(selskap.beskrivelse ? { description: selskap.beskrivelse } : {}),
      areaServed: { '@type': 'Country', name: 'Norge' },
    });
  }

  const f = faq(html);
  if (f) { f['@id'] = `${url}#faq`; ekstra.push(f); }

  const nettside = {
    '@type': sidetype, '@id': `${url}#side`, url, name: tittel, description: beskrivelse, inLanguage: 'nb-NO',
    isPartOf: { '@id': NETTSTED_ID }, primaryImageOfPage: { '@type': 'ImageObject', url: BILDE },
    ...(url !== `${SIDE}/` ? { breadcrumb: { '@id': `${url}#brodsmuler` } } : {}),
    ...(selskap ? { about: { '@id': `${url}#selskap` } } : {}),
    ...(fid ? { mainEntity: { '@id': `${url}#produkt` } } : {}),
  };

  const graf = [organisasjon, nettsted, nettside, ...ekstra];
  if (url !== `${SIDE}/`) graf.push(brodsmuler(url, h1));
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graf }, null, 2).replace(/</g, '\\u003c');
}

export default function dekket() {
  return {
    name: 'dekket-head',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const data = JSON.parse(readFileSync('src/data/forsikringsdata.json', 'utf8'));
        const side = ctx.path.replace(/^\//, '').replace(/\.html$/, '').replace(/^index$/, '');
        const er404 = side === '404';
        const url = SIDE + (side ? '/' + side : '/');

        // Fjern det plugin-en eier, så det ikke blir dobbelt
        html = html
          .replace(/\s*<link rel="(?:icon|apple-touch-icon|manifest|shortcut icon)"[^>]*>/g, '')
          .replace(/\s*<meta (?:property="og:|name="twitter:|name="theme-color")[^>]*>/g, '')
          .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')
          .replace(/\s*<link [^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>/g, '');

        const tittel = tekst(html.match(/<title>([\s\S]*?)<\/title>/)?.[1]);
        const beskrivelse = tekst(html.match(/<meta name="description" content="([^"]*)"/)?.[1]);

        const hode = [
          '<link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>',
          '<link rel="preload" href="/fonts/inter-tight-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>',
          '<link rel="icon" href="/favicon.ico" sizes="48x48">',
          '<link rel="icon" type="image/svg+xml" href="/images/favicon.svg">',
          '<link rel="apple-touch-icon" href="/images/apple-touch-icon.png">',
          '<link rel="manifest" href="/images/site.webmanifest">',
          '<meta name="theme-color" content="#121212">',
          ...(er404 ? ['<meta name="robots" content="noindex">'] : [
            '<meta property="og:type" content="website">',
            '<meta property="og:site_name" content="dekket.info">',
            '<meta property="og:locale" content="nb_NO">',
            `<meta property="og:title" content="${esc(tittel)}">`,
            `<meta property="og:description" content="${esc(beskrivelse)}">`,
            `<meta property="og:url" content="${url}">`,
            `<meta property="og:image" content="${BILDE}">`,
            '<meta property="og:image:width" content="1200">',
            '<meta property="og:image:height" content="630">',
            '<meta property="og:image:alt" content="dekket.info: Har du forsikringene du trenger?">',
            '<meta name="twitter:card" content="summary_large_image">',
            `<meta name="twitter:title" content="${esc(tittel)}">`,
            `<meta name="twitter:description" content="${esc(beskrivelse)}">`,
            `<meta name="twitter:image" content="${BILDE}">`,
            `<script type="application/ld+json">\n${schema(html, url, side, data)}\n</script>`,
          ]),
        ].map((l) => '  ' + l).join('\n');

        return html.replace('</head>', `${hode}\n</head>`).replace('</body>', `${MENY_SKRIPT}\n</body>`);
      },
    },
  };
}
