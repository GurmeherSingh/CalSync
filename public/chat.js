const messagesEl = document.getElementById('messages');
const chatForm = document.getElementById('chatForm');
const messageInput = document.getElementById('messageInput');
const courseSelect = document.getElementById('courseSelect');
const statusEl = document.getElementById('status');

// Generate unique session ID per browser tab
const SESSION_ID = crypto.randomUUID();

let welcomeVisible = true;

function setStatus(text, loading = false) {
  statusEl.querySelector('.status-text').textContent = text;
  statusEl.classList.toggle('loading', loading);
}

function hideWelcome() {
  if (welcomeVisible) {
    const welcome = messagesEl.querySelector('.welcome-message');
    if (welcome) welcome.remove();
    welcomeVisible = false;
  }
}

function addMessage(content, isUser = false) {
  hideWelcome();
  const msg = document.createElement('div');
  msg.className = `message ${isUser ? 'user' : 'bot'}`;

  const avatar = document.createElement('div');
  avatar.className = 'message-avatar';
  avatar.textContent = isUser ? 'Y' : 'CS';

  const contentDiv = document.createElement('div');
  contentDiv.className = 'message-content';

  if (typeof content === 'string') {
    contentDiv.textContent = content;
  } else {
    contentDiv.appendChild(content);
  }

  msg.appendChild(avatar);
  msg.appendChild(contentDiv);
  messagesEl.appendChild(msg);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024;
    i++;
  }
  return bytes.toFixed(1) + ' ' + units[i];
}

function renderSearchResults(data) {
  const wrapper = document.createElement('div');

  const heading = document.createElement('p');
  heading.textContent = data.files.length > 0
    ? `Found ${data.files.length} file${data.files.length === 1 ? '' : 's'} for "${data.query}"${data.course ? ` in ${data.course}` : ''}:`
    : `No files found for "${data.query}"`;
  wrapper.appendChild(heading);

  if (data.files.length > 0) {
    const results = document.createElement('div');
    results.className = 'file-results';

    data.files.forEach(file => {
      const card = document.createElement('div');
      card.className = 'file-card';

      const info = document.createElement('div');
      info.className = 'file-info';

      const name = document.createElement('div');
      name.className = 'file-name';
      name.textContent = file.name;
      info.appendChild(name);

      const meta = document.createElement('div');
      meta.className = 'file-meta';
      if (file.course) {
        const courseSpan = document.createElement('span');
        courseSpan.textContent = file.course;
        meta.appendChild(courseSpan);
      }
      if (file.size) {
        const sizeSpan = document.createElement('span');
        sizeSpan.textContent = formatFileSize(file.size);
        meta.appendChild(sizeSpan);
      }
      info.appendChild(meta);

      const btn = document.createElement('button');
      btn.className = 'download-btn';
      btn.textContent = 'Download';
      btn.onclick = () => downloadFile(file.id, btn);

      card.appendChild(info);
      card.appendChild(btn);
      results.appendChild(card);
    });

    wrapper.appendChild(results);
  }

  return wrapper;
}

function renderAssignments(data) {
  const wrapper = document.createElement('div');

  const heading = document.createElement('p');
  heading.textContent = data.assignments.length > 0
    ? `${data.assignments.length} new assignment${data.assignments.length === 1 ? '' : 's'}:`
    : 'No new assignments.';
  wrapper.appendChild(heading);

  if (data.assignments.length > 0) {
    const list = document.createElement('div');
    list.className = 'item-list';

    data.assignments.forEach(a => {
      const card = document.createElement('div');
      card.className = 'item-card';

      const title = document.createElement('div');
      title.className = 'item-title';
      title.textContent = a.name;
      card.appendChild(title);

      if (a.course || a.due_at) {
        const subtitle = document.createElement('div');
        subtitle.className = 'item-subtitle';
        const parts = [];
        if (a.course) parts.push(a.course);
        if (a.due_at) parts.push('Due: ' + new Date(a.due_at).toLocaleDateString());
        subtitle.textContent = parts.join(' • ');
        card.appendChild(subtitle);
      }

      list.appendChild(card);
    });

    wrapper.appendChild(list);
  }

  return wrapper;
}

function renderCourses(data) {
  const wrapper = document.createElement('div');

  const heading = document.createElement('p');
  heading.textContent = data.courses.length > 0
    ? `You have ${data.courses.length} course${data.courses.length === 1 ? '' : 's'}:`
    : 'No courses found. Try syncing first.';
  wrapper.appendChild(heading);

  if (data.courses.length > 0) {
    const list = document.createElement('div');
    list.className = 'item-list';

    data.courses.forEach(c => {
      const card = document.createElement('div');
      card.className = 'item-card';

      const title = document.createElement('div');
      title.className = 'item-title';
      title.textContent = c.name;
      card.appendChild(title);

      if (c.course_code) {
        const subtitle = document.createElement('div');
        subtitle.className = 'item-subtitle';
        subtitle.textContent = c.course_code;
        card.appendChild(subtitle);
      }

      list.appendChild(card);
    });

    wrapper.appendChild(list);
  }

  return wrapper;
}

function renderHelp(data) {
  const wrapper = document.createElement('div');

  const heading = document.createElement('p');
  heading.textContent = data.message;
  wrapper.appendChild(heading);

  const list = document.createElement('ul');
  list.className = 'help-list';

  data.commands.forEach(cmd => {
    const li = document.createElement('li');
    const parts = cmd.split(' - ');
    const code = document.createElement('code');
    code.textContent = parts[0];
    li.appendChild(code);
    if (parts[1]) {
      li.appendChild(document.createTextNode(' — ' + parts[1]));
    }
    list.appendChild(li);
  });

  wrapper.appendChild(list);
  return wrapper;
}

function renderSyncComplete(data) {
  return `Synced ${data.courseCount} courses and ${data.assignmentCount} assignments. ${data.newAssignments} new.`;
}

function renderDownloadComplete(data) {
  const text = data.cached
    ? `File already downloaded at: ${data.localPath}`
    : `Downloaded to: ${data.localPath}`;
  return text;
}

function renderError(data) {
  return `Error: ${data.message}`;
}

function renderClarification(data) {
  return data.naturalResponse || "Could you please clarify what you'd like me to do?";
}

function renderChat(data) {
  return data.naturalResponse || "I'm here to help with your Canvas files and courses.";
}

function renderResponse(data) {
  // If there's a naturalResponse, create a wrapper with the natural response first
  const hasNaturalResponse = data.naturalResponse && data.type !== 'clarification' && data.type !== 'chat';

  let content;
  switch (data.type) {
    case 'search_results':
      content = renderSearchResults(data);
      break;
    case 'new_assignments':
      content = renderAssignments(data);
      break;
    case 'courses':
      content = renderCourses(data);
      break;
    case 'help':
      content = renderHelp(data);
      break;
    case 'sync_complete':
      content = renderSyncComplete(data);
      break;
    case 'download_complete':
      content = renderDownloadComplete(data);
      break;
    case 'error':
      content = renderError(data);
      break;
    case 'clarification':
      content = renderClarification(data);
      break;
    case 'chat':
      content = renderChat(data);
      break;
    default:
      content = data.naturalResponse || JSON.stringify(data);
  }

  // Wrap with natural response if present and content is a DOM element
  if (hasNaturalResponse && typeof content !== 'string') {
    const wrapper = document.createElement('div');
    const intro = document.createElement('p');
    intro.textContent = data.naturalResponse;
    intro.className = 'natural-response';
    wrapper.appendChild(intro);
    wrapper.appendChild(content);
    return wrapper;
  }

  // If content is string but we have naturalResponse, prefer naturalResponse for certain types
  if (hasNaturalResponse && typeof content === 'string') {
    return data.naturalResponse;
  }

  return content;
}

async function sendMessage(message) {
  addMessage(message, true);
  setStatus('Thinking...', true);

  try {
    const res = await fetch('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, sessionId: SESSION_ID })
    });

    const data = await res.json();

    if (!res.ok) {
      addMessage(`Error: ${data.error || 'Request failed'}`);
    } else {
      const content = renderResponse(data);
      addMessage(content);

      // Refresh course dropdown after sync
      if (data.type === 'sync_complete' || data.type === 'courses') {
        loadCourses();
      }
    }
  } catch (err) {
    addMessage(`Network error: ${err.message}`);
  } finally {
    setStatus('Ready');
  }
}

async function downloadFile(fileId, btn) {
  btn.disabled = true;
  btn.textContent = 'Downloading...';

  try {
    const res = await fetch(`/files/${fileId}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });

    const data = await res.json();

    if (res.ok) {
      btn.textContent = 'Downloaded';
      btn.classList.add('downloaded');
    } else {
      btn.textContent = 'Error';
      console.error(data.error);
    }
  } catch (err) {
    btn.textContent = 'Error';
    console.error(err);
  }
}

async function loadCourses() {
  try {
    const res = await fetch('/courses');
    if (!res.ok) return;
    const courses = await res.json();

    courseSelect.innerHTML = '<option value="">All Courses</option>';
    courses.forEach(course => {
      const opt = document.createElement('option');
      opt.value = course.id;
      opt.textContent = course.name;
      courseSelect.appendChild(opt);
    });
  } catch (err) {
    console.error('Failed to load courses:', err);
  }
}

// Event listeners
chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const message = messageInput.value.trim();
  if (!message) return;

  // Append course context if selected
  let fullMessage = message;
  const selectedCourse = courseSelect.options[courseSelect.selectedIndex];
  if (courseSelect.value && !message.toLowerCase().includes(' in ')) {
    fullMessage = `${message} in ${selectedCourse.textContent}`;
  }

  messageInput.value = '';
  sendMessage(fullMessage);
});

// Quick action buttons
document.querySelectorAll('.action-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const command = btn.dataset.command;
    if (command) sendMessage(command);
  });
});

// Example chips
document.querySelectorAll('.example-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    const command = chip.dataset.command;
    if (command) sendMessage(command);
  });
});

// Initialize
loadCourses();
