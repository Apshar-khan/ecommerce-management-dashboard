import { useState } from "react";
import { login, saveSession } from "../services/authService";
import "../Auth.css";

function Login({ onLogin, onRegister }) {
  const [role, setRole] = useState("customer");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const changeRole = (newRole) => {
    setRole(newRole);
    setEmail("");
    setPassword("");
    setError("");
    setShowPassword(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await login(email.trim(), password);

      if (data.user.role !== role) {
        setError(
          role === "admin"
            ? "Please use a valid admin account."
            : "Please use a valid customer account."
        );
        return;
      }

      saveSession(data);
      onLogin(data.user);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Invalid email or password."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="role-login-page">
      <div className="role-login-card">

        <h1 className="role-brand">EasyMart</h1>

        <div className="role-tabs">
          <button
            type="button"
            disabled={loading}
            className={role === "customer" ? "active" : ""}
            onClick={() => changeRole("customer")}
          >
            Customer Login
          </button>

          <button
            type="button"
            disabled={loading}
            className={role === "admin" ? "active" : ""}
            onClick={() => changeRole("admin")}
          >
            Admin Login
          </button>
        </div>

        <h2>
          {role === "admin"
            ? "Admin Login"
            : "Customer Login"}
        </h2>

        <p className="role-subtitle">
          {role === "admin"
            ? "Sign in to manage your store"
            : "Welcome back! Sign in to your account"}
        </p>

        {error && (
          <div className="role-error">{error}</div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="role-field">
            <label>Email Address</label>
            <input
              type="email"
              placeholder={
                role === "admin"
                  ? "Enter admin email"
                  : "Enter customer email"
              }
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="role-field">
            <label>Password</label>

            <div className="role-password">
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="role-submit"
            disabled={loading}
          >
            {loading
              ? "Signing in..."
              : role === "admin"
              ? "Sign In as Admin"
              : "Sign In as Customer"}
          </button>
        </form>

        {role === "customer" && (
          <div className="role-register">
            <span>Don't have an account?</span>

            <button
              type="button"
              onClick={onRegister}
            >
              Create Account
            </button>
          </div>
        )}

        {role === "admin" && (
          <p className="role-admin-note">
            Authorized administrators only.
          </p>
        )}

      </div>
    </div>
  );
}

export default Login;