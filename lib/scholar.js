// Επιστημονική αναζήτηση (OpenAlex + PubMed), αξιολόγηση αξιοπιστίας και έλεγχος συνδέσμων
const UA = 'VoithosErgasion/1.0 (educational assignment helper)';
const get = async (url, ms = 20000) => {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json, text/xml, */*' }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
};
const strip = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

function reconstructAbstract(inv) {
  if (!inv) return '';
  const words = [];
  Object.entries(inv).forEach(([w, pos]) => pos.forEach((p) => { words[p] = w; }));
  return words.filter(Boolean).join(' ');
}

const doiUrl = (d) => (d ? (/^https?:/.test(d) ? d : 'https://doi.org/' + d.replace(/^doi:\s*/i, '')) : '');

function formatAuthors(list) {
  if (!list || !list.length) return '';
  const a = list.slice(0, 3).join(', ');
  return list.length > 3 ? a + ' κ.ά.' : a;
}
function formatCitation(s) {
  const au = formatAuthors(s.authors);
  return `${au ? au + ' ' : ''}(${s.year || 'χ.χ.'}). ${s.title}. ${s.journal ? s.journal + '. ' : ''}${s.uri || ''}`.trim();
}

async function searchOpenAlex(q, n = 10) {
  const u = new URL('https://api.openalex.org/works');
  u.searchParams.set('search', q);
  u.searchParams.set('filter', 'has_abstract:true,type:article|review');
  u.searchParams.set('per_page', String(n));
  u.searchParams.set('select', 'id,doi,title,publication_year,authorships,primary_location,best_oa_location,open_access,cited_by_count,type,language,abstract_inverted_index');
  const data = await (await get(u)).json();
  return (data.results || []).map((w) => {
    const loc = w.primary_location || {};
    const src = loc.source || {};
    const journal = (src.type === 'repository' ? loc.raw_source_name : src.display_name) || loc.raw_source_name || '';
    const pdf = (w.best_oa_location && w.best_oa_location.pdf_url) || (w.open_access && /\.pdf($|\?)/i.test(w.open_access.oa_url || '') ? w.open_access.oa_url : '');
    return {
      kind: 'scholar', db: 'OpenAlex', title: strip(w.title), year: w.publication_year, journal: strip(journal),
      authors: (w.authorships || []).map((a) => a.author && a.author.display_name).filter(Boolean),
      doi: w.doi ? w.doi.replace('https://doi.org/', '') : '', uri: doiUrl(w.doi) || loc.landing_page_url || '',
      abstract: reconstructAbstract(w.abstract_inverted_index), cites: w.cited_by_count || 0, oaPdf: pdf || '',
      lang: w.language, pubtypes: [w.type]
    };
  }).filter((s) => s.title && s.abstract && s.uri && !/[™®]/.test(s.title));
}

function parsePubmedXml(xml) {
  const out = [];
  for (const art of xml.split('<PubmedArticle>').slice(1)) {
    const title = strip((art.match(/<ArticleTitle[^>]*>([\s\S]*?)<\/ArticleTitle>/) || [])[1]);
    const abs = [...art.matchAll(/<AbstractText([^>]*)>([\s\S]*?)<\/AbstractText>/g)]
      .map((m) => { const l = (m[1].match(/Label="([^"]*)"/) || [])[1]; return (l ? l + ': ' : '') + strip(m[2]); }).join(' ');
    const journal = strip((art.match(/<Journal>[\s\S]*?<Title>([\s\S]*?)<\/Title>/) || [])[1]);
    const year = parseInt((art.match(/<PubDate>[\s\S]*?<Year>(\d{4})<\/Year>/) || art.match(/<PubDate>[\s\S]*?(\d{4})/) || [])[1], 10) || null;
    const pmid = (art.match(/<PMID[^>]*>(\d+)<\/PMID>/) || [])[1];
    const doi = (art.match(/<ArticleId IdType="doi">([^<]+)<\/ArticleId>/) || [])[1] || '';
    const authors = [...art.matchAll(/<Author[^>]*>([\s\S]*?)<\/Author>/g)].map((m) => {
      const ln = (m[1].match(/<LastName>([^<]+)<\/LastName>/) || [])[1]; const ini = (m[1].match(/<Initials>([^<]*)<\/Initials>/) || [])[1];
      return ln ? (ln + (ini ? ' ' + ini.split('').join('.') + '.' : '')).trim() : '';
    }).filter(Boolean);
    const pubtypes = [...art.matchAll(/<PublicationType[^>]*>([^<]+)<\/PublicationType>/g)].map((m) => m[1]);
    if (title && abs && pmid) out.push({ kind: 'scholar', db: 'PubMed', title: title.replace(/\.$/, ''), year, journal, authors, doi,
      uri: doi ? doiUrl(doi) : 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/', abstract: abs, cites: 0, oaPdf: '', lang: 'en', pubtypes, pmid });
  }
  return out;
}

async function searchPubMed(q, n = 10) {
  const es = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi');
  es.searchParams.set('db', 'pubmed'); es.searchParams.set('term', q + ' AND hasabstract'); es.searchParams.set('retmax', String(n));
  es.searchParams.set('sort', 'relevance'); es.searchParams.set('retmode', 'json'); es.searchParams.set('tool', 'voithos-ergasion');
  const ids = ((await (await get(es)).json()).esearchresult || {}).idlist || [];
  if (!ids.length) return [];
  const ef = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi');
  ef.searchParams.set('db', 'pubmed'); ef.searchParams.set('id', ids.join(',')); ef.searchParams.set('retmode', 'xml'); ef.searchParams.set('tool', 'voithos-ergasion');
  return parsePubmedXml(await (await get(ef)).text());
}

function score(s) {
  const now = new Date().getFullYear();
  let v = 0;
  const t = (s.pubtypes || []).join(' ').toLowerCase();
  if (/meta-analysis|systematic/.test(t)) v += 4; else if (/review/.test(t)) v += 3; else if (/randomized|clinical trial/.test(t)) v += 2;
  if (s.year) v += s.year >= now - 8 ? 3 : s.year >= now - 18 ? 1.5 : 0;
  v += Math.min(4, Math.log10((s.cites || 0) + 1) * 1.5);
  if (s.oaPdf) v += 0.5;
  return v;
}

async function searchScholar(queries, max = 8, onError, onStep) {
  const all = [];
  for (const q of queries.slice(0, 4)) {
    for (const fn of [searchOpenAlex, searchPubMed]) {
      const db = fn === searchOpenAlex ? 'OpenAlex' : 'PubMed';
      if (onStep) onStep(`Αναζήτηση στο ${db}: «${q.slice(0, 60)}»`);
      try { const got = await fn(q, 8); all.push(...got); if (onStep) onStep(`${db}: ${got.length} άρθρα για «${q.slice(0, 40)}»`); } catch (e) { if (onError) onError(fn.name + ': ' + e.message); if (onStep) onStep(`${db}: δεν απάντησε, συνεχίζω`); }
    }
  }
  if (onStep) onStep(`Σύγκριση και αφαίρεση διπλότυπων από ${all.length} αποτελέσματα`);
  const seen = new Map();
  for (const s of all) {
    const key = (s.doi || s.title).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 80);
    const prev = seen.get(key);
    if (!prev) seen.set(key, s);
    else { if (!prev.oaPdf && s.oaPdf) prev.oaPdf = s.oaPdf; prev.cites = Math.max(prev.cites, s.cites); if (s.pubtypes) prev.pubtypes = [...new Set([...(prev.pubtypes || []), ...s.pubtypes])]; if (!prev.authors.length) prev.authors = s.authors; }
  }
  return [...seen.values()].sort((a, b) => score(b) - score(a)).slice(0, max)
    .map((s) => ({ ...s, citation: formatCitation(s), use: true, rel: 'scholar', relLabel: 'Επιστημονικό άρθρο' }));
}

// ---- Ιστοσελίδες: αξιοπιστία + έλεγχος συνδέσμου ----
const HIGH = /(\.gov(\.[a-z]{2})?$|\.edu(\.[a-z]{2})?$|\.ac\.[a-z]{2}$|who\.int|europa\.eu|nih\.gov|nlm\.nih|cochrane|nature\.com|sciencedirect|springer|wiley|bmj\.com|thelancet|jamanetwork|tandfonline|sagepub|frontiersin|plos\.org|mdpi\.com|europepmc|nice\.org\.uk|cdc\.gov|nhs\.uk|mayoclinic|clevelandclinic|eody\.gov\.gr|gov\.gr|uoa\.gr|auth\.gr|upatras\.gr|uoc\.gr|iaea|oecd|un\.org|worldbank|osha\.europa|ilo\.org|iso\.org)/i;
const LOW = /(wikipedia|wikihow|blogspot|wordpress|medium\.com|quora|reddit|facebook|instagram|tiktok|youtube|pinterest|scribd|slideshare|studocu|coursehero|amazon|ebay|skroutz|answers\.com|yahoo|tumblr|twitter|x\.com)/i;

function classifyWeb(uri) {
  let host = '';
  try { host = new URL(uri).hostname.replace(/^www\./, ''); } catch { return { rel: 'low', relLabel: 'Άγνωστη', use: false }; }
  if (/wikipedia/.test(host)) return { rel: 'low', relLabel: 'Βικιπαίδεια (μόνο για γενική εικόνα, όχι για παραπομπή)', use: false, host };
  if (LOW.test(host)) return { rel: 'low', relLabel: 'Χαμηλή αξιοπιστία (blog, forum, κοινωνικό δίκτυο ή εμπορικό)', use: false, host };
  if (HIGH.test(host)) return { rel: 'high', relLabel: 'Επίσημος φορέας ή εκδότης', use: true, host };
  return { rel: 'medium', relLabel: 'Ιστοσελίδα (έλεγξε την)', use: true, host };
}

async function checkAlive(uri) {
  try {
    const r = await fetch(uri, { method: 'GET', redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VoithosErgasion/1.0)' }, signal: AbortSignal.timeout(7000) });
    if (r.status < 400) return true;
    return r.status === 401 || r.status === 403 || r.status === 429 ? null : false; // null = άγνωστο (μπλοκάρει ρομπότ)
  } catch { return null; }
}

module.exports = { searchScholar, searchOpenAlex, searchPubMed, parsePubmedXml, reconstructAbstract, classifyWeb, checkAlive, formatCitation, score };
