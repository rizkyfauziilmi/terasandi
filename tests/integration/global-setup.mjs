import { prepareTestDatabase } from "../test-db.mjs";

export default async function setup() {
  await prepareTestDatabase("terasandi_test");
}
