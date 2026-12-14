import { useMemo, useState } from 'react';
import data from './data/forsikringsdata.json';

const KILDE_NAVN = { har_ikke: 'Har ikke', egen: 'Egen avtale', kort: 'Kredittkort', fagforening: 'Fagforening', jobb: 'Jobb', vet_ikke: 'Vet ikke' };
const EKSKLUSIV = new Set(['har_ikke', 'vet_ikke']);
const NIVAA_TEKST = { lov: 'Lovpålagt', bor: 'Bør ha' };
const TALL = ['ingen', 'én', 'to', 'tre', 'fire', 'fem', 'seks', 'sju', 'åtte', 'ni', 'ti'];
// Konkrete kilder fra arket (kort, fagforeninger), uten eksempelrader
const KILDER = (data.kilder || []).filter((k) => !k.id.startsWith('eksempel') && !k.navn.startsWith('['));
// Med i listen: de som dekker forsikringen, og de som ikke dekker noe (så svaret kan si «den har ikke dette»)
const kilderFor = (type, fid) => KILDER.filter((k) => k.type === type && (k.dekker.includes(fid) || !k.dekker.length))
  .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));
const VELG_TEKST = { kort: 'Hvilket kort?', fagforening: 'Hvilken fagforening?', jobb: 'Hvilken ordning?' };
const ord = (n) => TALL[n] ?? String(n);
const stor = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const kr = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' kr';

// «naar» er en liste av OG-grupper; minst én gruppe må stemme. Tom liste = alltid.
function passer(naar, valgt) {
  if (!naar.length) return true;
  return naar.some((gruppe) => gruppe.every((ledd) => (ledd.startsWith('!') ? !valgt[ledd.slice(1)] : !!valgt[ledd])));
}

function lenke(side) {
  if (!side) return null;
  return '/' + side.replace(/^\/+/, '').replace(/\.html$/, '');
}

// Grupper situasjonene i den rekkefølgen arket har dem
const GRUPPER = data.situasjoner.reduce((acc, s) => {
  let g = acc.find((x) => x.navn === s.gruppe);
  if (!g) acc.push((g = { navn: s.gruppe, valg: [] }));
  g.valg.push(s);
  return acc;
}, []);

export default function Sjekken() {
  const [valgt, setValgt] = useState({});
  const [svar, setSvar] = useState({});   // { forsikringId: ['egen', 'kort'] }
  const [pris, setPris] = useState({});   // { forsikringId: '180' }
  const [hvilken, setHvilken] = useState({}); // { 'reise:kort': 'dnb_mastercard' }
  const valgtKilde = (fid, type) => KILDER.find((k) => k.id === hvilken[`${fid}:${type}`]);

  const veksleSituasjon = (id) => setValgt((v) => ({ ...v, [id]: !v[id] }));
  const veksleKilde = (fid, k) => setSvar((alle) => {
    const nå = alle[fid] || [];
    let neste;
    if (nå.includes(k)) neste = nå.filter((x) => x !== k);
    else if (EKSKLUSIV.has(k)) neste = [k];
    else neste = nå.filter((x) => !EKSKLUSIV.has(x)).concat(k);
    return { ...alle, [fid]: neste };
  });

  // Første regel som passer per forsikring vinner
  const { anbefalt, vurder } = useMemo(() => {
    const sett = new Set();
    const anbefalt = [], vurder = [];
    for (const f of data.forsikringer) {
      if (sett.has(f.id) || !passer(f.naar, valgt)) continue;
      sett.add(f.id);
      (f.nivaa === 'kan' ? vurder : anbefalt).push(f);
    }
    return { anbefalt, vurder };
  }, [valgt]);

  const resultat = useMemo(() => {
    const r = { mangler: [], dobbelt: [], dyrt: [], sjekk: [], ok: [], ubesvart: 0, spar: 0 };
    for (const f of anbefalt) {
      const valgte = svar[f.id] || [];
      // Kilder brukeren har valgt, men som ikke dekker denne forsikringen, teller ikke
      const ikkeDekket = valgte.map((x) => valgtKilde(f.id, x)).filter((k) => k && !k.dekker.includes(f.id));
      const s = valgte.filter((x) => { const k = valgtKilde(f.id, x); return !k || k.dekker.includes(f.id); });
      const p = Number(String(pris[f.id] || '').replace(/[^\d]/g, '')) || null;
      if (!valgte.length) { r.ubesvart++; continue; }
      if (!s.length) { r.mangler.push({ f, tekst: `${ikkeDekket.map((k) => k.navn).join(' og ')} har ikke ${f.navn.toLowerCase()} med. Da har du den bare hvis du har kjøpt den selv.` }); continue; }
      if (s.includes('har_ikke')) { r.mangler.push({ f, tekst: f.nivaa === 'lov' ? 'Lovpålagt. Du må ha den.' : f.hvorfor.replace(/^Fordi du/, 'Du') }); continue; }
      if (s.includes('vet_ikke')) { r.sjekk.push({ f, tekst: 'Spør arbeidsgiver eller fagforening, eller se i nettbanken.' }); continue; }
      const andre = s.filter((x) => x !== 'egen');
      const egen = s.includes('egen');
      if ((egen && andre.length) || andre.length > 1) {
        const kilder = s.map((x) => valgtKilde(f.id, x)?.navn || KILDE_NAVN[x].toLowerCase()).join(' og ');
        let tekst = `Du har den både fra ${kilder}.`;
        if (f.id === 'reise' && s.includes('kort')) tekst += ' Kortet dekker bare reiser du betaler med det, så sjekk vilkårene før du sier opp.';
        if (egen && p) { r.spar += p * 12; tekst += ` Opptil ${kr(p * 12)} i året å spare hvis dekningen er lik.`; }
        else if (!(f.id === 'reise' && s.includes('kort'))) tekst += ' Sjekk om dekningen overlapper.';
        r.dobbelt.push({ f, tekst });
        continue;
      }
      if (egen && p && f.prisHoy && p > f.prisHoy) {
        const d = (p - (f.prisLav ?? f.prisHoy)) * 12;
        r.spar += d;
        r.dyrt.push({ f, tekst: `Du betaler ${kr(p)} i måneden. Vanlig er ${f.prisLav}–${f.prisHoy} kr. Opptil ${kr(d)} å spare i året.` });
        continue;
      }
      r.ok.push(f);
    }
    return r;
  }, [anbefalt, svar, pris, hvilken]);

  // Navn i løpende tekst: «uføreforsikring», «bil- og innboforsikring» osv.
  const navnListe = (fs) => {
    const n = fs.map((f) => f.navn.toLowerCase());
    return n.length <= 1 ? (n[0] || '') : `${n.slice(0, -1).join(', ')} og ${n[n.length - 1]}`;
  };
  const tellOrd = (n) => `${ord(n)} ${n === 1 ? 'forsikring' : 'forsikringer'}`;
  const mangler = resultat.mangler.map((x) => x.f);
  const dobbelt = resultat.dobbelt.map((x) => x.f);
  const dyrt = resultat.dyrt.map((x) => x.f);

  let tittel, under;
  const besvart = anbefalt.length - resultat.ubesvart;
  if (!anbefalt.length) { tittel = 'Kryss av for det som gjelder deg'; under = 'Da ser du hva du bør ha.'; }
  else if (!besvart) {
    tittel = anbefalt.length <= 2 ? `Du bør ha ${navnListe(anbefalt)}` : `Du bør ha ${tellOrd(anbefalt.length)}`;
    under = anbefalt.length <= 2 ? 'Svar på om du har dem, så ser du pris og dobbeltdekning.' : `${stor(navnListe(anbefalt))}. Svar på om du har dem.`;
  } else if (resultat.spar > 0) {
    tittel = `Du kan spare opptil ${kr(resultat.spar)} i året`;
    const deler = [];
    if (dobbelt.length) deler.push(`${stor(navnListe(dobbelt))} er dobbelt`);
    if (dyrt.length) deler.push(`${dobbelt.length ? navnListe(dyrt) : stor(navnListe(dyrt))} er dyrere enn vanlig`);
    if (mangler.length) deler.push(`du mangler ${navnListe(mangler)}`);
    under = deler.join(', ') + '.';
    under = stor(under);
  } else if (mangler.length) {
    tittel = `Du mangler ${navnListe(mangler)}`;
    under = mangler.length === 1 ? 'Den bør du ha. Se hvorfor under.' : 'Disse bør du ha. Se hvorfor under.';
  } else if (dobbelt.length) {
    tittel = `Du kan ha ${navnListe(dobbelt)} dobbelt`;
    under = 'Skriv inn hva du betaler for egen avtale, så ser du hva du kan spare.';
  } else { tittel = 'Det ser greit ut så langt'; under = 'Ingen dobbeltdekning og ingen høye priser.'; }

  // Kort oppsummering til stripen nederst på mobil
  const stripe = [
    ['missing', resultat.mangler.length, 'mangler'],
    ['double', resultat.dobbelt.length, 'dobbelt'],
    ['pricey', resultat.dyrt.length, 'for dyrt'],
    ['check', resultat.sjekk.length, 'sjekk'],
    ['ok', resultat.ok.length, 'i orden'],
  ].filter(([, n]) => n > 0);

  const grupper = [
    ['mangler', 'status--missing', 'Mangler', resultat.mangler],
    ['dobbelt', 'status--double', 'Dobbelt', resultat.dobbelt],
    ['dyrt', 'status--pricey', 'For dyrt', resultat.dyrt],
    ['sjekk', 'status--check', 'Verdt å sjekke', resultat.sjekk],
  ];

  return (
    <div className="sjekk-layout">
      <div className="sjekk-main">
        <section aria-labelledby="s1">
          <h2 id="s1" className="step-title"><span className="n" aria-hidden="true">01</span>Hva gjelder deg?</h2>
          <p className="muted">Velg alt som passer.</p>
          <div className="panel">
            {GRUPPER.map((g) => (
              <fieldset className="sit-group" key={g.navn}>
                <legend className="eyebrow">{g.navn}</legend>
                <div className="chips">
                  {g.valg.map((s) => (
                    <button key={s.id} type="button" className="chip chip--tile" aria-pressed={!!valgt[s.id]} onClick={() => veksleSituasjon(s.id)}>
                      <span className="box" aria-hidden="true">{valgt[s.id] ? '✓' : ''}</span>{s.navn}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </section>

        <section aria-labelledby="s2">
          <h2 id="s2" className="step-title"><span className="n" aria-hidden="true">02</span>Dette bør du ha{anbefalt.length ? ` (${anbefalt.length})` : ''}</h2>
          {anbefalt.length ? (
            <>
              <p className="muted">Svar på om du har hver av dem, og hvor du har den fra. Velg flere hvis du har den fra flere steder.</p>
              {anbefalt.map((f) => {
                const s = svar[f.id] || [];
                const side = lenke(f.side);
                return (
                  <div className="rec" key={f.id}>
                    <div className="rec-head">
                      <h3>{f.navn}</h3>
                      <span className="rec-level"><span aria-hidden="true">● </span>{NIVAA_TEKST[f.nivaa]}</span>
                    </div>
                    <p className="rec-why">{f.hvorfor} {side && <a href={side}>Les mer<span className="visually-hidden"> om {f.navn.toLowerCase()}</span></a>}</p>
                    <fieldset className="kilde-felt">
                      <legend className="visually-hidden">Hvor har du {f.navn.toLowerCase()} fra?</legend>
                      <div className="chips">
                        {f.kilder.map((k) => (
                          <button key={k} type="button" className="chip chip--src" aria-pressed={s.includes(k)} onClick={() => veksleKilde(f.id, k)}>
                            {s.includes(k) && <span aria-hidden="true">✓</span>}{KILDE_NAVN[k]}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    {s.filter((k) => VELG_TEKST[k] && kilderFor(k, f.id).length).map((k) => {
                      const nøkkel = `${f.id}:${k}`;
                      const valgtK = valgtKilde(f.id, k);
                      return (
                        <div className="rec-own rec-kilde" key={k}>
                          <label>{VELG_TEKST[k]}
                            <select value={hvilken[nøkkel] || ''} onChange={(e) => setHvilken((h) => ({ ...h, [nøkkel]: e.target.value }))}>
                              <option value="">Velg …</option>
                              {kilderFor(k, f.id).map((x) => <option key={x.id} value={x.id}>{x.navn}</option>)}
                              <option value="annet">Annet / finner ikke</option>
                            </select>
                          </label>
                          {valgtK && !valgtK.dekker.includes(f.id) && valgtK.type !== 'kort' && <p className="kilde-vilkar"><strong>{valgtK.navn} har ikke {f.navn.toLowerCase()} med.</strong></p>}
                          {valgtK && (
                            <p className="kilde-vilkar">
                              {valgtK.vilkar}{' '}
                              {valgtK.lenke && <a href={valgtK.lenke} target="_blank" rel="noopener noreferrer">Les vilkårene <span aria-hidden="true">↗</span></a>}
                              {valgtK.sistSjekket && <span className="kilde-dato"> Sjekket {valgtK.sistSjekket.split('-').reverse().join('.')}.</span>}
                            </p>
                          )}
                          {hvilken[nøkkel] === 'annet' && <p className="kilde-vilkar">Da vet vi ikke hva den dekker. Se vilkårene i nettbanken eller hos {k === 'kort' ? 'kortutstederen' : 'fagforeningen'}.</p>}
                        </div>
                      );
                    })}
                    {s.includes('egen') && (
                      <div className="rec-own">
                        <label>Du betaler (kr i måneden)
                          <input type="text" inputMode="numeric" enterKeyHint="done" autoComplete="off" value={pris[f.id] || ''} onChange={(e) => setPris((p) => ({ ...p, [f.id]: e.target.value }))} placeholder="f.eks. 200" />
                        </label>
                        {f.prisLav != null && f.prisHoy != null && <p>Vanlig pris: {f.prisLav}–{f.prisHoy} kr i måneden</p>}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          ) : (
            <p className="panel muted" style={{ margin: 0 }}>Kryss av i punkt 1, så dukker forsikringene du bør ha opp her.</p>
          )}

          {vurder.length > 0 && (
            <>
              <h3 style={{ margin: '28px 0 10px' }}>Kan vurderes</h3>
              <div className="maybe">
                {vurder.map((f) => (
                  <div key={f.id}>
                    <span><strong>{f.navn}</strong><span className="muted"> · {f.hvorfor}</span></span>
                    {lenke(f.side) && <a href={lenke(f.side)}>Les mer<span className="visually-hidden"> om {f.navn.toLowerCase()}</span></a>}
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      <aside className="sjekk-aside" aria-labelledby="s3">
        <div className="answer" aria-live="polite">
          <h2 id="s3" className="eyebrow" style={{ display: 'flex', gap: 10 }}><span>03</span>Svaret ditt</h2>
          <p className="headline">{tittel}</p>
          <p className="muted" style={{ fontSize: 15 }}>{under}</p>
          <div className="status-list">
            {grupper.filter(([, , , l]) => l.length).map(([k, cls, navn, l]) => (
              <div key={k} className={`status ${cls}`}>
                <p className="t"><span className="dot" aria-hidden="true">●</span>{navn} ({l.length})</p>
                {l.map(({ f, tekst }) => <p key={f.id}><strong>{f.navn}:</strong> {tekst}</p>)}
              </div>
            ))}
            {resultat.ok.length > 0 && (
              <div className="status status--ok">
                <p className="t"><span className="dot" aria-hidden="true">●</span>I orden ({resultat.ok.length})</p>
                <p>{resultat.ok.map((f) => f.navn).join(', ')}</p>
              </div>
            )}
          </div>
          {resultat.ubesvart > 0 && besvart > 0 && (
            <p className="small" style={{ marginTop: 14 }}>{stor(ord(resultat.ubesvart))} {resultat.ubesvart === 1 ? 'forsikring er' : 'forsikringer er'} ikke besvart ennå.</p>
          )}
          {besvart > 0 && (
            <div className="answer-actions">
              <button type="button" className="btn-ghost" onClick={() => window.print()}>Lagre som PDF</button>
            </div>
          )}
        </div>
        <p className="small" style={{ padding: '0 8px' }}>
          Prisene er tilbud hentet for <a href="/#h-profil">én bestemt profil</a>. Din pris blir en annen. Ingenting du skriver her lagres.
        </p>
      </aside>

      {anbefalt.length > 0 && (
        <a href="#s3" className="answer-bar">
          <span className="answer-bar-tekst">
            <span className="answer-bar-tittel">{tittel}</span>
            {stripe.length > 0 ? (
              <span className="answer-bar-status">
                {stripe.map(([k, n, t]) => <span key={k} className={`ab-${k}`}><span className="dot" aria-hidden="true">●</span>{n} {t}</span>)}
              </span>
            ) : (
              <span className="answer-bar-status"><span>{resultat.ubesvart} ikke besvart</span></span>
            )}
          </span>
          <span className="answer-bar-knapp">Se svaret <span aria-hidden="true">↓</span></span>
        </a>
      )}
    </div>
  );
}
