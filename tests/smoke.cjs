const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

async function run() {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const page = await browser.newPage({
      viewport: { width: 360, height: 740 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", async (d) => {
      errors.push(d.message());
      await d.dismiss();
    });
    await page.goto(pathToFileURL("index.html").href);
    for (const width of [1100, 360]) {
      await page.setViewportSize({ width, height: 740 });
      await page.click("#left-panel-toggle");
      await page.click("#right-panel-toggle");
      await page.waitForTimeout(350);
      assert.equal(await page.locator(".side-panel.panel-open").count(), 2);
      const left = await page.locator("#left-panel").boundingBox();
      const right = await page.locator("#right-panel").boundingBox();
      assert(left.x + left.width <= right.x || left.y + left.height <= right.y);
      await page.click("#left-panel-toggle");
      assert.equal(await page.locator("#right-panel.panel-open").count(), 1);
      await page.click("#right-panel-toggle");
      await page.waitForTimeout(350);
    }
    await page.fill("#project-name", "겨울 공연");
    await page.evaluate(() => {
      el("new-char-name").value = "<b>주연</b>";
      addCharacter();
      selectCharToPlace(appData.characters[0].id);
      el("grid-cols").value = 18;
      updateGridSize();
    });
    await page.locator("#interaction-layer").click();
    await page.waitForTimeout(450);
    await page.reload();
    assert.deepEqual(
      await page.evaluate(() => [
        appData.projectName,
        readGrid()[0],
        document.querySelectorAll("#char-list b").length,
        Object.keys(getCurrentScene().placements).length,
      ]),
      ["겨울 공연", 18, 0, 1],
    );
    assert.equal(
      await page.evaluate(() => {
        const code = uint8ToBase64(pako.deflate(JSON.stringify(appData)));
        const same =
          JSON.stringify(decodeProject("#/data:" + code)) ===
          JSON.stringify(appData);
        saveToLocalStorage();
        addScene();
        restoreProject("stageSimulatorData");
        undo();
        return same && appData.acts[0].scenes.length === 2;
      }),
      true,
    );
    await page.click('[onclick="saveToLocalStorage()"]');
    assert(await page.isVisible("#notice"));
    await page.click('[onclick="openRestore()"]');
    await page.fill("#code", "invalid");
    await page.click('[onclick="restoreProject()"]');
    assert(await page.isVisible("#restore-error"));
    await page.locator("#restore .source").first().click();
    assert(!(await page.isVisible("#restore")));
    assert(await page.isVisible("#notice"));
    await page.evaluate(() => {
      window.ActPlanner = {
        shareCode(code) {
          window.sharedCode = code;
          return true;
        },
      };
    });
    await page.click('[onclick="shareData()"]');
    const shared = await page.evaluate(() => window.sharedCode);
    assert.match(shared, /^#\/data:[\w-]+$/);
    await page.click('[onclick="openRestore()"]');
    await page.fill("#code", shared);
    await page.click('[onclick="restoreProject()"]');
    assert(!(await page.isVisible("#restore")));
    await page.evaluate(() => window.ActPlanner.shareCode = () => false);
    await page.click('[onclick="shareData()"]');
    assert(await page.isVisible("#copy-dialog"));
    assert.match(await page.inputValue("#copy-value"), /^#\/data:/);
    assert.deepEqual(errors, []);
    console.log("PASS");
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
