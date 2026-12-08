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

async function getFighter(nameOrId) {
    const d = await getJSON(`${API}/pokemon/${nameOrId}`);
    const moves = d.moves.map(m => m.move.name.replace(/-/g, " "))
        .sort(() => Math.random() - 0.5)
        .slice(0, 4);
    while (moves.length < 4) moves.push("struggle"); // a few Pokémon know fewer than 4

    const hp = d.stats.find(s => s.stat.name === "hp").base_stat;
    const art = d.sprites.other?.["official-artwork"]?.front_default;
    return { name: d.name, sprite: art || d.sprites.front_default, maxHp: hp, hp, moves };
}


/* ---------- rendering ---------- */

const pretty = s => s.replace(/(^|-)\w/g, c => c.toUpperCase()).replace(/-/g, " ");

function showStatus(slot, msg) {
    $(".status", slot).textContent = msg;
}

function showSuggestions(slot, names, onPick) {
    const list = $(".suggestions", slot);
    list.innerHTML = "";
    names.forEach(n => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "list-group-item list-group-item-action";
        btn.textContent = pretty(n);
        btn.addEventListener("click", () => onPick(n));
        list.appendChild(btn);
    });
}

function showPreview(slot, f) {
    $(".preview", slot).innerHTML = f
        ? `<img src="${f.sprite}" alt="${f.name}"><strong>${pretty(f.name)}</strong><span class="text-secondary">HP ${f.maxHp}</span>`
        : "";
}

function buildSide(f, i) {
    const side = document.createElement("div");
    side.className = "col-md-6 side";
    side.innerHTML = `
    <div class="card h-100 text-center"><div class="card-body">
      <img class="sprite" src="${f.sprite}" alt="${f.name}">
      <h3 class="h4 mt-2">${pretty(f.name)}</h3>
      <div class="progress" role="progressbar" style="height: 16px"><div class="progress-bar fill"></div></div>
      <p class="hp fw-semibold my-2"></p>
      <div class="moves row row-cols-2 g-2">
        ${f.moves.map((m, k) => `<div class="col"><button class="btn btn-dark w-100 text-capitalize" data-move="${k}">${m}</button></div>`).join("")}
      </div>
    </div></div>`;
    return side;
}

function updateHp(side, f) {
    const pct = (f.hp / f.maxHp) * 100;
    const fill = $(".fill", side);
    fill.style.width = pct + "%";
    fill.className = "progress-bar fill " + (pct > 50 ? "bg-success" : pct > 20 ? "bg-warning" : "bg-danger");
    $(".hp", side).textContent = `${f.hp} / ${f.maxHp}`;
}


/* ---------- state + wiring ---------- */

const slots = [...document.querySelectorAll(".slot")];
const fighters = [null, null];
const searchTicket = [0, 0]; // lets us ignore responses that arrive late
let arenaSides = [];
let matchOver = false;

function setupSlot(slot, i) {
    const input = $("input", slot);
    let timer;

    async function runSearch(text) {
        const ticket = ++searchTicket[i];
        showStatus(slot, "Searching...");
        try {
            const matches = await findMatches(text);
            if (ticket !== searchTicket[i]) return;
            showSuggestions(slot, matches, choose);
            showStatus(slot, matches.length ? "" : `No Pokémon found for "${text}".`);
        } catch (err) {
            if (ticket === searchTicket[i]) showStatus(slot, "Couldn't reach PokéAPI. Check your connection and try again.");
        }
    }

    async function choose(name) {
        const ticket = ++searchTicket[i];
        showSuggestions(slot, [], choose);
        showStatus(slot, `Loading ${name}...`);
        try {
            const f = await getFighter(name);
            if (ticket !== searchTicket[i]) return;
            fighters[i] = f;
            input.value = pretty(f.name);
            showStatus(slot, "");
            showPreview(slot, f);
        } catch (err) {
            if (ticket !== searchTicket[i]) return;
            fighters[i] = null;
            showPreview(slot, null);
            showStatus(slot, `Couldn't load "${name}". Try another one.`);
        }
        $("#start").disabled = !(fighters[0] && fighters[1]);
    }

    input.addEventListener("input", () => {
        clearTimeout(timer);
        const text = input.value.trim();
        searchTicket[i]++;
        if (!text) {
            showSuggestions(slot, [], choose);
            showStatus(slot, "");
            return;
        }
        timer = setTimeout(() => runSearch(text), 350); // wait for a pause in typing
    });

    input.addEventListener("keydown", e => {
        if (e.key === "Enter") {
            const first = $(".suggestions button", slot);
            if (first) first.click();
        }
    });

}


function startBattle() {
    matchOver = false;
    $("#picker").hidden = true;
    $("#arena").hidden = false;
    $("#result").hidden = true;
    $("#log").textContent = "Pick a move to attack.";

    const wrap = $(".sides");
    wrap.innerHTML = "";
    arenaSides = fighters.map((f, i) => {
        const side = buildSide(f, i);
        updateHp(side, f);
        $(".moves", side).addEventListener("click", e => {
            const k = e.target.dataset.move;
            if (k !== undefined) attack(i, Number(k));
        });
        wrap.appendChild(side);
        return side;
    });

}

function attack(attackerIdx, moveIdx) {
    if (matchOver) return;
    const attacker = fighters[attackerIdx];
    const targetIdx = 1 - attackerIdx;
    const target = fighters[targetIdx];

    const dmg = 8 + Math.floor(Math.random() * 28); // 8 to 35
    target.hp = Math.max(0, target.hp - dmg);
    updateHp(arenaSides[targetIdx], target);
    $("#log").textContent = `${pretty(attacker.name)} used ${attacker.moves[moveIdx]} and hit ${pretty(target.name)} for ${dmg}.`;

    if (target.hp === 0) endMatch(attacker, target);
}

function endMatch(winner, loser) {
    matchOver = true;
    document.querySelectorAll(".moves button").forEach(b => (b.disabled = true));
    arenaSides[fighters.indexOf(loser)].classList.add("fainted");
    $("#result h2").textContent = `${pretty(winner.name)} wins! ${pretty(loser.name)} fainted.`;
    $("#result").hidden = false;
}


function resetToPicker() {
    fighters[0] = fighters[1] = null;
    slots.forEach((slot, i) => {
        searchTicket[i]++;
        $("input", slot).value = "";
        showSuggestions(slot, [], null);
        showStatus(slot, "");
        showPreview(slot, null);
    });
    $("#start").disabled = true;
    $("#arena").hidden = true;
    $("#picker").hidden = false;
}

slots.forEach(setupSlot);
$("#start").addEventListener("click", startBattle);
$("#again").addEventListener("click", resetToPicker);
getAllNames().catch(() => { }); // warm the cache; searches retry on their own if this fails