import axios from "axios";

const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL ||
    "http://localhost:5000/api",
  timeout: 15000,
});

// Attach JWT token automatically
api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem("token");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// =============================
// DASHBOARD APIs
// =============================

export const getDashboard = () =>
  api.get("/dashboard").then((r) => r.data);

// =============================
// PRODUCT APIs
// =============================

export const getProducts = () =>
  api.get("/products").then((r) => r.data);

export const createProduct = (data) =>
  api.post("/products", data).then((r) => r.data);

export const updateProduct = (id, data) =>
  api.put(`/products/${id}`, data).then((r) => r.data);

export const deleteProduct = (id) =>
  api.delete(`/products/${id}`).then((r) => r.data);

// Inventory stock adjustment
export const adjustStock = (id, amount) =>
  api.patch(`/products/${id}/stock`, {
    amount,
  }).then((r) => r.data);

// =============================
// ADMIN ORDER APIs
// =============================

export const getOrders = () =>
  api.get("/orders").then((r) => r.data);

export const updateOrderStatus = (id, payload) =>
  api.patch(`/orders/${id}/status`, payload)
    .then((r) => r.data);

export const updateOrder = (id, payload) =>
  api.patch(`/orders/${id}/status`, payload)
    .then((r) => r.data);

export const deleteOrder = (id) =>
  api.delete(`/orders/${id}`).then((r) => r.data);

// =============================
// CUSTOMER MANAGEMENT APIs
// =============================

export const getCustomers = () =>
  api.get("/customers").then((r) => r.data);

export const createCustomer = (data) =>
  api.post("/customers", data).then((r) => r.data);

// =============================
// CUSTOMER PORTAL APIs
// =============================

// Place a new customer order
export const placeCustomerOrder = (data) =>
  api.post("/customer/orders", data)
    .then((r) => r.data);

// Get logged-in customer's orders
export const getMyOrders = () =>
  api.get("/customer/orders").then((r) => r.data);

export default api;