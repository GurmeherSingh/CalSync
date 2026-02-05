const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const {
  slugify,
  ensureDir,
  ensureWithinRoot,
  writeFileIfMissing,
} = require("./fs-utils");
const { loadState, saveState } = require("./state");

function resolveProjectRoot(config) {
  const root = path.resolve(process.cwd(), config.projectRoot);
  ensureDir(root);
  return root;
}

function getAssignmentData(state, assignmentId) {
  const assignment = state.assignmentsById[assignmentId];
  if (!assignment) {
    throw new Error("Unknown assignment id. Poll Canvas first.");
  }
  const course = state.coursesById[assignment.course_id] || null;
  return { assignment, course };
}

function buildAssignmentPath(config, state, assignmentId, options = {}) {
  const { assignment, course } = getAssignmentData(state, assignmentId);
  const courseSlug = options.courseSlug || slugify(course?.name || "course");
  const assignmentSlug =
    options.assignmentSlug || slugify(assignment.name || "assignment");
  const root = resolveProjectRoot(config);
  const target = path.join(root, courseSlug, assignmentSlug);
  return ensureWithinRoot(target, root);
}

function setupAssignment(config, assignmentId, options = {}) {
  const state = loadState(config.statePath);
  const targetPath = buildAssignmentPath(
    config,
    state,
    assignmentId,
    options
  );
  ensureDir(targetPath);

  const { assignment, course } = getAssignmentData(state, assignmentId);
  const starterPath = path.join(targetPath, "README.md");
  const header = `# ${assignment.name}\n\n`;
  const details = [
    course?.name ? `Course: ${course.name}` : null,
    assignment.due_at ? `Due: ${assignment.due_at}` : null,
  ]
    .filter(Boolean)
    .join("\n");
  writeFileIfMissing(starterPath, header + details + "\n");

  if (options.initGit) {
    runCommandInPath(config, targetPath, "git", ["init"]);
  }

  state.assignmentPaths[assignmentId] = targetPath;
  saveState(config.statePath, state);

  return {
    assignmentId,
    path: targetPath,
    created: true,
  };
}

function runCommandInPath(config, cwd, command, args) {
  if (!Array.isArray(config.allowedCommands) || config.allowedCommands.length === 0) {
    throw new Error("No allowedCommands configured.");
  }
  if (!config.allowedCommands.includes(command)) {
    throw new Error(`Command not allowed: ${command}`);
  }

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: "pipe" });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ code, stdout, stderr });
    });
  });
}

async function runAssignmentCommand(config, assignmentId, commandLine) {
  const state = loadState(config.statePath);
  const targetPath = state.assignmentPaths[assignmentId];
  if (!targetPath || !fs.existsSync(targetPath)) {
    throw new Error("Assignment path not found. Run setup first.");
  }

  const parts = String(commandLine || "").trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) {
    throw new Error("Command line is empty.");
  }
  const command = parts[0];
  const args = parts.slice(1);
  return runCommandInPath(config, targetPath, command, args);
}

module.exports = {
  setupAssignment,
  runAssignmentCommand,
};
