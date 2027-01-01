function uint8ToBase64(u8Arr) {
  const CHUNK_SIZE = 0x8000;
  let c = [];
  for (let i = 0; i < u8Arr.length; i += CHUNK_SIZE) {
    c.push(String.fromCharCode.apply(null, u8Arr.subarray(i, i + CHUNK_SIZE)));
  }
  return btoa(c.join(""));
}
function base64ToUint8(b64) {
  const binary_string = atob(b64);
  const len = binary_string.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary_string.charCodeAt(i);
  }
  return bytes;
}
const el = (id) => document.getElementById(id);
function escapeName(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
}
function bounded(id, min, max) {
  return Math.min(max, Math.max(min, Math.round(Number(el(id).value) || min)));
}
function readGrid() {
  return [bounded("grid-cols", 5, 30), bounded("grid-rows", 5, 30)];
}
function setGrid() {
  const [cols, rows] = appData.grid || [15, 10];
  el("grid-cols").value = cols;
  el("grid-rows").value = rows;
}
function fitStage() {
  const [cols, rows] = readGrid();
  const area = el("center-stage");
  stageScale = Math.max(
    0.2,
    Math.min(
      1,
      (area.clientWidth - 48) / (40 * cols),
      (area.clientHeight - 130) / (40 * rows),
    ),
  );
  updateZoomUI();
  area.scrollTo(0, 0);
}

function validateProject(data) {
  const ids = new Set();
  function check(ok) {
    if (!ok) throw Error("Invalid project");
  }
  function item(obj) {
    check(
      typeof obj.id === "string" &&
        /^[a-z0-9]{1,32}$/.test(obj.id) &&
        !ids.has(obj.id) &&
        !(obj.id in Object.prototype),
    );
    ids.add(obj.id);
    check(typeof obj.name === "string");
  }
  check(Array.isArray(data.characters) && Array.isArray(data.acts));
  if (data.grid)
    check(
      Array.isArray(data.grid) &&
        data.grid.length === 2 &&
        data.grid.every((n) => Number.isInteger(n) && n >= 5 && n <= 30),
    );
  for (const c of data.characters) {
    item(c);
    check(/^#[a-f0-9]{6}$/i.test(c.color));
  }
  const cast = new Set(ids);
  for (const act of data.acts) {
    item(act);
    act.curtains ??= [];
    check(Array.isArray(act.curtains) && Array.isArray(act.scenes));
    for (const wall of act.curtains)
      check([wall.x1, wall.x2, wall.y1, wall.y2].every(Number.isFinite));
    for (const scene of act.scenes) {
      item(scene);
      check(
        scene.placements &&
          typeof scene.placements === "object" &&
          !Array.isArray(scene.placements),
      );
      for (const [id, p] of Object.entries(scene.placements)) {
        check(
          cast.has(id) &&
            Number.isFinite(p.x) &&
            Number.isFinite(p.y) &&
            typeof (p.note ?? "") === "string",
        );
      }
    }
  }
  return data;
}

let draftTimer;
function storeProject(key) {
  clearTimeout(draftTimer);
  draftTimer = null;
  syncHeaderToData();
  try {
    localStorage.setItem(key, JSON.stringify(appData));
    if (key === "draft" && location.hash.startsWith("#/data:")) {
      history.replaceState(null, "", location.href.split("#")[0]);
    }
    el("status").textContent = key === "draft" ? "자동 저장됨" : "저장됨";
    return true;
  } catch {
    el("status").textContent = "저장 실패";
    return false;
  }
}
function scheduleDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => storeProject("draft"), 300);
}
let noticeTimer;
function notifyUser(message, error = false) {
  const notice = el("notice");
  clearTimeout(noticeTimer);
  notice.classList.toggle("error", error);
  notice.textContent = message;
  notice.hidden = false;
  noticeTimer = setTimeout(() => notice.hidden = true, error ? 5000 : 2300);
}
function openRestore() {
  restoreError("");
  el("notice").hidden = true;
  el("restore").showModal();
}
function restoreError(message) {
  el("restore-error").textContent = message;
}
function saveToLocalStorage() {
  storeProject("draft");
  if (storeProject("stageSimulatorData")) notifyUser("프로젝트를 저장했어요.");
  else notifyUser("저장하지 못했어요. 저장 공간을 확인해 주세요.", true);
}
document
  .querySelectorAll(".project-info input")
  .forEach((input) => input.addEventListener("input", scheduleDraft));
document.addEventListener("visibilitychange", () => {
  if (document.hidden && draftTimer) {
    clearTimeout(draftTimer);
    storeProject("draft");
    draftTimer = null;
  }
});
window.addEventListener("pagehide", () => {
  if (draftTimer) storeProject("draft");
});

function decodeProject(code) {
  const encoded = code
    .trim()
    .split("#/data:")
    .pop()
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  if (encoded.length > 4000000) throw Error();
  const stream = new pako.Inflate();
  let size = 0;
  stream.onData = (chunk) => {
    size += chunk.length;
    if (size > 8000000) throw Error();
    stream.chunks.push(chunk);
  };
  stream.push(base64ToUint8(encoded), true);
  return validateProject(JSON.parse(new TextDecoder().decode(stream.result)));
}
function loadInitial() {
  try {
    const shared = location.hash.startsWith("#/data:");
    const raw = shared ? location.hash : localStorage.getItem("draft");
    if (!raw) return false;
    appData = shared ? decodeProject(raw) : validateProject(JSON.parse(raw));
    currentActId = appData.acts[0]?.id ?? null;
    currentSceneId = appData.acts[0]?.scenes[0]?.id ?? null;
    return true;
  } catch {
    notifyUser("프로젝트를 열 수 없어요. 불러오기에서 저장본을 확인해 주세요.", true);
    return false;
  }
}
function restoreProject(key) {
  try {
    const raw = key ? localStorage.getItem(key) : el("code").value.trim();
    if (!raw) return restoreError(key ? "이 기기에 해당 저장본이 없어요." : "공유 코드나 링크를 붙여넣어 주세요.");
    const next = key ? validateProject(JSON.parse(raw)) : decodeProject(raw);
    if (playIntervalId) togglePlay();
    saveState();
    appData = next;
    currentActId = currentSceneId = null;
    resetEditorStates();
    updateHeaderInputs();
    renderAll();
    fitStage();
    el("restore").close();
    el("code").value = "";
    notifyUser("프로젝트를 불러왔어요.");
  } catch {
    restoreError(key ? "저장본을 열 수 없어요." : "코드나 링크가 올바른지 확인해 주세요.");
  }
}
function showCopyDialog(value) {
  el("copy-value").value = value;
  el("copy-dialog").showModal();
  el("copy-value").select();
}
async function shareData() {
  syncHeaderToData();
  const code =
    "#/data:" +
    uint8ToBase64(pako.deflate(JSON.stringify(appData)))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "");
  if (window.ActPlanner?.shareCode) {
    if (!window.ActPlanner.shareCode(code)) showCopyDialog(code);
    return;
  }
  const value =
    location.protocol === "https:" &&
    location.hostname !== "appassets.androidplatform.net"
      ? location.href.split("#")[0] + code
      : code;
  try {
    await navigator.clipboard.writeText(value);
    notifyUser(value === code ? "공유 코드를 복사했어요." : "공유 링크를 복사했어요.");
  } catch {
    showCopyDialog(value);
  }
}
