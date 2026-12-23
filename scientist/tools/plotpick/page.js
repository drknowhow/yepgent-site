// What the page adds to the demo: opening a file, following the theme, and copy buttons.
const form = document.getElementById("controls");
const csv = document.getElementById("csv");
const file = document.getElementById("file");

file.addEventListener("change", async () => {
    if (!file.files.length) return;
    csv.value = await file.files[0].text();
    csv.dispatchEvent(new Event("input"));
    document.getElementById("goal").value = "";
    file.value = "";
    form.requestSubmit();
});

// The chart takes its colors from the page when it is drawn, so draw it again.
const redraw = () => { if (csv.value) form.requestSubmit(); };
new MutationObserver(redraw).observe(document.documentElement, {attributeFilter: ["data-theme"]});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", redraw);

for (const block of document.querySelectorAll(".pp-lang pre.code")) {
    const box = document.createElement("div");
    box.className = "pp-code";
    block.replaceWith(box);
    block.tabIndex = 0; // long lines scroll
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "copy";
    button.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(block.textContent);
            button.textContent = "copied";
        } catch {
            getSelection().selectAllChildren(block);
            button.textContent = "selected";
        }
        setTimeout(() => { button.textContent = "copy"; }, 1600);
    });
    box.append(block, button);
}
