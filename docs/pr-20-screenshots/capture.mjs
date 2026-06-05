import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs/promises";
import { chromium } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const variant = process.argv[2] === "before" ? "before" : "after";
const outDir = path.join(__dirname, variant);
const marketplaceDir = path.join(repoRoot, "apps/marketplace");
const port = 3004;

const captures = [
  { id: "capture-reviews-section", name: "01-product-reviews-tab" },
  { id: "capture-saved-products", name: "02-saved-products" },
  { id: "capture-cart", name: "03-cart", drawer: true },
  { id: "capture-order-buy-again", name: "04-order-buy-again" },
  { id: "capture-return-request", name: "05-return-request" },
];

async function waitForServer(url, timeoutMs = 180_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function writeThemeOverride() {
  const globalsPath = path.join(marketplaceDir, "src/app/globals.css");
  const original = await fs.readFile(globalsPath, "utf8");
  const marker = "/* pr20-capture-theme */";
  const primary = variant === "before" ? "#030213" : "#0d9488";

  const cleaned = original.replace(
    /\/\* pr20-capture-theme \*\/[\s\S]*?\/\* end pr20-capture-theme \*\//,
    "",
  );
  const patch = `\n${marker}\n:root { --primary: ${primary}; --primary-foreground: #ffffff; }\n/* end pr20-capture-theme */\n`;
  await fs.writeFile(globalsPath, `${cleaned}${patch}`);
}

async function main() {
  await fs.mkdir(outDir, { recursive: true });
  await writeThemeOverride();

  const nextBin = path.join(repoRoot, "node_modules", "next", "dist", "bin", "next");
  const server = spawn(process.execPath, [nextBin, "dev", "--port", String(port)], {
    cwd: marketplaceDir,
    env: { ...process.env, NODE_ENV: "development" },
    stdio: ["ignore", "pipe", "pipe"],
    shell: false,
  });

  server.stdout.on("data", (chunk) => process.stdout.write(chunk));
  server.stderr.on("data", (chunk) => process.stderr.write(chunk));

  const captureUrl =
    variant === "before"
      ? `http://localhost:${port}/ui-capture?variant=before`
      : `http://localhost:${port}/ui-capture`;

  try {
    await waitForServer(captureUrl);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(captureUrl, { waitUntil: "networkidle" });
    await page.waitForSelector("#capture-reviews-section", { timeout: 60_000 });
    await page.waitForTimeout(1500);

    for (const capture of captures) {
      if (capture.drawer && variant === "after") {
        await page.locator('[data-testid="marketplace-cart-drawer"]').waitFor({
          state: "visible",
          timeout: 30_000,
        });
        await page.locator('[data-testid="marketplace-cart-panel"] >> text=Vitamin C 1000mg').waitFor({
          state: "visible",
          timeout: 30_000,
        });
        await page.locator("#capture-cart").scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(outDir, `${capture.name}.png`) });
        continue;
      }

      const el = page.locator(`#${capture.id}`);
      await el.waitFor({ state: "visible", timeout: 30_000 });
      await el.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await el.screenshot({ path: path.join(outDir, `${capture.name}.png`) });
    }

    await browser.close();
    console.log(`Saved ${captures.length} ${variant} screenshots to ${outDir}`);
  } finally {
    server.kill("SIGTERM");
    const globalsPath = path.join(marketplaceDir, "src/app/globals.css");
    const original = await fs.readFile(globalsPath, "utf8");
    await fs.writeFile(
      globalsPath,
      original.replace(/\/\* pr20-capture-theme \*\/[\s\S]*?\/\* end pr20-capture-theme \*\//, ""),
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
