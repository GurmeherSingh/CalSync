const INTENT_SCHEMA = {
  type: "object",
  properties: {
    intent: {
      type: "string",
      enum: [
        "search_files",
        "download_file",
        "sync_canvas",
        "list_courses",
        "show_new_assignments",
        "help",
        "clarification_needed",
        "general_chat",
      ],
    },
    parameters: {
      type: "object",
      properties: {
        query: { type: "string" },
        courseIdentifier: { type: "string" },
        fileIdentifier: { type: "string" },
        resolvedFileId: { type: "number" },
      },
    },
    confidence: { type: "number" },
    naturalResponse: { type: "string" },
  },
  required: ["intent", "parameters", "confidence", "naturalResponse"],
};

function buildSystemPrompt(courses, context) {
  const courseList =
    courses.length > 0
      ? courses.map((c) => `- ${c.name} (ID: ${c.id})`).join("\n")
      : "No courses synced yet.";

  let contextInfo = "";
  if (context.lastSearchResults && context.lastSearchResults.length > 0) {
    const fileList = context.lastSearchResults
      .slice(0, 5)
      .map((f, i) => `  ${i + 1}. "${f.name}" (ID: ${f.id})`)
      .join("\n");
    contextInfo += `\nRecent search results:\n${fileList}`;
  }
  if (context.lastCourseId) {
    contextInfo += `\nLast referenced course ID: ${context.lastCourseId}`;
  }

  return `You are a helpful assistant for CalSync, a Canvas LMS file manager. Your job is to understand what the user wants and extract their intent.

Available courses:
${courseList}

${contextInfo}

Available intents:
- search_files: User wants to search for files (extract query and optional course)
- download_file: User wants to download a file (resolve file reference like "that file", "the first one", file ID, or file name)
- sync_canvas: User wants to sync/refresh data from Canvas
- list_courses: User wants to see their courses
- show_new_assignments: User wants to see new assignments
- help: User is asking for help or what you can do
- clarification_needed: User's request is ambiguous and needs clarification
- general_chat: User is making conversation or asking something unrelated

When the user refers to files contextually (e.g., "that file", "download it", "the first one", "the second result"):
- Use the recent search results to resolve the reference
- Set resolvedFileId to the actual file ID
- Set fileIdentifier to what the user said

When matching courses, be flexible:
- "chem" should match "Chemistry 101"
- "bio" should match "Biology"
- Use courseIdentifier for what the user said

Respond with a friendly, natural message in naturalResponse. Keep it concise.`;
}

async function extractIntent(config, userMessage, history, context, courses) {
  const { geminiApiKey, geminiModel } = config;

  if (!geminiApiKey) {
    throw new Error("Gemini API key not configured");
  }

  const systemPrompt = buildSystemPrompt(courses, context);

  const contents = [];

  // Add conversation history
  for (const msg of history) {
    contents.push({
      role: msg.role === "user" ? "user" : "model",
      parts: [{ text: msg.content }],
    });
  }

  // Add current message
  contents.push({
    role: "user",
    parts: [{ text: userMessage }],
  });

  const requestBody = {
    contents,
    systemInstruction: {
      parts: [{ text: systemPrompt }],
    },
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: INTENT_SCHEMA,
      temperature: 0.1,
    },
  };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${geminiApiKey}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini API error ${response.status}: ${errorText}`);
  }

  const data = await response.json();

  if (!data.candidates || !data.candidates[0]?.content?.parts?.[0]?.text) {
    throw new Error("Invalid response from Gemini API");
  }

  const intentText = data.candidates[0].content.parts[0].text;
  const intentResult = JSON.parse(intentText);

  return intentResult;
}

module.exports = {
  extractIntent,
  buildSystemPrompt,
  INTENT_SCHEMA,
};
