import { makeArchive, downloadArchive, parseArchive, previewRestore, applyRestore, SECTION_NAMES, listAlternatives, activateAlternative } from "./suite-backup.js";
import { keepDialogFocus } from "./suite-dialog.js";
document.querySelectorAll("dialog").forEach(keepDialogFocus);

function reflectTheme() {
  try { document.documentElement.dataset.theme = localStorage.getItem("offline-chess.theme.v1") || "dark"; }
  catch { document.documentElement.dataset.theme = "dark"; } // Keep recovery controls usable when storage fails.
}
reflectTheme();
const status = document.querySelector("[data-backup-status]");
const button = document.querySelector("[data-export]");
async function exportCurrent() {
  status.textContent = "Reading and validating all four Tools…";
  downloadArchive(await makeArchive());
  status.textContent = "Personal backup download offered. This does not prove you saved the file externally; keep a private copy.";
}
let busy = false;
async function run(action) {
  if (busy) return;
  busy = true;
  document.querySelectorAll("button, input, select").forEach(control => { control.disabled = true; });
  try { await action(); }
  catch (error) {
    document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
    status.textContent = error.message; status.focus();
  }
  finally {
    busy = false;
    document.querySelectorAll("button, input, select").forEach(control => { control.disabled = false; });
    const apply = document.querySelector("[data-apply-restore]");
    if (apply) apply.disabled = !preview;
  }
}
button.addEventListener("click", () => run(exportCurrent));
document.querySelector("[data-export-before]").addEventListener("click", () => run(exportCurrent));
document.querySelector("[data-checkpoint-export]").addEventListener("click", () => run(async () => {
  status.textContent = "Checkpointing open Tools and pausing their pages before reading all stores…";
  downloadArchive(await makeArchive({ checkpointClients: true }));
  status.textContent = "Consistent personal backup download offered. Open Tool tabs are paused; return to them explicitly. This does not prove you saved the file externally.";
}));
const fileInput = document.querySelector("[data-file]");
const previewElement = document.querySelector("[data-preview]");
const replaceDialog = document.querySelector("[data-replace-confirm]");
let archive, preview;
fileInput.addEventListener("change", () => run(async () => {
  preview = null; archive = null; previewElement.hidden = true;
  const file = fileInput.files[0];
  if (!file) return;
  status.textContent = "Validating the entire archive before any writes…";
  archive = await parseArchive(file);
  previewElement.replaceChildren();
  const heading = document.createElement("h3");
  heading.textContent = `Restore preview — ${archive.exportedAt}`;
  const fields = document.createElement("fieldset");
  const legend = document.createElement("legend"); legend.textContent = "Selected personal sections"; fields.append(legend);
  for (const tool of SECTION_NAMES.filter(tool => Object.hasOwn(archive.sections, tool))) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox"; input.value = tool; input.checked = true; input.dataset.section = tool;
    label.append(input, ` ${tool}`); fields.append(label);
  }
  const modeLabel = document.createElement("label"); modeLabel.textContent = "Restore mode ";
  const select = document.createElement("select"); select.dataset.mode = "";
  for (const [value, text] of [["merge", "Merge — keep existing work"], ["replace", "Replace selected personal sections"]]) {
    const option = document.createElement("option"); option.value = value; option.textContent = text; select.append(option);
  }
  modeLabel.append(select);
  const counts = document.createElement("p"); counts.dataset.counts = "";
  const apply = document.createElement("button"); apply.type = "button"; apply.textContent = "Apply merge restore"; apply.dataset.applyRestore = "";
  const cancel = document.createElement("button"); cancel.type = "button"; cancel.textContent = "Cancel restore";
  cancel.addEventListener("click", () => {
    preview = null; archive = null; previewElement.hidden = true; fileInput.value = "";
    status.textContent = "Restore cancelled. No personal data changed.";
  });
  apply.addEventListener("click", () => {
    if (!preview) return;
    if (preview.mode === "replace") {
      document.querySelector("[data-replace-description]").textContent = `Selected sections: ${preview.selected.join(", ")}. ${counts.textContent}`;
      replaceDialog.showModal(); document.querySelector("[data-replace-no]").focus();
    } else run(commitPreview);
  });
  previewElement.append(heading, fields, modeLabel, counts, apply, cancel);
  previewElement.hidden = false;
  await rebuildPreview();
}));
function selectedSections() {
  return [...previewElement.querySelectorAll("[data-section]:checked")].map(input => input.value);
}
async function rebuildPreview() {
  preview = null;
  const result = await previewRestore(archive, selectedSections(), previewElement.querySelector("[data-mode]").value);
  preview = result;
  const counts = Object.entries(result.counts).map(([tool, count]) => `${tool}: ${count.additions} new, ${count.duplicates} exact duplicates, ${count.conflicts} conflicts retained`).join("; ");
  previewElement.querySelector("[data-counts]").textContent = result.mode === "replace"
    ? `Replace contents of ${result.selected.join(", ")}. ${Object.entries(result.inventory).map(([tool, inventory]) => `${tool}: remove ${inventory.removing}; incoming ${inventory.incoming}`).join("; ")}. Explicit empty sections erase the selected existing content.`
    : counts;
  previewElement.querySelector("[data-apply-restore]").textContent = result.mode === "replace" ? "Review replacement confirmation" : "Apply merge restore";
  status.textContent = "Preview ready. No personal data has been changed. Merge keeps current activities and preferences; retained alternatives are listed after restore.";
}
previewElement.addEventListener("change", () => run(rebuildPreview));
async function commitPreview() {
  status.textContent = "Committing selected personal sections with a local recovery journal…";
  await applyRestore(preview, preview.mode === "replace");
  reflectTheme();
  preview = null; archive = null; previewElement.hidden = true; fileInput.value = "";
  replaceDialog.close();
  status.textContent = "Selected personal sections restored. Timers remain paused; use the normal Resume controls. Existing collections and Suite caches are unchanged.";
  await showAlternatives();
  status.focus();
}
document.querySelector("[data-replace-no]").addEventListener("click", () => replaceDialog.close());
document.querySelector("[data-replace-yes]").addEventListener("click", () => run(commitPreview));
const alternativeDialog = document.querySelector("[data-alternative-confirm]");
let selectedAlternative;
async function showAlternatives() {
  const items = await listAlternatives();
  const section = document.querySelector("[data-alternatives]"); section.hidden = !items.length;
  const list = section.querySelector("ul"); list.replaceChildren();
  for (const item of items) {
    const row = document.createElement("li"); row.textContent = `${item.label} — ${item.key}`;
    const activate = document.createElement("button"); activate.type = "button";
    const context = item.key === "handoff" || item.key === "offline-chess.reader.solution-study.v1";
    activate.textContent = item.key === "handoff" ? "Recover Handoff in Trainer" : context ? "Open retained Puzzle Solution Study" : "Activate retained alternative";
    activate.addEventListener("click", () => {
      selectedAlternative = item.id;
      document.querySelector("[data-alternative-description]").textContent = item.key === "handoff"
        ? `${item.label}. Recover this Puzzle Set in Trainer? Existing versions are preserved. No Run will be created and no timer will start; use Start or Resume in Trainer.`
        : `${item.label}. Replace the current ${item.tool} activity / preference with this retained version?${context ? " The originating Run is checked again; an unsolved, unrevealed solution cannot be opened. Ordinary PGN study stays unchanged." : ""}`;
      alternativeDialog.showModal(); document.querySelector("[data-alternative-no]").focus();
    });
    row.append(activate); list.append(row);
  }
}
document.querySelector("[data-alternative-no]").addEventListener("click", () => alternativeDialog.close());
document.querySelector("[data-alternative-yes]").addEventListener("click", () => run(async () => {
  const result = await activateAlternative(selectedAlternative);
  reflectTheme();
  alternativeDialog.close();
  if (result.href) { location.assign(result.href); return; }
  status.textContent = "Retained alternative activated. Your former activity / preference is retained; timers remain paused.";
  await showAlternatives();
  status.focus();
}));
run(showAlternatives);
