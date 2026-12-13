// Free, keyless public sources. This is NOT a full web search engine.
const strip = h => new DOMParser().parseFromString(h || '', 'text/html').body.textContent;
const get = async url => {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(r.status);
  return r.json();
};
const q = encodeURIComponent;

const SOURCES = {
  async Wikipedia(s) {
    const d = await get(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${q(s)}&gsrlimit=4&prop=extracts&exintro=1&explaintext=1&exlimit=4&format=json&origin=*`);
    return Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index).map(p => ({
      title: p.title, url: `https://en.wikipedia.org/?curid=${p.pageid}`, text: (p.extract || '').slice(0, 600),
    }));
  },
  async 'Stack Overflow'(s) {
    const d = await get(`https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&site=stackoverflow&pagesize=3&q=${q(s)}`);
    return (d.items || []).map(i => ({ title: strip(i.title), url: i.link, text: `Score ${i.score}, answers ${i.answer_count}. Tags: ${i.tags.join(', ')}` }));
  },
  async 'Hacker News'(s) {
    const d = await get(`https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=3&query=${q(s)}`);
    return (d.hits || []).map(h => ({ title: h.title, url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`, text: `${h.points} points, ${String(h.created_at).slice(0, 10)}` }));
  },
};

export const sourceNames = Object.keys(SOURCES);

// Question words ("kya hai", "what is") hurt keyword search, so drop them.
const FILLER = /\b(research|search|latest|news|about|what is|who is|kya|hai|hain|ke|ki|ka|baare|mein|par|karo|karein|batao|batayein|dhoondo|talash|maloomat|please)\b/gi;
export const cleanQuery = s => s.replace(FILLER, ' ').replace(/[?!.]+/g, ' ').replace(/\s+/g, ' ').trim() || s;

export async function research(query, only = ['Wikipedia']) {
  const results = [], errors = [];
  await Promise.all(only.map(async n => {
    try { (await SOURCES[n](cleanQuery(query))).forEach(x => results.push({ ...x, source: n })); }
    catch (e) { errors.push(`${n}: ${e.message}`); }
  }));
  return { results, errors };
}

// ECB daily reference rates via Frankfurter (not live, no gold/silver/stocks).
export async function fxHistory(base, quote, days = 365) {
  if (base === quote) throw new Error('Do alag currencies chunein');
  const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  const d = await get(`https://api.frankfurter.dev/v1/${from}..?base=${base}&symbols=${quote}`);
  return Object.entries(d.rates).sort(([a], [b]) => a.localeCompare(b)).map(([date, r]) => ({ date, close: r[quote] }));
}
