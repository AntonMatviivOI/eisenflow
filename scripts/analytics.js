function initAnalyticsHandlers() {
  document.querySelectorAll(".period-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".period-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      AppState.analyticsPeriod = btn.dataset.period;
      renderAnalyticsView();
    });
  });

  document.getElementById("print-report-btn").addEventListener("click", () => window.print());
  document.getElementById("export-csv-btn").addEventListener("click", exportAnalyticsCSV);
}

function filterDatesByPeriod(allMatrices) {
  const allDates = Object.keys(allMatrices).sort();
  const baseDate = AppState.activeDate;

  if (AppState.analyticsPeriod === "day") return [baseDate];
  if (AppState.analyticsPeriod === "week") {
    const minDate = addDaysISO(baseDate, -6);
    return allDates.filter((d) => d >= minDate && d <= baseDate);
  }
  if (AppState.analyticsPeriod === "month") {
    const minDate = addDaysISO(baseDate, -29);
    return allDates.filter((d) => d >= minDate && d <= baseDate);
  }
  return allDates;
}

async function renderAnalyticsView() {
  try {
    const allMatrices = await StorageApiService.getUserMatrices();
    const dates = filterDatesByPeriod(allMatrices);

    let totalTasks = 0;
    let completedTasks = 0;
    let closedQuadrantsTotal = 0;
    let closedMatricesTotal = 0;

    const quadrantStats = {
      1: { total: 0, completed: 0, closedTimes: 0 },
      2: { total: 0, completed: 0, closedTimes: 0 },
      3: { total: 0, completed: 0, closedTimes: 0 },
      4: { total: 0, completed: 0, closedTimes: 0 },
    };

    const dailyLabels = [];
    const dailyDoneSeries = [];
    const dailyPendingSeries = [];

    const tbody = document.getElementById("analytics-table-body");
    tbody.innerHTML = "";

    dates.forEach((dateISO) => {
      const st = evaluateMatrixStats(allMatrices[dateISO] || []);

      totalTasks += st.total;
      completedTasks += st.completed;
      closedQuadrantsTotal += st.closedQuadrantsCount;
      if (st.isMatrixFullyClosed) closedMatricesTotal += 1;

      [1, 2, 3, 4].forEach((q) => {
        quadrantStats[q].total += st.quadrants[q].total;
        quadrantStats[q].completed += st.quadrants[q].completed;
        if (st.quadrants[q].isClosed) quadrantStats[q].closedTimes += 1;
      });

      dailyLabels.push(dateISO.slice(5));
      dailyDoneSeries.push(st.completed);
      dailyPendingSeries.push(st.pending);

      const tr = document.createElement("tr");
      const statusLabel =
        st.total === 0
          ? "Порожня"
          : st.isMatrixFullyClosed
          ? "✅ Повністю закрита (100%)"
          : `В процесі (${Math.round((st.completed / st.total) * 100)}%)`;

      tr.innerHTML = `
        <td><strong>${dateISO}</strong></td>
        <td>${st.total}</td>
        <td>${st.completed}</td>
        <td>${st.pending}</td>
        <td>${st.closedQuadrantsCount} з 4</td>
        <td>${statusLabel}</td>
      `;
      tbody.appendChild(tr);
    });

    if (dates.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="muted-text">За обраний період даних ще немає.</td></tr>`;
    }

    const rate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
    document.getElementById("kpi-tasks-done").textContent = `${completedTasks} / ${totalTasks}`;
    document.getElementById("kpi-completion-rate").textContent = `${rate}% виконання задач`;
    document.getElementById("kpi-closed-quadrants").textContent = closedQuadrantsTotal;
    document.getElementById("kpi-closed-matrices").textContent = closedMatricesTotal;

    let topQ = null;
    let maxCompleted = 0;
    [1, 2, 3, 4].forEach((q) => {
      if (quadrantStats[q].completed > maxCompleted) {
        maxCompleted = quadrantStats[q].completed;
        topQ = q;
      }
    });

    document.getElementById("kpi-top-quadrant").textContent = topQ ? `Квадрант ${topQ}` : "—";
    document.getElementById("kpi-top-quadrant-sub").textContent = topQ
      ? `Виконано задач: ${maxCompleted}`
      : "Немає виконаних задач";

    const periodLabels = {
      day: `Обраний день (${AppState.activeDate})`,
      week: "Останні 7 днів",
      month: "Останні 30 днів",
      all: "Весь період роботи",
    };
    document.getElementById("print-report-meta").textContent =
      `Користувач: ${AppState.user.name} | Період: ${periodLabels[AppState.analyticsPeriod]} | Дата формування: ${formatDateISO(new Date())}`;

    renderCharts(dailyLabels, dailyDoneSeries, dailyPendingSeries, completedTasks, totalTasks - completedTasks, quadrantStats);
  } catch (err) {
    showToast(err.message);
  }
}

function renderCharts(labels, doneSeries, pendingSeries, totalDone, totalPending, quadrantStats) {
  if (typeof Chart === "undefined") return;
  Object.values(AppState.charts).forEach((ch) => ch && ch.destroy());

  AppState.charts.daily = new Chart(document.getElementById("dailyProgressChart"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Виконано задач", data: doneSeries, backgroundColor: "#22c55e", borderRadius: 4 },
        { label: "Невиконано задач", data: pendingSeries, backgroundColor: "#cbd5e1", borderRadius: 4 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { stepSize: 1 } } },
    },
  });

  AppState.charts.ratio = new Chart(document.getElementById("completionRatioChart"), {
    type: "doughnut",
    data: {
      labels: ["Виконано", "Невиконано"],
      datasets: [{ data: [totalDone, totalPending], backgroundColor: ["#16a34a", "#ef4444"], borderWidth: 0 }],
    },
    options: { responsive: true, maintainAspectRatio: false },
  });

  AppState.charts.quadrant = new Chart(document.getElementById("quadrantClosureChart"), {
    type: "bar",
    data: {
      labels: ["Кв. I (Терм.+Важл.)", "Кв. II (Важл.)", "Кв. III (Терм.)", "Кв. IV (Інше)"],
      datasets: [{
        label: "Разів повністю закрито комірку",
        data: [
          quadrantStats[1].closedTimes,
          quadrantStats[2].closedTimes,
          quadrantStats[3].closedTimes,
          quadrantStats[4].closedTimes,
        ],
        backgroundColor: ["#ef4444", "#3b82f6", "#f59e0b", "#64748b"],
        borderRadius: 4,
      }],
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } },
  });
}

async function exportAnalyticsCSV() {
  try {
    const allMatrices = await StorageApiService.getUserMatrices();
    const dates = filterDatesByPeriod(allMatrices);

    const rows = [
      ["Дата", "Всього задач", "Виконано", "Невиконано", "Закрито комірок (з 4)", "Матрицю закрито повністю"],
    ];

    dates.forEach((d) => {
      const st = evaluateMatrixStats(allMatrices[d] || []);
      rows.push([d, st.total, st.completed, st.pending, st.closedQuadrantsCount, st.isMatrixFullyClosed ? "Так" : "Ні"]);
    });

    const csvContent = "\uFEFF" + rows.map((r) => r.join(";")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `eisenhower_report_${AppState.analyticsPeriod}_${formatDateISO(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("CSV-звіт успішно завантажено");
  } catch (err) {
    showToast(err.message);
  }
}