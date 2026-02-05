const fs = require("fs");
const path = require("path");

function loadConfigFile(configPath) {
  if (!configPath) return {};
  if (!fs.existsSync(configPath)) return {};
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    const cleaned = raw.replace(/^\uFEFF/, "").trim();
    return JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`Failed to read config file: ${configPath}`);
  }
}

function resolveConfig() {
  const defaultPath = path.resolve(process.cwd(), "calsync.config.json");
  const configPath = process.env.CALSYNC_CONFIG
    ? path.resolve(process.env.CALSYNC_CONFIG)
    : defaultPath;
  const fileConfig = loadConfigFile(configPath);

  const config = {
    canvasBaseUrl: process.env.CANVAS_BASE_URL || fileConfig.canvasBaseUrl,
    canvasApiToken: process.env.CANVAS_API_TOKEN || fileConfig.canvasApiToken,
    projectRoot:
      process.env.CALSYNC_PROJECT_ROOT ||
      fileConfig.projectRoot ||
      "./assignments",
    allowedCommands: fileConfig.allowedCommands || [],
    statePath: path.resolve(process.cwd(), "data", "state.json"),
    geminiApiKey: process.env.GEMINI_API_KEY || fileConfig.geminiApiKey,
    geminiModel: fileConfig.geminiModel || "gemini-1.5-flash",
  };

  if (!config.canvasBaseUrl) {
    throw new Error(
      "Missing canvasBaseUrl. Set CANVAS_BASE_URL or add to calsync.config.json."
    );
  }
  if (!config.canvasApiToken) {
    throw new Error(
      "Missing canvasApiToken. Set CANVAS_API_TOKEN or add to calsync.config.json."
    );
  }

  return { config, configPath };
}

module.exports = {
  resolveConfig,
};
