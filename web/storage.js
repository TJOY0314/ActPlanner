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
function saveToLocalStorage() {
  storeProject("draft");
  if (!storeProject("stageSimulatorData")) alert("저장 공간을 확인하세요.");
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
    alert("프로젝트를 열 수 없습니다. 불러오기에서 저장본을 확인하세요.");
    return false;
  }
}
function restoreProject(key) {
  try {
    const raw = key ? localStorage.getItem(key) : el("code").value;
    if (!raw) return alert("저장본이나 공유 코드가 없습니다.");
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
  } catch {
    alert("저장본 또는 코드를 확인하세요.");
  }
}
async function shareData() {
  syncHeaderToData();
  const code =
    "#/data:" +
    uint8ToBase64(pako.deflate(JSON.stringify(appData)))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "");
  const value =
    location.protocol === "https:" &&
    location.hostname !== "appassets.androidplatform.net"
      ? location.href.split("#")[0] + code
      : code;
  try {
    await navigator.clipboard.writeText(value);
    alert("복사했습니다. 불러오기에서 붙여넣으세요.");
  } catch {
    prompt("공유 코드를 복사하세요.", value);
  }
}
