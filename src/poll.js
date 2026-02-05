const { resolveConfig } = require("./config");
const { pollCanvas } = require("./poller");

async function run() {
  const { config } = resolveConfig();
  const summary = await pollCanvas(config);
  console.log(JSON.stringify(summary, null, 2));
}

run().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
