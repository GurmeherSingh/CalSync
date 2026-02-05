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
    const nextMatch =
      link && link.match(/<([^>]+)>; rel="next"/i);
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

async function getCourses({ canvasBaseUrl, canvasApiToken }) {
  const url = buildUrl(canvasBaseUrl, "/api/v1/courses", {
    per_page: 100,
    enrollment_state: "active",
  });
  const headers = { Authorization: `Bearer ${canvasApiToken}` };
  return fetchAllPages(url, headers);
}

async function getAssignmentsForCourse(
  { canvasBaseUrl, canvasApiToken },
  courseId
) {
  const url = buildUrl(
    canvasBaseUrl,
    `/api/v1/courses/${courseId}/assignments`,
    { per_page: 100 }
  );
  const headers = { Authorization: `Bearer ${canvasApiToken}` };
  return fetchAllPages(url, headers);
}

module.exports = {
  getCourses,
  getAssignmentsForCourse,
};
