// Made from examples/demo.html of PlotPick by site/publish.mjs.
import {pick} from "./files/plotpick-1.0.0.mjs";

const samples = {
    operations: {goal: "relationship", csv: "Depot,Week,Shipments,On-time %,Avg minutes,Distance km,Weather,Shift,Budget\nA,2026-01-05,102,91%,48,124,Clear,Day,4100\nB,2026-01-12,117,92%,51,139,Rain,Night,4470\nC,2026-01-19,115,90%,57,162,Snow,Day,4380\nA,2026-01-26,126,94%,46,117,Clear,Night,4710\nB,2026-02-02,140,95%,42,115,Clear,Day,5020\nC,2026-02-09,152,96%,39,104,Rain,Night,5260\nA,2026-02-16,169,94%,38,96,Rain,Day,5600\nB,2026-02-23,173,97%,36,90,Clear,Night,5820\nC,2026-03-02,185,98%,33,81,Clear,Day,6090"},
    channels: {goal: "compare", csv: "Region,Channel,Sales\nNorth,Web,148\nNorth,Store,128\nNorth,Partner,104\nSouth,Web,172\nSouth,Store,105\nSouth,Partner,95\nEast,Web,126\nEast,Store,116\nEast,Partner,142\nWest,Web,164\nWest,Store,136\nWest,Partner,111"},
    sales: {goal: "trend", csv: "Month,Sales\n2025-01,122\n2025-02,141\n2025-03,137\n2025-04,168\n2025-05,181\n2025-06,162\n2025-07,197\n2025-08,213\n2025-09,196\n2025-10,229\n2025-11,247\n2025-12,263"},
    stores: {goal: "relationship", csv: "Store,Visitors,Orders\nNorth,350,49\nEast,410,66\nMarket,490,76\nPark,525,81\nRiverside,615,87\nCentral,670,105\nHill,710,98\nHarbor,780,129\nStation,860,136\nWest,945,146"},
    delivery: {goal: "distribution", csv: "Delivery minutes\n21\n28\n32\n35\n36\n37\n37\n39\n39\n41\n42\n43\n44\n45\n48\n50\n54\n57\n64\n72"},
    groups: {goal: "", csv: "Treatment,Tumor volume mm3\nVehicle,441\nVehicle,533\nVehicle,505\nVehicle,494\nVehicle,573\nVehicle,524\nVehicle,505\nVehicle,619\nLow dose,383\nLow dose,341\nLow dose,334\nLow dose,381\nLow dose,446\nLow dose,457\nLow dose,473\nLow dose,512\nHigh dose,355\nHigh dose,297\nHigh dose,335\nHigh dose,298\nHigh dose,231\nHigh dose,308\nHigh dose,266\nHigh dose,251"},
    paired: {goal: "", csv: "Patient,Phase,Systolic\nP01,Before,169\nP01,After,160\nP02,Before,151\nP02,After,145\nP03,Before,139\nP03,After,128\nP04,Before,146\nP04,After,135\nP05,Before,167\nP05,After,146\nP06,Before,151\nP06,After,132\nP07,Before,152\nP07,After,145\nP08,Before,151\nP08,After,136\nP09,Before,154\nP09,After,142\nP10,Before,150\nP10,After,144\nP11,Before,145\nP11,After,127\nP12,Before,151\nP12,After,133\nP13,Before,142\nP13,After,136\nP14,Before,145\nP14,After,136"},
    dose: {goal: "", csv: "Compound,Dose uM,Viability %\nA,0,94.7\nA,0,104.4\nA,0,104.0\nA,0.1,96.8\nA,0.1,96.4\nA,0.1,99.3\nA,0.3,86.5\nA,0.3,84.1\nA,0.3,80.2\nA,1,64.7\nA,1,64.2\nA,1,61.4\nA,3,34.2\nA,3,36.5\nA,3,23.3\nA,10,14.5\nA,10,3.1\nA,10,14.2\nA,30,9.3\nA,30,12.7\nA,30,3.1\nB,0,102.0\nB,0,99.9\nB,0,91.2\nB,0.1,102.3\nB,0.1,99.3\nB,0.1,99.6\nB,0.3,93.9\nB,0.3,97.6\nB,0.3,98.1\nB,1,97.7\nB,1,93.7\nB,1,106.7\nB,3,78.5\nB,3,79.1\nB,3,80.0\nB,10,51.5\nB,10,60.9\nB,10,57.4\nB,30,23.6\nB,30,29.2\nB,30,33.4"},
    survival: {goal: "", csv: "Time months,Status,Arm\n7.1,1,Control\n10.8,1,Control\n3.4,1,Control\n32.2,1,Control\n24.7,1,Control\n1.9,1,Control\n3.8,1,Control\n22.7,1,Control\n3.6,0,Control\n31.7,1,Control\n8.0,1,Control\n13.1,1,Control\n13.4,1,Control\n2.6,1,Control\n3.7,1,Control\n3.2,0,Control\n12.6,1,Control\n13.0,1,Control\n1.6,1,Control\n23.9,1,Control\n6.0,1,Control\n3.0,0,Control\n6.3,1,Control\n42.7,1,Control\n9.0,0,Control\n10.8,0,Control\n27.8,1,Control\n36.0,1,Control\n15.7,0,Control\n5.9,1,Control\n9.8,1,Control\n25.4,1,Control\n17.1,0,Control\n9.5,1,Control\n4.7,1,Control\n11.0,1,Drug\n31.9,0,Drug\n19.9,1,Drug\n0.4,1,Drug\n29.7,1,Drug\n56.2,1,Drug\n38.4,1,Drug\n54.7,1,Drug\n57.9,1,Drug\n18.4,1,Drug\n37.4,1,Drug\n11.5,0,Drug\n2.5,1,Drug\n10.5,0,Drug\n9.0,1,Drug\n65.2,1,Drug\n28.0,0,Drug\n18.7,0,Drug\n23.4,1,Drug\n3.2,1,Drug\n18.3,1,Drug\n28.9,0,Drug\n12.0,1,Drug\n6.8,0,Drug\n12.5,1,Drug\n9.4,1,Drug\n27.7,1,Drug\n3.7,1,Drug\n2.3,1,Drug\n9.0,1,Drug\n28.6,1,Drug\n34.2,0,Drug\n25.8,1,Drug\n65.5,1,Drug\n10.9,1,Drug"},
    forest: {goal: "", csv: "Study,HR,Lower,Upper\nAdams 2011,0.72,0.5,1.03\nBrandt 2014,0.9,0.7,1.16\nChen 2017,0.61,0.4,0.93\nDiaz 2019,1.1,0.8,1.51\nEvans 2022,0.7,0.52,0.94\nPooled,0.77,0.67,0.88"},
    fit: {goal: "", csv: "Height cm,Weight kg\n180.8,85.8\n168.0,73.1\n186.2,69.0\n175.6,61.0\n181.7,89.8\n158.1,54.4\n160.7,61.2\n181.4,77.7\n168.3,68.7\n174.6,88.0\n181.3,73.5\n157.2,57.2\n174.5,72.4\n188.0,76.9\n177.6,69.0\n171.2,67.4\n175.5,73.1\n170.4,71.3\n177.4,61.1\n182.2,68.2\n168.3,78.3\n175.6,72.0\n173.1,76.9\n177.1,71.7\n178.0,70.5\n160.6,74.7\n180.9,69.4\n178.2,69.3\n160.4,64.4\n167.8,66.4\n157.1,45.1\n167.7,67.2\n173.3,76.4\n159.9,48.4\n163.3,58.3\n162.4,67.0\n164.1,76.4\n163.3,45.9\n160.7,55.0\n175.5,73.4\n168.4,60.4\n162.9,55.5\n179.3,73.1\n165.2,67.6\n178.5,68.4\n159.1,64.5\n183.1,85.9\n166.3,70.9\n161.8,71.7\n174.1,68.3\n158.2,57.3\n160.6,66.8\n172.5,79.4\n166.0,71.3\n174.0,68.7\n171.6,66.3\n172.6,61.3\n171.5,66.5\n176.8,68.1\n170.4,65.2"},
};
const chartNames = {
    bar: "Bar chart", grouped_bar: "Grouped bar chart", stacked_bar: "Stacked bar chart",
    line: "Line chart", area: "Area chart", scatter: "Scatter plot", histogram: "Histogram",
    box: "Box plot", heatmap: "Heatmap", pie: "Pie chart", table: "Table",
    strip: "Dot plot", violin: "Violin plot", density: "Density curve", ecdf: "Cumulative curve",
    interval: "Interval plot", paired: "Paired lines", bubble: "Bubble chart",
    survival: "Survival curve", volcano: "Volcano plot",
};
const el = id => document.getElementById(id);
const csv = el("csv");
const goal = el("goal");
const sample = el("sample");
const chart = el("chart");
let activeView;
let request = 0;

function parseCsv(text) {
    const records = [];
    let row = [];
    let field = "";
    let quoted = false;
    let closedQuote = false;
    let started = false;
    text = text.replace(/^\uFEFF/, "");

    function endField() {
        row.push(field);
        field = "";
        closedQuote = false;
    }

    function endRow() {
        if (started || row.length) {
            endField();
            records.push(row);
        }
        row = [];
        started = false;
    }

    for (let i = 0; i < text.length; i++) {
        const character = text[i];
        if (quoted) {
            if (character !== '"') field += character;
            else if (text[i + 1] === '"') {
                field += '"';
                i++;
            } else {
                quoted = false;
                closedQuote = true;
            }
        } else if (character === ",") {
            endField();
            started = true;
        } else if (character === "\n" || character === "\r") {
            endRow();
            if (character === "\r" && text[i + 1] === "\n") i++;
        } else if (closedQuote || (character === '"' && field !== "")) {
            throw new Error("Unexpected text or quote in CSV record " + (records.length + 1) + ".");
        } else {
            started = true;
            if (character === '"') quoted = true;
            else field += character;
        }
    }
    if (quoted) throw new Error("Close the quoted field in CSV record " + (records.length + 1) + ".");
    endRow();
    const [headers, ...body] = records;
    if (!headers) throw new Error("Paste a CSV with a header row.");
    if (new Set(headers).size !== headers.length) throw new Error("CSV headers must be unique.");
    const rows = body.map((cells, i) => {
        if (cells.length !== headers.length) {
            throw new Error("CSV record " + (i + 2) + " has " + cells.length + " fields. Expected " + headers.length + ".");
        }
        return Object.fromEntries(headers.map((header, index) => [header, cells[index]]));
    });
    return {headers, rows};
}

function showTable(headers, rows) {
    if (!rows.length) {
        chart.textContent = "No data rows.";
        return;
    }
    const table = document.createElement("table");
    for (const header of headers) {
        const cell = document.createElement("th");
        cell.scope = "col";
        cell.textContent = header;
        (table.tHead?.rows[0] ?? table.createTHead().insertRow()).append(cell);
    }
    const body = table.createTBody();
    for (const row of rows.slice(0, 15)) {
        const tr = body.insertRow();
        for (const name of headers) tr.insertCell().textContent = row[name];
    }
    chart.append(table);
    if (rows.length > 15) {
        const note = document.createElement("p");
        note.className = "notice";
        note.textContent = "Showing 15 of " + rows.length + " rows.";
        chart.append(note);
    }
}

// The statistics behind the chart, one row for each group.
function showNumbers(stats, choice) {
    const place = el("numbers");
    place.replaceChildren();
    const groups = stats?.groups.map(({fit, ...group}) => {
        const {n, linear, ...line} = fit ?? {};
        return {...group, ...line};
    }) ?? [];
    if (!groups.length || Object.keys(groups[0]).length < 3) return;
    const heading = document.createElement("h3");
    heading.textContent = "Numbers";
    const scroll = document.createElement("div");
    scroll.className = "scroll";
    const table = scroll.appendChild(document.createElement("table"));
    const names = Object.keys(groups[0]);
    const head = table.createTHead().insertRow();
    for (const name of names) {
        const cell = head.appendChild(document.createElement("th"));
        cell.scope = "col";
        cell.textContent = choice[name] && ["x", "y", "color"].includes(name) ? choice[name] : name.replace("_", " ");
    }
    const body = table.createTBody();
    for (const group of groups.slice(0, 12)) {
        const row = body.insertRow();
        for (const name of names) {
            const value = group[name];
            row.insertCell().textContent = typeof value === "number" ? String(Number(value.toPrecision(4))) : value ?? "–";
        }
    }
    place.append(heading, scroll);
    if (groups.length > 12) {
        const note = place.appendChild(document.createElement("p"));
        note.className = "notice";
        note.textContent = "Showing 12 of " + (groups.length + stats.more_groups) + " groups.";
    }
}

function showAlternatives(choices) {
    const list = el("alternatives");
    list.replaceChildren();
    for (const choice of choices) {
        const item = document.createElement("li");
        const label = document.createElement("span");
        label.textContent = chartNames[choice.chart] + " · " + choice.why;
        const score = document.createElement("span");
        score.className = "score";
        score.textContent = choice.score.toFixed(3);
        item.append(label, score);
        list.append(item);
    }
    if (!choices.length) {
        const item = document.createElement("li");
        item.className = "detail";
        item.textContent = "No other choices for this data.";
        list.append(item);
    }
}

async function draw() {
    el("error").textContent = "";
    let answer, headers, rows, elapsed;
    try {
        ({headers, rows} = parseCsv(csv.value));
        const start = performance.now();
        answer = pick(rows, {goal: goal.value || null, error: el("bars").value || null, stats: true});
        elapsed = performance.now() - start;
    } catch (error) {
        el("error").textContent = error.message;
        return;
    }

    const version = ++request;
    const [first, ...alternatives] = answer.choices;
    el("picked").textContent = chartNames[first.chart];
    el("reason").textContent = first.why;
    el("timing").textContent = elapsed.toFixed(2) + " ms";
    showAlternatives(alternatives);
    el("close").textContent = answer.sure ? "" :
        `The first choice scores ${first.score.toFixed(3)}, without a clear lead. Compare these too.`;
    showNumbers(answer.stats, first);
    activeView?.finalize();
    activeView = null;
    chart.replaceChildren();
    if (!answer.spec) {
        showTable(headers, rows);
        return;
    }
    if (!globalThis.vegaEmbed) {
        chart.textContent = "The chart renderer could not load. Connect to the internet to display the plot.";
        return;
    }
    const surface = document.createElement("div");
    chart.append(surface);
    const style = getComputedStyle(chart);
    const [ink, muted, line, panel, ...colors] = ["ink", "muted", "line", "panel", "chart-1", "chart-2", "chart-3", "chart-4", "chart-5"]
        .map(name => style.getPropertyValue("--" + name).trim());
    // Category names lie flat when they fit side by side.
    const names = new Set(rows.map(row => String(row[first.x])));
    let longest = 0;
    for (const name of names) longest = Math.max(longest, name.length);
    const flat = names.size * (12 + 6 * longest) < chart.clientWidth - 80;
    // The error bars and medians of a spec are dark on white. Give them the colors of this page.
    const themed = {"#444": ink, white: panel};
    const spec = JSON.parse(JSON.stringify(answer.spec),
        (key, value) => ["color", "stroke", "value"].includes(key) ? themed[value] ?? value : value);
    try {
        const result = await globalThis.vegaEmbed(surface, {
            width: "container",
            height: 280,
            ...spec,
            data: {values: rows},
            config: {
                background: "transparent",
                axis: {labelColor: muted, titleColor: ink, gridColor: line, domainColor: muted, tickColor: muted},
                axisXDiscrete: {labelAngle: flat ? 0 : -90},
                legend: {labelColor: muted, titleColor: ink},
                view: {stroke: line},
                range: {category: colors, heatmap: [line, colors[0]], ramp: [line, colors[0]]},
                mark: {color: colors[0]},
                rule: {color: ink},
            },
        }, {actions: false, renderer: "svg", ast: true}); // ast: no eval, for pages that forbid it
        if (version === request) activeView = result.view;
        else result.view.finalize();
    } catch (error) {
        if (version === request) chart.textContent = "Unable to draw this chart: " + error.message;
    }
}

function loadSample() {
    const selected = samples[sample.value];
    if (!selected) return;
    csv.value = selected.csv;
    goal.value = selected.goal;
    draw();
}

el("controls").addEventListener("submit", event => {
    event.preventDefault();
    draw();
});
sample.addEventListener("change", loadSample);
csv.addEventListener("input", () => { sample.value = "custom"; });
if (document.readyState === "complete") loadSample();
else window.addEventListener("load", loadSample, {once: true});
