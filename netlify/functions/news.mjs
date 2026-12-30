// Today's New York headlines from public RSS feeds (titles and links only).
const FEEDS = [
  { id: "nyt", name: "The New York Times", url: "https://rss.nytimes.com/services/xml/rss/nyt/NYRegion.xml" },
  { id: "gothamist", name: "Gothamist", url: "https://gothamist.com/feed" },
  { id: "newyorker", name: "The New Yorker", url: "https://www.newyorker.com/feed/news" },
];
const MAX_PER_FEED = 5;

const decode = (s = "") =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
   .replace(/<[^>]+>/g, "")
   .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
   .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
   .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
   .replace(/<[^>]+>/g, "").replace(/\s+/g, " ")
   .trim();
const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
};
export function parse(xml, feed) {
  const items = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const b = m[0];
    const title = tag(b, "title");
    let link = tag(b, "link");
    if (!link) { const g = b.match(/<guid[^>]*isPermaLink="true"[^>]*>([\s\S]*?)<\/guid>/i); link = g ? decode(g[1]) : ""; }
    const date = Date.parse(tag(b, "pubDate") || tag(b, "dc:date")) || null;
    let summary = tag(b, "description");
    if (summary.length > 180) summary = summary.slice(0, 177).replace(/\s+\S*$/, "") + "…";
    if (title && /^https?:\/\//.test(link)) items.push({ title, summary, link, date, source: feed.name, sid: feed.id });
  }
  return items.sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, MAX_PER_FEED);
}
async function load(feed) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(feed.url, { signal: ctrl.signal, headers: { "user-agent": "nycfromhome.netlify.app news popup" } });
    if (!r.ok) return [];
    return parse(await r.text(), feed);
  } catch { return []; } finally { clearTimeout(t); }
}
export default async () => {
  const lists = await Promise.all(FEEDS.map(load));
  const items = lists.flat();
  return new Response(JSON.stringify({ updated: Date.now(), items }), {
    status: items.length ? 200 : 502,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=300",
      "netlify-cdn-cache-control": items.length ? "public, s-maxage=900, stale-while-revalidate=3600" : "no-store",
    },
  });
};
export const config = { path: "/api/news" };
