const QUADRANT_NAMES = {
  1: "Важливо і Терміново",
  2: "Важливо і Нетерміново",
  3: "Неважливо і Терміново",
  4: "Неважливо і Нетерміново",
};

function formatDateISO(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysISO(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateISO(dt);
}

function formatHumanDate(isoDate) {
  const today = formatDateISO(new Date());
  const tomorrow = addDaysISO(today, 1);
  const yesterday = addDaysISO(today, -1);

  if (isoDate === today) return `Сьогодні (${isoDate})`;
  if (isoDate === tomorrow) return `Завтра (${isoDate})`;
  if (isoDate === yesterday) return `Вчора (${isoDate})`;
  return isoDate;
}

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(message) {
  const container = document.getElementById("toast-container");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function evaluateMatrixStats(tasks) {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;

  const quadrants = {
    1: { total: 0, completed: 0, isClosed: false },
    2: { total: 0, completed: 0, isClosed: false },
    3: { total: 0, completed: 0, isClosed: false },
    4: { total: 0, completed: 0, isClosed: false },
  };

  tasks.forEach((t) => {
    const q = quadrants[t.quadrant];
    if (q) {
      q.total += 1;
      if (t.completed) q.completed += 1;
    }
  });

  let closedQuadrantsCount = 0;
  [1, 2, 3, 4].forEach((qNum) => {
    if (quadrants[qNum].total > 0 && quadrants[qNum].completed === quadrants[qNum].total) {
      quadrants[qNum].isClosed = true;
      closedQuadrantsCount += 1;
    }
  });

  const isMatrixFullyClosed = total > 0 && completed === total;

  return {
    total,
    completed,
    pending: total - completed,
    quadrants,
    closedQuadrantsCount,
    isMatrixFullyClosed,
  };
}
