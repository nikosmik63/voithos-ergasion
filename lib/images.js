// Αναζήτηση φωτογραφιών στο Wikimedia Commons (ελεύθερες άδειες, με δημιουργό και άδεια)
const UA = 'VoithosErgasion/1.0 (educational assignment helper)';

const strip = (h) => String(h || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

async function searchImages(query, limit = 8) {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  const p = {
    action: 'query', format: 'json', generator: 'search', gsrnamespace: '6',
    gsrsearch: query + ' filetype:bitmap', gsrlimit: String(limit * 2),
    prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1000'
  };
  Object.entries(p).forEach(([k, v]) => u.searchParams.set(k, v));
  const res = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('Η αναζήτηση φωτογραφιών απέτυχε (' + res.status + ').');
  const data = await res.json();
  const pages = Object.values((data.query && data.query.pages) || {});
  const out = [];
  for (const pg of pages) {
    const ii = pg.imageinfo && pg.imageinfo[0];
    if (!ii || !/^image\/(jpeg|png)$/.test(ii.mime)) continue;
    if (ii.width < 600) continue;
    const md = ii.extmetadata || {};
    const lic = strip(md.LicenseShortName && md.LicenseShortName.value);
    if (!lic) continue;
    out.push({
      id: pg.pageid,
      title: strip(pg.title).replace(/^File:/, ''),
      thumb: ii.thumburl, w: ii.thumbwidth, h: ii.thumbheight, mime: ii.mime,
      page: ii.descriptionurl,
      author: strip(md.Artist && md.Artist.value) || 'Άγνωστος δημιουργός',
      license: lic,
      description: strip(md.ImageDescription && md.ImageDescription.value).slice(0, 160)
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function searchOpenverse(query, limit = 6) {
  const u = new URL('https://api.openverse.org/v1/images/');
  u.searchParams.set('q', query); u.searchParams.set('page_size', '20'); u.searchParams.set('license', 'cc0,pdm,by,by-sa');
  u.searchParams.set('extension', 'jpg,png'); u.searchParams.set('mature', 'false');
  const res = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('Openverse ' + res.status);
  const data = await res.json();
  return (data.results || []).filter((r) => (r.width || 0) >= 600 && r.thumbnail).slice(0, limit).map((r) => {
    const k = 600 / (r.width || 600);
    return { id: 'ov-' + r.id, title: String(r.title || 'Εικόνα').slice(0, 80), thumb: r.thumbnail, w: 600, h: Math.round((r.height || 400) * k), mime: 'image/jpeg',
      page: r.foreign_landing_url, author: r.creator || 'Άγνωστος δημιουργός', license: 'CC ' + String(r.license).toUpperCase() + (r.license_version ? ' ' + r.license_version : ''), description: '', src: 'Openverse' };
  });
}

// Δοκιμάζει τους όρους με τη σειρά, από Wikimedia Commons και Openverse, μέχρι να βρει αρκετά
async function searchAll(queries, want = 6) {
  const out = [], seen = new Set();
  for (const q of queries.filter(Boolean)) {
    for (const fn of [searchImages, searchOpenverse]) {
      try { for (const r of await fn(q, want)) { if (!seen.has(r.id)) { seen.add(r.id); out.push({ ...r, src: r.src || 'Wikimedia Commons' }); } } } catch {}
    }
    if (out.length >= want) break;
  }
  return out.slice(0, want + 2);
}

async function download(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error('Αποτυχία λήψης φωτογραφίας (' + res.status + ').');
  return Buffer.from(await res.arrayBuffer());
}

module.exports = { searchImages, searchOpenverse, searchAll, download };
