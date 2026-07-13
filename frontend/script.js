const API_URL = "http://127.0.0.1:5000/api";

const state = {
  token: localStorage.getItem("attendance_token") || "",
  students: [],
  attendanceMap: {},
};

const loginView = document.getElementById("loginView");
const mainView = document.getElementById("mainView");
const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");
const logoutBtn = document.getElementById("logoutBtn");
const viewTitle = document.getElementById("viewTitle");

const dashboardPanel = document.getElementById("dashboardPanel");
const markPanel = document.getElementById("markPanel");
const recordsPanel = document.getElementById("recordsPanel");
const navButtons = document.querySelectorAll(".nav-btn");

const totalStudentsEl = document.getElementById("totalStudents");
const presentTodayEl = document.getElementById("presentToday");
const absentTodayEl = document.getElementById("absentToday");
const lateArrivalsEl = document.getElementById("lateArrivals");
const recentActivity = document.getElementById("recentActivity");

const searchInput = document.getElementById("searchInput");
const studentList = document.getElementById("studentList");
const saveAttendanceBtn = document.getElementById("saveAttendanceBtn");
const clearAttendanceBtn = document.getElementById("clearAttendanceBtn");
const markTotal = document.getElementById("markTotal");
const markPresent = document.getElementById("markPresent");
const markLate = document.getElementById("markLate");
const markAbsent = document.getElementById("markAbsent");

const recordDate = document.getElementById("recordDate");
const recordStatus = document.getElementById("recordStatus");
const applyFilterBtn = document.getElementById("applyFilterBtn");
const exportBtn = document.getElementById("exportBtn");
const recordsBody = document.getElementById("recordsBody");

const recordsPresentEl = document.getElementById("recordsPresent");
const recordsAbsentEl = document.getElementById("recordsAbsent");
const recordsLateEl = document.getElementById("recordsLate");

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(baseDate, days) {
  const date = new Date(baseDate);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function switchView(panelId) {
  const map = {
    dashboardPanel: { panel: dashboardPanel, title: "Dashboard" },
    markPanel: { panel: markPanel, title: "Mark Attendance" },
    recordsPanel: { panel: recordsPanel, title: "Attendance Records" },
  };

  [dashboardPanel, markPanel, recordsPanel].forEach((panel) =>
    panel.classList.add("hidden")
  );
  navButtons.forEach((btn) => btn.classList.remove("active"));
  map[panelId].panel.classList.remove("hidden");
  viewTitle.textContent = map[panelId].title;

  document
    .querySelector(`.nav-btn[data-target="${panelId}"]`)
    .classList.add("active");
}

async function apiRequest(path, options = {}) {
  const headers = options.headers || {};
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  headers["Content-Type"] = headers["Content-Type"] || "application/json";

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (response.status === 401) {
    logout(false);
    throw new Error("Session expired.");
  }
  return response;
}

function updateMarkStats() {
  const statuses = Object.values(state.attendanceMap);
  const present = statuses.filter((v) => v === "present").length;
  const late = statuses.filter((v) => v === "late").length;
  const absent = statuses.filter((v) => v === "absent").length;

  markTotal.textContent = state.students.length;
  markPresent.textContent = present;
  markLate.textContent = late;
  markAbsent.textContent = absent;
}

function renderStudents(students) {
  studentList.innerHTML = "";
  if (!students.length) {
    studentList.innerHTML = '<p class="muted">No students found.</p>';
    return;
  }

  students.forEach((student) => {
    const status = state.attendanceMap[student.id] || "";
    const presentActive = status === "present" || status === "late";
    const absentActive = status === "absent";
    const lateChecked = status === "late";
    const lateDisabled = status === "absent";
    const item = document.createElement("div");
    item.className = "student-item";
    item.innerHTML = `
      <div class="student-info">
        <h4>${student.full_name}</h4>
        <div class="muted">${student.email}</div>
        <div class="muted">${student.department}</div>
      </div>
      <div class="actions">
        <button class="status-btn present ${presentActive ? "active present" : ""}" data-id="${student.id}" data-status="present">
          <i class="fa-regular fa-circle-check"></i> Present
        </button>
        <button class="status-btn absent ${absentActive ? "active absent" : ""}" data-id="${student.id}" data-status="absent">
          <i class="fa-regular fa-circle-xmark"></i> Absent
        </button>
      </div>
      <div class="late-check">
        <label>
          <input
            type="checkbox"
            class="late-toggle"
            data-id="${student.id}"
            ${lateChecked ? "checked" : ""}
            ${lateDisabled ? "disabled" : ""}
          />
          <i class="fa-regular fa-clock"></i> Late
        </label>
      </div>
    `;
    studentList.appendChild(item);
  });
}

async function loadStudents(search = "") {
  const response = await apiRequest(
    `/students?search=${encodeURIComponent(search)}&date=${todayISO()}`
  );
  const data = await response.json();
  state.students = data.students || [];

  state.students.forEach((student) => {
    if (student.status && !state.attendanceMap[student.id]) {
      state.attendanceMap[student.id] = student.status;
    }
  });

  renderStudents(state.students);
  updateMarkStats();
}

async function loadDashboard() {
  const response = await apiRequest(`/dashboard?date=${todayISO()}`);
  const data = await response.json();
  totalStudentsEl.textContent = data.total_students || 0;
  presentTodayEl.textContent = data.present_today || 0;
  absentTodayEl.textContent = data.absent_today || 0;
  lateArrivalsEl.textContent = data.late_arrivals || 0;
  recentActivity.innerHTML = "";

  const activities = data.recent_activity || [];
  if (!activities.length) {
    recentActivity.innerHTML = "<li><span>No activity yet</span></li>";
    return;
  }

  activities.forEach((activity) => {
    const li = document.createElement("li");
    li.innerHTML = `
      <span>${activity.full_name}</span>
      <span class="chip ${activity.status}">${activity.status}</span>
    `;
    recentActivity.appendChild(li);
  });
}

async function loadRecords() {
  const response = await apiRequest(
    `/attendance/records?attendance_date=${recordDate.value}&status=${recordStatus.value}`
  );
  const data = await response.json();
  const records = data.records || [];
  const summary = data.summary || { present: 0, absent: 0, late: 0 };
  recordsPresentEl.textContent = summary.present || 0;
  recordsAbsentEl.textContent = summary.absent || 0;
  recordsLateEl.textContent = summary.late || 0;
  recordsBody.innerHTML = "";

  if (!records.length) {
    recordsBody.innerHTML =
      '<tr><td colspan="5" class="muted">No records available for selected dates.</td></tr>';
    return;
  }

  records.forEach((record) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${record.attendance_date}</td>
      <td>${record.full_name}</td>
      <td>${record.email}</td>
      <td>${record.department}</td>
      <td><span class="chip ${record.status}">${record.status}</span></td>
    `;
    recordsBody.appendChild(tr);
  });
}

async function saveAttendance() {
  const entries = Object.entries(state.attendanceMap).map(([studentId, status]) => ({
    student_id: Number(studentId),
    status,
  }));
  if (!entries.length) {
    alert("Please mark attendance first.");
    return;
  }

  const response = await apiRequest("/attendance/mark", {
    method: "POST",
    body: JSON.stringify({
      attendance_date: todayISO(),
      entries,
    }),
  });
  const data = await response.json();
  if (!response.ok) {
    alert(data.error || "Failed to save attendance.");
    return;
  }

  alert(data.message || "Attendance saved.");
  await Promise.all([loadDashboard(), loadRecords()]);
}

async function clearAttendance() {
  const ok = confirm("Clear attendance for today? This will remove marked statuses.");
  if (!ok) return;

  const response = await apiRequest("/attendance/clear", {
    method: "POST",
    body: JSON.stringify({ attendance_date: todayISO() }),
  });
  const data = await response.json();
  if (!response.ok) {
    alert(data.error || "Failed to clear attendance.");
    return;
  }

  state.attendanceMap = {};
  await Promise.all([
    loadStudents(searchInput.value.trim()),
    loadDashboard(),
    loadRecords(),
  ]);
  alert(data.message || "Attendance cleared.");
}

async function doLogin(email, password) {
  const response = await fetch(`${API_URL}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Login failed.");
  }
  state.token = data.token;
  localStorage.setItem("attendance_token", state.token);
}

async function logout(callApi = true) {
  if (callApi && state.token) {
    try {
      await apiRequest("/logout", { method: "POST" });
    } catch (_) {
      // ignore errors when logging out
    }
  }
  state.token = "";
  state.students = [];
  state.attendanceMap = {};
  localStorage.removeItem("attendance_token");
  mainView.classList.add("hidden");
  loginView.classList.remove("hidden");
}

async function initializeAfterLogin() {
  loginView.classList.add("hidden");
  mainView.classList.remove("hidden");
  recordDate.value = todayISO();
  await Promise.all([loadDashboard(), loadStudents(), loadRecords()]);
  switchView("dashboardPanel");
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";
  try {
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value.trim();
    await doLogin(email, password);
    await initializeAfterLogin();
  } catch (error) {
    loginError.textContent = error.message;
  }
});

logoutBtn.addEventListener("click", () => logout(true));

searchInput.addEventListener("input", (event) => loadStudents(event.target.value.trim()));

studentList.addEventListener("click", (event) => {
  const button = event.target.closest("button.status-btn");
  if (!button) return;
  const studentId = Number(button.dataset.id);
  const status = button.dataset.status;
  state.attendanceMap[studentId] = status;
  renderStudents(state.students);
  updateMarkStats();
});

studentList.addEventListener("change", (event) => {
  const target = event.target;
  if (!target.classList.contains("late-toggle")) return;
  const studentId = Number(target.dataset.id);
  const isChecked = target.checked;
  if (isChecked) {
    state.attendanceMap[studentId] = "late";
  } else {
    if (state.attendanceMap[studentId] === "late") {
      state.attendanceMap[studentId] = "present";
    }
  }
  renderStudents(state.students);
  updateMarkStats();
});

saveAttendanceBtn.addEventListener("click", saveAttendance);
clearAttendanceBtn.addEventListener("click", clearAttendance);
applyFilterBtn.addEventListener("click", loadRecords);

recordDate.addEventListener("change", loadRecords);
recordStatus.addEventListener("change", loadRecords);

exportBtn.addEventListener("click", () => {
  (async () => {
    try {
      const response = await apiRequest(
        `/attendance/export?attendance_date=${recordDate.value}&status=${recordStatus.value}`
      );
      if (!response.ok) throw new Error("Export failed");
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `attendance_${recordDate.value}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      alert(error.message || "Unable to export file.");
    }
  })();
});

navButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    const target = button.dataset.target;
    switchView(target);
    if (target === "dashboardPanel") await loadDashboard();
    if (target === "markPanel") await loadStudents(searchInput.value.trim());
    if (target === "recordsPanel") await loadRecords();
  });
});

(async function init() {
  if (!state.token) {
    loginView.classList.remove("hidden");
    return;
  }
  try {
    await initializeAfterLogin();
  } catch (_) {
    logout(false);
  }
})();
