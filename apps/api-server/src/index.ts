import app from "./app";
import { logger } from "./lib/logger";
import { seedBooks } from "./lib/seed-books";
import { repairLegacyUploadStatus } from "./lib/repair-upload-status";

const port = Number(process.env["PORT"] ?? 8080);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${process.env["PORT"]}"`);
}

await seedBooks();
await repairLegacyUploadStatus();

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
