const { loadState, saveState, recordFiles } = require("./state");
const { pollCanvas } = require("./poller");
const {
  searchFilesInCourse,
  searchFilesAllCourses,
} = require("./files");
const { downloadFile } = require("./file-actions");

function resolveCourse(state, identifier) {
  if (!identifier) return null;

  const courses = Object.values(state.coursesById);
  const lower = identifier.toLowerCase();

  // Exact match on ID
  const byId = courses.find((c) => String(c.id) === identifier);
  if (byId) return byId;

  // Exact name match
  const exactMatch = courses.find(
    (c) => c.name.toLowerCase() === lower
  );
  if (exactMatch) return exactMatch;

  // Partial name match
  const partialMatch = courses.find(
    (c) => c.name.toLowerCase().includes(lower)
  );
  if (partialMatch) return partialMatch;

  // Course code match
  const codeMatch = courses.find(
    (c) => c.course_code && c.course_code.toLowerCase().includes(lower)
  );
  if (codeMatch) return codeMatch;

  return null;
}

function resolveFileId(state, context, identifier) {
  // Already have a resolved ID
  if (typeof identifier === "number" && !isNaN(identifier)) {
    return identifier;
  }

  // Try to parse as number
  const parsed = Number(identifier);
  if (!isNaN(parsed)) {
    return parsed;
  }

  const lastResults = context.lastSearchResults || [];
  const lower = String(identifier || "").toLowerCase();

  // Ordinal references
  const ordinals = {
    "first": 0, "1st": 0, "one": 0, "1": 0,
    "second": 1, "2nd": 1, "two": 1, "2": 1,
    "third": 2, "3rd": 2, "three": 2, "3": 2,
    "fourth": 3, "4th": 3, "four": 3, "4": 3,
    "fifth": 4, "5th": 4, "five": 4, "5": 4,
  };

  // Check for ordinal reference
  for (const [word, index] of Object.entries(ordinals)) {
    if (lower.includes(word) && lastResults[index]) {
      return lastResults[index].id;
    }
  }

  // References like "that", "it", "the file" - use first result
  const contextualRefs = ["that", "it", "the file", "this", "the one"];
  for (const ref of contextualRefs) {
    if (lower.includes(ref) && lastResults.length > 0) {
      return lastResults[0].id;
    }
  }

  // Try matching by file name in search results
  const nameMatch = lastResults.find(
    (f) => f.name && f.name.toLowerCase().includes(lower)
  );
  if (nameMatch) {
    return nameMatch.id;
  }

  // Try matching by file name in all known files
  const allFiles = Object.values(state.filesById);
  const fileMatch = allFiles.find(
    (f) => f.display_name && f.display_name.toLowerCase().includes(lower)
  );
  if (fileMatch) {
    return fileMatch.id;
  }

  return null;
}

async function handleIntent(config, intentResult, context, state) {
  const { intent, parameters, naturalResponse } = intentResult;

  switch (intent) {
    case "search_files": {
      const query = parameters.query;
      if (!query) {
        return {
          type: "clarification",
          naturalResponse: naturalResponse || "What would you like me to search for?",
          data: null,
        };
      }

      const course = parameters.courseIdentifier
        ? resolveCourse(state, parameters.courseIdentifier)
        : null;

      let files;
      let courseName = null;

      if (course) {
        files = await searchFilesInCourse(config, course.id, query);
        courseName = course.name;
        files = files.map((f) => ({
          id: f.id,
          name: f.display_name,
          size: f.size,
          course: courseName,
          course_id: course.id,
        }));
      } else {
        const courses = Object.values(state.coursesById);
        if (courses.length === 0) {
          return {
            type: "error",
            naturalResponse: "No courses found. Try syncing with Canvas first.",
            data: { message: "No courses synced" },
          };
        }
        const results = await searchFilesAllCourses(config, courses, query);
        files = results.map((f) => ({
          id: f.id,
          name: f.display_name,
          size: f.size,
          course: f.course_name,
          course_id: f.course_id,
        }));
      }

      // Update context with search results
      const contextUpdate = {
        lastSearchResults: files.slice(0, 10),
        lastFileIds: files.slice(0, 10).map((f) => f.id),
      };
      if (course) {
        contextUpdate.lastCourseId = course.id;
      }

      return {
        type: "search_results",
        naturalResponse,
        data: {
          query,
          course: courseName,
          files,
        },
        contextUpdate,
      };
    }

    case "download_file": {
      const resolvedId =
        parameters.resolvedFileId ||
        resolveFileId(state, context, parameters.fileIdentifier);

      if (!resolvedId) {
        return {
          type: "clarification",
          naturalResponse:
            naturalResponse ||
            "I'm not sure which file you want to download. Could you specify the file name or ID?",
          data: null,
        };
      }

      const result = await downloadFile(config, resolvedId);
      return {
        type: "download_complete",
        naturalResponse,
        data: {
          fileId: resolvedId,
          localPath: result.localPath,
          cached: result.cached,
        },
      };
    }

    case "sync_canvas": {
      const summary = await pollCanvas(config);
      return {
        type: "sync_complete",
        naturalResponse,
        data: {
          courseCount: summary.courseCount,
          assignmentCount: summary.assignmentCount,
          newAssignments: summary.newAssignments.length,
        },
      };
    }

    case "list_courses": {
      const courses = Object.values(state.coursesById);
      return {
        type: "courses",
        naturalResponse,
        data: { courses },
      };
    }

    case "show_new_assignments": {
      const assignments = state.newAssignmentIds.map((id) => ({
        ...state.assignmentsById[id],
        course: state.coursesById[state.assignmentsById[id]?.course_id]?.name,
      }));
      return {
        type: "new_assignments",
        naturalResponse,
        data: { assignments },
      };
    }

    case "help": {
      return {
        type: "help",
        naturalResponse,
        data: {
          message: "Here's what I can help you with:",
          commands: [
            "Search for files - e.g., 'find the syllabus' or 'search for lecture notes in bio'",
            "Download files - e.g., 'download that' or 'grab the first one'",
            "Sync Canvas - e.g., 'sync' or 'refresh my courses'",
            "List courses - e.g., 'show my courses' or 'what classes do I have'",
            "New assignments - e.g., 'what's new' or 'any new assignments'",
          ],
        },
      };
    }

    case "clarification_needed": {
      return {
        type: "clarification",
        naturalResponse,
        data: null,
      };
    }

    case "general_chat":
    default: {
      return {
        type: "chat",
        naturalResponse,
        data: null,
      };
    }
  }
}

module.exports = {
  handleIntent,
  resolveCourse,
  resolveFileId,
};
