const API_URL =
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000/api";

async function authRequest(endpoint, data) {
  const response = await fetch(
    `${API_URL}/auth/${endpoint}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }
  );

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.message || result.error || "Request failed"
    );
  }

  return result;
}

// Login
export async function login(email, password) {
  return authRequest("login", { email, password });
}

// Customer registration
export async function register(name, email, password) {
  return authRequest("register", {
    name,
    email,
    password,
  });
}

// Save login session
export function saveSession(data) {
  sessionStorage.setItem("token", data.token);
  sessionStorage.setItem(
    "user",
    JSON.stringify(data.user)
  );
}

// Get token
export function getToken() {
  return sessionStorage.getItem("token");
}

// Get logged-in user
export function getUser() {
  try {
    return JSON.parse(sessionStorage.getItem("user"));
  } catch {
    return null;
  }
}

// Logout
export function logout() {
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("user");
}

// Authentication headers
export function getAuthHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${getToken()}`,
  };
}