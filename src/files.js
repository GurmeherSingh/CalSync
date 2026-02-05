const { URL } = require("url");

async function fetchAllPages(url, headers) {
  const results = [];
  let nextUrl = url;

  while (nextUrl) {
    const res = await fetch(nextUrl, { headers });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Canvas API error ${res.status}: ${text}`);
    }
    const data = await res.json();
    results.push(...data);

    const link = res.headers.get("link");
    const nextMatch = link && link.match(/<([^>]+)>; rel="next"/i);
    nextUrl = nextMatch ? nextMatch[1] : null;
  }

  return results;
}

function buildUrl(baseUrl, path, params = {}) {
  const url = new URL(path, baseUrl);
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    url.searchParams.append(key, String(value));
  });
  return url.toString();
}

async function getFilesForCourse(
  { canvasBaseUrl, canvasApiToken },
  courseId,
  options = {}
) {
  const params = {
    per_page: 100,
    ...options,
  };
  const url = buildUrl(
    canvasBaseUrl,
    `/api/v1/courses/${courseId}/files`,
    params
  );
  const headers = { Authorization: `Bearer ${canvasApiToken}` };
  return fetchAllPages(url, headers);
}

async function searchFilesInCourse(
  { canvasBaseUrl, canvasApiToken },
  courseId,
  query
) {
  const url = buildUrl(canvasBaseUrl, `/api/v1/courses/${courseId}/files`, {
    per_page: 100,
    search_term: query,
  });
  const headers = { Authorization: `Bearer ${canvasApiToken}` };
  return fetchAllPages(url, headers);
}

async function searchFilesAllCourses(config, courses, query) {
  const results = [];
  for (const course of courses) {
    try {
      const files = await searchFilesInCourse(config, course.id, query);
      files.forEach((file) => {
        results.push({
          ...file,
          course_id: course.id,
          course_name: course.name,
        });
      });
    } catch (err) {
      // Skip courses where file access fails (e.g., permissions)
    }
  }
  return results;
}

async function getFileDownloadUrl({ canvasBaseUrl, canvasApiToken }, fileId) {
  const url = buildUrl(canvasBaseUrl, `/api/v1/files/${fileId}`, {});
  const headers = { Authorization: `Bearer ${canvasApiToken}` };
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Canvas API error ${res.status}: ${text}`);
  }
  const file = await res.json();
  return file;
}

module.exports = {
  getFilesForCourse,
  searchFilesInCourse,
  searchFilesAllCourses,
  getFileDownloadUrl,
};
