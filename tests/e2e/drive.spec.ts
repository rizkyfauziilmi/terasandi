import { expect, type Page, test } from "@playwright/test";

const ADMIN_EMAIL = "admin@example.com";
const ADMIN_PASSWORD = "correct-horse-1";

function silentWav(seconds = 5) {
  const sampleRate = 8000;
  const samples = sampleRate * seconds;
  const buffer = Buffer.alloc(44 + samples * 2);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);

  return buffer;
}

test.use({ storageState: "tests/e2e/.auth/admin.json" });
test.describe.configure({ mode: "serial" });

async function openDrive(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "My drive" })).toBeVisible();
}

async function createFolder(page: Page, name: string) {
  await page.getByRole("button", { name: "New folder" }).click();
  await page.locator("#new-folder-name").fill(name);
  await page.getByRole("button", { name: "Create folder" }).click();
  await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
}

async function openItemAction(page: Page, name: string, action: string) {
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: action }).click();
}

test("onboards, signs in, and keeps a new folder after a reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.locator("#onboarding-username").fill("admin");
  await page.locator("#onboarding-email").fill(ADMIN_EMAIL);
  await page.locator("#onboarding-password").fill(ADMIN_PASSWORD);
  await page.locator("#onboarding-confirm-password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/login$/);

  // Cache Components keeps the previous route in the DOM, so match by the
  // unique field ids instead of labels that also match the hidden form.
  await page.locator("#login-identifier").fill(ADMIN_EMAIL);
  await page.locator("#login-password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "My drive" })).toBeVisible();

  const tour = page.locator(".driver-popover");
  await expect(tour).toBeVisible();
  await expect(tour.locator(".driver-popover-title")).toHaveText(
    "Your workspace",
  );
  for (let step = 0; step < 6; step++) {
    await tour.locator(".driver-popover-next-btn").click();
  }
  await expect(tour.locator(".driver-popover-title")).toHaveText(
    "Your account",
  );
  await tour.locator(".driver-popover-done-btn").click();
  await expect(tour).toBeHidden();
  await page.context().storageState({ path: "tests/e2e/.auth/admin.json" });

  await createFolder(page, "E2E folder");

  await page.reload();
  await expect(page.getByRole("link", { name: "E2E folder" })).toBeVisible();
  await expect(page.locator(".driver-popover")).toBeHidden();
});

test("replays the tour from the account menu", async ({ page }) => {
  await openDrive(page);
  await expect(page.locator(".driver-popover")).toBeHidden();

  await page.getByRole("button", { name: "Open user menu" }).click();
  await page.getByRole("menuitem", { name: "Take a tour" }).click();

  const tour = page.locator(".driver-popover");
  await expect(tour).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tour).toBeHidden();
  await expect(page).toHaveURL(/\/$/);
});

test("uploads, previews, stars, searches, and lists a recent file", async ({
  page,
}) => {
  await openDrive(page);

  await page.getByRole("button", { name: "Upload files" }).click();
  const dialog = page.getByRole("dialog", { name: "Upload files" });
  await dialog
    .locator('input[type="file"][multiple]:not([webkitdirectory])')
    .setInputFiles({
      name: "hello.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Hello from the E2E upload."),
    });
  await dialog.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(dialog).toBeHidden();

  const fileLink = page.getByRole("link", { name: "hello.txt", exact: true });
  await expect(fileLink).toBeVisible();

  await fileLink.click();
  await expect(page).toHaveURL(/\/files\/[^/]+\/preview$/);
  await expect(page.getByText("Hello from the E2E upload.")).toBeVisible();

  await page.goto("/recent");
  await expect(page.getByRole("link", { name: "hello.txt" })).toBeVisible();

  await page.goto("/");
  await openItemAction(page, "hello.txt", "Add to starred");
  await expect(page.getByRole("img", { name: "Starred" })).toBeVisible();

  await page.goto("/starred");
  await expect(page.getByRole("link", { name: "hello.txt" })).toBeVisible();

  await page.goto("/search");
  await page
    .locator('input[placeholder="Search all files and folders"]')
    .fill("hello");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=hello$/);
  await expect(page.getByRole("link", { name: "hello.txt" })).toBeVisible();
});

test("pauses media preview when navigating away", async ({ page }) => {
  await openDrive(page);

  await page.getByRole("button", { name: "Upload files" }).click();
  const dialog = page.getByRole("dialog", { name: "Upload files" });
  await dialog
    .locator('input[type="file"][multiple]:not([webkitdirectory])')
    .setInputFiles({
      name: "tone.wav",
      mimeType: "audio/wav",
      buffer: silentWav(),
    });
  await dialog.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(dialog).toBeHidden();

  const fileLink = page.getByRole("link", { name: "tone.wav", exact: true });
  await fileLink.click();
  await expect(page).toHaveURL(/\/files\/[^/]+\/preview$/);

  const audio = page.locator("audio");
  await expect(audio).toBeVisible();
  await audio.evaluate(async (element) => {
    const player = element as HTMLAudioElement;
    player.muted = true;
    await player.play();
  });
  await expect
    .poll(() =>
      audio.evaluate((element) => (element as HTMLAudioElement).currentTime),
    )
    .toBeGreaterThan(0);
  const playedTo = await audio.evaluate(
    (element) => (element as HTMLAudioElement).currentTime,
  );

  await page
    .getByRole("link", { name: "My drive", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/$/);
  expect(
    await audio.evaluate((element) => (element as HTMLAudioElement).paused),
  ).toBe(true);

  await page.goBack();
  await expect(page).toHaveURL(/\/files\/[^/]+\/preview$/);
  await expect(audio).toBeVisible();
  expect(
    await audio.evaluate((element) => (element as HTMLAudioElement).paused),
  ).toBe(true);
  expect(
    await audio.evaluate(
      (element) => (element as HTMLAudioElement).currentTime,
    ),
  ).toBeCloseTo(playedTo, 1);
});

test("creates a password-protected share link, unlocks it, and revokes it", async ({
  page,
}) => {
  await openDrive(page);

  await openItemAction(page, "hello.txt", "Share");
  const dialog = page.getByRole("dialog", { name: "Share file" });
  await dialog.getByRole("button", { name: "Create link" }).click();

  const shareInput = dialog.getByLabel("Share link");
  await expect(shareInput).toHaveValue(/\/s\/[A-Za-z0-9_-]{32}$/);
  const shareUrl = await shareInput.inputValue();

  await dialog.locator("#share-password").fill("share-pass-1");
  await dialog.getByRole("button", { name: "Set password" }).click();
  await expect(
    dialog.getByRole("button", { name: "Change password" }),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.goto("/shared");
  await expect(page.getByRole("link", { name: "hello.txt" })).toBeVisible();
  await expect(page.getByLabel("Password protected")).toBeVisible();

  const publicPage = await page.context().newPage();
  await publicPage.goto(shareUrl);
  await expect(
    publicPage.getByText("Password required", { exact: true }),
  ).toBeVisible();

  await publicPage.locator("#share-password").fill("wrong-pass-1");
  await publicPage.getByRole("button", { name: "Open file" }).click();
  await expect(publicPage.getByText("Wrong password.")).toBeVisible();

  await publicPage.locator("#share-password").fill("share-pass-1");
  await publicPage.getByRole("button", { name: "Open file" }).click();
  await expect(
    publicPage.getByText("Hello from the E2E upload."),
  ).toBeVisible();

  await page.goto("/shared");
  await page.getByRole("button", { name: "Manage" }).click();
  const sharedDialog = page.getByRole("dialog", { name: "Share file" });
  await sharedDialog.getByRole("button", { name: "Revoke link" }).click();
  const confirm = page.getByRole("alertdialog");
  await confirm.getByRole("button", { name: "Revoke link" }).click();
  await expect(
    sharedDialog.getByRole("button", { name: "Create link" }),
  ).toBeVisible();

  await publicPage.goto(shareUrl);
  await expect(publicPage.getByText("Page not found")).toBeVisible();
  await publicPage.close();
});

test("renames, moves, downloads, trashes, restores, and deletes items", async ({
  page,
}) => {
  await openDrive(page);

  await createFolder(page, "Archive");
  await openItemAction(page, "Archive", "Rename");
  await page.locator("#rename-item").fill("Archive renamed");
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Archive renamed", exact: true }),
  ).toBeVisible();

  await openItemAction(page, "hello.txt", "Move to…");
  const moveDialog = page.getByRole("dialog", { name: "Move to folder" });
  await moveDialog.locator("#move-target").click();
  await page.getByRole("option", { name: "Archive renamed" }).click();
  await moveDialog.getByRole("button", { name: "Move", exact: true }).click();
  await expect(moveDialog).toBeHidden();
  await expect(
    page.getByRole("link", { name: "hello.txt", exact: true }),
  ).toHaveCount(0);

  await page.getByRole("link", { name: "Archive renamed" }).click();
  await expect(page).toHaveURL(/\/\?folder=/);
  await expect(
    page.getByRole("link", { name: "hello.txt", exact: true }),
  ).toBeVisible();

  await openItemAction(page, "hello.txt", "Rename");
  await page.locator("#rename-item").fill("renamed.txt");
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "renamed.txt", exact: true }),
  ).toBeVisible();

  const fileDownloadPromise = page.waitForEvent("download");
  await openItemAction(page, "renamed.txt", "Download");
  const fileDownload = await fileDownloadPromise;
  expect(fileDownload.suggestedFilename()).toBe("renamed.txt");
  const fileStream = await fileDownload.createReadStream();
  let fileBytes = 0;
  for await (const chunk of fileStream) fileBytes += chunk.length;
  expect(fileBytes).toBeGreaterThan(0);

  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("link", { name: "Archive renamed", exact: true }),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await openItemAction(page, "Archive renamed", "Download as ZIP");
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("Archive renamed.zip");
  const stream = await download.createReadStream();
  let archiveBytes = 0;
  for await (const chunk of stream) archiveBytes += chunk.length;
  expect(archiveBytes).toBeGreaterThan(0);

  await openItemAction(page, "Archive renamed", "Move to trash");
  const trashDialog = page.getByRole("alertdialog");
  await trashDialog.getByRole("button", { name: "Move to trash" }).click();
  await expect(page.getByText("Folder moved to trash.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Archive renamed", exact: true }),
  ).toHaveCount(0);

  await page.goto("/trash");
  await expect(
    page.getByText("Archive renamed", { exact: true }),
  ).toBeVisible();
  await openItemAction(page, "Archive renamed", "Restore");
  await expect(page.getByText("Folder restored.")).toBeVisible();
  await expect(page.getByText("Archive renamed", { exact: true })).toHaveCount(
    0,
  );

  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Archive renamed", exact: true }),
  ).toBeVisible();
  await openItemAction(page, "Archive renamed", "Move to trash");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Move to trash" })
    .click();
  await expect(page.getByText("Folder moved to trash.")).toBeVisible();

  await page.goto("/trash");
  await openItemAction(page, "Archive renamed", "Delete forever");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete forever" })
    .click();
  await expect(page.getByText("Folder deleted forever.")).toBeVisible();
  await expect(page.getByText("Trash is empty")).toBeVisible();

  await page.goto("/");
  await createFolder(page, "Empty me");
  await openItemAction(page, "Empty me", "Move to trash");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Move to trash" })
    .click();
  await expect(page.getByText("Folder moved to trash.")).toBeVisible();

  await page.goto("/trash");
  await page.getByRole("button", { name: "Empty trash" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Empty trash" })
    .click();
  await expect(page.getByText("Trash emptied.")).toBeVisible();
  await expect(page.getByText("Trash is empty")).toBeVisible();
});

test("updates profile, upload concurrency, and server storage settings", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(page.locator("#settings-username")).toHaveValue("admin");

  await expect(page.locator("#settings-username")).toHaveValue("admin");
  await page.locator("#settings-username").fill("admin2");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();

  await expect(page.locator("#upload-concurrency")).toHaveValue("4");
  await page.locator("#upload-concurrency").fill("8");
  await page.getByRole("button", { name: "Save upload settings" }).click();
  await expect(page.getByText("Upload settings saved.")).toBeVisible();

  await expect(page.locator("#max-upload-size-gb")).toHaveValue("1");
  await page.locator("#max-upload-size-gb").fill("2");
  await page.locator("#storage-capacity-gb").fill("50");
  await page.locator("#default-user-quota-gb").fill("15");
  await page.getByRole("button", { name: "Save app settings" }).click();
  await expect(page.getByText("App settings saved.")).toBeVisible();

  await page.reload();
  await expect(page.locator("#settings-username")).toHaveValue("admin2");
  await expect(page.locator("#upload-concurrency")).toHaveValue("8");
  await expect(page.locator("#max-upload-size-gb")).toHaveValue("2");
  await expect(page.locator("#storage-capacity-gb")).toHaveValue("50");
  await expect(page.locator("#default-user-quota-gb")).toHaveValue("15");
});

test("manages a user's quota, ban, sessions, and access from the dashboard", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  await page.getByRole("button", { name: "Create user" }).click();
  const createSheet = page.getByRole("dialog", { name: "Create user" });
  await createSheet.locator("#create-username").fill("member");
  await createSheet.locator("#create-email").fill("member@example.com");
  await createSheet.locator("#create-password").fill("member-pass-1");
  await createSheet.getByRole("button", { name: "Create user" }).click();
  await expect(page.getByText("member@example.com")).toBeVisible();

  await openItemAction(page, "member", "Change storage quota");
  const quotaSheet = page.getByRole("dialog", { name: "Change storage quota" });
  await expect(quotaSheet.locator("#quota-gb")).toHaveValue("15");
  await quotaSheet.locator("#quota-gb").fill("20");
  await quotaSheet.getByRole("button", { name: "Save quota" }).click();
  await expect(quotaSheet).toBeHidden();

  await openItemAction(page, "member", "Change storage quota");
  await expect(quotaSheet.locator("#quota-gb")).toHaveValue("20");
  await page.keyboard.press("Escape");
  await expect(quotaSheet).toBeHidden();

  await openItemAction(page, "member", "Ban user");
  const banSheet = page.getByRole("dialog", { name: "Ban user" });
  await banSheet.locator("#ban-reason").fill("Test ban");
  await banSheet.getByRole("button", { name: "Ban user" }).click();
  await expect(banSheet).toBeHidden();
  await expect(page.getByText("Banned", { exact: true })).toBeVisible();

  await openItemAction(page, "member", "Unban user");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Unban user" })
    .click();
  await expect(page.getByText("Banned", { exact: true })).toHaveCount(0);

  await openItemAction(page, "member", "View sessions");
  await expect(page).toHaveURL(/\/dashboard\/users\/.+/);
  await expect(page.getByRole("heading", { name: "Sessions" })).toBeVisible();
  await expect(page.getByText("No active sessions")).toBeVisible();

  await page.goto("/dashboard");
  await openItemAction(page, "member", "Remove access");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Remove access" })
    .click();
  await expect(page.getByText("member@example.com")).toHaveCount(0);

  await page.getByRole("button", { name: "Actions for admin" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Remove access" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
});
