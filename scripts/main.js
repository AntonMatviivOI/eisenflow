const AppState = {
  user: null,
  activeDate: formatDateISO(new Date()),
  calendarMonth: new Date(),
  analyticsPeriod: "week",
  charts: {
    daily: null,
    ratio: null,
    quadrant: null,
  },
};

document.addEventListener("DOMContentLoaded", () => {
  initAuthHandlers();
  initNavigation();
  initMatrixHandlers();
  initCalendarHandlers();
  initArchiveHandlers();
  initAnalyticsHandlers();

  const existingUser = StorageApiService.getCurrentUser();
  if (existingUser) {
    enterApp(existingUser);
  }
});

function enterApp(user) {
  AppState.user = user;
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-shell").classList.remove("hidden");
  document.getElementById("user-greeting").textContent = `👤 ${user.name}`;
  document.getElementById("active-date-picker").value = AppState.activeDate;

  renderMatrix();
}

function initAuthHandlers() {
  document.querySelectorAll(".auth-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".auth-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");

      const mode = tab.dataset.authTab;
      document.getElementById("login-form").classList.toggle("hidden", mode !== "login");
      document.getElementById("register-form").classList.toggle("hidden", mode !== "register");
    });
  });

  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email").value;
    const password = document.getElementById("login-password").value;
    const errEl = document.getElementById("login-error");

    try {
      errEl.classList.add("hidden");
      const user = await StorageApiService.login(email, password);
      enterApp(user);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
    }
  });

  document.getElementById("register-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("reg-name").value;
    const email = document.getElementById("reg-email").value;
    const password = document.getElementById("reg-password").value;
    const errEl = document.getElementById("register-error");

    try {
      errEl.classList.add("hidden");
      const user = await StorageApiService.register(name, email, password);
      enterApp(user);
      showToast("Обліковий запис успішно створено!");
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
    }
  });

  document.getElementById("demo-login-btn").addEventListener("click", async () => {
    try {
      const user = await StorageApiService.loginDemo();
      enterApp(user);
      showToast("Ви увійшли в демо-режим із прикладами даних (MySQL)");
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById("logout-btn").addEventListener("click", () => {
    StorageApiService.logout();
    AppState.user = null;
    document.getElementById("app-shell").classList.add("hidden");
    document.getElementById("auth-screen").classList.remove("hidden");
  });
}

function initNavigation() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });
}

function switchView(viewName) {
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === viewName);
  });
  document.querySelectorAll(".view-section").forEach((sec) => {
    sec.classList.toggle("hidden", sec.id !== `view-${viewName}`);
  });

  if (viewName === "matrix") renderMatrix();
  if (viewName === "calendar") renderCalendarView();
  if (viewName === "archive") renderArchiveTable();
  if (viewName === "analytics") renderAnalyticsView();
}