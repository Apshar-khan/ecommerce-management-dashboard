import { useCallback, useEffect, useState } from "react";

// Layout components
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";

// Admin pages
import Dashboard from "./pages/Dashboard";
import Products from "./pages/Products";
import Orders from "./pages/Orders";
import Customers from "./pages/Customers";
import Inventory from "./pages/Inventory";
import Reports from "./pages/Reports";

// Authentication and customer pages
import Login from "./pages/Login";
import Register from "./pages/Register";
import CustomerDashboard from "./pages/CustomerDashboard";

// Authentication service
import {
  getUser,
  getToken,
  logout,
} from "./services/authService";

// Backend APIs
import {
  getProducts,
  getOrders,
  getCustomers,
} from "./services/api";

// Styles
import "./App.css";
import "./Auth.css";

// =====================================
// VALID ADMIN PAGES
// =====================================

const VALID_PAGES = [
  "Dashboard",
  "Products",
  "Orders",
  "Customers",
  "Inventory",
  "Reports",
];

// =====================================
// LOAD PREVIOUSLY SELECTED ADMIN PAGE
// =====================================

function loadActivePage() {
  try {
    const savedPage = localStorage.getItem(
      "shopsphere_activePage"
    );

    if (
      savedPage &&
      VALID_PAGES.includes(savedPage)
    ) {
      return savedPage;
    }
  } catch (error) {
    console.error(
      "Unable to load active page:",
      error
    );
  }

  return "Dashboard";
}

// =====================================
// LOAD AUTHENTICATED USER
// =====================================

function loadAuthenticatedUser() {
  try {
    return getToken() ? getUser() : null;
  } catch (error) {
    console.error(
      "Unable to load authenticated user:",
      error
    );

    return null;
  }
}

// =====================================
// NORMALIZE BACKEND DATA
// =====================================

function normalizeProducts(data) {
  const rows = Array.isArray(data)
    ? data
    : data?.products || [];

  return rows.map((product) => ({
    ...product,

    price: Number(product.price || 0),

    stock: Number(product.stock || 0),
  }));
}

function normalizeOrders(data) {
  const rows = Array.isArray(data)
    ? data
    : data?.orders || [];

  return rows.map((order) => ({
    ...order,

    orderId:
      order.order_number ||
      order.orderId ||
      order.id,

    customer:
      order.customer_name ||
      order.customer ||
      order.customerName ||
      "",

    customerName:
      order.customer_name ||
      order.customerName ||
      "",

    product:
      order.product_name ||
      order.product ||
      "",

    total: Number(
      order.total_amount ??
      order.total ??
      0
    ),

    payment:
      order.payment_status ||
      order.payment ||
      "Pending",

    status:
      order.status || "Pending",

    date:
      order.order_date ||
      order.date ||
      "",

    items: Array.isArray(order.items)
      ? order.items
      : [],
  }));
}

function normalizeCustomers(data) {
  const rows = Array.isArray(data)
    ? data
    : data?.customers || [];

  return rows.map((customer) => ({
    ...customer,

    orders: Number(
      customer.total_orders ??
      customer.orders ??
      0
    ),

    totalOrders: Number(
      customer.total_orders ??
      customer.totalOrders ??
      0
    ),

    spent: Number(
      customer.total_spent ??
      customer.spent ??
      0
    ),

    totalSpent: Number(
      customer.total_spent ??
      customer.totalSpent ??
      0
    ),

    date:
      customer.created_at ||
      customer.date ||
      "",
  }));
}

// =====================================
// ADMIN DASHBOARD COMPONENT
// =====================================

function AdminArea({ user, onLogout }) {
  const [activePage, setActivePage] =
    useState(loadActivePage);

  const [products, setProducts] =
    useState([]);

  const [orders, setOrders] =
    useState([]);

  const [customers, setCustomers] =
    useState([]);

  const [mobileMenuOpen, setMobileMenuOpen] =
    useState(false);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  // =====================================
  // SAVE ACTIVE PAGE
  // =====================================

  useEffect(() => {
    try {
      localStorage.setItem(
        "shopsphere_activePage",
        activePage
      );
    } catch (error) {
      console.error(
        "Unable to save active page:",
        error
      );
    }
  }, [activePage]);

  // =====================================
  // LOAD DATA FROM SQLITE BACKEND
  // =====================================

  useEffect(() => {
    let mounted = true;
    let requestRunning = false;

    async function loadBackendData() {
      if (!mounted || requestRunning) return;

      requestRunning = true;

      try {
        const results = await Promise.allSettled([
          getProducts(),
          getOrders(),
          getCustomers(),
        ]);

        if (!mounted) return;

        // Check authentication errors
        const authenticationError = results.some(
          (result) =>
            result.status === "rejected" &&
            [401, 403].includes(
              result.reason?.response?.status
            )
        );

        if (authenticationError) {
          onLogout();
          return;
        }

        const [
          productsResult,
          ordersResult,
          customersResult,
        ] = results;

        // Load products
        if (
          productsResult.status === "fulfilled"
        ) {
          setProducts(
            normalizeProducts(
              productsResult.value
            )
          );
        }

        // Load orders
        if (
          ordersResult.status === "fulfilled"
        ) {
          setOrders(
            normalizeOrders(
              ordersResult.value
            )
          );
        }

        // Load customers
        if (
          customersResult.status === "fulfilled"
        ) {
          setCustomers(
            normalizeCustomers(
              customersResult.value
            )
          );
        }

        // Check if any API failed
        const failedRequests = results.filter(
          (result) =>
            result.status === "rejected"
        );

        if (failedRequests.length > 0) {
          console.error(
            "Backend API errors:",
            failedRequests
          );

          setError(
            "Unable to load some dashboard data. Please check your backend connection."
          );
        } else {
          setError("");
        }

      } catch (error) {
        console.error(
          "Backend connection error:",
          error
        );

        if (mounted) {
          setError(
            "Unable to connect to the backend server."
          );
        }

      } finally {
        requestRunning = false;

        if (mounted) {
          setLoading(false);
        }
      }
    }

    // Initial backend request
    loadBackendData();

    // Automatically synchronize dashboard data
    // every 15 seconds
    const interval = window.setInterval(
      loadBackendData,
      15000
    );

    // Stop requests when component unmounts
    // or the selected page changes
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };

  }, [
    activePage,
    refreshKey,
    onLogout,
  ]);

  // =====================================
  // CHANGE ADMIN PAGE
  // =====================================

  function handlePageChange(page) {
    if (VALID_PAGES.includes(page)) {
      setActivePage(page);
    }

    setMobileMenuOpen(false);
  }

  // =====================================
  // RETRY BACKEND CONNECTION
  // =====================================

  function refreshData() {
    setError("");

    setLoading(true);

    setRefreshKey(
      (previous) => previous + 1
    );
  }

  // =====================================
  // RENDER ADMIN PAGES
  // =====================================

  function renderPage() {
    switch (activePage) {
      case "Dashboard":
        return (
          <Dashboard
            products={products}
            orders={orders}
            customers={customers}
          />
        );

      case "Products":
        return (
          <Products
            products={products}
            setProducts={setProducts}
          />
        );

      case "Orders":
        return (
          <Orders
            orders={orders}
            setOrders={setOrders}
          />
        );

      case "Customers":
        return (
          <Customers
            customers={customers}
            setCustomers={setCustomers}
          />
        );

      case "Inventory":
        return (
          <Inventory
            products={products}
            setProducts={setProducts}
          />
        );

      case "Reports":
        return (
          <Reports
            products={products}
            orders={orders}
          />
        );

      default:
        return (
          <Dashboard
            products={products}
            orders={orders}
            customers={customers}
          />
        );
    }
  }

  // =====================================
  // ADMIN DASHBOARD LAYOUT
  // =====================================

  return (
    <div className="app-layout">

      {/* Mobile sidebar overlay */}
      {mobileMenuOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label="Close navigation menu"
          onClick={() =>
            setMobileMenuOpen(false)
          }
        />
      )}

      {/* Sidebar */}
      <Sidebar
        activePage={activePage}
        setActivePage={handlePageChange}
        mobileMenuOpen={mobileMenuOpen}
      />

      {/* Main dashboard content */}
      <main className="main-content">

        {/* Header */}
        <Header
          activePage={activePage}
          onMenuClick={() =>
            setMobileMenuOpen(
              (previous) => !previous
            )
          }
          products={products}
          user={user}
          onLogout={onLogout}
        />

        {/* Backend error message */}
        {error && (
          <div
            className="panel"
            role="alert"
            style={{
              borderColor: "#fecaca",
              backgroundColor: "#fef2f2",
              color: "#991b1b",
              padding: "16px",
            }}
          >
            <strong>
              Backend connection issue
            </strong>

            <p style={{ margin: "8px 0" }}>
              {error}
            </p>

            <button
              type="button"
              className="btn-primary"
              onClick={refreshData}
            >
              Retry Connection
            </button>
          </div>
        )}

        {/* Loading state */}
        {loading ? (
          <div
            className="panel"
            role="status"
          >
            <p>Loading dashboard data...</p>
          </div>
        ) : (
          renderPage()
        )}
      </main>
    </div>
  );
}

// =====================================
// MAIN APPLICATION
// =====================================

function App() {
  // Logged-in user
  const [user, setUser] = useState(
    loadAuthenticatedUser
  );

  // Authentication page
  const [authPage, setAuthPage] =
    useState("login");

  // =====================================
  // HANDLE SUCCESSFUL LOGIN
  // =====================================

  function handleLogin(loggedInUser) {
    try {
      localStorage.setItem(
        "shopsphere_activePage",
        "Dashboard"
      );
    } catch (error) {
      console.error(
        "Unable to reset selected page:",
        error
      );
    }

    setUser(loggedInUser);
    setAuthPage("login");
  }

  // =====================================
  // HANDLE LOGOUT
  // =====================================

  const handleLogout = useCallback(() => {
    try {
      logout();
    } catch (error) {
      console.error(
        "Logout error:",
        error
      );
    }

    setUser(null);
    setAuthPage("login");

    try {
      localStorage.removeItem(
        "shopsphere_activePage"
      );
    } catch (error) {
      console.error(
        "Unable to clear selected page:",
        error
      );
    }
  }, []);

  // =====================================
  // CHECK SESSION EXPIRATION
  // =====================================

  useEffect(() => {
    if (!user) return;

    function checkSession() {
      try {
        if (!getToken()) {
          handleLogout();
        }
      } catch {
        handleLogout();
      }
    }

    const interval = window.setInterval(
      checkSession,
      15000
    );

    return () => {
      window.clearInterval(interval);
    };
  }, [user, handleLogout]);

  // =====================================
  // LOGIN AND REGISTRATION
  // =====================================

  if (!user) {
    if (authPage === "register") {
      return (
        <Register
          onLogin={() =>
            setAuthPage("login")
          }
        />
      );
    }

    return (
      <Login
        onLogin={handleLogin}
        onRegister={() =>
          setAuthPage("register")
        }
      />
    );
  }

  // =====================================
  // CUSTOMER PORTAL
  // =====================================

  if (user.role === "customer") {
    return (
      <CustomerDashboard
        key={user.id || user.email}
        user={user}
        onLogout={handleLogout}
      />
    );
  }

  // =====================================
  // ADMIN PORTAL
  // =====================================

  if (user.role === "admin") {
    return (
      <AdminArea
        key={user.id || user.email}
        user={user}
        onLogout={handleLogout}
      />
    );
  }

  // =====================================
  // UNAUTHORIZED USER ROLE
  // =====================================

  return (
    <div
      style={{
        padding: "40px",
        textAlign: "center",
      }}
    >
      <h2>Access Denied</h2>

      <p
        style={{
          margin: "15px 0",
        }}
      >
        You do not have permission to access
        this page.
      </p>

      <button
        type="button"
        className="btn-primary"
        onClick={handleLogout}
      >
        Back to Login
      </button>
    </div>
  );
}

export default App;