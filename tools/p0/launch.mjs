import { open, URL } from "./fvtt.mjs";
const b = await open();
const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
p.on("pageerror", (e) => console.log("pageerror", e.message));
await p.goto(`${URL}/setup`);
await p.waitForTimeout(3000);
console.log(
  await p.evaluate(() =>
    document.querySelector('.world[data-package-id="ship-command-test"]').outerHTML.slice(0, 1500)
  )
);
await p.evaluate(() => document.querySelectorAll(".tour-overlay").forEach((e) => e.remove()));
await p.evaluate(() =>
  document.querySelector('.world[data-package-id="ship-command-test"] .control.play').click()
);
await p.waitForTimeout(3000);
await p.screenshot({ path: "setup3.png" });
console.log(
  await p.evaluate(() =>
    [...document.querySelectorAll("dialog, .application.dialog")].map((d) =>
      d.innerText.slice(0, 300)
    )
  )
);
console.log(
  await p.evaluate(() =>
    [...document.querySelectorAll("dialog button, dialog input")].map((x) =>
      x.outerHTML.slice(0, 200)
    )
  )
);
await p.evaluate(() => {
  const c = document.querySelector("dialog input[name=createBackup]");
  if (c) c.checked = false;
});
const y = p.locator("dialog button[data-action=yes]");
if (await y.count()) await y.first().click();
try {
  await p.waitForURL(/\/join/, { timeout: 90000 });
  console.log("lancé");
} catch {
  console.log("pas lancé", p.url());
  await p.screenshot({ path: "setup4.png" });
}
await b.close();
