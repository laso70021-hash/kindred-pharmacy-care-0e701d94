import { writeFile, rename, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { fetchTmdaCatalogue } from "../src/lib/tmda-source.server.ts";

// Public reference facts only. Never writes to Supabase, products or inventory batches.
const catalogue = await fetchTmdaCatalogue();
const directory = new URL("../src/data/", import.meta.url);
await mkdir(directory, { recursive: true });
const destination = new URL("tmda-medicines.json", directory);
const temporary = new URL("tmda-medicines.json.next", directory);
await writeFile(temporary, JSON.stringify(catalogue) + "\n");
await rename(temporary, destination);
console.log(
  JSON.stringify({
    medicines: catalogue.medicines.length,
    publications: catalogue.publications.length,
    retrievedAt: catalogue.retrievedAt,
    path: fileURLToPath(destination),
  }),
);
