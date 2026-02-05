const fs = require("fs");
const path = require("path");

function defaultState() {
  return {
    lastPollAt: null,
    coursesById: {},
    assignmentsById: {},
    assignmentPaths: {},
    newAssignmentIds: [],
    filesById: {},
    filesByCourse: {},
    downloadedFiles: {},
    conversation: {
      sessions: {},
    },
  };
}

function loadState(statePath) {
  try {
    if (!fs.existsSync(statePath)) {
      return defaultState();
    }
    const raw = fs.readFileSync(statePath, "utf8");
    const parsed = JSON.parse(raw);
    return { ...defaultState(), ...parsed };
  } catch (err) {
    return defaultState();
  }
}

function saveState(statePath, state) {
  const dir = path.dirname(statePath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2), "utf8");
}

function recordAssignments(state, courses, assignments) {
  const newAssignmentIds = [];

  courses.forEach((course) => {
    state.coursesById[course.id] = {
      id: course.id,
      name: course.name,
      course_code: course.course_code,
    };
  });

  assignments.forEach((assignment) => {
    const existing = state.assignmentsById[assignment.id];
    if (!existing) {
      newAssignmentIds.push(assignment.id);
    }
    state.assignmentsById[assignment.id] = {
      id: assignment.id,
      name: assignment.name,
      course_id: assignment.course_id,
      due_at: assignment.due_at,
      unlock_at: assignment.unlock_at,
      lock_at: assignment.lock_at,
      created_at: assignment.created_at,
      updated_at: assignment.updated_at,
    };
  });

  state.newAssignmentIds = newAssignmentIds;
  state.lastPollAt = new Date().toISOString();
}

function recordFiles(state, courseId, files) {
  if (!state.filesByCourse[courseId]) {
    state.filesByCourse[courseId] = [];
  }

  const fileIds = [];
  files.forEach((file) => {
    fileIds.push(file.id);
    state.filesById[file.id] = {
      id: file.id,
      display_name: file.display_name,
      filename: file.filename,
      content_type: file.content_type,
      size: file.size,
      url: file.url,
      folder_id: file.folder_id,
      course_id: courseId,
      created_at: file.created_at,
      updated_at: file.updated_at,
    };
  });

  state.filesByCourse[courseId] = fileIds;
}

function recordDownload(state, fileId, localPath) {
  state.downloadedFiles[fileId] = {
    localPath,
    downloadedAt: new Date().toISOString(),
  };
}

module.exports = {
  loadState,
  saveState,
  recordAssignments,
  recordFiles,
  recordDownload,
};
