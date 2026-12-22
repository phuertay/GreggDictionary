// Draw Anniversary outlines that are missing from the image dictionary.
// GST strokes are converted to GRASCII so the Grascii font can join them.

const gst_paths = {
    pre: "preDictionary/!searchGSText.json",
    ann: "annDictionary/!searchGSText.json",
    sim: "simDictionary/!searchGSText.json",
    djs: "djsDictionary/!searchGSText.json",
    not: "notDictionary/!searchGSText.json"
};

const gst_token_map = {
    a: "A", a2: "A~",
    e: "E", e2: "E~",
    i: "I", i2: "I~",
    o: "O", u: "U",
    s: "S", s1: "S)", s2: "S(", z: "S(",
    s1s2: "SS)", s2s1: "SS(", s2s2: "SS(",
    f: "F", v: "V", p: "P", b: "B", m: "M", n: "N",
    k: "K", g: "G", j: "J", r: "R", l: "L", t: "T", d: "D",
    h: "'",
    ch: "CH", sh: "SH", th: "TH", th2: "TH)",
    ng: "NG", nk: "NK", ld: "LD",
    mn: "MN", mt: "MT", nt: "NT", tm: "TM", tn: "TN", td: "TD",
    df: "DF", jnt: "JNT",
    x: "X", xs: "XS", ss: "SS",
    ea: "A&'", ie: "A&E", ie2: "A&E~",
    ya: "A|", ya2: "A~|", ye: "E|", ye2: "E~|",
    eu: "EU"
};

const ing_draw_exceptions = new Set(["being", "evening", "morning", "during"]);

let gst_maps = {};
let gst_loads = {};

function load_gst_map(version) {
    if (gst_maps[version]) {
        return Promise.resolve(gst_maps[version]);
    }
    if (gst_loads[version]) {
        return gst_loads[version];
    }
    const path = gst_paths[version];
    if (!path) {
        return Promise.resolve(null);
    }
    gst_loads[version] = fetch(path)
        .then(response => {
            if (!response.ok) {
                throw new Error("Could not load " + path);
            }
            return response.json();
        })
        .then(entries => {
            const map = new Map();
            entries.forEach(entry => {
                const text = (entry.text || "").trim().toLowerCase();
                const gst = (entry.gst || "").trim();
                if (text && gst && !map.has(text)) {
                    map.set(text, gst);
                }
            });
            gst_maps[version] = map;
            return map;
        })
        .catch(error => {
            console.error("Could not load outline strokes:", error);
            gst_loads[version] = null;
            return null;
        });
    return gst_loads[version];
}

function gst_has_reverse_circle(gst) {
    return gst_tokens(gst).some(token => ["a2", "e2", "i2", "ie2", "ya2", "ye2"].includes(token));
}

function is_vowel_token(token) {
    return token === "A" || token === "E" || token === "I" || token === "O" || token === "U" || token.indexOf("A&") === 0 || token.indexOf("E_") === 0 || token.charAt(token.length - 1) === "_";
}

function forms_diphthong(left, right) {
    const pair = left.replace(/[~|_( )]/g, "") + right.replace(/[~|_( )]/g, "");
    return pair === "AU" || pair === "OE" || pair === "EU";
}

function gst_to_grascii(gst) {
    if (!gst || gst.indexOf("-/-") !== -1 || gst_has_reverse_circle(gst)) {
        return null;
    }
    const cleaned = gst.replace(/\([^)]*\)/g, "").trim();
    if (!cleaned) {
        return null;
    }
    const parts = cleaned.split(/([\/-])/);
    const tokens = [];
    let pending_w = false;
    let disjoin_next = false;
    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (!part || part === "-") {
            continue;
        }
        if (part === "/") {
            disjoin_next = true;
            continue;
        }
        if (part === "w") {
            pending_w = true;
            continue;
        }
        let token = gst_token_map[part];
        if (!token) {
            return null;
        }
        if (pending_w) {
            if (!is_vowel_token(token)) {
                return null;
            }
            token += "_";
            pending_w = false;
        }
        if (tokens.length) {
            const previous = tokens[tokens.length - 1];
            if (disjoin_next) {
                tokens.push("^");
            } else if (!forms_diphthong(previous, token)) {
                tokens.push("-");
            }
        }
        tokens.push(token);
        disjoin_next = false;
    }
    if (pending_w || disjoin_next || tokens.length === 0) {
        return null;
    }
    return tokens.join("");
}

function gst_tokens(gst) {
    return gst.replace(/\([^)]*\)/g, "").split(/[\/-]/).filter(Boolean);
}

function last_gst_token(gst) {
    const tokens = gst_tokens(gst);
    return tokens.length ? tokens[tokens.length - 1] : "";
}

function replace_last_gst_token(gst, token) {
    const match = gst.match(/^(.*[-/])?([^-/]+)$/);
    if (!match) {
        return token;
    }
    return (match[1] || "") + token;
}

function base_candidates(word, suffix) {
    if (!word.endsWith(suffix) || word.length <= suffix.length + 1) {
        return [];
    }
    const stem = word.slice(0, -suffix.length);
    const candidates = [stem];
    if (stem.endsWith("i")) {
        candidates.push(stem.slice(0, -1) + "y");
    }
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2] && !"aeiou".includes(stem[stem.length - 1])) {
        candidates.push(stem.slice(0, -1));
    }
    candidates.push(stem + "e");
    if (suffix === "s" && word.endsWith("es")) {
        candidates.push(word.slice(0, -2));
    }
    if (suffix === "es") {
        candidates.push(word.slice(0, -1));
    }
    return candidates.filter((candidate, index) => candidate && candidates.indexOf(candidate) === index);
}

function find_gst_base(word, suffix, gst_map) {
    const candidates = base_candidates(word, suffix);
    for (let i = 0; i < candidates.length; i++) {
        if (gst_map.has(candidates[i])) {
            return candidates[i];
        }
    }
    return null;
}

function append_ly(gst) {
    const last = last_gst_token(gst);
    if (last === "i") {
        return replace_last_gst_token(gst, "ie");
    }
    if (last === "i2") {
        return replace_last_gst_token(gst, "ie2");
    }
    if (last === "e2") {
        return gst + "-e2";
    }
    return gst + "-e";
}

function derive_anniversary_gst(word, gst_map) {
    if (!gst_map || !word) {
        return null;
    }

    if (word.startsWith("over") && word.length > 6) {
        const rest = word.slice(4);
        if (gst_map.has(rest)) {
            return "o/" + gst_map.get(rest);
        }
    }
    if (word.startsWith("under") && word.length > 7) {
        const rest = word.slice(5);
        if (gst_map.has(rest)) {
            return "u/" + gst_map.get(rest);
        }
    }

    if (word.endsWith("ingly") && word.length > 6) {
        const ing_word = word.slice(0, -2);
        const ing_gst = gst_map.get(ing_word) || derive_anniversary_gst(ing_word, gst_map);
        if (ing_gst) {
            return append_ly(ing_gst);
        }
    }

    if (word.endsWith("ings") && !word.endsWith("lings") && word.length > 5) {
        const base = find_gst_base(word, "ings", gst_map);
        if (base) {
            return gst_map.get(base) + "/s2";
        }
    }

    if (word.endsWith("ly") && !word.endsWith("ily") && !word.endsWith("ally") && word.length > 4) {
        const base = find_gst_base(word, "ly", gst_map);
        if (base) {
            return append_ly(gst_map.get(base));
        }
    }

    if (word.endsWith("ing") && !word.endsWith("ings") && word.length > 4 && !ing_draw_exceptions.has(word)) {
        const base = find_gst_base(word, "ing", gst_map);
        if (base) {
            return gst_map.get(base) + "-h";
        }
    }

    if (word.endsWith("hood") && word.length > 6) {
        const base = find_gst_base(word, "hood", gst_map);
        if (base) {
            return gst_map.get(base) + "/d";
        }
    }

    if (word.endsWith("ful") && word.length > 4) {
        const base = find_gst_base(word, "ful", gst_map);
        if (base) {
            return gst_map.get(base) + "-f";
        }
    }

    if (word.endsWith("less") && word.length > 5) {
        const base = find_gst_base(word, "less", gst_map);
        if (base) {
            return gst_map.get(base) + "-l";
        }
    }

    if (word.endsWith("ment") && word.length > 5) {
        const base = find_gst_base(word, "ment", gst_map);
        if (base) {
            const gst = gst_map.get(base);
            if (last_gst_token(gst) === "n") {
                return replace_last_gst_token(gst, "mn");
            }
            return gst + "-m";
        }
    }

    if (word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("ings") && word.length > 3) {
        const suffix = word.endsWith("es") ? "es" : "s";
        const base = find_gst_base(word, suffix, gst_map);
        if (base && base !== word) {
            return gst_map.get(base) + "-s";
        }
    }

    return null;
}

function grascii_for_missing_word(word, version, gst_map) {
    if (!gst_map || !word) {
        return null;
    }
    const known = gst_map.get(word);
    if (known) {
        return gst_to_grascii(known);
    }
    if (version !== "ann") {
        return null;
    }
    const derived = derive_anniversary_gst(word, gst_map);
    return derived ? gst_to_grascii(derived) : null;
}
