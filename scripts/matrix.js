function initMatrixHandlers() {
  const datePicker = document.getElementById("active-date-picker");

  datePicker.addEventListener("change", (e) => {
    if (e.target.value) {
      AppState.activeDate = e.target.value;
      renderMatrix();
    }
  });

  document.getElementById("prev-day-btn").addEventListener("click", () => {
    AppState.activeDate = addDaysISO(AppState.activeDate, -1);
    datePicker.value = AppState.activeDate;
    renderMatrix();
  });

  document.getElementById("next-day-btn").addEventListener("click", () => {
    AppState.activeDate = addDaysISO(AppState.activeDate, 1);
    datePicker.value = AppState.activeDate;
    renderMatrix();
  });

  document.getElementById("today-btn").addEventListener("click", () => {
    AppState.activeDate = formatDateISO(new Date());
    datePicker.value = AppState.activeDate;
    renderMatrix();
  });

  document.getElementById("carry-over-btn").addEventListener("click", async () => {
    try {
      const movedCount = await StorageApiService.carryOverIncomplete(AppState.activeDate);
      showToast(
        movedCount === 0
          ? "Усі завдання на цей день вже виконані або список порожній."
          : `Перенесено невиконаних завдань на наступний день: ${movedCount}`
      );
    } catch (err) {
      showToast(err.message);
    }
  });

  document.querySelectorAll(".add-task-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const q = btn.dataset.quadrant;
      const input = document.querySelector(`.task-input[data-quadrant="${q}"]`);
      handleCreateTask(q, input);
    });
  });

  document.querySelectorAll(".task-input").forEach((input) => {
    const q = Number(input.dataset.quadrant);
    const dropdown = document.querySelector(`.autocomplete-list[data-quadrant="${q}"]`);

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleCreateTask(q, input);
        dropdown.classList.add("hidden");
      }
    });

    const updateSuggestions = async () => {
      try {
        const query = input.value.trim().toLowerCase();
        const archive = await StorageApiService.getArchive();
        const matches = archive
          .filter((item) => item.title.toLowerCase().includes(query))
          .sort((a, b) => {
            const aMatchQ = a.preferredQuadrant === q ? 1 : 0;
            const bMatchQ = b.preferredQuadrant === q ? 1 : 0;
            return bMatchQ !== aMatchQ ? bMatchQ - aMatchQ : b.usageCount - a.usageCount;
          })
          .slice(0, 6);

        if (matches.length === 0) {
          dropdown.classList.add("hidden");
          return;
        }

        dropdown.innerHTML = "";
        matches.forEach((tpl) => {
          const li = document.createElement("li");
          li.className = "autocomplete-item";
          li.innerHTML = `
            <span>${escapeHTML(tpl.title)}</span>
            <span class="autocomplete-meta">Архів • ${tpl.usageCount}×</span>
          `;
          li.addEventListener("mousedown", (ev) => {
            ev.preventDefault();
            input.value = tpl.title;
            handleCreateTask(q, input);
            dropdown.classList.add("hidden");
          });
          dropdown.appendChild(li);
        });
        dropdown.classList.remove("hidden");
      } catch {
        dropdown.classList.add("hidden");
      }
    };

    input.addEventListener("focus", updateSuggestions);
    input.addEventListener("input", updateSuggestions);
    input.addEventListener("blur", () => setTimeout(() => dropdown.classList.add("hidden"), 150));
  });

  document.querySelectorAll(".quadrant-card").forEach((card) => {
    card.addEventListener("dragover", (e) => {
      e.preventDefault();
      card.classList.add("drag-over");
    });
    card.addEventListener("dragleave", () => card.classList.remove("drag-over"));
    card.addEventListener("drop", async (e) => {
      e.preventDefault();
      card.classList.remove("drag-over");
      const taskId = e.dataTransfer.getData("text/plain");
      const targetQuadrant = Number(card.dataset.quadrant);
      if (taskId && targetQuadrant) {
        try {
          await StorageApiService.moveTaskQuadrant(taskId, targetQuadrant);
          await renderMatrix();
        } catch (err) {
          showToast(err.message);
        }
      }
    });
  });
}

async function handleCreateTask(quadrant, inputEl) {
  const title = inputEl.value.trim();
  if (!title) return;
  try {
    await StorageApiService.addTask(AppState.activeDate, quadrant, title);
    inputEl.value = "";
    await renderMatrix();
  } catch (err) {
    showToast(err.message);
  }
}

async function renderMatrix() {
  try {
    const allMatrices = await StorageApiService.getUserMatrices();
    const tasks = allMatrices[AppState.activeDate] || [];
    const stats = evaluateMatrixStats(tasks);

    document.getElementById("matrix-date-label").textContent = formatHumanDate(AppState.activeDate);

    const badge = document.getElementById("matrix-completion-badge");
    const celebration = document.getElementById("matrix-celebration");

    if (stats.total === 0) {
      badge.textContent = "Немає завдань";
      badge.className = "status-pill neutral";
      celebration.classList.add("hidden");
    } else if (stats.isMatrixFullyClosed) {
      badge.textContent = `Виконано ${stats.completed}/${stats.total} (100%)`;
      badge.className = "status-pill completed";
      celebration.classList.remove("hidden");
    } else {
      badge.textContent = `Виконано ${stats.completed}/${stats.total} • Закрито комірок: ${stats.closedQuadrantsCount}`;
      badge.className = "status-pill in-progress";
      celebration.classList.add("hidden");
    }

    [1, 2, 3, 4].forEach((qNum) => {
      const qTasks = tasks.filter((t) => t.quadrant === qNum);
      const qStat = stats.quadrants[qNum];

      const card = document.querySelector(`.quadrant-card[data-quadrant="${qNum}"]`);
      const listEl = document.getElementById(`q${qNum}-list`);

      document.getElementById(`q${qNum}-counter`).textContent = `${qStat.completed}/${qStat.total}`;
      card.classList.toggle("is-closed", qStat.isClosed);
      document.getElementById(`q${qNum}-closed`).classList.toggle("hidden", !qStat.isClosed);

      listEl.innerHTML = "";
      if (qTasks.length === 0) {
        listEl.innerHTML = `<li class="empty-quadrant-hint">Немає завдань у цій комірці. Введіть нове або оберіть з архіву.</li>`;
        return;
      }

      qTasks.forEach((task) => {
        const li = document.createElement("li");
        li.className = `task-item ${task.completed ? "done" : ""}`;
        li.draggable = true;

        li.addEventListener("dragstart", (e) => {
          li.classList.add("dragging");
          e.dataTransfer.setData("text/plain", String(task.id));
        });
        li.addEventListener("dragend", () => li.classList.remove("dragging"));

        const left = document.createElement("div");
        left.className = "task-left";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "task-checkbox";
        checkbox.checked = task.completed;
        checkbox.addEventListener("change", async () => {
          await StorageApiService.toggleTask(task.id);
          await renderMatrix();
        });

        const span = document.createElement("span");
        span.className = "task-title";
        span.textContent = task.title;

        left.appendChild(checkbox);
        left.appendChild(span);

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "task-delete-btn";
        delBtn.title = "Видалити завдання";
        delBtn.textContent = "✕";
        delBtn.addEventListener("click", async () => {
          await StorageApiService.deleteTask(task.id);
          await renderMatrix();
        });

        li.appendChild(left);
        li.appendChild(delBtn);
        listEl.appendChild(li);
      });
    });
  } catch (err) {
    showToast(err.message);
  }
}