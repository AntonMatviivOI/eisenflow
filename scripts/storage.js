const StorageApiService = {
  KEYS: {
    TOKEN: "ef_jwt_token",
    USER: "ef_current_user",
  },

  getCurrentUser() {
    try {
      const token = localStorage.getItem(this.KEYS.TOKEN);
      const rawUser = localStorage.getItem(this.KEYS.USER);
      return token && rawUser ? JSON.parse(rawUser) : null;
    } catch {
      return null;
    }
  },

  _saveSession({ token, user }) {
    localStorage.setItem(this.KEYS.TOKEN, token);
    localStorage.setItem(this.KEYS.USER, JSON.stringify(user));
    return user;
  },

  logout() {
    localStorage.removeItem(this.KEYS.TOKEN);
    localStorage.removeItem(this.KEYS.USER);
  },

  async _request(url, options = {}) {
    const token = localStorage.getItem(this.KEYS.TOKEN);
    const headers = {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    };

    const response = await fetch(url, { ...options, headers });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 401 && token) {
        this.logout();
      }
      throw new Error(data.error || "Помилка запиту до сервера.");
    }
    return data;
  },

  async login(email, password) {
    const res = await this._request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    return this._saveSession(res);
  },

  async register(name, email, password) {
    const res = await this._request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
    return this._saveSession(res);
  },

  async loginDemo() {
    const res = await this._request("/api/auth/demo", { method: "POST" });
    return this._saveSession(res);
  },

  async getUserMatrices() {
    return await this._request("/api/matrices");
  },

  async addTask(dateISO, quadrant, title) {
    return await this._request("/api/tasks", {
      method: "POST",
      body: JSON.stringify({ date: dateISO, quadrant: Number(quadrant), title }),
    });
  },

  async toggleTask(taskId) {
    return await this._request(`/api/tasks/${taskId}/toggle`, { method: "PATCH" });
  },

  async moveTaskQuadrant(taskId, newQuadrant) {
    return await this._request(`/api/tasks/${taskId}/quadrant`, {
      method: "PATCH",
      body: JSON.stringify({ quadrant: Number(newQuadrant) }),
    });
  },

  async deleteTask(taskId) {
    return await this._request(`/api/tasks/${taskId}`, { method: "DELETE" });
  },

  async carryOverIncomplete(fromDateISO) {
    const toDateISO = addDaysISO(fromDateISO, 1);
    const res = await this._request("/api/matrices/carry-over", {
      method: "POST",
      body: JSON.stringify({ fromDate: fromDateISO, toDate: toDateISO }),
    });
    return res.movedCount;
  },

  async createBatchMatrices(dates, templates) {
    const res = await this._request("/api/matrices/batch", {
      method: "POST",
      body: JSON.stringify({ dates, templates }),
    });
    return res.daysCount;
  },

  // --- Архів шаблонів ---
  async getArchive() {
    return await this._request("/api/archive");
  },

  async upsertArchiveItem(title, preferredQuadrant) {
    return await this._request("/api/archive", {
      method: "POST",
      body: JSON.stringify({ title, preferredQuadrant: Number(preferredQuadrant) }),
    });
  },

  async deleteArchiveItem(itemId) {
    return await this._request(`/api/archive/${itemId}`, { method: "DELETE" });
  },

  async clearArchive() {
    return await this._request("/api/archive", { method: "DELETE" });
  },
};
