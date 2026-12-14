import app from "./app";
import { logger } from "./lib/logger";
import { deliverProductDrops } from "./lib/product-drop-delivery";
import { deliverProductInterestAdminEmail } from "./lib/product-drop-admin-mail";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  if (process.env.RESEND_API_KEY) {
    let running = false;
    const run = async () => {
      if (running) return;
      running = true;
      try {
        await deliverProductDrops();
        await deliverProductInterestAdminEmail();
      } catch {
        logger.warn("Product drop notification scan failed");
      } finally {
        running = false;
      }
    };
    void run();
    setInterval(run, 60_000).unref();
  }
});
