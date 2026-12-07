const API = "https://pokeapi.co/api/v2";
const $ = (sel, root = document) => root.querySelector(sel);

let nameCache = null;

async function getJSON(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return res.json();
}

async function getAllNames() {
    if (!nameCache) {
        const data = await getJSON(`${API}/pokemon?limit=1000`);
        nameCache = data.results.map(p => p.name);
    }
    return nameCache;
}

async function findMatches(text) {
    const q = text.toLowerCase();
    if (/^\d+$/.test(q)) return [q]; // a plain number goes straight to the id lookup
    const names = await getAllNames();
    const starts = names.filter(n => n.startsWith(q));
    const inside = names.filter(n => !n.startsWith(q) && n.includes(q));
    return [...starts, ...inside].slice(0, 8);
}



getAllNames().catch(() => { }); // warm the cache; searches retry on their own if this fails