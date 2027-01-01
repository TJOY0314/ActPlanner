let appData = {
  projectName: "내 프로젝트",
  projectVersion: "v1.0",
  acts: [],
  characters: [],
};

let currentActId = null;
let currentSceneId = null;
let selectedCharId = null;
let activeBubbleCharId = null;
let showCharDeleteConfirmState = false;
let showCurtainDeleteConfirmState = false;
let drawStartPoint = null;
let mouseHoverGrid = null;
let selectedObject = null;
let playIntervalId = null;
let stageScale = 1;
let initialPinchDistance = null;
let initialScale = 1;

let hasDragged = false;
let undoStack = [];
let redoStack = [];

window.onload = () => {
  if (!loadInitial()) {
    if (appData.acts.length === 0) {
      appData.acts.push({
        id: generateId(),
        name: "1막",
        collapsed: false,
        curtains: [],
        scenes: [{ id: generateId(), name: "1장", placements: {} }],
      });
      currentActId = appData.acts[0].id;
      currentSceneId = appData.acts[0].scenes[0].id;
    }
  }
  updateHeaderInputs();
  setupEventListeners();
  renderAll();
  fitStage();
};

function generateId() {
  return Math.random().toString(36).substr(2, 9);
}

function toggleLeftPanel() {
  const panel = document.getElementById("left-panel");
  const toggleBtn = document.getElementById("left-panel-toggle");
  panel.classList.toggle("panel-open");
  toggleBtn.classList.toggle("open");
  toggleBtn.innerText = panel.classList.contains("panel-open")
    ? "◀ 닫기"
    : "막/장 ▶";
  if (panel.classList.contains("panel-open")) {
    document.getElementById("right-panel").classList.remove("panel-open");
    document.getElementById("right-panel-toggle").classList.remove("open");
    document.getElementById("right-panel-toggle").innerText = "◀ 인물";
  }
}

function toggleRightPanel() {
  const panel = document.getElementById("right-panel");
  const toggleBtn = document.getElementById("right-panel-toggle");
  panel.classList.toggle("panel-open");
  toggleBtn.classList.toggle("open");
  toggleBtn.innerText = panel.classList.contains("panel-open")
    ? "닫기 ▶"
    : "◀ 인물";
  if (panel.classList.contains("panel-open")) {
    document.getElementById("left-panel").classList.remove("panel-open");
    document.getElementById("left-panel-toggle").classList.remove("open");
    document.getElementById("left-panel-toggle").innerText = "막/장 ▶";
  }
}

function updateHeaderInputs() {
  setGrid();
  document.getElementById("project-name").value =
    appData.projectName || "연극 동선 기획";
  document.getElementById("project-version").value =
    appData.projectVersion || "v1.0";
}
function syncHeaderToData() {
  appData.projectName = document.getElementById("project-name").value;
  appData.projectVersion = document.getElementById("project-version").value;
}

function saveState() {
  scheduleDraft();
  syncHeaderToData();
  undoStack.push(JSON.stringify(appData));
  if (undoStack.length > 50) undoStack.shift();
  redoStack = [];
}
function undo() {
  if (undoStack.length > 0) {
    redoStack.push(JSON.stringify(appData));
    appData = JSON.parse(undoStack.pop());
    updateHeaderInputs();
    resetEditorStates();
    renderAll();
  }
}
function redo() {
  if (redoStack.length > 0) {
    undoStack.push(JSON.stringify(appData));
    appData = JSON.parse(redoStack.pop());
    updateHeaderInputs();
    resetEditorStates();
    renderAll();
  }
}
function resetEditorStates() {
  scheduleDraft();
  selectedCharId =
    drawStartPoint =
    editingActId =
    editingSceneId =
    editingCharId =
      null;
  selectedObject = null;
  activeBubbleCharId = null;
  showCharDeleteConfirmState = false;
  showCurtainDeleteConfirmState = false;
  if (!appData.acts.find((a) => a.id === currentActId)) {
    currentActId = appData.acts.length > 0 ? appData.acts[0].id : null;
    currentSceneId = null;
  }
  const act = appData.acts.find((a) => a.id === currentActId);
  if (act && !act.scenes.find((s) => s.id === currentSceneId)) {
    currentSceneId = act.scenes.length > 0 ? act.scenes[0].id : null;
  }
}

function updateZoomUI() {
  const wrapper = document.getElementById("stage-wrapper");
  const container = document.getElementById("stage-container");
  wrapper.style.transform = `scale(${stageScale})`;

  const baseWidth = parseInt(wrapper.style.width) || 0;
  const baseHeight = parseInt(wrapper.style.height) || 0;
  container.style.width = baseWidth * stageScale + "px";
  container.style.height = baseHeight * stageScale + "px";

  document.getElementById("zoom-indicator").innerText =
    `${Math.round(stageScale * 100)}%`;
}

function setupEventListeners() {
  const centerStage = document.getElementById("center-stage");

  centerStage.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      stageScale = Math.max(0.2, Math.min(stageScale + delta, 3));
      updateZoomUI();
    },
    { passive: false },
  );

  centerStage.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 2) {
        initialPinchDistance = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
        initialScale = stageScale;
      }
    },
    { passive: false },
  );

  centerStage.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length === 2 && initialPinchDistance) {
        e.preventDefault();
        const currentDistance = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
        stageScale = Math.max(
          0.2,
          Math.min(initialScale * (currentDistance / initialPinchDistance), 3),
        );
        updateZoomUI();
      }
    },
    { passive: false },
  );
  centerStage.addEventListener("touchend", (e) => {
    if (e.touches.length < 2) initialPinchDistance = null;
  });

  let isDraggingStage = false;
  let startX, startY, scrollLeft, scrollTop;

  const startDrag = (e) => {
    if (
      e.target.closest(".char-marker") ||
      e.target.closest(".stage-controls") ||
      e.target.tagName === "INPUT" ||
      e.target.tagName === "BUTTON"
    )
      return;

    isDraggingStage = true;
    hasDragged = false;

    const clientX = e.touches ? e.touches[0].pageX : e.pageX;
    const clientY = e.touches ? e.touches[0].pageY : e.pageY;

    startX = clientX - centerStage.offsetLeft;
    startY = clientY - centerStage.offsetTop;
    scrollLeft = centerStage.scrollLeft;
    scrollTop = centerStage.scrollTop;

    centerStage.style.cursor = "grabbing";
  };

  const onDrag = (e) => {
    if (!isDraggingStage || (e.touches && e.touches.length > 1)) return;

    const clientX = e.touches ? e.touches[0].pageX : e.pageX;
    const clientY = e.touches ? e.touches[0].pageY : e.pageY;

    const x = clientX - centerStage.offsetLeft;
    const y = clientY - centerStage.offsetTop;

    if (Math.abs(x - startX) > 5 || Math.abs(y - startY) > 5) {
      hasDragged = true;
    }

    const walkX = x - startX;
    const walkY = y - startY;

    centerStage.scrollLeft = scrollLeft - walkX;
    centerStage.scrollTop = scrollTop - walkY;
  };

  const stopDrag = () => {
    isDraggingStage = false;
    centerStage.style.cursor = "grab";
  };

  centerStage.addEventListener("mousedown", startDrag);
  centerStage.addEventListener("mousemove", onDrag);
  window.addEventListener("mouseup", stopDrag);

  centerStage.addEventListener("touchstart", startDrag, { passive: true });
  centerStage.addEventListener("touchmove", onDrag, { passive: true });
  window.addEventListener("touchend", stopDrag);

  const interactionLayer = document.getElementById("interaction-layer");
  const handleMove = (e) => {
    if (e.touches && e.touches.length > 1) return;
    const rect = interactionLayer.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const exactX = (clientX - rect.left) / (40 * stageScale);
    const exactY = (clientY - rect.top) / (40 * stageScale);
    const gridX = Math.round(exactX);
    const gridY = Math.round(exactY);
    if (
      !mouseHoverGrid ||
      mouseHoverGrid.x !== gridX ||
      mouseHoverGrid.y !== gridY
    ) {
      mouseHoverGrid = { x: gridX, y: gridY };
      if (
        document.getElementById("stage-mode").value === "draw" &&
        drawStartPoint
      )
        renderStage();
    }
  };

  interactionLayer.addEventListener("mousemove", handleMove);
  interactionLayer.addEventListener("touchmove", handleMove);
  interactionLayer.addEventListener("click", handleStageClick);
  interactionLayer.addEventListener("mouseleave", () => {
    mouseHoverGrid = null;
    renderStage();
  });

  document.getElementById("stage-mode").addEventListener("change", () => {
    drawStartPoint = null;
    selectedObject = null;
    activeBubbleCharId = null;
    renderStage();
  });
  document
    .getElementById("project-name")
    .addEventListener("change", syncHeaderToData);
  document
    .getElementById("project-version")
    .addEventListener("change", syncHeaderToData);

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && (e.key === "z" || e.key === "Z")) {
      e.preventDefault();
      redo();
    } else if (e.ctrlKey && (e.key === "z" || e.key === "Z")) {
      e.preventDefault();
      undo();
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      if (
        document.activeElement.tagName === "INPUT" ||
        document.activeElement.tagName === "TEXTAREA"
      )
        return;
      e.preventDefault();
      if (selectedObject) deleteSelectedObject();
      else if (currentSceneId) {
        if (confirm("현재 장면 삭제?"))
          deleteScene(currentActId, currentSceneId);
      } else if (currentActId) {
        if (confirm("현재 막 삭제?")) deleteAct(currentActId);
      }
    }
  });
}

function deleteSelectedObject() {
  if (!selectedObject) return;
  saveState();
  if (selectedObject.type === "char") {
    const scene = appData.acts
      .find((a) => a.id === selectedObject.actId)
      ?.scenes.find((s) => s.id === selectedObject.sceneId);
    if (scene && scene.placements[selectedObject.charId])
      delete scene.placements[selectedObject.charId];
  } else if (selectedObject.type === "curtain") {
    const act = appData.acts.find((a) => a.id === selectedObject.actId);
    if (act)
      act.curtains = act.curtains.filter(
        (c) => c.id !== selectedObject.curtainId,
      );
  }
  selectedObject = null;
  activeBubbleCharId = null;
  showCharDeleteConfirmState = false;
  showCurtainDeleteConfirmState = false;
  renderStage();
}
function showCharDeleteConfirm(show) {
  showCharDeleteConfirmState = show;
  renderCharactersOnStage();
}
function showCurtainDeleteConfirm(show) {
  showCurtainDeleteConfirmState = show;
  document.getElementById("curtain-normal-view").style.display = show
    ? "none"
    : "block";
  document.getElementById("curtain-confirm-view").style.display = show
    ? "block"
    : "none";
}

let editingActId = null,
  editingSceneId = null,
  editingCharId = null;
function addAct() {
  saveState();
  const act = {
    id: generateId(),
    name: `${appData.acts.length + 1}막`,
    collapsed: false,
    curtains: [],
    scenes: [],
  };
  appData.acts.push(act);
  currentActId = act.id;
  currentSceneId = null;
  renderScriptList();
  renderStage();
}
function addScene() {
  if (!currentActId) return alert("막 선택 요망.");
  saveState();
  const act = appData.acts.find((a) => a.id === currentActId);
  const scene = {
    id: generateId(),
    name: `${act.scenes.length + 1}장`,
    placements: {},
  };
  act.scenes.push(scene);
  act.collapsed = false;
  currentSceneId = scene.id;
  activeBubbleCharId = null;
  selectedObject = null;
  renderScriptList();
  renderCharactersOnStage();
}
function deleteAct(actId) {
  saveState();
  appData.acts = appData.acts.filter((a) => a.id !== actId);
  if (currentActId === actId) {
    currentActId = appData.acts.length > 0 ? appData.acts[0].id : null;
    const newAct = getCurrentAct();
    currentSceneId =
      newAct && newAct.scenes.length > 0 ? newAct.scenes[0].id : null;
  }
  editingActId = null;
  renderAll();
}
function deleteScene(actId, sceneId) {
  saveState();
  const act = appData.acts.find((a) => a.id === actId);
  if (act) {
    act.scenes = act.scenes.filter((s) => s.id !== sceneId);
    if (currentSceneId === sceneId)
      currentSceneId = act.scenes.length > 0 ? act.scenes[0].id : null;
  }
  editingSceneId = null;
  renderAll();
}
function toggleActCollapse(actId, e) {
  e.stopPropagation();
  const act = appData.acts.find((a) => a.id === actId);
  if (act) {
    act.collapsed = !act.collapsed;
    currentActId = actId;
    renderScriptList();
  }
}
function selectAct(actId) {
  currentActId = actId;
  currentSceneId = null;
  selectedObject = null;
  renderScriptList();
  renderStage();
}
function selectScene(actId, sceneId) {
  currentActId = actId;
  currentSceneId = sceneId;
  activeBubbleCharId = null;
  selectedObject = null;
  renderScriptList();
  renderStage();
}
function startActEdit(id, e) {
  e.stopPropagation();
  editingActId = id;
  renderScriptList();
}
function saveActEdit(id, e) {
  e.stopPropagation();
  const input = document.getElementById(`edit-act-${id}`);
  if (input.value.trim() === "") return alert("입력 오류");
  saveState();
  appData.acts.find((a) => a.id === id).name = input.value;
  editingActId = null;
  renderScriptList();
}
function startSceneEdit(id, e) {
  e.stopPropagation();
  editingSceneId = id;
  renderScriptList();
}
function saveSceneEdit(actId, sceneId, e) {
  e.stopPropagation();
  const input = document.getElementById(`edit-scene-${sceneId}`);
  if (input.value.trim() === "") return alert("입력 오류");
  saveState();
  appData.acts
    .find((a) => a.id === actId)
    .scenes.find((s) => s.id === sceneId).name = input.value;
  editingSceneId = null;
  renderScriptList();
}
function addCharacter() {
  const name = document.getElementById("new-char-name").value;
  const color = document.getElementById("new-char-color").value;
  if (!name) return alert("이름 입력 요망.");
  saveState();
  appData.characters.push({ id: generateId(), name, color });
  document.getElementById("new-char-name").value = "";
  renderCharList();
}
function deleteChar(charId) {
  if (!confirm("삭제 확인?")) return;
  saveState();
  appData.characters = appData.characters.filter((c) => c.id !== charId);
  if (selectedCharId === charId) selectedCharId = null;
  appData.acts.forEach((act) => {
    act.scenes.forEach((scene) => {
      if (scene.placements[charId]) delete scene.placements[charId];
    });
  });
  editingCharId = null;
  renderAll();
}
function selectCharToPlace(id) {
  selectedCharId = id;
  document.getElementById("stage-mode").value = "place";
  renderCharList();
}
function startCharEdit(id, e) {
  e.stopPropagation();
  editingCharId = id;
  renderCharList();
}
function saveCharEdit(id, e) {
  e.stopPropagation();
  const newName = document.getElementById(`edit-name-${id}`).value;
  const newColor = document.getElementById(`edit-color-${id}`).value;
  if (newName.trim() === "") return alert("입력 오류");
  saveState();
  const char = appData.characters.find((c) => c.id === id);
  char.name = newName;
  char.color = newColor;
  editingCharId = null;
  renderCharList();
  renderCharactersOnStage();
}

function renderScriptList() {
  const container = document.getElementById("script-list");
  container.innerHTML = "";
  appData.acts.forEach((act) => {
    const actDiv = document.createElement("div");
    actDiv.className = `item-card act-card ${act.id === currentActId && !currentSceneId ? "active" : ""}`;
    if (editingActId === act.id) {
      actDiv.innerHTML = `<div class="act-header"><input type="text" id="edit-act-${act.id}" value="${escapeName(act.name)}" class="edit-input" style="flex:1;" onclick="event.stopPropagation()"><button class="btn-icon btn-danger" onclick="deleteAct('${act.id}')">🗑️</button><button class="btn-icon" onclick="saveActEdit('${act.id}', event)">💾</button></div>`;
    } else {
      actDiv.innerHTML = `<div class="act-header" onclick="selectAct('${act.id}')"><span style="flex:1;">${escapeName(act.name)}</span><div style="display:flex; gap:5px;"><button class="btn-icon" onclick="startActEdit('${act.id}', event)">✏️</button><button class="btn-icon" onclick="toggleActCollapse('${act.id}', event)">${act.collapsed ? "▼" : "▲"}</button></div></div>`;
    }
    container.appendChild(actDiv);
    if (!act.collapsed) {
      act.scenes.forEach((scene) => {
        const sceneDiv = document.createElement("div");
        sceneDiv.className = `item-card scene-card ${scene.id === currentSceneId ? "active" : ""}`;
        if (editingSceneId === scene.id) {
          sceneDiv.innerHTML = `<input type="text" id="edit-scene-${scene.id}" value="${escapeName(scene.name)}" class="edit-input" style="flex:1;" onclick="event.stopPropagation()"><button class="btn-icon btn-danger" onclick="deleteScene('${act.id}', '${scene.id}')">🗑️</button><button class="btn-icon" onclick="saveSceneEdit('${act.id}', '${scene.id}', event)">💾</button>`;
          sceneDiv.onclick = (e) => e.stopPropagation();
        } else {
          sceneDiv.innerHTML = `<span style="flex:1;">${escapeName(scene.name)}</span><button class="btn-icon" onclick="startSceneEdit('${scene.id}', event)">✏️</button>`;
          sceneDiv.onclick = () => selectScene(act.id, scene.id);
        }
        container.appendChild(sceneDiv);
      });
    }
  });
}
function renderCharList() {
  const container = document.getElementById("char-list");
  container.innerHTML = "";
  appData.characters.forEach((char) => {
    const div = document.createElement("div");
    div.className = `item-card ${char.id === selectedCharId ? "active" : ""}`;
    if (editingCharId === char.id) {
      div.innerHTML = `<input type="color" id="edit-color-${char.id}" value="${char.color}" style="width:25px; height:25px; border:none; padding:0;"><input type="text" id="edit-name-${char.id}" value="${escapeName(char.name)}" class="edit-input" style="flex:1; margin: 0 5px;"><button class="btn-icon btn-danger" onclick="deleteChar('${char.id}')">🗑️</button><button class="btn-icon" onclick="saveCharEdit('${char.id}', event)">💾</button>`;
    } else {
      div.innerHTML = `<div class="char-item-content" onclick="selectCharToPlace('${char.id}')"><span class="char-color-dot" style="background:${char.color};"></span><span>${escapeName(char.name)}</span></div><div style="display:flex; gap:5px;"><button class="btn-icon" onclick="startCharEdit('${char.id}', event)">✏️</button></div>`;
    }
    container.appendChild(div);
  });
}
function getCurrentAct() {
  return appData.acts.find((a) => a.id === currentActId);
}
function getCurrentScene() {
  const act = getCurrentAct();
  return act ? act.scenes.find((s) => s.id === currentSceneId) : null;
}

function updateGridSize() {
  saveState();
  appData.grid = readGrid();
  setGrid();
  renderStage();
  fitStage();
}
function renderStage() {
  const cols = parseInt(document.getElementById("grid-cols").value);
  const rows = parseInt(document.getElementById("grid-rows").value);
  const gridSize = 40;
  const wrapper = document.getElementById("stage-wrapper");
  const canvas = document.getElementById("grid-canvas");
  const container = document.getElementById("stage-container");
  const width = cols * gridSize;
  const height = rows * gridSize;

  wrapper.style.width = width + "px";
  wrapper.style.height = height + "px";
  canvas.width = width;
  canvas.height = height;
  container.style.width = width * stageScale + "px";
  container.style.height = height * stageScale + "px";

  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "#e1e5eb";
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const act = getCurrentAct();
  if (act && act.curtains) {
    act.curtains.forEach((line) => {
      ctx.beginPath();
      ctx.moveTo(line.x1 * gridSize, line.y1 * gridSize);
      ctx.lineTo(line.x2 * gridSize, line.y2 * gridSize);
      if (
        selectedObject &&
        selectedObject.type === "curtain" &&
        selectedObject.curtainId === line.id
      ) {
        ctx.strokeStyle = "rgba(255, 59, 48, 0.8)";
        ctx.lineWidth = 6;
        ctx.stroke();
      } else {
        ctx.strokeStyle = "#2c3e50";
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    });
  }

  if (
    document.getElementById("stage-mode").value === "draw" &&
    drawStartPoint &&
    mouseHoverGrid
  ) {
    ctx.strokeStyle = "#ff9f43";
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(drawStartPoint.x * gridSize, drawStartPoint.y * gridSize);
    ctx.lineTo(mouseHoverGrid.x * gridSize, mouseHoverGrid.y * gridSize);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const curtainToolbar = document.getElementById("curtain-toolbar");
  if (selectedObject && selectedObject.type === "curtain") {
    const line = act.curtains.find((c) => c.id === selectedObject.curtainId);
    if (line) {
      const cx = ((line.x1 + line.x2) / 2) * gridSize;
      const cy = ((line.y1 + line.y2) / 2) * gridSize;
      curtainToolbar.style.left = cx + "px";
      curtainToolbar.style.top = cy + "px";
      curtainToolbar.classList.add("active");
    } else {
      curtainToolbar.classList.remove("active");
    }
  } else {
    curtainToolbar.classList.remove("active");
    showCurtainDeleteConfirm(false);
  }

  renderCharactersOnStage();
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const l2 = (x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2);
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}
function handleStageClick(e) {
  if (hasDragged) return;

  const mode = document.getElementById("stage-mode").value;
  const wrapper = document.getElementById("stage-wrapper");
  const rect = wrapper.getBoundingClientRect();
  const gridSize = 40;

  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;

  const exactX = (clientX - rect.left) / (gridSize * stageScale);
  const exactY = (clientY - rect.top) / (gridSize * stageScale);
  const gridX = Math.round(exactX);
  const gridY = Math.round(exactY);

  const act = getCurrentAct();
  if (mode === "place") {
    if (activeBubbleCharId) {
      activeBubbleCharId = null;
      showCharDeleteConfirmState = false;
      renderStage();
      return;
    }
    let clickedCurtain = null;
    if (act && act.curtains) {
      for (let c of act.curtains) {
        if (distToSegment(exactX, exactY, c.x1, c.y1, c.x2, c.y2) < 0.3) {
          clickedCurtain = c;
          break;
        }
      }
    }
    if (clickedCurtain) {
      selectedObject = {
        type: "curtain",
        actId: currentActId,
        curtainId: clickedCurtain.id,
      };
      selectedCharId = null;
      showCurtainDeleteConfirmState = false;
      renderCharList();
      renderStage();
      return;
    }

    if (selectedCharId) {
      const scene = getCurrentScene();
      if (scene) {
        saveState();
        scene.placements[selectedCharId] = {
          x: gridX,
          y: gridY,
          note: scene.placements[selectedCharId]?.note || "",
        };
        selectedObject = {
          type: "char",
          actId: currentActId,
          sceneId: currentSceneId,
          charId: selectedCharId,
        };
        renderStage();
      } else {
        alert("장면을 먼저 선택해주세요.");
      }
    } else {
      selectedObject = null;
      renderStage();
    }
  } else if (mode === "draw") {
    if (!act) return alert("막을 먼저 선택해주세요.");
    if (!drawStartPoint) {
      drawStartPoint = { x: gridX, y: gridY };
    } else {
      saveState();
      if (!act.curtains) act.curtains = [];
      act.curtains.push({
        id: generateId(),
        x1: drawStartPoint.x,
        y1: drawStartPoint.y,
        x2: gridX,
        y2: gridY,
      });
      drawStartPoint = null;
      renderStage();
    }
  }
}

function renderCharactersOnStage() {
  const layer = document.getElementById("characters-layer");
  const gridSize = 40;
  const scene = getCurrentScene();
  const currentDOMChars = Array.from(layer.children);
  const placedIds = scene ? Object.keys(scene.placements) : [];
  currentDOMChars.forEach((el) => {
    const charId = el.getAttribute("data-char-id");
    if (!placedIds.includes(charId)) {
      el.style.opacity = "0";
      setTimeout(() => {
        if (el.parentNode) el.remove();
      }, 300);
    }
  });
  if (!scene) return;

  placedIds.forEach((charId) => {
    const pos = scene.placements[charId];
    const charData = appData.characters.find((c) => c.id === charId);
    if (!charData) return;
    let charEl = layer.querySelector(`[data-char-id="${charId}"]`);
    const isSelected =
      selectedObject &&
      selectedObject.type === "char" &&
      selectedObject.charId === charId &&
      selectedObject.sceneId === currentSceneId;
    const isBubbleActive = activeBubbleCharId === charId;

    if (!charEl) {
      charEl = document.createElement("div");
      charEl.className = "char-marker";
      charEl.setAttribute("data-char-id", charId);
      charEl.style.opacity = "0";
      charEl.innerHTML = `<span class="char-name-txt"></span><div class="mini-bubble">💬</div><div class="speech-bubble" onclick="event.stopPropagation()"><div class="bubble-normal-view"><textarea placeholder="대사 또는 동선 주석..."></textarea><div class="bubble-actions"><button class="btn btn-primary btn-save-bubble" style="padding:4px 10px; font-size:12px; flex:1;">저장</button><button class="btn btn-danger" style="padding:4px 8px; font-size:12px;" onclick="showCharDeleteConfirm(true)">🗑️</button></div></div><div class="bubble-confirm-view" style="display:none; text-align:center; padding:5px 0;"><p style="color:var(--danger); font-weight:600; font-size:0.85rem; margin-bottom:10px;">정말 삭제하시겠습니까?</p><div style="display:flex; gap:8px; justify-content:center;"><button class="btn" style="padding:6px 12px; font-size:0.8rem;" onclick="showCharDeleteConfirm(false)">취소</button><button class="btn btn-primary" style="padding:6px 12px; font-size:0.8rem; background:var(--danger);" onclick="deleteSelectedObject()">삭제</button></div></div></div>`;
      layer.appendChild(charEl);
      charEl.onclick = (e) => {
        e.stopPropagation();
        selectedObject = {
          type: "char",
          actId: currentActId,
          sceneId: currentSceneId,
          charId: charId,
        };
        if (activeBubbleCharId === charId) {
          activeBubbleCharId = null;
        } else {
          activeBubbleCharId = charId;
          showCharDeleteConfirmState = false;
        }
        renderStage();
      };
      charEl.querySelector(".btn-save-bubble").onclick = (e) => {
        e.stopPropagation();
        saveState();
        scene.placements[charId].note = charEl.querySelector("textarea").value;
        activeBubbleCharId = null;
        renderStage();
      };
      setTimeout(() => {
        charEl.style.opacity = "1";
      }, 10);
    } else {
      charEl.style.opacity = "1";
    }

    charEl.querySelector(".char-name-txt").innerText = charData.name.charAt(0);
    charEl.style.backgroundColor = charData.color;
    if (isSelected) charEl.classList.add("selected");
    else charEl.classList.remove("selected");
    charEl.style.left = pos.x * gridSize + "px";
    charEl.style.top = pos.y * gridSize + "px";

    const textarea = charEl.querySelector("textarea");
    if (textarea.value !== pos.note) textarea.value = pos.note || "";
    if (pos.note && pos.note.trim() !== "") charEl.classList.add("has-note");
    else charEl.classList.remove("has-note");

    if (isBubbleActive) {
      charEl.querySelector(".speech-bubble").classList.add("active");
      charEl.querySelector(".bubble-normal-view").style.display =
        showCharDeleteConfirmState ? "none" : "block";
      charEl.querySelector(".bubble-confirm-view").style.display =
        showCharDeleteConfirmState ? "block" : "none";
    } else {
      charEl.querySelector(".speech-bubble").classList.remove("active");
    }
  });
}
function renderAll() {
  renderScriptList();
  renderCharList();
  renderStage();
}

function getFlatSceneList() {
  let list = [];
  appData.acts.forEach((act) => {
    act.scenes.forEach((scene) =>
      list.push({ actId: act.id, sceneId: scene.id }),
    );
  });
  return list;
}
function prevScene() {
  const list = getFlatSceneList();
  const currIdx = list.findIndex((s) => s.sceneId === currentSceneId);
  if (currIdx > 0)
    selectScene(list[currIdx - 1].actId, list[currIdx - 1].sceneId);
}
function nextScene() {
  const list = getFlatSceneList();
  const currIdx = list.findIndex((s) => s.sceneId === currentSceneId);
  if (currIdx >= 0 && currIdx < list.length - 1) {
    selectScene(list[currIdx + 1].actId, list[currIdx + 1].sceneId);
    return true;
  }
  return false;
}
function togglePlay() {
  const btn = document.getElementById("btn-play");
  if (!currentSceneId && currentActId) {
    const act = getCurrentAct();
    if (act && act.scenes.length > 0) selectScene(act.id, act.scenes[0].id);
  }
  if (playIntervalId) {
    clearInterval(playIntervalId);
    playIntervalId = null;
    btn.innerText = "▶ 재생";
    btn.classList.remove("active");
  } else {
    btn.innerText = "⏸ 정지";
    btn.classList.add("active");
    const interval = bounded("play-interval", 1, 10) * 1000;
    playIntervalId = setInterval(() => {
      if (!nextScene()) togglePlay();
    }, interval);
  }
}
