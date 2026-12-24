import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});

export const getDashboard = () => api.get("/dashboard").then((r) => r.data);
export const getProducts = () => api.get("/products").then((r) => r.data);
export const createProduct = (data) => api.post("/products", data).then((r) => r.data);
export const updateProduct = (id, data) => api.put(`/products/${id}`, data).then((r) => r.data);
export const deleteProduct = (id) => api.delete(`/products/${id}`).then((r) => r.data);
export const getOrders = () => api.get("/orders").then((r) => r.data);
export const updateOrderStatus = (id, payload) =>
  api.patch(`/orders/${id}/status`, payload).then((r) => r.data);
export const getCustomers = () => api.get("/customers").then((r) => r.data);
export const createCustomer = (data) => api.post("/customers", data).then((r) => r.data);



export const updateOrder = (id, payload) =>
  api.patch(`/orders/${id}/status`, payload).then((r) => r.data);
export const deleteOrder = (id) =>
  api.delete(`/orders/${id}`).then((r) => r.data);

export default api;