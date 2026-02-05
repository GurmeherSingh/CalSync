const http = require("http");
const fs = require("fs");
const path = require("path");
const { resolveConfig } = require("./config");
const { pollCanvas } = require("./poller");
const { loadState, saveState, recordFiles } = require("./state");
const { setupAssignment, runAssignmentCommand } = require("./actions");
const {
  getFilesForCourse,
  searchFilesInCourse,
  searchFilesAllCourses,
} = require("./files");
const { downloadFile, getLocalFilePath } = require("./file-actions");
const { extractIntent } = require("./gemini");
const { handleIntent } = require("./intent-handler");
const {
  getOrCreateSession,
  addMessage,
  updateContext,
  getContext,
  getHistoryForPrompt,
  cleanupExpiredSessions,
} = require("./conversation");

const PORT = process.env.PORT ? Number(process.env.PORT) : 3210;

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk.toString();
      if (data.length > 1_000_000) {
        reject(new Error("Request body too large."));
      }
    });
    req.on("end", () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (err) {
        reject(new Error("Invalid JSON body."));
      }
    });
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(body);
}

function notFound(res) {
  sendJson(res, 404, { error: "Not found" });
}

async function handleChatMessage(config, message, sessionId) {
  const state = loadState(config.statePath);

  // Ensure conversation state exists
  if (!state.conversation) {
    state.conversation = { sessions: {} };
  }

  // Cleanup expired sessions periodically
  cleanupExpiredSessions(state.conversation);

  // Get or create session
  const session = getOrCreateSession(state.conversation, sessionId);
  const context = getContext(session);
  const history = getHistoryForPrompt(session);
  const courses = Object.values(state.coursesById);

  // Add user message to history
  addMessage(session, "user", message);

  // Extract intent using Gemini
  const intentResult = await extractIntent(
    config,
    message,
    history,
    context,
    courses
  );

  // Handle the intent
  const result = await handleIntent(config, intentResult, context, state);

  // Update context if needed
  if (result.contextUpdate) {
    updateContext(session, result.contextUpdate);
  }

  // Add assistant response to history
  addMessage(session, "assistant", result.naturalResponse || "", {
    type: result.type,
  });

  // Save state with updated conversation
  saveState(config.statePath, state);

  // Return response with natural language and structured data
  return {
    type: result.type,
    naturalResponse: result.naturalResponse,
    ...(result.data || {}),
  };
}

const MIME_TYPES = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

function serveStatic(res, filePath) {
  const publicDir = path.join(__dirname, "..", "public");
  const safePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.join(publicDir, safePath);

  if (!fullPath.startsWith(publicDir)) {
    return notFound(res);
  }

  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return notFound(res);
  }

  const ext = path.extname(fullPath);
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  const content = fs.readFileSync(fullPath);
  res.writeHead(200, { "Content-Type": contentType });
  res.end(content);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const parts = url.pathname.split("/").filter(Boolean);
    const { config } = resolveConfig();

    if (req.method === "GET" && url.pathname === "/health") {
      return sendJson(res, 200, { status: "ok" });
    }

    if (req.method === "POST" && url.pathname === "/poll") {
      const summary = await pollCanvas(config);
      return sendJson(res, 200, summary);
    }

    if (req.method === "GET" && url.pathname === "/assignments") {
      const state = loadState(config.statePath);
      const assignments = Object.values(state.assignmentsById).map(
        (assignment) => ({
          ...assignment,
          path: state.assignmentPaths[assignment.id] || null,
        })
      );
      return sendJson(res, 200, assignments);
    }

    if (req.method === "GET" && url.pathname === "/assignments/new") {
      const state = loadState(config.statePath);
      const assignments = state.newAssignmentIds.map((id) => ({
        ...state.assignmentsById[id],
        path: state.assignmentPaths[id] || null,
      }));
      return sendJson(res, 200, assignments);
    }

    if (parts[0] === "assignments" && parts[1]) {
      const assignmentId = Number(parts[1]);
      if (Number.isNaN(assignmentId)) {
        return sendJson(res, 400, { error: "Invalid assignment id." });
      }

      if (req.method === "POST" && parts[2] === "setup") {
        const body = await parseJsonBody(req);
        const result = setupAssignment(config, assignmentId, {
          courseSlug: body.courseSlug,
          assignmentSlug: body.assignmentSlug,
          initGit: Boolean(body.initGit),
        });
        return sendJson(res, 200, result);
      }

      if (req.method === "POST" && parts[2] === "run") {
        const body = await parseJsonBody(req);
        const command = body.command;
        const result = await runAssignmentCommand(
          config,
          assignmentId,
          command
        );
        return sendJson(res, 200, result);
      }

      if (req.method === "POST" && parts[2] === "timeblock") {
        return sendJson(res, 200, {
          message: "Time blocking not configured yet.",
        });
      }
    }

    // GET /courses/:id/files - List files in a course
    if (req.method === "GET" && parts[0] === "courses" && parts[2] === "files") {
      const courseId = Number(parts[1]);
      if (Number.isNaN(courseId)) {
        return sendJson(res, 400, { error: "Invalid course id." });
      }
      const state = loadState(config.statePath);
      const fileIds = state.filesByCourse[courseId] || [];
      const files = fileIds.map((id) => ({
        ...state.filesById[id],
        downloaded: !!state.downloadedFiles[id],
        localPath: state.downloadedFiles[id]?.localPath || null,
      }));
      return sendJson(res, 200, files);
    }

    // POST /courses/:id/files/sync - Sync files for a course
    if (req.method === "POST" && parts[0] === "courses" && parts[2] === "files" && parts[3] === "sync") {
      const courseId = Number(parts[1]);
      if (Number.isNaN(courseId)) {
        return sendJson(res, 400, { error: "Invalid course id." });
      }
      const files = await getFilesForCourse(config, courseId);
      const state = loadState(config.statePath);
      recordFiles(state, courseId, files);
      saveState(config.statePath, state);
      return sendJson(res, 200, { courseId, fileCount: files.length });
    }

    // GET /files/search - Search files across all courses or specific course
    if (req.method === "GET" && parts[0] === "files" && parts[1] === "search") {
      const query = url.searchParams.get("q");
      if (!query) {
        return sendJson(res, 400, { error: "Missing search query 'q'." });
      }
      const courseIdParam = url.searchParams.get("courseId");
      const state = loadState(config.statePath);

      if (courseIdParam) {
        const courseId = Number(courseIdParam);
        if (Number.isNaN(courseId)) {
          return sendJson(res, 400, { error: "Invalid courseId." });
        }
        const files = await searchFilesInCourse(config, courseId, query);
        const results = files.map((f) => ({
          ...f,
          course_id: courseId,
          course_name: state.coursesById[courseId]?.name || null,
        }));
        return sendJson(res, 200, results);
      }

      const courses = Object.values(state.coursesById);
      if (courses.length === 0) {
        return sendJson(res, 400, { error: "No courses found. Run /poll first." });
      }
      const results = await searchFilesAllCourses(config, courses, query);
      return sendJson(res, 200, results);
    }

    // POST /files/:id/download - Download a file
    if (req.method === "POST" && parts[0] === "files" && parts[2] === "download") {
      const fileId = Number(parts[1]);
      if (Number.isNaN(fileId)) {
        return sendJson(res, 400, { error: "Invalid file id." });
      }
      const body = await parseJsonBody(req);
      const result = await downloadFile(config, fileId, { force: body.force });
      return sendJson(res, 200, result);
    }

    // GET /courses - List all courses
    if (req.method === "GET" && url.pathname === "/courses") {
      const state = loadState(config.statePath);
      const courses = Object.values(state.coursesById);
      return sendJson(res, 200, courses);
    }

    // POST /chat - Chat endpoint for natural language commands
    if (req.method === "POST" && url.pathname === "/chat") {
      const body = await parseJsonBody(req);
      const message = body.message || "";
      const sessionId = body.sessionId || "default";
      const result = await handleChatMessage(config, message, sessionId);
      return sendJson(res, 200, result);
    }

    // Serve static files from public/
    if (req.method === "GET") {
      const filePath = url.pathname === "/" ? "index.html" : url.pathname;
      return serveStatic(res, filePath);
    }

    return notFound(res);
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`CalSync API listening on http://localhost:${PORT}`);
});
