// PlotPick's dependency-free JavaScript implementation of docs/FEATURES.md.
const SAMPLE = 2000;
const words = text => text.split(" ");
const missingWords = new Set(words("NA N/A NaN nan null NULL None - Infinity -Infinity").concat(""));
const additiveWords = words("sales revenue count total amount qty quantity visits orders units profit cost population spend views clicks downloads signups hours people persons births deaths tickets");
const shareWords = words("share pct percent percentage proportion fraction");
const idWords = words("id uuid guid index idx");
const idSuffixes = new Set(words("no nr number ref reference serial code"));
// A whole number whose name ends like this is a label: "Zone 3", not three of something.
const groupWords = new Set(words("category type group class cluster segment zone team room floor store branch site station region district ward route lane batch lot machine sensor block plot code zip zipcode postcode sex gender"));
// Who or what was measured, more than once in a table of repeated measurements.
const subjectWords = new Set(words("subject subjects patient patients participant participants animal mouse rat donor person child student respondent volunteer individual specimen sample"));
const doseWords = words("dose conc concentration dilution");
const timeWords = words("year yr month week day hour quarter");
const months = new Set(words("jan feb mar apr may jun jul aug sep oct nov dec january february march april june july august september october november december"));
const weekdays = new Set(words("mon tue wed thu fri sat sun monday tuesday wednesday thursday friday saturday sunday"));

const plainNumber = String.raw`[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?`;
const formattedNumber = String.raw`(?:[+-]?[$\u20ac\u00a3]?|[$\u20ac\u00a3][+-])(?:(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.[0-9]*)?|\.[0-9]+)%?`;
const numberPattern = "(?:" + plainNumber + "|" + formattedNumber + ")";
const clock = String.raw`(?:[T ](?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9](?:\.[0-9]+)?)?(?:Z|[+-][0-9]{2}:?[0-9]{2})?)?`;
const isoPattern = "[0-9]{4}(?:" + ["-", "/"].map(separator =>
    separator + "(?:0[1-9]|1[0-2])(?:" + separator + "(?:0[1-9]|[12][0-9]|3[01])" + clock + ")?"
).join("|") + ")";
const day = "(?:0?[1-9]|[12][0-9]|3[01])";
const month = "(?:0?[1-9]|1[0-2])";
const monthWord = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const otherDates = ["/", "\\.", "-"].map(separator =>
    "(?:" + day + separator + month + "|" + month + separator + day + ")" + separator + "[0-9]{4}"
).concat(monthWord + " [0-9]{4}", monthWord + " " + day + ",? [0-9]{4}",
    day + " " + monthWord + " [0-9]{4}", "[0-9]{4}-q[1-4]", "q[1-4] [0-9]{4}");
const datePattern = "(?:" + isoPattern + "|(?:" + otherDates.join("|") + "))";

// Unlike the JavaScript $ anchor, this also rejects a trailing line separator.
const fullMatch = (pattern, flags) => new RegExp("^(?:" + pattern + ")(?![\\s\\S])", flags);
const plainNumberRe = fullMatch(plainNumber);
const numberRe = fullMatch(numberPattern);
const isoRe = fullMatch(isoPattern);
const dateRe = fullMatch(datePattern, "i");
const plainNameRe = fullMatch("[A-Za-z0-9_ ]+");
const trim = text => text.replace(/^[ \t\r\n]+|[ \t\r\n]+(?![\s\S])/g, "");
const finite = value => Number.isFinite(value) ? value : null;
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

function cellHasText(value, name, row) {
    const type = typeof value;
    if (type === "string") return true;
    if (value === null || type === "number" || type === "boolean") return false;
    throw new TypeError("column " + JSON.stringify(name) + ", row " + (row + 1) + ": cell is not a number, string, boolean or null");
}

function columnIndex(name) {
    const index = Number(name) >>> 0;
    return String(index) === name && index < 0xffffffff ? index : Infinity;
}

function readRows(data) {
    const rows = data.length;
    const count = Math.min(rows, SAMPLE);
    const names = [];
    const columns = [];
    const hasText = [];
    const byName = new Map();
    let sample = 0;
    let nextRow = 0;
    for (let i = 0; i < rows; i++) {
        const row = data[i];
        if (!isRecord(row)) throw new TypeError("row " + (i + 1) + " is not an object; data must be columns or a list of rows");
        const sampled = i === nextRow;
        const keys = Object.keys(row);
        for (let j = 0; j < keys.length; j++) {
            const name = keys[j];
            let index = names[j] === name ? j : byName.get(name);
            if (index === undefined) {
                index = names.length;
                byName.set(name, index);
                names.push(name);
                columns.push(Array(count).fill(null));
                hasText.push(false);
            }
            const value = row[name];
            if (cellHasText(value, name, i)) hasText[index] = true;
            if (sampled) columns[index][sample] = value;
        }
        if (sampled) {
            sample++;
            nextRow = Math.floor(sample * rows / count);
        }
    }
    // Object.keys already sorts index keys in each row. Sort the union too.
    if (names.some(name => columnIndex(name) !== Infinity)) {
        const order = names.map((_, i) => i).sort((a, b) => columnIndex(names[a]) - columnIndex(names[b]));
        return {names: order.map(i => names[i]), columns: order.map(i => columns[i]),
            rows, hasText: order.map(i => hasText[i])};
    }
    return {names, columns, rows, hasText};
}

function readTable(data) {
    if (Array.isArray(data)) return readRows(data);
    if (!isRecord(data)) throw new TypeError("data must be an object of columns or a list of row objects");
    const names = Object.keys(data);
    const columns = names.map(name => {
        const column = data[name];
        if (!Array.isArray(column)) throw new TypeError("column " + JSON.stringify(name) + " must be a list of values");
        return column;
    });
    const rows = columns[0]?.length ?? 0;
    if (columns.some(column => column.length !== rows)) throw new RangeError("columns have unequal length");

    const hasText = columns.map((column, index) => {
        let text = false;
        for (let i = 0; i < column.length; i++) {
            if (cellHasText(column[i], names[index], i)) text = true;
        }
        return text;
    });
    const indices = rows > SAMPLE ? Array.from({length: SAMPLE}, (_, i) => Math.floor(i * rows / SAMPLE)) : null;
    return {names, columns: indices ? columns.map(column => indices.map(index => column[index])) : columns, rows, hasText};
}

function countValues(values) {
    const counts = new Map();
    for (const value of values) {
        if (value !== null) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return counts;
}

function asText(value) {
    return typeof value === "number" ? String(value) : value;
}

function clean(column) {
    if (column.some(value => typeof value === "number") &&
        column.every(value => value === null || typeof value === "number")) {
        return {values: column.map(finite), kind: "number"};
    }

    const cells = column.map(value => {
        if (value === null) return null;
        if (typeof value === "number") return finite(value);
        if (typeof value === "boolean") return String(value);
        const text = trim(value);
        return missingWords.has(text) ? null : text;
    });
    const counts = countValues(cells);
    if (!counts.size) return {values: cells, kind: "empty"};
    const strings = [...counts.keys()].filter(value => typeof value === "string");
    const total = cells.reduce((sum, value) => sum + (value !== null), 0);
    if (strings.length === counts.size && strings.every(value => dateRe.test(value))) {
        return {values: cells, kind: strings.every(value => isoRe.test(value)) ? "date" : "other_date"};
    }

    const numbers = new Map();
    const allowFormatting = !strings.some(value => value.includes("\0"));
    let percent = false;
    let hits = 0;
    for (const [value, count] of counts) {
        let parsed = null;
        if (typeof value === "number") parsed = value;
        else if (plainNumberRe.test(value)) parsed = finite(Number(value));
        else if (allowFormatting && numberRe.test(value)) {
            parsed = finite(Number(value.replace(/[$€£,%]/g, "")));
        }
        if (parsed === null) continue;
        numbers.set(value, parsed);
        hits += count;
        if (typeof value === "string" && value.endsWith("%")) percent = true;
    }
    if (hits * 20 >= total * 19) {
        return {values: cells.map(value => numbers.get(value) ?? null), kind: "number", percent};
    }

    const dates = new Set(strings.filter(value => dateRe.test(value)));
    let dateHits = 0;
    for (const date of dates) dateHits += counts.get(date);
    if (dateHits * 20 >= total * 19) {
        return {values: cells.map(value => dates.has(value) ? value : null),
            kind: [...dates].every(value => isoRe.test(value)) ? "date" : "other_date"};
    }
    return {values: cells.map(asText), kind: "string"};
}

// All values of a profiled column, read the way its sample was; null where one is missing.
function everyValue(data, {name, numeric, dates, verbatim}) {
    const raw = Array.isArray(data) ? data.map(row => row[name] ?? null) : data[name];
    if (verbatim) return raw;
    const cells = raw.map(value => {
        if (value === null) return null;
        if (typeof value === "number") return finite(value);
        if (typeof value === "boolean") return String(value);
        const text = trim(value);
        return missingWords.has(text) ? null : text;
    });
    if (numeric) {
        const allowFormatting = !cells.some(value => typeof value === "string" && value.includes("\0"));
        return cells.map(value => {
            if (typeof value !== "string") return value;
            if (plainNumberRe.test(value)) return finite(Number(value));
            return allowFormatting && numberRe.test(value) ? finite(Number(value.replace(/[$€£,%]/g, ""))) : null;
        });
    }
    if (dates) return cells.map(value => typeof value === "string" && dateRe.test(value) ? value : null);
    return cells.map(asText);
}

// How many different present cells the raw column has.
function spellings(column) {
    const seen = new Set(column);
    seen.delete(null);
    return seen.size;
}

// Whether someone laid these numbers out, like ages 0, 5, 10 or steps 1 to 20: evenly
// spaced, and either rising or falling from row to row or occurring equally often.
function isAxis(values, uniques, sampled) {
    const distinct = uniques.size;
    let order = values;
    if (values.length === distinct) {
        if (distinct < 4) return false;
    } else {
        if (distinct < 3 || distinct > 60) return false;
        const times = countValues([...countValues(values).values()]);
        if (Math.max(...times.values()) * 10 < distinct * 9) return false;
        order = [...uniques].sort((a, b) => a - b);
    }
    const sign = order[1] > order[0] ? 1 : -1;
    let low = (order[1] - order[0]) * sign;
    let high = low;
    const most = sampled ? 2.001 : 1.001; // a sample of 1, 2, 3 skips some
    for (let i = 1; i < order.length; i++) {
        const gap = (order[i] - order[i - 1]) * sign;
        low = Math.min(low, gap);
        high = Math.max(high, gap);
        if (low <= 0 || high > low * most) return false;
    }
    return true;
}

// `verbatim` marks groups that must stay as they are, like an R factor with the levels "1" and "None".
function profile(name, column, sampled, hasText, verbatim = false) {
    const {values, kind, percent} = verbatim ? {values: column, kind: "string"} : clean(column);
    const present = values.filter(value => value !== null);
    const uniques = new Set(present);
    const distinct = uniques.size;
    const count = present.length;
    const nameWords = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().match(/[a-z]+/g) ?? [];
    const hints = new Set(nameWords);
    const hinted = group => group.some(word => hints.has(word));
    const facts = {
        name, values, present: count, distinct, distinctRatio: count ? distinct / count : 0,
        missing: values.length ? 1 - count / values.length : 0,
        integer: false, nonneg: false, ordered: false, vega: "nominal", sampled,
        additive: !percent && hinted(additiveWords), share: hinted(shareWords), discrete: false,
        axis: false, counter: false, convert: null, numeric: false,
        dates: kind === "date" || kind === "other_date", log: null, subject: false, words: nameWords, order: null, verbatim,
    };
    if (!count) return {...facts, kind: "empty"};
    if (kind === "number") {
        let low = Infinity;
        let high = -Infinity;
        let integer = true;
        for (const value of uniques) {
            low = Math.min(low, value);
            high = Math.max(high, value);
            integer &&= Number.isInteger(value);
        }
        Object.assign(facts, {integer, nonneg: low >= 0, kind, vega: "quantitative", numeric: true});
        if (integer && distinct === count && count > 1 &&
            (hinted(idWords) || !name.trim() || name.startsWith("Unnamed") ||
             (count >= 20 && idSuffixes.has(nameWords.at(-1))))) {
            facts.kind = "id";
        } else if (integer && (
            (low >= 1800 && high <= 2200 && (hinted(["year", "yr"]) ||
                (distinct >= 3 && distinct === count && high - low === distinct - 1 &&
                 low >= 1900 && high <= 2100 && present.every((value, i) => i === 0 || value > present[i - 1])))) ||
            (hinted(timeWords) && !hinted(additiveWords) && low >= 0 && high <= 366)
        )) {
            // Days 0, 7 and 28 must not stand at equal distances.
            const steps = [...uniques].sort((a, b) => a - b);
            const even = distinct < 3 || steps.every((value, i) => i === 0 || value - steps[i - 1] === steps[1] - steps[0]);
            Object.assign(facts, {kind: "time", vega: even ? "ordinal" : "quantitative", ordered: true});
        } else if (integer && hinted(["replicate", "rep", "repeat", "well"])) {
            facts.kind = "id";
        } else if (integer && (groupWords.has(nameWords.at(-1)) || subjectWords.has(nameWords.at(-1)) ||
                               nameWords.at(-1) === "id")) {
            const many = distinct > 50 && distinct * 2 > count;
            Object.assign(facts, {kind: many ? "id" : "category", vega: "nominal", additive: false,
                subject: namesOne(nameWords)});
        } else {
            facts.discrete = integer && distinct <= 10 && count >= 2 * distinct;
            if (!facts.additive && !facts.share) {
                facts.axis = isAxis(present, uniques, sampled);
                if (hinted(doseWords) && low >= 0 && distinct >= 3) {
                    // Doses rise in jumps, and the smallest is often none at all.
                    facts.axis = true;
                    let least = Infinity;
                    for (const value of uniques) if (value > 0) least = Math.min(least, value);
                    if (high >= 50 * least) facts.log = low === 0 ? least : true;
                }
            }
            // 1, 2, 3 beside other columns often only numbers the rows.
            facts.counter = facts.axis && integer && distinct === count && (low === 0 || low === 1);
        }
        // Vega reads "" as 0, takes "7" and 7 for two groups, puts "10" before "9" and
        // adds "1" and "2" to "12".
        if (hasText) facts.convert = kind;
        return facts;
    }
    // Cells that count as one group here must be drawn as one, and missing ones not at all.
    if (facts.missing || sampled || spellings(column) > distinct) facts.convert = kind;
    if (kind === "date" || kind === "other_date") {
        return {...facts, kind: "time", vega: kind === "date" ? "temporal" : "ordinal", ordered: true};
    }
    const lowered = [...uniques].map(value => value.toLowerCase());
    if (distinct > 1 && lowered.every(value => months.has(value))) {
        return {...facts, kind: "time", vega: "ordinal", ordered: true};
    }
    facts.ordered = distinct > 1 && lowered.every(value => weekdays.has(value));
    const meanLength = present.reduce((length, value) => {
        for (const character of value) length++;
        return length;
    }, 0) / count;
    if (!facts.ordered && distinct > 1 && distinct <= 50) facts.order = naturalOrder(uniques);
    facts.subject = namesOne(nameWords);
    if (hinted(["replicate", "well"])) facts.kind = "id";
    else if (hinted(idWords) && distinct === count && count > 1) facts.kind = "id";
    else if (meanLength > 30 || (distinct > 50 && distinct * 2 > count)) facts.kind = "text";
    else facts.kind = "category";
    return facts;
}

function nameFields(column, taken) {
    const {name} = column;
    const plain = plainNameRe.test(name);
    if (!plain && column.numeric) column.convert = "number";
    function unique(suffix) {
        let field = name.replace(/[^A-Za-z0-9_ ]/gu, "_") + suffix;
        while (taken.has(field)) field += "_";
        taken.add(field);
        return field;
    }
    if (column.convert === "number") column.as = unique("_number");
    else if (column.vega === "temporal") {
        column.as = unique("_date");
        column.label = plain && !column.convert ? name : unique("_text");
    } else if (!plain || column.convert) column.as = unique("_field");
}

// What a column is for in a scientific table, told from its name and values: see plotpick/roles.py.
const namesOne = nameWords => nameWords.some(word => word === "id" || subjectWords.has(word));
const lowWords = words("lower low lo lcl lci ll lwr llci cilow cilower ymin min minimum");
const highWords = words("upper high hi ucl uci ul upr ulci cihigh ciupper ymax max maximum");
const spreadWords = words("se sem stderr sd stdev stddev std moe");
const ratioWords = words("hr or rr ratio odds hazard");
const durationWords = words("time days months weeks years duration followup survival os pfs dfs tte futime");
const machineTime = words("ms msec s sec secs seconds millis us ns");
const eventWords = words("status event death dead died deceased relapse relapsed progressed recurrence censor censored fustat vital");
const happened = new Set(words("true yes y dead died death deceased event relapse relapsed progressed progression recurrence recurred"));
const pValues = new Set(words("p pvalue pval padj pvalueadj pvaladj adjpval adjpvalue adjustedpvalue fdr qvalue qval"));
const has = (column, group) => group.some(word => column.words.includes(word));

// Where a group stands among others: the control first, low before high, before and after.
const places = new Map([
    "before pre baseline control controls ctrl vehicle placebo untreated sham wt wildtype none never reference",
    "low mild small minor young slow light former underweight",
    "medium moderate mid middle normal during average",
    "high severe large major old fast heavy current overweight",
    "critical extreme obese after post followup",
].flatMap((group, place) => words(group).map(word => [word, place])));
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

// The groups in their natural order, or null when that is the order of the alphabet.
function naturalOrder(values) {
    const plain = [...values].sort(compare);
    const keys = new Map(plain.map(text => {
        const known = (text.toLowerCase().match(/[a-z]+/g) ?? []).find(word => places.has(word));
        const [, start, number, end] = /^([^0-9]*)([0-9]+(?:\.[0-9]+)?)([\s\S]*)$/.exec(text) ?? [text, text, -1, ""];
        return [text, [known === undefined ? 2.5 : places.get(known), start, Number(number), end]];
    }));
    const placed = [...plain].sort((a, b) => {
        const [one, two] = [keys.get(a), keys.get(b)];
        for (let i = 0; i < one.length; i++) {
            const order = compare(one[i], two[i]);
            if (order) return order;
        }
        return 0;
    });
    return placed.some((text, i) => text !== plain[i]) ? placed : null;
}

// The value that says the event happened, or null when the column does not record one.
function eventValue(column) {
    if (!has(column, eventWords) || column.distinct !== 2) return null;
    const values = [...new Set(column.values)].filter(value => value !== null);
    let yes;
    if (column.numeric) {
        const [low, high] = values.sort((a, b) => a - b);
        if (high !== low + 1 || (low !== 0 && low !== 1)) return null;
        yes = high;
    } else {
        const known = values.filter(value => happened.has(value.toLowerCase()));
        if (known.length !== 1) return null;
        yes = known[0];
    }
    return has(column, ["censor", "censored"]) ? values.find(value => value !== yes) : yes;
}

const isDuration = column => column.numeric && column.nonneg && has(column, durationWords) && !has(column, machineTime);
const isFoldChange = column => column.kind === "number" && (
    (has(column, ["log"]) && (has(column, ["fc"]) || (has(column, ["fold"]) && has(column, ["change"])))) ||
    has(column, ["lfc", "logfc"]));
const isAdjusted = column => !["p", "pvalue", "pval"].includes(column.words.join(""));
const isPValue = column => column.kind === "number" && pValues.has(column.words.join("")) && column.nonneg &&
    column.values.every(value => value === null || value <= 1);

// The estimate of a table of results with its error bars, two limits or one spread, or null.
function givenError(numbers) {
    if (numbers.some(column => has(column, ["open", "close"]))) return null; // prices of a day
    const lows = numbers.filter(column => has(column, lowWords) && !has(column, highWords));
    const highs = numbers.filter(column => has(column, highWords) && !has(column, lowWords));
    const spreads = numbers.filter(column => column.nonneg && (has(column, spreadWords) ||
        (has(column, ["error", "err"]) && has(column, ["standard", "std", "margin", "bar"]))));
    const helpers = [...lows, ...highs, ...spreads];
    // An error may be the same everywhere. An estimate seldom is, but the number of rows often.
    let rest = numbers.filter(column => !helpers.includes(column) && !column.axis);
    if (rest.some(column => column.distinct > 1)) rest = rest.filter(column => column.distinct > 1);
    for (let i = 0; i < Math.min(lows.length, highs.length); i++) {
        const [low, high] = [lows[i], highs[i]];
        for (const value of rest) {
            let rows = 0;
            const between = value.values.every((middle, row) => {
                const [a, b] = [low.values[row], high.values[row]];
                if (a === null || middle === null || b === null) return true;
                rows++;
                return a <= middle && middle <= b;
            });
            if (between && rows > 1) return {value, low, high, spread: null, helpers};
        }
    }
    if (!rest.length || !spreads.length) return null;
    // The spread follows its estimate.
    const before = rest.filter(column => numbers.indexOf(column) < numbers.indexOf(spreads[0]));
    return {value: before.length ? before.at(-1) : rest[0], low: null, high: null, spread: spreads[0], helpers};
}

class Table {
    constructor(columns, rows, error) {
        this.error = error;
        this.columns = columns;
        this.rows = rows;
        this.sampled = rows > SAMPLE;
        this.numbers = columns.filter(column => column.kind === "number" && column.distinct > 1);
        this.times = columns.filter(column => column.kind === "time" && column.distinct > 1);
        this.categories = columns.filter(column => column.kind === "category" && column.distinct > 1);
        this.pairs = new Map();
        this.dates = new Map();
        this.orders = new Map();
    }

    // Whether two groups of 3 or more share their names, like actual and predicted.
    matched(a, b) {
        const [few, many] = [a, b].map(column => new Set(column.values.filter(value => value !== null)))
            .sort((one, two) => one.size - two.size);
        return few.size >= 3 && [...few].every(value => many.has(value));
    }

    // {unit: how many the dates fall in}, or null for a column that is not whole ISO dates.
    units(time) {
        if (!this.dates.has(time)) {
            let found = null;
            if (time.vega === "temporal") {
                const dates = [...new Set(time.values.filter(value => value !== null).map(value => value.slice(0, 10)))];
                const count = length => new Set(dates.map(date => date.slice(0, length))).size;
                if (dates.every(date => date.length === 10)) found = {day: count(10), month: count(7), year: count(4)};
            }
            this.dates.set(time, found);
        }
        return this.dates.get(time);
    }

    // Whether the number jumps from one date to the next instead of moving along.
    jumpy(time, number) {
        const dates = time.values;
        if (!this.orders.has(time)) {
            this.orders.set(time, [...dates.keys()].filter(i => dates[i] !== null)
                .sort((i, j) => dates[i] < dates[j] ? -1 : dates[i] > dates[j] ? 1 : 0));
        }
        const values = []; // the mean of each date
        let date = null;
        let total = 0;
        let count = 0;
        for (const i of this.orders.get(time)) {
            if (number.values[i] === null) continue;
            if (dates[i] !== date) {
                if (count) values.push(total / count);
                date = dates[i];
                total = 0;
                count = 0;
            }
            total += number.values[i];
            count++;
        }
        if (count) values.push(total / count);
        let mean = 0;
        for (const value of values) mean += value / values.length;
        let spread = 0;
        let steps = 0;
        let last = values[0];
        for (const value of values) {
            spread += (value - mean) * (value - mean);
            steps += (value - last) * (value - last);
            last = value;
        }
        return steps > spread;
    }

    groups(first, second) {
        if (!second) return [first.present, first.distinct];
        if (!this.pairs.has(first)) this.pairs.set(first, new Map());
        const cache = this.pairs.get(first);
        if (!cache.has(second)) {
            const groups = new Map();
            let rows = 0;
            let distinct = 0;
            for (let i = 0; i < first.values.length; i++) {
                const a = first.values[i];
                const b = second.values[i];
                if (a === null || b === null) continue;
                rows++;
                if (!groups.has(a)) groups.set(a, new Set());
                const values = groups.get(a);
                if (!values.has(b)) {
                    values.add(b);
                    distinct++;
                }
            }
            cache.set(second, [rows, distinct]);
        }
        return cache.get(second);
    }
}

function candidate(chart, options = {}) {
    return {chart, x: null, y: null, color: null, aggregate: null, value: null,
        rank: 0, rpg: 1, coverage: 0, alone: false, measured: false, unit: null, jumpy: false,
        matched: false, labelled: false, size: null, group: null, low: null, high: null, spread: null,
        error: null, event: null, fit: null, subjects: false, dated: false, ...options};
}

// The unit for counting rows by date.
function countUnit(units) {
    if (!units) return null;
    if (units.day <= 31 || units.month < 3) return "day";
    return units.month <= 36 ? "month" : "year";
}

// The categories to group by: the names of single subjects come last, and only when they are few.
function groupsOf({categories}) {
    const groups = categories.filter(column => !column.subject);
    if (!groups.some(column => column.present > column.distinct)) return categories;
    return [...groups, ...categories.filter(column => column.subject && column.distinct <= 12)];
}

// Charts that show the values of `y` in each group of `x`, or their mean with its error.
function addSpreads({error}, x, y, rank, out) {
    const rpg = x.present / x.distinct;
    if (rpg < 3 || x.distinct > 30) return;
    out.push(candidate("strip", {x, y, value: y, rank, rpg, error}));
    if (error) out.push(candidate("interval", {x, y, value: y, rank, rpg, aggregate: "mean", error}));
    if (rpg >= 20 && x.distinct <= 12 && y.distinct > 10) out.push(candidate("violin", {x, y, value: y, rank, rpg}));
}

// Charts that belong to one kind of study, which the names of the columns give away.
function addSpecial(table, categories, out) {
    const x = table.columns.find(column => (column.kind === "number" || column.kind === "time") && isDuration(column));
    const y = table.columns.find(column => eventValue(column) !== null);
    if (x && y && table.rows >= 10) {
        const event = eventValue(y);
        const error = table.error ? "ci95" : null;
        out.push(candidate("survival", {x, y, event, error}));
        for (const [rank, color] of categories.filter(column => column !== y).entries()) {
            if (color.distinct <= 6 && color.present >= 5 * color.distinct) {
                out.push(candidate("survival", {x, y, event, color, rank, error}));
            }
        }
    }
    const change = table.numbers.find(isFoldChange);
    const chances = table.numbers.filter(isPValue);
    if (change && table.rows >= 20) {
        const sorted = [...chances.filter(isAdjusted), ...chances.filter(column => !isAdjusted(column))];
        for (const [rank, chance] of sorted.slice(0, 2).entries()) {
            out.push(candidate("volcano", {x: change, y: chance, rank}));
        }
    }
}

// The estimates of a table of results, with the error bars it holds.
function addGiven(table, {value, low, high, spread}, along, categories, out) {
    const bars = {y: value, value, low, high, spread, error: "given"};
    const oneRowEach = (...dims) => {
        const [rows, groups] = table.groups(...dims);
        return rows === groups && !table.sampled;
    };
    for (const [i, x] of along.entries()) {
        if (oneRowEach(x)) out.push(candidate("line", {x, rank: i, ...bars}));
        for (const [ci, color] of categories.entries()) {
            if (color.distinct <= 8 && oneRowEach(x, color)) {
                out.push(candidate("line", {x, color, rank: i + ci, coverage: 1, ...bars}));
            }
        }
    }
    for (const [i, x] of categories.entries()) {
        if (oneRowEach(x)) for (const chart of ["interval", "bar"]) out.push(candidate(chart, {x, rank: i, ...bars}));
        for (const [j, color] of categories.entries()) {
            const wider = x.distinct > color.distinct || (x.distinct === color.distinct && i < j);
            if (color !== x && wider && color.distinct <= 8 && oneRowEach(x, color)) {
                for (const chart of ["interval", "grouped_bar"]) {
                    out.push(candidate(chart, {x, color, rank: i + j - 1, coverage: 1, ...bars}));
                }
            }
        }
    }
}

// A line for each subject that was measured once under each of a few conditions.
function addPaired(table, numbers, conditions, out) {
    const group = table.columns.find(column => column.subject && column.distinct >= 3 && column.distinct <= 100 &&
        column.present > column.distinct);
    if (!group) return;
    const steps = conditions.filter(column => column !== group && column.distinct >= 2 &&
        column.distinct <= (column.axis || column.kind === "time" ? 30 : 6));
    for (const [ci, x] of steps.entries()) {
        const [rows, groups] = table.groups(group, x);
        const coverage = groups / (group.distinct * x.distinct);
        if (rows !== groups || coverage < 0.6) continue;
        for (const [ni, y] of numbers.entries()) {
            if (y !== group) out.push(candidate("paired", {x, y, group, value: y, rank: ci + ni, coverage}));
        }
    }
}

function candidates(table) {
    const out = [];
    if (table.rows >= 2) addCandidates(table, out);
    const subjects = table.columns.some(column => column.subject && column.present > column.distinct);
    const dated = table.times.some(column => column.distinct === column.present);
    for (const choice of out) {
        Object.assign(choice, {subjects, dated});
        if (!choice.value && table.columns.length === 2 && ["grouped_bar", "stacked_bar"].includes(choice.chart)) {
            choice.alone = true;
        }
    }
    out.push(candidate("table"));
    return out;
}

function addCandidates(table, out) {
    const given = givenError(table.columns.filter(column => column.kind === "number"));
    const pool = given ? table.numbers.filter(column => !given.helpers.includes(column)) : table.numbers;
    // An axis is what the measures are drawn along. With no measure it counts as one.
    let numbers = pool.filter(column => !column.axis);
    if (!numbers.length) numbers = pool;
    if (numbers.some(column => has(column, ["open"]))) {
        // The price that counts for a day is the last one.
        const close = column => has(column, ["close"]);
        numbers = [...numbers.filter(close), ...numbers.filter(column => !close(column))];
    }
    numbers = numbers.slice(0, 3);
    const axes = pool.filter(column => column.axis && !numbers.includes(column)).slice(0, 1);
    const times = table.times.slice(0, 2);
    const categories = groupsOf(table).slice(0, 3);
    const discrete = numbers.find(column => column.discrete);
    const dimensions = discrete ? [...categories, discrete] : categories;

    function grouped(chart, value, dims, rank, slots) {
        const [rows, groups] = table.groups(...dims);
        if (!groups) return;
        const aggregate = !value ? "count" :
            slots.unit || rows > groups || table.sampled ? (value.additive ? "sum" : "mean") : null;
        const coverage = dims.length === 2 ? groups / (dims[0].distinct * dims[1].distinct) : 0;
        const rpg = rows / groups;
        // Means of repeated measurements come with an error bar.
        const repeated = aggregate === "mean" && !slots.unit && rpg >= 3;
        const error = repeated && ["bar", "grouped_bar", "line"].includes(chart) ? table.error : null;
        out.push(candidate(chart, {...slots, aggregate, value, rank, rpg, coverage, error}));
    }

    addSpecial(table, categories, out);
    if (given) addGiven(table, given, [...times, ...axes], categories, out);
    addPaired(table, numbers, [...categories, ...times, ...axes], out);

    for (const [ti, x] of [...times, ...axes].entries()) {
        const few = x.axis ? 30 : 12;
        // Rows with a date or a name of their own are not told apart by the axis.
        const labelled = x.axis && (times.length > 0 || (x.counter && categories.length > 0));
        for (const [ni, y] of numbers.entries()) {
            const rank = ti + ni;
            const units = x.axis ? null : table.units(x);
            const jumpy = units !== null && units.day > 60 && units.month >= 4 && table.jumpy(x, y);
            for (const chart of ["line", "area"]) {
                grouped(chart, y, [x], rank, {x, y, jumpy, labelled});
                if (jumpy) grouped(chart, y, [x], rank, {x, y, unit: "month"});
                for (const [ci, color] of [...categories, ...times.slice(ti + 1)].entries()) {
                    if (color.distinct <= 12) grouped(chart, y, [x, color], rank + ci, {x, y, color, labelled});
                }
            }
            if (x.distinct <= 30) grouped("bar", y, [x], rank, {x, y, labelled});
            else if (jumpy && units.month <= 60) grouped("bar", y, [x], rank, {x, y, unit: "month"});
            if (x.axis && x.distinct <= 30 && x.present >= 5 * x.distinct) {
                out.push(candidate("box", {x, y, value: y, rank, rpg: x.present / x.distinct}));
            }
            if (x.axis) addSpreads(table, x, y, rank, out);
            for (const [ci, color] of categories.entries()) {
                grouped("heatmap", y, [x, color], rank + ci, {x, y: color, color: y});
                if (x.distinct <= few && color.distinct <= 12) {
                    for (const chart of ["grouped_bar", "stacked_bar"]) {
                        grouped(chart, y, [x, color], rank + ci, {x, y, color});
                    }
                }
            }
        }
        if (!table.numbers.length) {
            // Events: how many there were, and when.
            const unit = countUnit(table.units(x));
            if (unit || x.present > x.distinct) {
                grouped("bar", null, [x], ti, {x, unit});
                for (const [ci, color] of categories.entries()) {
                    if (color.distinct <= 12) grouped("stacked_bar", null, [x, color], ti + ci, {x, color, unit});
                }
            }
        }
    }

    for (const [ci, x] of dimensions.entries()) {
        const others = numbers.filter(column => column !== x);
        if (x.present > x.distinct) {
            grouped("bar", null, [x], ci, {x, measured: others.some(column => !column.discrete && !column.axis)});
            if (x.distinct <= 8) grouped("pie", null, [x], ci, {color: x});
        }
        for (const [ni, y] of others.entries()) {
            const rank = ci + ni;
            grouped("bar", y, [x], rank, {x, y});
            if (x.distinct <= 8 && y.nonneg) grouped("pie", y, [x], rank, {y, color: x});
            if (x.distinct <= 30 && x.present >= 5 * x.distinct) {
                out.push(candidate("box", {x, y, value: y, rank, rpg: x.present / x.distinct}));
            }
            addSpreads(table, x, y, rank, out);
        }
    }

    for (const [i, a] of categories.entries()) {
        for (let j = i + 1; j < categories.length; j++) {
            const b = categories[j];
            const [x, color] = b.distinct > a.distinct ? [b, a] : [a, b];
            const matched = table.matched(x, color);
            for (const [ni, y] of (numbers.length ? numbers : [null]).entries()) {
                const rank = i + j - 1 + ni;
                if (color.distinct <= 12) {
                    for (const chart of ["grouped_bar", "stacked_bar"]) {
                        grouped(chart, y, [x, color], rank, {x, y, color});
                    }
                }
                grouped("heatmap", y, [x, color], rank, {x, y: color, color: y, matched});
                const [rows, groups] = table.groups(x, color);
                if (y && x.distinct <= 12 && color.distinct <= 6 && rows >= 3 * groups) {
                    const shown = {x, y, color, value: y, rank, rpg: rows / groups};
                    out.push(candidate("strip", {...shown, error: table.error}));
                    if (rows >= 5 * groups) out.push(candidate("box", shown));
                }
            }
        }
    }

    for (const [ni, x] of numbers.entries()) {
        const alone = table.numbers.length === 1 && !table.times.length && !table.categories.length;
        out.push(candidate("histogram", {x, aggregate: "count", value: x, rank: ni, rpg: x.present, alone}));
        if (x.present >= 5) out.push(candidate("box", {y: x, value: x, rank: ni, rpg: x.present}));
        if (x.present >= 30 && x.distinct > 10) {
            for (const chart of ["density", "ecdf"]) out.push(candidate(chart, {x, value: x, rank: ni, alone}));
            for (const [ci, color] of categories.entries()) {
                if (color.distinct > 6 || color.present < 20 * color.distinct) continue;
                for (const chart of ["density", "ecdf"]) out.push(candidate(chart, {x, value: x, color, rank: ni + ci}));
            }
        }
    }
    const points = [...axes, ...numbers];
    for (const [ni, x] of points.entries()) {
        for (let mi = ni + 1; mi < points.length; mi++) {
            const y = points[mi];
            const [rows] = table.groups(x, y);
            if (rows < 2) continue;
            const rank = ni + mi - 1;
            out.push(candidate("scatter", {x, y, rank}));
            for (const [ci, color] of categories.entries()) {
                if (color.distinct <= 8) out.push(candidate("scatter", {x, y, color, rank: rank + ci}));
            }
        }
    }
    const sizes = numbers.filter(column => column.nonneg && !column.discrete);
    if (numbers.length === 3 && !axes.length && sizes.length && numbers[0].present >= 8) {
        // The size shows an amount best; without one, the last column.
        const size = sizes.findLast(column => column.additive) ?? sizes.at(-1);
        const [x, y] = numbers.filter(column => column !== size);
        const alone = table.numbers.length === 3;
        out.push(candidate("bubble", {x, y, size, alone}));
        for (const [rank, color] of categories.entries()) {
            if (color.distinct <= 8) out.push(candidate("bubble", {x, y, size, color, rank, alone}));
        }
    }
}

const goals = new Map([
    ["compare", ["bar", "grouped_bar", "stacked_bar", "box", "heatmap", "strip", "interval", "violin", "paired", "survival"]],
    ["trend", ["line", "area", "survival", "paired"]],
    ["distribution", ["histogram", "box", "density", "ecdf", "violin", "strip"]],
    ["relationship", ["scatter", "heatmap", "bubble", "volcano"]],
    ["share", ["pie", "stacked_bar"]],
]);

function ruleScore({chart, x, y, color, value, aggregate, rank, rpg, coverage, alone, measured,
    unit, jumpy, matched, labelled, error, size, subjects, dated}, goal, only) {
    if (chart === "table") return only ? 1 : 0.05;
    const timeX = x?.kind === "time";
    const axisX = x?.axis ?? false;
    const given = error === "given";
    // The mean of 3 or more values at each step, which can carry a band.
    const replicated = aggregate === "mean" && rpg >= 3;
    let score;
    switch (chart) {
        case "line":
            if (given) score = 0.91;
            else if (color) {
                score = axisX && rpg >= 5 && !x.log ? 0.8 : (color.distinct <= 8 ? 0.87 : 0.7);
                if (replicated && subjects) score = 0.92; // the mean course of each group of subjects
            } else if (unit) score = 0.86;
            else if (rpg > 1.5) {
                if (axisX && x.log) score = 0.86;
                else if (axisX && value.additive && rpg < 5) score = 0.8;
                else if (replicated) score = timeX || rpg < 5 ? 0.8 : 0.72;
                else score = 0.62;
            }
            else score = 0.84;
            if (jumpy) score -= 0.1;
            if (labelled) score -= 0.15;
            // Two points and a group for each line show who went up and who went down.
            if (x.distinct < 3) score -= color && coverage >= 0.6 ? 0.08 : 0.3;
            break;
        case "area":
            score = color ? 0.5 : (rpg > 1.5 ? 0.45 : 0.64);
            if (jumpy || unit || labelled) score -= 0.1;
            if (value && !value.nonneg) score -= 0.2;
            if (x.distinct < 3) score -= 0.3;
            break;
        case "bar":
            if (given) score = 0.8;
            else if (!value) score = measured ? 0.65 : 0.8;
            else if (timeX) score = unit ? 0.72 : 0.58;
            // Totals of the rows that share a step, such as people of one age.
            else if (axisX) score = labelled ? 0.55 : (value.additive && rpg > 1 && rpg < 5 ? 0.87 : 0.6);
            else if (replicated) score = 0.6;
            else score = aggregate ? 0.79 : 0.82;
            if (!unit && x.distinct > 50) score -= 0.35;
            else if (!unit && x.distinct > 30) score -= 0.1;
            break;
        case "grouped_bar":
            if (given) score = 0.86;
            else if (timeX) score = 0.55;
            else if (alone) score = 0.82; // two groupings and nothing else
            else score = aggregate === null && coverage >= 0.6 ? 0.85 : 0.78;
            if (color.distinct > 6 || x.distinct > 15) score -= 0.2;
            break;
        case "stacked_bar":
            score = !value || value.additive ? 0.7 : 0.55;
            if (timeX) score = value ? score - 0.15 : 0.83;
            else if (axisX && value.additive) score = 0.84;
            if (color.distinct > 8 || (x.distinct > 30 && !unit)) score -= 0.2;
            break;
        case "heatmap":
            score = x.distinct >= 5 && y.distinct >= 5 ? (coverage >= 0.6 ? 0.89 : 0.68) : 0.55;
            if (!value && score > 0.75) score = 0.75;
            if (matched) score = 0.9;
            if (timeX && x.distinct >= 3 && y.distinct <= 8 && score > 0.8) score = 0.8;
            break;
        case "scatter":
            score = x.present < 8 ? 0.7 : 0.85;
            if (x.discrete || y.discrete) score = 0.7; // the points pile up in a few strips
            else if (x.axis) score -= 0.05;
            if (color) score += 0.01;
            if (dated) score -= 0.03; // what happened over time comes first
            break;
        case "histogram":
            score = x.present >= 8 ? 0.8 : 0.4;
            if (!alone) score -= 0.25;
            if (x.distinct < 5 || x.axis) score -= 0.2;
            break;
        case "box":
            score = !x ? 0.45 : color ? 0.77 : (x.distinct <= 15 ? 0.74 : 0.6);
            if (value.axis) score -= 0.3;
            else if (value.discrete) score -= 0.1;
            break;
        case "strip":
            // Few values are best shown one by one.
            score = rpg < 20 ? 0.77 : 0.6;
            if (color) score += 0.02;
            if (value.additive) score -= 0.1;
            if (x.distinct > 15 || value.discrete || value.axis) score -= 0.2;
            break;
        case "violin":
            score = x.distinct <= 8 ? 0.7 : 0.55;
            break;
        case "interval":
            score = given ? 0.92 : 0.62;
            break;
        case "density":
            score = alone || color ? 0.66 : 0.45;
            break;
        case "ecdf":
            score = alone || color ? 0.4 : 0.25;
            break;
        case "bubble":
            // The area of a dot shows an amount, such as a population.
            score = !alone ? 0.6 : size.additive ? 0.88 : 0.8;
            if (color) score += 0.01;
            break;
        case "paired":
            score = 0.9;
            break;
        case "survival":
        case "volcano":
            score = color ? 0.97 : 0.95;
            break;
        case "pie":
            if (!value) score = color.distinct <= 6 ? 0.5 : 0.3;
            else {
                score = color.distinct <= 6 ? 0.45 : 0.3;
                if (value.share) score += 0.27;
                else if (aggregate === "mean") score -= 0.2;
            }
            break;
    }
    if (["grouped_bar", "stacked_bar", "heatmap"].includes(chart) &&
        [x, y, color].some(column => column?.subject && column.present > column.distinct)) {
        score -= 0.15; // a line for each subject shows more
    }
    const group = x ?? color;
    if (group?.kind === "number" && !group.axis) {
        if (chart === "bar" || chart === "pie") score -= 0.15;
        else if (["box", "strip", "violin"].includes(chart)) score -= 0.02;
    }
    score -= 0.01 * rank;
    if (goal !== null) score = (score + (goals.get(goal).includes(chart) ? 0.2 : 0)) / 1.2;
    return Math.max(0, score);
}

const charts = words("bar grouped_bar stacked_bar line area scatter histogram box heatmap pie violin strip density ecdf interval paired bubble survival volcano table");
const goalNames = [...goals.keys()];
const slots = ["x", "y", "color"];
const allSlots = [...slots, "size", "group", "low", "high", "spread"];
const slotFacts = words("present is_number is_time is_category distinct_log distinct_ratio missing ordered integer nonneg additive share");
const aggregates = ["count", "sum", "mean"];
const featureNames = [
    ...charts.map(chart => "chart_" + chart),
    "goal_none", ...goalNames.map(goal => "goal_" + goal),
    ...words("goal_match rows_log columns numbers times categories"),
    ...slots.flatMap(slot => slotFacts.map(fact => slot + "_" + fact)),
    ...aggregates.map(aggregate => "aggregate_" + aggregate),
    ...words("rows_per_group_log coverage column_rank rules_score"),
];

function slotFeatures(column) {
    if (!column) return Array(slotFacts.length).fill(0);
    const {kind, distinct, distinctRatio, missing, ordered, integer, nonneg, additive, share} = column;
    return [1, kind === "number", kind === "time", kind === "category", Math.log1p(distinct) / 10,
        distinctRatio, missing, ordered, integer, nonneg, additive, share];
}

const round = (value, scale) => Math.floor(value * scale + 0.5) / scale;

function modelFeatures(table, choice, goal, score) {
    return [
        ...charts.map(chart => chart === choice.chart),
        goal === null, ...goalNames.map(name => name === goal),
        goals.get(goal)?.includes(choice.chart) ?? false,
        Math.log1p(table.rows) / 10, Math.min(table.columns.length, 20) / 20,
        ...["numbers", "times", "categories"].map(key => Math.min(table[key].length, 5) / 5),
        ...slots.flatMap(slot => slotFeatures(choice[slot])),
        ...aggregates.map(aggregate => aggregate === choice.aggregate),
        Math.log1p(choice.rpg) / 10, choice.coverage, Math.min(choice.rank, 5) / 5, score,
    ].map(value => round(value, 1e6));
}

function readModel(model) {
    const maxBytes = 200 * 1024;
    const encoded = typeof model === "string" ? model : JSON.stringify(model);
    if (typeof encoded !== "string") throw new TypeError("bad model file: expected model data");
    if (new TextEncoder().encode(encoded).length > maxBytes) throw new RangeError("bad model file: over 204800 bytes");
    let data;
    try {
        data = typeof model === "string" ? JSON.parse(model) : model;
    } catch {
        throw new TypeError("bad model file: invalid JSON");
    }
    if (!isRecord(data)) throw new TypeError("bad model file: expected an object");
    const {features, mean, scale, layers, temperature} = data;
    if (!Array.isArray(features) || features.length !== featureNames.length ||
        !features.every((name, i) => name === featureNames[i])) {
        throw new TypeError("bad model file: its features are not the ones of this version");
    }
    const vector = (value, size) => Array.isArray(value) && value.length === size && value.every(Number.isFinite);
    if (!vector(mean, features.length) || !vector(scale, features.length) || scale.includes(0)) {
        throw new TypeError("bad model file: mean and scale must have one entry per feature and scale cannot be zero");
    }
    if (!Array.isArray(layers) || layers.length < 1 || layers.length > 2 ||
        !Number.isFinite(temperature) || temperature <= 0) {
        throw new TypeError("bad model file: it needs 1 or 2 layers and a temperature above 0");
    }
    let width = features.length;
    for (const layer of layers) {
        if (!isRecord(layer) || !Array.isArray(layer.w) || !layer.w.length ||
            !vector(layer.b, layer.w.length) || !layer.w.every(row => vector(row, width))) {
            throw new TypeError("bad model file: layer sizes do not fit");
        }
        width = layer.w.length;
    }
    if (width !== 1) throw new TypeError("bad model file: the last layer must give one number");
    return data;
}

function modelScore(features, {mean, scale, layers}) {
    let values = features.map((value, i) => (value - mean[i]) / scale[i]);
    for (const [i, {w, b}] of layers.entries()) {
        if (i) values = values.map(value => Math.max(0, value));
        values = w.map((row, j) => {
            let total = b[j];
            for (let k = 0; k < row.length; k++) total += row[k] * values[k];
            return total;
        });
    }
    return values[0];
}

function probabilities(raw, temperature) {
    const scaled = raw.map(value => value / temperature);
    const top = Math.max(...scaled);
    const parts = scaled.map(value => Math.exp(value - top));
    const total = parts.reduce((a, b) => a + b, 0);
    return parts.map(part => part / total);
}

const schema = "https://vega.github.io/schema/vega-lite/v6.json";
const timeUnits = {day: "yearmonthdate", month: "yearmonth", year: "year"};
const markTypes = {bar: "bar", grouped_bar: "bar", stacked_bar: "bar", line: "line", area: "area",
    scatter: "point", bubble: "point", histogram: "bar", box: "boxplot", heatmap: "rect", pie: "arc"};
const space = "[ \\t\\r\\n]*";
const vegaPattern = pattern => "^" + space + pattern + space + "$";
const vegaMissing = "^(?:" + [...missingWords].sort().join("|") + ")$";
const vegaStrip = "[$€£,% \\t\\r\\n]";
const trimText = ["regexp('^[ \\t\\r\\n]+|[ \\t\\r\\n]+$', 'g')", "''"];
const rewriteDate = [
    trimText,
    ["regexp('/', 'g')", "'-'"],
    ["' '", "'T'"],
    ["regexp('^(.{7})$')", "'$1-01'"],
    ["regexp('^(.{10})$')", "'$1T00:00'"],
    ["regexp('([+-][0-9]{2})([0-9]{2})$')", "'$1:$2'"],
];

const quote = text => JSON.stringify(text).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const field = column => column.as ?? column.name;
const title = column => column.name.replace(/[\r\n\u2028\u2029]+/g, " ").replace(/\\/g, "\u29f5");
const fieldRef = name => "datum[" + quote(name) + "]";
const finiteFilter = datum => "isValid(" + datum + ") && isFinite(" + datum + ")";

function dateExpression(datum) {
    const text = rewriteDate.reduce((value, [pattern, replacement]) =>
        "replace(" + value + ", " + pattern + ", " + replacement + ")", datum);
    return "test(regexp(" + quote(vegaPattern(isoPattern)) + "), " + datum + ") ? toDate(" + text + ") : null";
}

// The cell as the profile read it: trimmed, and null for a missing word.
function textExpression(column, datum) {
    if (!column.convert || column.verbatim) return datum;
    const text = "replace(toString(" + datum + "), " + trimText.join(", ") + ")";
    return "test(regexp(" + quote(vegaMissing) + "), " + text + ") ? null : " + text;
}

function transforms(columns) {
    const out = [];
    for (const column of new Set(columns.filter(Boolean))) {
        const datum = fieldRef(column.name);
        if (column.convert === "number") {
            out.push({
                calculate: "test(regexp(" + quote(vegaPattern(numberPattern)) + "), " + datum + ") ? " +
                    "toNumber(replace(" + datum + ", regexp(" + quote(vegaStrip) + ", 'g'), '')) : null",
                as: column.as,
            });
            out.push({filter: finiteFilter(fieldRef(column.as))});
        } else if (column.vega === "temporal") {
            out.push({calculate: dateExpression(datum), as: column.as});
            out.push({filter: finiteFilter(fieldRef(column.as))});
            if (column.label !== column.name) out.push({calculate: textExpression(column, datum), as: column.label});
        } else {
            if (column.convert === "other_date") {
                out.push({filter: "test(regexp(" + quote(vegaPattern(datePattern)) + ", 'i'), " + datum + ")"});
            }
            if (column.as !== undefined) out.push({calculate: textExpression(column, datum), as: column.as});
            if (column.convert === "string") out.push({filter: "isValid(" + fieldRef(column.as) + ")"});
        }
        // A missing number would get a tick or a bar of its own, and infinity spoils a whole axis.
        if (column.numeric && (column.missing || column.sampled) && !column.convert) {
            out.push({filter: finiteFilter(datum)});
        }
    }
    return out;
}

function encode(column, extra = {}) {
    const out = {field: field(column), type: extra.type ?? column.vega, title: title(column)};
    if (column.log && out.type === "quantitative") {
        // A dose of 0 has no place on a log scale.
        out.scale = column.log === true ? {type: "log"} : {type: "symlog", constant: column.log};
        const doses = [...new Set(column.values)].filter(value => value !== null).sort((a, b) => a - b);
        if (doses.length <= 12) out.axis = {values: doses, format: "~g"};
    } else if (column.kind === "time" && out.type === "quantitative") {
        out.scale = {zero: false};
        out.axis = {format: "d"};
    }
    if (column.ordered && column.vega !== "temporal" && column.kind !== "number" &&
        (column.kind === "category" || column.vega === "ordinal")) {
        out.sort = null; // keep the order of the data
    } else if (column.order) out.sort = column.order;
    return {...out, ...extra};
}

// An axis with one place for each group has no scale or ticks of its own.
function encodePlaces(column, extra = {}) {
    const {scale, axis, ...out} = encode(column);
    return {...out, ...extra};
}

function valueEncoding({aggregate}, column) {
    if (aggregate === "count") return {aggregate, type: "quantitative"};
    const out = {field: field(column), type: "quantitative", title: title(column)};
    if (aggregate) out.aggregate = aggregate;
    return out;
}

const markOf = (type, more = {}) => ({type, tooltip: true, ...more});
const calc = (calculate, as) => ({calculate, as});
const quantity = (name, text = null, more = {}) => ({field: name, type: "quantitative", title: text, ...more});
const fromZero = {scale: {zero: false}};

function makeSpec(choice) {
    const {chart} = choice;
    if (chart === "table") return null;
    const columns = allSlots.map(slot => choice[slot]).filter(Boolean);
    // The computed fields share a prefix that no drawn column has.
    let p = "pp_";
    while (columns.some(column => field(column).startsWith(p) || column.label?.startsWith(p))) p = "p" + p;
    const draw = {strip: drawStrip, violin: drawViolin, density: drawDensity, ecdf: drawEcdf, interval: drawInterval,
        paired: drawPaired, survival: drawSurvival, volcano: drawVolcano}[chart] ?? drawPlain;
    const {transform = [], ...drawn} = draw(choice, p);
    const fields = new Set(columns.map(field));
    for (const {encoding} of drawn.layer ? [drawn, ...drawn.layer] : []) {
        // The legend takes the pale colour of a band otherwise.
        if (fields.has(encoding?.color?.field)) encoding.color = {...encoding.color, legend: {symbolOpacity: 1}};
    }
    const all = [...transforms(columns), ...transform];
    return {$schema: schema, ...drawn, ...(all.length ? {transform: all} : {})};
}

// The charts of one mark, with a layer for error bars, a band or a fitted line.
function drawPlain(choice, p) {
    const {chart, x, y, color, unit} = choice;
    const encoding = {};
    if (["bar", "grouped_bar", "stacked_bar", "line", "area"].includes(chart)) {
        encoding.x = encode(x);
        // Bars need a discrete axis for groups side by side and for numbers as group names.
        if (chart === "grouped_bar" && x.vega === "temporal") {
            encoding.x = encode(x, {field: x.label, type: "ordinal", sort: {field: x.as, op: "min"}});
        } else if (chart.includes("bar") && x.numeric) {
            encoding.x = encodePlaces(x, {type: "ordinal"});
        } else if (x.kind === "number" && !x.log) {
            encoding.x.scale = {zero: false};
        }
        if (unit) encoding.x.timeUnit = timeUnits[unit];
        if (color) encoding.color = encode(color);
        if (chart === "grouped_bar") encoding.xOffset = encode(color, {type: "nominal"});
        if (choice.error) return withError(choice, p, markTypes[chart], encoding);
        encoding.y = valueEncoding(choice, y);
        if (chart === "stacked_bar" || (chart === "area" && color)) encoding.y.stack = "zero";
    } else if (chart === "scatter" || chart === "bubble") {
        encoding.x = encode(x, x.log ? {} : fromZero);
        encoding.y = encode(y, y.log ? {} : fromZero);
        if (color) encoding.color = encode(color);
        if (chart === "bubble") {
            encoding.size = encode(choice.size);
            return {mark: markOf("point", {filled: true, opacity: 0.6}), encoding};
        }
        if (choice.fit) return withFit(choice, p, encoding);
    } else if (chart === "histogram") {
        encoding.x = encodePlaces(x, {bin: true});
        encoding.y = {aggregate: "count", type: "quantitative"};
    } else if (chart === "box") {
        if (x) encoding.x = encodePlaces(x, {type: "nominal"});
        encoding.y = encode(y, fromZero);
        if (color) {
            encoding.color = encode(color);
            encoding.xOffset = encode(color, {type: "nominal"});
        }
    } else if (chart === "heatmap") {
        encoding.x = encodePlaces(x, x.numeric ? {type: "ordinal"} : {});
        encoding.y = encode(y);
        encoding.color = valueEncoding(choice, color);
    } else {
        encoding.theta = valueEncoding(choice, y);
        encoding.color = encode(color, {type: "nominal"});
    }
    return {mark: markOf(markTypes[chart]), encoding};
}

const errorTitles = {ci95: "mean, 95% CI", sd: "mean \u00b1 SD", se: "mean \u00b1 SE"};

// The t value of a 95% interval for `n` values, as a Vega expression.
const critical = n => "(" + n + " < 32 ? [" + t95.join(",") + "][" + n + " - 2] : " + z95 + " + 2.372271 / (" + n +
    " - 1) + 2.822499 / ((" + n + " - 1) * (" + n + " - 1)))";

// The transforms, the field in the middle and the title. The ends are in `low` and `high`.
function limits({value, error, low, high, spread}, p, groupby) {
    const name = field(value);
    if (error === "given") {
        const middle = fieldRef(name);
        const by = spread && fieldRef(field(spread));
        const ends = spread ? [middle + " - " + by, middle + " + " + by] : [fieldRef(field(low)), fieldRef(field(high))];
        return [[calc(ends[0], p + "low"), calc(ends[1], p + "high")], name,
            title(value) + (spread ? " \u00b1 " + title(spread) : " (" + title(low) + " to " + title(high) + ")")];
    }
    const [mean, sd, n] = ["mean", "sd", "n"].map(key => fieldRef(p + key));
    const out = [{aggregate: [{op: "mean", field: name, as: p + "mean"}, {op: "stdev", field: name, as: p + "sd"},
        {op: "valid", field: name, as: p + "n"}], groupby}];
    if (!error) return [out, p + "mean", title(value)];
    const half = sd + (error === "sd" ? "" : " / sqrt(" + n + ")") + (error === "ci95" ? " * " + critical(n) : "");
    // One value has a mean but no spread.
    for (const [sign, end] of [["-", "low"], ["+", "high"]]) {
        out.push(calc(n + " < 2 ? null : " + mean + " " + sign + " " + half, p + end));
    }
    return [out, p + "mean", title(value) + " (" + errorTitles[error] + ")"];
}

function withError(choice, p, mark, encoding) {
    const {x, color} = choice;
    const groupby = [encoding.x.field, ...(x.label !== undefined && encoding.x.field === x.label ? [x.as] : [])];
    const [transform, middle, text] = limits(choice, p, [...new Set(groupby), ...(color ? [field(color)] : [])]);
    const ends = {y: quantity(p + "low", text), y2: {field: p + "high"}};
    const main = {mark: markOf(mark), encoding: {y: quantity(middle, text)}};
    if (mark === "line") {
        if (x.distinct <= 30) main.mark.point = true;
        return {transform, encoding, layer: [{mark: {type: "area", opacity: 0.2}, encoding: ends}, main]};
    }
    // The bars of a layer stand side by side only when they are not stacked.
    main.encoding.y.stack = null;
    return {transform, encoding, layer: [main,
        {mark: {type: "rule", strokeWidth: 1.5}, encoding: {...ends, color: {value: "#444"}}}]};
}

// Least squares with the 95% band of its mean, from the rows the host draws.
function withFit({x: first, y: second}, p, encoding) {
    const [x, y] = [first, second].map(column => fieldRef(field(column)));
    const d = Object.fromEntries(words("mx my n dx dy xx xy yy fit half").map(key => [key, fieldRef(p + key)]));
    const sums = (...ops) => ({joinaggregate: ops.map(([op, name, as]) => ({op, field: name, as: p + as}))});
    const transform = [
        sums(["mean", field(first), "mx"], ["mean", field(second), "my"], ["valid", field(first), "n"]),
        calc(x + " - " + d.mx, p + "dx"), calc(y + " - " + d.my, p + "dy"),
        calc(d.dx + " * " + d.dx, p + "dxx"), calc(d.dx + " * " + d.dy, p + "dxy"),
        calc(d.dy + " * " + d.dy, p + "dyy"),
        sums(["sum", p + "dxx", "xx"], ["sum", p + "dxy", "xy"], ["sum", p + "dyy", "yy"]),
        calc(`${d.my} + ${d.xy} / ${d.xx} * ${d.dx}`, p + "fit"),
        calc(`${critical("(" + d.n + " - 1)")} * sqrt(max(0, ${d.yy} - ${d.xy} * ${d.xy} / ${d.xx})` +
            ` / (${d.n} - 2) * (1 / ${d.n} + ${d.dx} * ${d.dx} / ${d.xx}))`, p + "half"),
        calc(d.fit + " - " + d.half, p + "low"), calc(d.fit + " + " + d.half, p + "high")];
    const text = encoding.y.title;
    return {transform, encoding: {x: encoding.x}, layer: [
        {mark: markOf("point"), encoding: {y: encoding.y}},
        {mark: {type: "area", opacity: 0.15},
            encoding: {y: quantity(p + "low", text, fromZero), y2: {field: p + "high"}}},
        {mark: {type: "line"}, encoding: {y: quantity(p + "fit", text, fromZero)}}]};
}

function namesOf(x) {
    if (x.vega === "temporal") return encodePlaces(x, {field: x.label, type: "ordinal", sort: {field: x.as, op: "min"}});
    return encodePlaces(x, {type: x.numeric ? "ordinal" : x.vega});
}

const placesOf = (place, x) => [place.field, ...(x.vega === "temporal" && x.as !== place.field ? [x.as] : [])];

function drawStrip(choice, p) {
    const {x, y, color, error} = choice;
    const place = namesOf(x);
    const groupby = [...placesOf(place, x), ...(color ? [field(color)] : [])];
    const transform = [{window: [{op: "row_number", as: p + "row"}], groupby}];
    const ranks = fieldRef(p + "ranks");
    let middle = "0.5";
    if (color) {
        if (color.order && !color.sampled) {
            transform.push(calc("indexof(" + quote(color.order) + ", " + fieldRef(field(color)) + ") + 1", p + "rank"));
        } else transform.push({window: [{op: "dense_rank", as: p + "rank"}], sort: [{field: field(color)}]});
        transform.push({joinaggregate: [{op: "max", field: p + "rank", as: p + "ranks"}]});
        middle = "(" + fieldRef(p + "rank") + " - 0.5) / " + ranks;
    }
    // Steps of the golden ratio spread the dots evenly, and the same way each time.
    const step = "((" + fieldRef(p + "row") + " * 0.618034) % 1 - 0.5) * 0.6";
    transform.push(calc(middle, p + "middle"),
        calc(fieldRef(p + "middle") + " + " + step + (color ? " / " + ranks : ""), p + "at"));
    const offset = {type: "quantitative", scale: {domain: [0, 1]}, title: null};
    const encoding = {x: place, ...(color ? {color: encode(color)} : {})};
    const [summary, mean, text] = limits(choice, p, [...groupby, p + "middle"]);
    const xOffset = {field: p + "middle", ...offset};
    const layer = [{mark: markOf("point", {filled: true, opacity: 0.45}),
        encoding: {xOffset: {field: p + "at", ...offset}, y: quantity(field(y), text, fromZero)}}];
    if (error) {
        layer.push({transform: summary, mark: {type: "rule", strokeWidth: 2},
            encoding: {xOffset, y: quantity(p + "low", text, fromZero), y2: {field: p + "high"}}});
    }
    layer.push({transform: summary, mark: markOf("point", {filled: true, size: 90, opacity: 1, shape: "diamond"}),
        encoding: {xOffset, y: quantity(mean, text, fromZero)}});
    return {transform, encoding, layer};
}

function drawViolin({x, y}, p) {
    const place = namesOf(x);
    const groupby = placesOf(place, x);
    const d = Object.fromEntries(words("value density top bottom side").map(key => [key, fieldRef(p + key)]));
    const text = title(y);
    // The outline goes up one side and down the other.
    const outline = [{density: field(y), groupby, as: [p + "value", p + "density"]},
        {joinaggregate: [{op: "max", field: p + "density", as: p + "top"},
            {op: "min", field: p + "value", as: p + "bottom"}], groupby},
        calc("[-1, 1]", p + "side"), {flatten: [p + "side"]},
        calc(`${d.side} * ${d.density} / ${d.top}`, p + "at"),
        calc(`${d.side} * (${d.value} - ${d.bottom})`, p + "order")];
    const quarters = [{aggregate: ["q1", "median", "q3"].map(op => ({op, field: field(y), as: p + op})), groupby}];
    return {encoding: {x: place}, layer: [
        {transform: outline, mark: {type: "line", filled: true, opacity: 0.5, strokeWidth: 1}, encoding: {
            xOffset: {field: p + "at", type: "quantitative", title: null, scale: {domain: [-1.1, 1.1]}},
            y: quantity(p + "value", text, fromZero), detail: {field: place.field},
            order: {field: p + "order", type: "quantitative"}}},
        {transform: quarters, mark: {type: "rule", strokeWidth: 4},
            encoding: {y: quantity(p + "q1", text, fromZero), y2: {field: p + "q3"}}},
        {transform: quarters, mark: markOf("point", {filled: true, size: 70, opacity: 1, color: "white", stroke: "#444"}),
            encoding: {y: quantity(p + "median", text, fromZero)}}]};
}

function drawDensity({x, color}, p) {
    return {transform: [{density: field(x), groupby: color ? [field(color)] : [], as: [p + "value", p + "density"]}],
        mark: markOf("area", {opacity: 0.4, line: true}),
        encoding: {x: quantity(p + "value", title(x)), y: quantity(p + "density", "Density", {stack: null}),
            ...(color ? {color: encode(color)} : {})}};
}

function drawEcdf({x, color}, p) {
    return {transform: [{window: [{op: "cume_dist", as: p + "share"}], sort: [{field: field(x)}],
        groupby: color ? [field(color)] : []}],
    mark: markOf("line", {interpolate: "step-after"}),
    encoding: {x: encode(x, x.log ? {} : fromZero),
        y: quantity(p + "share", "Share of values up to here", {scale: {domain: [0, 1]}}),
        ...(color ? {color: encode(color)} : {})}};
}

function drawInterval(choice, p) {
    const {x, color, value, low} = choice;
    const place = namesOf(x);
    const [transform, middle, text] = limits(choice, p, [...placesOf(place, x), ...(color ? [field(color)] : [])]);
    let scale = {zero: false};
    const layer = [];
    if (low && has(value, ratioWords)) {
        // A ratio of 1 means no difference, and 2 lies as far from it as 0.5.
        if (low.values.every(end => end === null || end > 0)) scale = {type: "log", nice: false, padding: 20};
        layer.push({mark: {type: "rule", strokeDash: [4, 4], color: "#888"},
            encoding: {x: {datum: 1, type: "quantitative"}}});
    }
    const groups = () => ({y: place, ...(color ? {yOffset: encode(color, {type: "nominal"}), color: encode(color)} : {})});
    layer.push({mark: {type: "rule", strokeWidth: 2},
        encoding: {...groups(), x: quantity(p + "low", text, {scale}), x2: {field: p + "high"}}},
    {mark: markOf("point", {filled: true, size: 80, opacity: 1}),
        encoding: {...groups(), x: quantity(middle, text, {scale})}});
    return {transform, layer};
}

function drawPaired({x, y, group}, p) {
    let place = namesOf(x);
    // Days lie as far apart as they were.
    if (x.axis || (x.kind === "time" && x.vega !== "ordinal" && x.distinct > 2)) {
        place = encode(x, x.log || x.kind === "time" ? {} : fromZero);
    }
    const text = title(y);
    const who = {detail: {field: field(group), type: "nominal"}, y: quantity(field(y), text, fromZero)};
    const mean = [{aggregate: [{op: "mean", field: field(y), as: p + "mean"}], groupby: placesOf(place, x)}];
    return {encoding: {x: place}, layer: [
        {mark: {type: "line", opacity: 0.35, strokeWidth: 1}, encoding: who},
        {mark: markOf("point", {filled: true, opacity: 0.5}), encoding: who},
        {transform: mean, mark: markOf("line", {strokeWidth: 4, point: {size: 90}}),
            encoding: {y: quantity(p + "mean", text, fromZero)}}]};
}

// Kaplan-Meier with Greenwood's error on the log scale, as R's survfit draws it.
function drawSurvival({x, y, color, event, error}, p) {
    const groupby = color ? [field(color)] : [];
    const time = field(x);
    const d = Object.fromEntries(words("event events rows all gone left log vary logs varies row share points time low high lost")
        .map(key => [key, fieldRef(p + key)]));
    const running = ops => ({window: Object.entries(ops).map(([as, name]) => ({op: "sum", field: p + name, as: p + as})),
        sort: [{field: time}], frame: [null, 0], groupby});
    const here = `[${fieldRef(time)}, ${d.share}, ${d.low}, ${d.high}, ${d.rows} - ${d.events}]`;
    const transform = [
        calc(`toString(${fieldRef(field(y))}) == ${quote(String(event))} ? 1 : 0`, p + "event"),
        {aggregate: [{op: "sum", field: p + "event", as: p + "events"}, {op: "count", as: p + "rows"}],
            groupby: [time, ...groupby]},
        {joinaggregate: [{op: "sum", field: p + "rows", as: p + "all"}], groupby},
        running({gone: "rows"}),
        calc(`${d.all} - ${d.gone} + ${d.rows}`, p + "left"),
        // Once everybody had the event the curve is 0, which has no logarithm.
        calc(`${d.events} < ${d.left} ? log(1 - ${d.events} / ${d.left}) : -1000`, p + "log"),
        calc(`${d.events} < ${d.left} ? ${d.events} / (${d.left} * (${d.left} - ${d.events})) : 0`, p + "vary"),
        running({logs: "log", varies: "vary"}),
        {window: [{op: "row_number", as: p + "row"}], sort: [{field: time}], groupby},
        calc(`${d.logs} < -500 ? 0 : exp(${d.logs})`, p + "share"),
        calc(`${d.share} > 0 ? ${d.share} * exp(-${z95} * sqrt(${d.varies})) : null`, p + "low"),
        calc(`${d.share} > 0 ? min(1, ${d.share} * exp(${z95} * sqrt(${d.varies}))) : null`, p + "high"),
        calc(`${d.row} == 1 ? [[0, 1, 1, 1, 0], ${here}] : [${here}]`, p + "points"),
        {flatten: [p + "points"]},
        ...["time", "share", "low", "high", "lost"].map((key, i) => calc(`${d.points}[${i}]`, p + key))];
    const text = "Share without the event" + (error ? " (95% CI)" : "");
    const share = quantity(p + "share", text, {scale: {domain: [0, 1]}});
    const step = {interpolate: "step-after"};
    const layer = [{mark: markOf("line", step), encoding: {y: share}},
        // A cross for those who left the study without the event.
        {transform: [{filter: d.lost + " > 0"}], mark: markOf("point", {shape: "cross", size: 30}), encoding: {y: share}}];
    if (error) {
        layer.unshift({mark: {type: "area", opacity: 0.15, ...step},
            encoding: {y: quantity(p + "low", text), y2: {field: p + "high"}}});
    }
    return {transform, encoding: {x: quantity(p + "time", title(x)), ...(color ? {color: encode(color)} : {})}, layer};
}

function drawVolcano({x, y}, p) {
    const [change, chance] = [x, y].map(column => fieldRef(field(column)));
    const transform = [calc(`-log(max(${chance}, 1e-300)) / LN10`, p + "strength"),
        calc(`${chance} < 0.05 && abs(${change}) >= 1 ? (${change} > 0 ? 'higher' : 'lower') : 'neither'`, p + "kind")];
    return {transform, layer: [
        {mark: markOf("point", {filled: true, opacity: 0.6}), encoding: {
            x: encode(x), y: quantity(p + "strength", "-log10 " + title(y)),
            color: {field: p + "kind", type: "nominal", title: title(y) + " < 0.05, change of 1 or more",
                scale: {domain: ["higher", "lower", "neither"], range: ["#c0392b", "#2471a3", "#999999"]}}}},
        {mark: {type: "rule", strokeDash: [4, 4], color: "#888"},
            encoding: {y: {datum: 1.30103, type: "quantitative"}}}]};
}

// The statistics: plotpick/stats.py explains them.
const t95 = [12.706205, 4.302653, 3.182446, 2.776445, 2.570582, 2.446912, 2.364624, 2.306004, 2.262157, 2.228139,
    2.200985, 2.178813, 2.160369, 2.144787, 2.13145, 2.119905, 2.109816, 2.100922, 2.093024, 2.085963,
    2.079614, 2.073873, 2.068658, 2.063899, 2.059539, 2.055529, 2.051831, 2.048407, 2.04523, 2.042272];
const z95 = 1.959964;
const tPoint = df => df <= 30 ? t95[df - 1] : z95 + 2.372271 / df + 2.822499 / (df * df);
const digits = (value, n = 12) => Number.isFinite(value) ? Number(value.toPrecision(n)) : null;

function sum(values) {
    let total = 0;
    for (const value of values) total += value;
    return total;
}

function describe(values) {
    const n = values.length;
    const mean = sum(values) / n;
    const sd = n > 1 ? Math.sqrt(sum(values.map(value => (value - mean) * (value - mean))) / (n - 1)) : null;
    const se = n > 1 ? sd / Math.sqrt(n) : null;
    const reach = n > 1 ? se * tPoint(n - 1) : null;
    const ordered = [...values].sort((a, b) => a - b);
    const half = Math.floor(n / 2);
    return {n, mean: digits(mean), sd: digits(sd), se: digits(se),
        low: n > 1 ? digits(mean - reach) : null, high: n > 1 ? digits(mean + reach) : null,
        median: digits(n % 2 ? ordered[half] : (ordered[half - 1] + ordered[half]) / 2), sum: digits(sum(values))};
}

function logGamma(x) {
    let series = 1.000000000190015;
    for (const [i, part] of [76.18009172947146, -86.50532032941677, 24.01409824083091,
        -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5].entries()) series += part / (x + 1 + i);
    const base = x + 5.5;
    return (x + 0.5) * Math.log(base) - base + Math.log(2.5066282746310005 * series / x);
}

function betaFraction(a, b, x) {
    const nonzero = value => Math.abs(value) > 1e-300 ? value : 1e-300;
    let c = 1;
    let d = 1 / nonzero(1 - (a + b) * x / (a + 1));
    let out = d;
    for (let m = 1; m <= 300; m++) {
        for (const part of [m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m)),
            -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1))]) {
            d = 1 / nonzero(1 + part * d);
            c = nonzero(1 + part / c);
            out *= d * c;
        }
        if (Math.abs(d * c - 1) < 1e-14) break;
    }
    return out;
}

// The two-sided p-value of a t statistic.
function tTestP(t, df) {
    const [x, a, b] = [df / (df + t * t), df / 2, 0.5];
    if (x >= 1) return 1;
    if (x <= 0) return 0;
    const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if (x < (a + 1) / (a + b + 2)) return front * betaFraction(a, b, x) / a;
    return 1 - front * betaFraction(b, a, 1 - x) / b;
}

// Least squares, or null when there is no line to fit. `linear`: a line is fair to draw.
function linearFit(xs, ys) {
    const n = xs.length;
    if (n < 3) return null;
    const [meanX, meanY] = [sum(xs) / n, sum(ys) / n];
    const sxx = sum(xs.map(x => (x - meanX) * (x - meanX)));
    const syy = sum(ys.map(y => (y - meanY) * (y - meanY)));
    const sxy = sum(xs.map((x, i) => (x - meanX) * (ys[i] - meanY)));
    if (!(sxx > 0 && syy > 0 && sxx * syy > 0 && sxx * syy < Infinity)) return null;
    const slope = sxy / sxx;
    if (!Number.isFinite(slope * sxy)) return null;
    const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
    const deviation = Math.sqrt(Math.max(0, syy - slope * sxy) / (n - 2));
    const error = deviation / Math.sqrt(sxx);
    const p = error > 0 ? tTestP(slope / error, n - 2) : 0;
    const rest = xs.map((x, i) => [x, ys[i] - meanY - slope * (x - meanX)])
        .sort((one, two) => one[0] - two[0] || one[1] - two[1]).map(([, value]) => value);
    const third = Math.floor(n / 3);
    const middle = rest.slice(third, n - third);
    const outer = [...rest.slice(0, third), ...rest.slice(n - third)];
    const bend = Math.abs(sum(middle) / middle.length - sum(outer) / outer.length);
    const straight = bend <= 3 * deviation * Math.sqrt(1 / middle.length + 1 / outer.length);
    const reach = tPoint(n - 2) * error;
    return {n, slope, slope_low: slope - reach, slope_high: slope + reach, intercept: meanY - slope * meanX,
        r, r2: r * r, p, linear: n >= 8 && p < 0.05 && straight};
}

// Kaplan-Meier: the median time, or null when more than half are left.
function medianSurvival(rows, event) {
    const counts = new Map();
    for (const [time, value] of rows) {
        if (!counts.has(time)) counts.set(time, [0, 0]);
        const at = counts.get(time);
        at[0]++;
        if (value === event) at[1]++;
    }
    let left = rows.length;
    let share = 1;
    let flat = null;
    for (const time of [...counts.keys()].sort((a, b) => a - b)) {
        const [here, events] = counts.get(time);
        share *= 1 - events / left;
        left -= here;
        if (flat !== null) {
            if (events) return (flat + time) / 2; // the middle of a step at exactly one half, as in R
        } else if (share <= 0.5 + 1e-9) {
            if (share < 0.5 - 1e-9) return time;
            flat = time;
        }
    }
    return flat;
}

// Whether a straight line may be drawn through this scatter plot.
function fitOf({chart, x, y, color}) {
    if (chart !== "scatter" || color || x.log || y.log) return null;
    const rows = x.values.map((value, i) => [value, y.values[i]]).filter(row => !row.includes(null));
    return linearFit(rows.map(row => row[0]), rows.map(row => row[1]))?.linear ? "linear" : null;
}

const mostGroups = 1000;

// The numbers behind a chart, from every row and not from the sample.
function statsOf(data, choice) {
    const {chart, x, y, color, value, unit, error, event, low, high, spread} = choice;
    if (chart === "table") return null;
    const pairs = ["scatter", "bubble", "survival", "volcano"].includes(chart);
    const dims = pairs ? (color ? ["color"] : []) : slots.filter(slot => choice[slot] && choice[slot] !== value);
    const measures = pairs ? [x, y] : [value, low, high, spread].filter(Boolean);
    const counted = [...dims.map(slot => choice[slot]), ...measures];
    // A row without a subject or a size is not drawn either.
    const others = allSlots.map(slot => choice[slot]).filter(column => column && !counted.includes(column));
    const columns = [...counted, ...others].map(column => everyValue(data, column));
    if (unit) {
        const length = {day: 10, month: 7, year: 4}[unit];
        columns[0] = columns[0].map(date => date && date.replaceAll("/", "-").slice(0, length));
    }
    const found = new Map();
    let total = 0;
    for (let i = 0; i < columns[0].length; i++) {
        const row = columns.map(column => column[i]);
        if (row.includes(null)) continue;
        total++;
        const key = JSON.stringify(row.slice(0, dims.length));
        if (!found.has(key)) found.set(key, []);
        found.get(key).push(row);
    }
    const groups = [...found.values()].slice(0, mostGroups).map(all => {
        const group = Object.fromEntries(dims.map((slot, i) => [slot, all[0][i]]));
        const rows = all.map(row => row.slice(dims.length, counted.length));
        const n = rows.length;
        if (chart === "scatter" || chart === "bubble") {
            const fit = linearFit(rows.map(row => row[0]), rows.map(row => row[1]));
            return {...group, n, fit: fit && Object.fromEntries(Object.entries(fit).map(([key, number]) =>
                [key, key === "n" || key === "linear" ? number : digits(number, key === "p" ? 6 : 12)]))};
        }
        if (chart === "survival") {
            return {...group, n, events: rows.filter(row => row[1] === event).length,
                median: digits(medianSurvival(rows, event))};
        }
        if (chart === "volcano") {
            const strong = rows.filter(([change, chance]) => chance < 0.05 && Math.abs(change) >= 1);
            return {...group, n, higher: strong.filter(row => row[0] > 0).length,
                lower: strong.filter(row => row[0] < 0).length};
        }
        if (error === "given") {
            const names = spread ? ["value", "spread"] : ["value", "low", "high"];
            return {...group, n, ...Object.fromEntries(names.map((name, i) => [name, rows[0][i]]))};
        }
        return measures.length ? {...group, ...describe(rows.map(row => row[0]))} : {...group, n};
    });
    return {rows: total, groups, more_groups: Math.max(0, found.size - mostGroups)};
}

const errorWords = {ci95: "95% confidence intervals", sd: "standard deviations", se: "standard errors",
    given: "the error bars of the table"};

function explain(table, choice) {
    return whatOf(table, choice) + (choice.error ? ", with " + errorWords[choice.error] : "") +
        (choice.fit ? ", with a fitted line" : "");
}

function whatOf({rows}, {chart, x, y, color, value, unit, size, group}) {
    if (chart === "table") return rows ? "no plot would help with these columns" : "the table is empty";
    const split = color ? ", split by " + color.name : "";
    if (chart === "survival") return "survival: share without the event (" + y.name + ") over " + x.name + split;
    if (chart === "volcano") return "size and certainty of each change: " + x.name + " against " + y.name;
    if (chart === "paired") return y.name + " of each " + group.name + " under " + x.distinct + " " + x.name + " values";
    if (chart === "bubble") return y.name + " against " + x.name + ", sized by " + size.name + split;
    if (chart === "strip") return "every value of " + y.name + " by " + x.name + split;
    if (chart === "violin") return "distribution of " + y.name + " by " + x.name + split;
    if (chart === "density") return "distribution of " + x.name + split;
    if (chart === "ecdf") return "cumulative distribution of " + x.name + split;
    if (chart === "histogram") return "how " + x.name + " is spread";
    if (chart === "scatter") return y.name + " against " + x.name + split;
    if (chart === "box") return "spread of " + y.name + (x ? " by " + x.name : "") + split;
    const what = value?.name ?? "count of rows";
    if (chart === "pie") return what + " split by " + color.name;
    if (chart === "heatmap") return what + " by " + x.name + " and " + y.name;
    if (unit) return what + " by " + unit + " of " + x.name + split;
    const over = x.kind === "time" ? "over" : "for";
    return what + " " + over + " " + x.distinct + " " + x.name + " values" + split;
}

// The best charts of a table that was read, with their scores.
function rankCharts({names, columns, rows, hasText, verbatim = []}, {goal = null, k = 3, model = null, error = "ci95"} = {}) {
    if (!Number.isInteger(k) || k < 1) throw new RangeError("k must be a whole number of 1 or more");
    if (goal !== null && !goals.has(goal)) {
        throw new RangeError("unknown goal " + JSON.stringify(goal) + "; use one of " + goalNames.join(", "));
    }
    if (error !== null && !Object.hasOwn(errorTitles, error)) {
        throw new RangeError("unknown error " + JSON.stringify(error) + "; use ci95, sd, se or null");
    }
    const facts = columns.map((column, i) => profile(names[i], column, rows > SAMPLE, hasText[i], verbatim[i]));
    const taken = new Set(names);
    for (const column of facts) nameFields(column, taken);
    const table = new Table(facts, rows, error);
    const found = candidates(table);
    const ruled = found.map(choice => ruleScore(choice, goal, found.length === 1));

    let values = ruled;
    let engine = "rules";
    if (model !== null && model !== false) {
        const params = readModel(model);
        const raw = found.map((choice, i) => modelScore(modelFeatures(table, choice, goal, ruled[i]), params));
        values = probabilities(raw, params.temperature);
        engine = "model";
    }
    const order = found.map((_, i) => i).sort((a, b) => values[b] - values[a] || a - b);
    const margin = engine === "model" ? 0.15 : 0.16;
    for (const i of order.slice(0, k)) found[i].fit = fitOf(found[i]);
    const sure = order.length === 1 || values[order[0]] - values[order[1]] >= margin - 1e-9;
    return {table, engine, sure, best: order.slice(0, k).map(i => ({choice: found[i], score: values[i]}))};
}

function answerOf(table, engine, sure, best) {
    return {
        version: 1,
        engine,
        choices: best.map(({choice, score}) => {
            const {chart, aggregate, unit, error, fit} = choice;
            const names = Object.fromEntries(allSlots.map(slot => [slot, choice[slot]?.name ?? null]));
            return {chart, ...names, aggregate, unit, error, fit, score: round(score, 1000), why: explain(table, choice)};
        }),
        sure,
        spec: makeSpec(best[0].choice),
    };
}

/**
 * Rank charts for columns or an array of rows. Options are goal, k, model, error and stats.
 * `error` is what the error bars of means show: "ci95", "sd", "se" or null.
 * With `stats` the answer also holds the numbers behind the first choice.
 * Pass model JSON text or a parsed model object to use model ranking.
 */
export function pick(data, {goal = null, k = 3, model = null, error = "ci95", stats = false} = {}) {
    const {table, engine, sure, best} = rankCharts(readTable(data), {goal, k, model, error});
    return {
        ...answerOf(table, engine, sure, best),
        ...(stats ? {stats: statsOf(data, best[0].choice)} : {}),
    };
}
