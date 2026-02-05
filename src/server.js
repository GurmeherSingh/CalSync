const http = require("http");
const { resolveConfig } = require("./config");
const { pollCanvas } = require("./poller");
const { loadState } = require("./state");
const { setupAssignment, runAssignmentCommand } = require("./actions");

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

    return notFound(res);
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`CalSync API listening on http://localhost:${PORT}`);
});
