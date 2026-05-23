const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function getToken() {
  return localStorage.getItem("token");
}

async function request(path, options = {}) {
  const token = getToken();

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(data?.message || "API error");
  }

  return data;
}

export const api = {
  login(payload) {
    return request("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  me() {
    return request("/auth/me");
  },

  getTables() {
    return request("/tables");
  },

  createTable(payload) {
    return request("/tables", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  updateTable(id, payload) {
    return request(`/tables/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });
  },

  deleteTable(id) {
    return request(`/tables/${id}`, {
      method: "DELETE"
    });
  },

  getCustomers(q = "") {
    return request(`/customers?q=${encodeURIComponent(q)}`);
  },

  createCustomer(payload) {
    return request("/customers", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  updateCustomer(id, payload) {
    return request(`/customers/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });
  },

  deleteCustomer(id) {
    return request(`/customers/${id}`, {
      method: "DELETE"
    });
  },

  getProducts() {
    return request("/products");
  },

  createProduct(payload) {
    return request("/products", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  updateProduct(id, payload) {
    return request(`/products/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });
  },

  deleteProduct(id) {
    return request(`/products/${id}`, {
      method: "DELETE"
    });
  },

  getSessions(status = "") {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return request(`/sessions${query}`);
  },

  getSession(id) {
    return request(`/sessions/${id}`);
  },

  startSession(payload) {
    return request("/sessions/start", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  addSessionItem(sessionId, payload) {
    return request(`/sessions/${sessionId}/items`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  deleteSessionItem(sessionId, itemId) {
    return request(`/sessions/${sessionId}/items/${itemId}`, {
      method: "DELETE"
    });
  },

  closeSession(sessionId, payload = {}) {
    return request(`/sessions/${sessionId}/close`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  getDashboardSummary() {
    return request("/dashboard/summary");
  }
};