const { getCourses, getAssignmentsForCourse } = require("./canvas");
const { loadState, saveState, recordAssignments } = require("./state");

async function pollCanvas(config) {
  const state = loadState(config.statePath);
  const courses = await getCourses(config);

  const assignments = [];
  for (const course of courses) {
    const courseAssignments = await getAssignmentsForCourse(
      config,
      course.id
    );
    courseAssignments.forEach((assignment) => {
      assignments.push({ ...assignment, course_id: course.id });
    });
  }

  recordAssignments(state, courses, assignments);
  saveState(config.statePath, state);

  const newAssignments = state.newAssignmentIds.map(
    (id) => state.assignmentsById[id]
  );

  return {
    polledAt: state.lastPollAt,
    courseCount: courses.length,
    assignmentCount: assignments.length,
    newAssignments,
  };
}

module.exports = {
  pollCanvas,
};
