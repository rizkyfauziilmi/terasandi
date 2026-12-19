import { mkdir, writeFile } from "node:fs/promises";

import { prepareTestDatabase } from "../test-db.mjs";

await prepareTestDatabase("terasandi_e2e");

// Start each run with empty cookies; the first test saves the signed-in state
// for the rest of the serial suite to reuse instead of logging in again.
await mkdir("tests/e2e/.auth", { recursive: true });
await writeFile(
  "tests/e2e/.auth/admin.json",
  JSON.stringify({ cookies: [], origins: [] }),
);
