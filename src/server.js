const express = require("express");
const config = require("./config");
const paymentRoutes = require("./routes/payment");
const notifyRoutes = require("./routes/notify");

function createApp() {
  const app = express();
  app.use(express.json());
  const path = require("path");
  // The payment console (backend/public) is served at "/" — same origin as the
  // API, so the browser needs no CORS setup.
  app.use(express.static(path.join(__dirname, "..", "public")));
  // Original mock-gateway test client, only present in the full project checkout.
  app.use("/legacy", express.static(path.join(__dirname, "..", "..", "web-test-client")));

  // `keys` only reports WHETHER each key loaded (true/false), never the key
  // itself — handy for checking a hosted deployment's environment variables.
  app.get("/health", (req, res) =>
    res.json({
      ok: true,
      mode: config.MODE,
      baseUrl: config.baseUrl,
      keys: {
        merchantPrivateKey: !!config.merchantPrivateKey,
        platformPublicKey: !!config.platformPublicKey,
      },
    })
  );
  app.use("/api", paymentRoutes);
  app.use("/api", notifyRoutes);

  return app;
}

if (require.main === module) {
  const app = createApp();
  app.listen(config.BACKEND_PORT, () => {
    console.log(`Telebirr test backend listening on http://localhost:${config.BACKEND_PORT} (mode=${config.MODE}, baseUrl=${config.baseUrl})`);
  });
}

module.exports = { createApp };
