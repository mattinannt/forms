import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual(
    [],
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
test("landing demo stays local", async ({ page }, info) => {
  await page.goto("/");
  await page.getByText("Product feedback", { exact: true }).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath("landing.png") });
  await accessible(page);
  await page.getByLabel("Very happy").check();
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("status")).toContainText("preview");
  await page.getByText("Try again").click();
  await expect(page.getByLabel("Very happy")).not.toBeChecked();
});
test("publish, respond, export and archive", async ({ page }, info) => {
  const name = crypto.randomUUID().slice(0, 6);
  await page.goto("/signup");
  await page.getByLabel("Username").fill(name);
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await page.getByText("Create account", { exact: true }).click();
  await page.getByText("New form").waitFor();
  const brand = page.getByRole("link", { name: "Forms", exact: true });
  const lines = await brand.evaluate(async (link) => {
    await document.fonts.ready;
    const wordmark = document.createRange();
    wordmark.selectNodeContents(link.lastChild!);
    return wordmark.getClientRects().length;
  });
  expect(lines).toBe(1);
  await accessible(page);
  await page.getByText("New form").click();
  await page.getByRole("dialog").getByText("Start from scratch").click();
  await page.getByLabel("Form title").fill("Launch survey");
  await page.getByLabel("Question text").fill("Your name");
  await page.getByLabel("Required").check();
  await page.getByText("Add question").click();
  await page.getByLabel("Question text").last().fill("How was it?");
  await page.getByLabel("Question type").last().selectOption("rating");
  await page.screenshot({ path: info.outputPath("editor.png") });
  await accessible(page);
  await page.getByText("Publish", { exact: true }).click();
  const url = await page.getByRole("dialog").getByRole("textbox").inputValue();
  await page.getByLabel("Close dialog").click();
  const visitor = await page
    .context()
    .browser()!
    .newContext({ viewport: page.viewportSize() });
  const form = await visitor.newPage();
  await form.goto(url);
  await form.getByText("Launch survey").waitFor();
  await accessible(form);
  await form.getByLabel("Your name").fill("Alex");
  await form.getByLabel("Very happy").check();
  await form.getByText("Submit").click();
  await expect(form.getByRole("status")).toContainText("Thank you");
  await page.getByText(/Responses \(/).click();
  await page.locator("summary").click();
  await expect(page.getByText("Alex")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByText("Export CSV").click();
  expect((await download).suggestedFilename()).toMatch(/csv$/);
  await page.getByText("Build", { exact: true }).click();
  await page.getByText("Archive form").click();
  await expect(page.getByText("Restore form")).toBeVisible();
  await form.reload();
  await expect(form.getByText(/unavailable/)).toBeVisible();
  await visitor.close();
});
