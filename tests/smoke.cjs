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
