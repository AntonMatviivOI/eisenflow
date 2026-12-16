function initCalendarHandlers() {
  document.getElementById("cal-prev-month").addEventListener("click", () => {
    AppState.calendarMonth.setMonth(AppState.calendarMonth.getMonth() - 1);
    renderCalendarView();
  });

  document.getElementById("cal-next-month").addEventListener("click", () => {
    AppState.calendarMonth.setMonth(AppState.calendarMonth.getMonth() + 1);
    renderCalendarView();
  });

  document.getElementById("batch-plan-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const startISO = document.getElementById("batch-start-date").value;
    const endISO = document.getElementById("batch-end-date").value;

    if (!startISO || !endISO || startISO > endISO) {
      showToast("Помилка: дата початку не може бути пізнішою за дату завершення.");
      return;
    }

    const selectedTemplates = Array.from(
      document.querySelectorAll('input[name="batch-tpl"]:checked')
    ).map((cb) => ({
      title: cb.dataset.title,
      quadrant: Number(cb.dataset.quadrant),
    }));

    const dates = [];
    let cursor = startISO;
    while (cursor <= endISO && dates.length < 60) {
      dates.push(cursor);
      cursor = addDaysISO(cursor, 1);
    }

    try {
      const daysCount = await StorageApiService.createBatchMatrices(dates, selectedTemplates);
      showToast(`Створено/оновлено матриці для ${daysCount} дн.`);
      await renderCalendarView();
    } catch (err) {
      showToast(err.message);
    }
  });
}

async function renderCalendarView() {
  try {
    const year = AppState.calendarMonth.getFullYear();
    const month = AppState.calendarMonth.getMonth();
    const monthNames = [
      "Січень", "Лютий", "Березень", "Квітень", "Травень", "Червень",
      "Липень", "Серпень", "Вересень", "Жовтень", "Листопад", "Грудень"
    ];
    document.getElementById("cal-month-title").textContent = `${monthNames[month]} ${year}`;

    const grid = document.getElementById("calendar-grid");
    grid.innerHTML = "";

    const firstDayOfMonth = new Date(year, month, 1);
    const startWeekday = firstDayOfMonth.getDay() === 0 ? 7 : firstDayOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayISO = formatDateISO(new Date());

    const [userMatrices, archive] = await Promise.all([
      StorageApiService.getUserMatrices(),
      StorageApiService.getArchive(),
    ]);

    for (let i = 1; i < startWeekday; i++) {
      const emptyCell = document.createElement("div");
      emptyCell.className = "cal-day other-month";
      grid.appendChild(emptyCell);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateISO = formatDateISO(new Date(year, month, day));
      const stats = evaluateMatrixStats(userMatrices[dateISO] || []);

      const cell = document.createElement("div");
      cell.className = "cal-day";
      if (dateISO === todayISO) cell.classList.add("today");

      let statusText = "Вільний день";
      if (stats.isMatrixFullyClosed) {
        cell.classList.add("status-closed");
        statusText = `✓ Закрито (${stats.total}/${stats.total})`;
      } else if (stats.total > 0) {
        cell.classList.add("status-partial");
        statusText = `Задач: ${stats.completed}/${stats.total}`;
      }

      cell.innerHTML = `
        <span class="cal-day-num">${day}</span>
        <span class="cal-day-info">${statusText}</span>
      `;

      cell.addEventListener("click", () => {
        AppState.activeDate = dateISO;
        document.getElementById("active-date-picker").value = dateISO;
        switchView("matrix");
      });

      grid.appendChild(cell);
    }

    const startInput = document.getElementById("batch-start-date");
    const endInput = document.getElementById("batch-end-date");
    if (!startInput.value) startInput.value = todayISO;
    if (!endInput.value) endInput.value = addDaysISO(todayISO, 4);

    const tplBox = document.getElementById("batch-templates-list");
    tplBox.innerHTML = archive.length === 0 ? `<span class="muted-text">Архів шаблонів поки порожній.</span>` : "";

    archive.forEach((item) => {
      const label = document.createElement("label");
      label.className = "batch-tpl-item";
      label.innerHTML = `
        <input type="checkbox" name="batch-tpl" data-title="${escapeHTML(item.title)}" data-quadrant="${item.preferredQuadrant}" />
        <span>${escapeHTML(item.title)} <small class="muted-text">(Кв. ${item.preferredQuadrant})</small></span>
      `;
      tplBox.appendChild(label);
    });
  } catch (err) {
    showToast(err.message);
  }
}

function initArchiveHandlers() {
  document.getElementById("add-archive-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const titleInput = document.getElementById("new-archive-title");
    const qSelect = document.getElementById("new-archive-quadrant");

    try {
      await StorageApiService.upsertArchiveItem(titleInput.value, qSelect.value);
      titleInput.value = "";
      await renderArchiveTable();
      showToast("Шаблон додано до архіву");
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById("archive-search").addEventListener("input", renderArchiveTable);
  document.getElementById("archive-quadrant-filter").addEventListener("change", renderArchiveTable);

  document.getElementById("clear-archive-btn").addEventListener("click", async () => {
    if (confirm("Ви впевнені, що хочете повністю очистити архів шаблонів?")) {
      try {
        await StorageApiService.clearArchive();
        await renderArchiveTable();
        showToast("Архів шаблонів повністю очищено");
      } catch (err) {
        showToast(err.message);
      }
    }
  });
}

async function renderArchiveTable() {
  try {
    const search = document.getElementById("archive-search").value.trim().toLowerCase();
    const qFilter = document.getElementById("archive-quadrant-filter").value;

    const rawArchive = await StorageApiService.getArchive();
    const archive = rawArchive.filter((item) => {
      const matchText = item.title.toLowerCase().includes(search);
      const matchQ = qFilter === "all" || String(item.preferredQuadrant) === qFilter;
      return matchText && matchQ;
    });

    const tbody = document.getElementById("archive-table-body");
    tbody.innerHTML = "";

    if (archive.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="muted-text">Записів у архіві не знайдено.</td></tr>`;
      return;
    }

    archive.forEach((item) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${escapeHTML(item.title)}</strong></td>
        <td><span class="q-badge q${item.preferredQuadrant}">${QUADRANT_NAMES[item.preferredQuadrant]}</span></td>
        <td>${item.usageCount}</td>
        <td class="text-right">
          <button type="button" class="btn btn-outline btn-sm del-arch-btn">Видалити</button>
        </td>
      `;
      tr.querySelector(".del-arch-btn").addEventListener("click", async () => {
        await StorageApiService.deleteArchiveItem(item.id);
        await renderArchiveTable();
        showToast("Завдання видалено з архіву");
      });
      tbody.appendChild(tr);
    });
  } catch (err) {
    showToast(err.message);
  }
}