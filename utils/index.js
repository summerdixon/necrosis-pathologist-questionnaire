const IMAGE_FOLDER = "utils/images";
const IMAGE_PREFIX = "img_";
const IMAGE_EXTENSIONS = ["jpeg", "jpg", "png", "tif", "tiff"];
let imagePaths = [];
let MAX_ID = 0;

const QUESTIONS = [
    { name: "artifacts", text: "How would you rate the image quality with respect to staining artifacts?",
      options: ["Many artifacts", "Acceptable", "Free of artifacts"] },
    { name: "nuclear", text: "How would you rate the clarity of nuclear detail?",
      options: ["Unacceptable", "Acceptable", "Very good"] },
    { name: "cytoplasmic", text: "How would you rate the clarity of cytoplasmic detail?",
      options: ["Unacceptable", "Acceptable", "Very good"] },
    { name: "extracellular", text: "How would you rate the clarity of extracellular detail?",
      options: ["Unacceptable", "Acceptable", "Very good"] },
    { name: "ratio", text: "What is the ratio of stained to unstained cells in this image?",
      options: ["Most cells are unstained", "Similar numbers of stained and unstained cells", "Most cells are stained"] },
    { name: "diagnostic", text: "Overall diagnostic adequacy",
      options: ["Non-diagnostic", "Adequate", "Optimal"] }
];

function buildQuestions() {
    const container = document.getElementById("questions");
    QUESTIONS.forEach(q => {
        const fieldset = document.createElement("fieldset");
        fieldset.className = "scale-question";

        const legend = document.createElement("legend");
        legend.textContent = q.text;
        fieldset.appendChild(legend);

        const scale = document.createElement("div");
        scale.className = "scale";
        q.options.forEach((label, i) => {
            const value = i + 1;
            const option = document.createElement("label");
            option.className = "scale-option";
            option.innerHTML =
                `<input type="radio" name="${q.name}" value="${value}">` +
                `<span class="scale-number">${value}</span>` +
                `<span class="scale-label">${label}</span>`;
            scale.appendChild(option);
        });
        fieldset.appendChild(scale);
        container.appendChild(fieldset);
    });
}

buildQuestions();
let id = 1;
let furthestId = 1;
let globalScores = [];

const previousButton = document.getElementById("previous-button");
const nextButton = document.getElementById("next-button");
const saveButton = document.getElementById("save-button");
previousButton.addEventListener("click", goToPrevious);
nextButton.addEventListener("click", goToNext);
saveButton.addEventListener("click", downloadCSV);

const form = document.getElementById('question-form');

form.addEventListener("submit", function(event) {
    event.preventDefault();
    saveCurrentScores();
});

form.addEventListener("change", saveCurrentScores);

function switchDiv(divId) {
    const boxes = document.querySelectorAll('.content-box');
      boxes.forEach(box => box.classList.add('hidden'));

      const activeDiv = document.getElementById(divId);
      activeDiv.classList.remove('hidden');
}

function saveCurrentScores() {
    const formData = new FormData(form);

    const entry = {};
    QUESTIONS.forEach(q => { entry[q.name] = formData.get(q.name); });
    entry.comments = formData.get("comments");
    globalScores[id - 1] = entry;

    renderNav();
    writeJSON();
}

function goToNext() {
    if (id < MAX_ID) jumpTo(id + 1);
}

function goToPrevious() {
    if (id > 1) jumpTo(id - 1);
}

function jumpTo(target) {
    if (target === id) return;
    saveCurrentScores();
    id = target;
    updateQuestion();
}

function updateButtons() {
    previousButton.classList.toggle("hidden", id === 1);
    nextButton.classList.toggle("hidden", id === MAX_ID);
    saveButton.classList.toggle("hidden", id !== MAX_ID);
}

function isComplete(s) {
    return !!s && QUESTIONS.every(q => s[q.name]);
}

function renderNav() {
    const nav = document.getElementById("image-nav");
    nav.innerHTML = "";
    for (let i = 1; i <= MAX_ID; i++) {
        const link = document.createElement("a");
        link.href = "#";
        link.textContent = i;
        link.className = "nav-link " + (isComplete(globalScores[i - 1]) ? "complete" : "incomplete");
        if (i === id) {
            link.classList.add("current");
            link.setAttribute("aria-current", "page");
        }
        link.addEventListener("click", event => {
            event.preventDefault();
            jumpTo(i);
        });
        nav.appendChild(link);
    }
}

function updateQuestion() {
    document.getElementById("question-title").textContent = `Image ${id}`;
    document.getElementById("question-image").src = imagePaths[id - 1];
    restoreScores();
    updateButtons();
}

function restoreScores() {
    const scores = globalScores[id - 1];
    form.reset();
    renderNav();
    if (!scores) return;

    for (const [name, value] of Object.entries(scores)) {
        if (value === null) continue;

        if (name === "comments") {
            form.elements["comments"].value = value;
            continue;
        }

        const radio = form.querySelector(
            `input[name="${name}"][value="${value}"]`
        );

        if (radio) radio.checked = true;
    }
}

function allAnswered() {
    for (let i = 0; i < MAX_ID; i++) {
        if (!isComplete(globalScores[i])) return false;
    }
    return true;
}

function csvEscape(value) {
    const s = String(value ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCSV() {
    saveCurrentScores();

    if (!allAnswered()) {
        alert("Please answer every question on every image before exporting.");
        return;
    }

    const headers = ["image_id", ...QUESTIONS.map(q => q.name), "comments"];

    const rows = [];
    globalScores.slice(0, MAX_ID).forEach((s, i) => {
        if (!s) return;
        const row = { image_id: i + 1, ...s };
        rows.push(headers.map(h => csvEscape(row[h])).join(","));
    });

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "pathology_scores.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let fileHandle = null;
const STORAGE_KEY = "pathology_scores_v2";
const supportsFolderPicker = "showDirectoryPicker" in window;
const folderButton = document.getElementById("folder-button");
const jsonInput = document.getElementById("json-input");

if (supportsFolderPicker) {
    folderButton.addEventListener("click", pickFolder);
} else {
    setupFallback();
}

function setupFallback() {
    folderButton.textContent = "Resume from saved JSON (optional)";
    folderButton.addEventListener("click", () => jsonInput.click());
    jsonInput.addEventListener("change", loadJSONFile);

    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            globalScores = JSON.parse(saved);
            restoreScores();
        }
    } catch (err) {
        console.error("Could not read saved progress:", err);
    }

    document.getElementById("proceed-button").disabled = false;
}

async function loadJSONFile() {
    const file = jsonInput.files[0];
    if (!file) return;
    try {
        const text = await file.text();
        if (text.trim()) {
            globalScores = JSON.parse(text);
            restoreScores();
            writeJSON();
        }
    } catch (err) {
        alert("Could not read that JSON file.");
        console.error(err);
    }
}

async function pickFolder() {
    try {
        const dirHandle = await window.showDirectoryPicker({ mode: "readwrite" });
        fileHandle = await dirHandle.getFileHandle("pathology_scores.json", { create: true });

        const text = await (await fileHandle.getFile()).text();
        if (text.trim()) {
            globalScores = JSON.parse(text);
            restoreScores();
        }
        await writeJSON();
        const proceedButton = document.getElementById('proceed-button');
        proceedButton.disabled = false;
    } catch (err) {
        console.error("Folder selection failed:", err);
    }
}

async function writeJSON() {
    if (!fileHandle) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(globalScores));
        } catch (err) {
            console.error("Failed to save progress locally:", err);
        }
        return;
    }
    try {
        const writable = await fileHandle.createWritable();
        await writable.write(JSON.stringify(globalScores, null, 2));
        await writable.close();
    } catch (err) {
        console.error("Failed to write JSON:", err);
    }
}

function imageExists(src) {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = src;
    });
}

async function findImages() {
    const found = [];
    for (let i = 1; ; i++) {
        let match = null;
        for (const ext of IMAGE_EXTENSIONS) {
            const src = `${IMAGE_FOLDER}/${IMAGE_PREFIX}${i}.${ext}`;
            if (await imageExists(src)) {
                match = src;
                break;
            }
        }
        if (!match) break;
        found.push(match);
    }
    return found;
}

async function init() {
    const proceedButton = document.getElementById("proceed-button");
    proceedButton.disabled = true;

    imagePaths = await findImages();
    MAX_ID = imagePaths.length;

    if (MAX_ID === 0) {
        alert(`No images found. Add files named ${IMAGE_PREFIX}1, ${IMAGE_PREFIX}2, ... to the ${IMAGE_FOLDER} folder.`);
        return;
    }

    proceedButton.disabled = supportsFolderPicker && !fileHandle;
    updateQuestion();
}

init();
