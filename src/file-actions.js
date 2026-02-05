const path = require("path");
const fs = require("fs");
const { slugify, ensureDir, ensureWithinRoot } = require("./fs-utils");
const { loadState, saveState, recordDownload } = require("./state");
const { getFileDownloadUrl } = require("./files");

function resolveProjectRoot(config) {
  const root = path.resolve(process.cwd(), config.projectRoot);
  ensureDir(root);
  return root;
}

function getLocalFilePath(config, fileId) {
  const state = loadState(config.statePath);
  const downloaded = state.downloadedFiles[fileId];
  if (downloaded && fs.existsSync(downloaded.localPath)) {
    return downloaded.localPath;
  }
  return null;
}

async function downloadFile(config, fileId, options = {}) {
  const existingPath = getLocalFilePath(config, fileId);
  if (existingPath && !options.force) {
    return { fileId, localPath: existingPath, cached: true };
  }

  const state = loadState(config.statePath);
  const fileInfo = state.filesById[fileId];
  if (!fileInfo) {
    throw new Error("Unknown file id. Sync course files first.");
  }

  const fileData = await getFileDownloadUrl(config, fileId);
  const downloadUrl = fileData.url;
  if (!downloadUrl) {
    throw new Error("No download URL available for this file.");
  }

  const course = state.coursesById[fileInfo.course_id];
  const courseSlug = slugify(course?.name || "course");
  const root = resolveProjectRoot(config);
  const filesDir = path.join(root, courseSlug, "files");
  ensureWithinRoot(filesDir, root);
  ensureDir(filesDir);

  const safeFilename = sanitizeFilename(fileInfo.filename || fileInfo.display_name);
  const localPath = path.join(filesDir, safeFilename);
  ensureWithinRoot(localPath, root);

  const res = await fetch(downloadUrl);
  if (!res.ok) {
    throw new Error(`Download failed: ${res.status}`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(localPath, buffer);

  recordDownload(state, fileId, localPath);
  saveState(config.statePath, state);

  return { fileId, localPath, cached: false };
}

function sanitizeFilename(name) {
  return String(name || "file")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .slice(0, 200);
}

module.exports = {
  downloadFile,
  getLocalFilePath,
};
