
import { useEffect, useState } from "react";

import Sidebar from "./components/Sidebar";
import Header from "./components/Header";

import Dashboard from "./pages/Dashboard";
import Products from "./pages/Products";
import Orders from "./pages/Orders";
import Customers from "./pages/Customers";
import Inventory from "./pages/Inventory";
import Reports from "./pages/Reports";

import {
  initialProducts,
  initialOrders,
  initialCustomers,
} from "./data/mockData";

import "./App.css";

// Load saved data from localStorage
function loadData(key, initialData) {
  try {
    const savedData = localStorage.getItem(key);

    if (savedData) {
      const parsedData = JSON.parse(savedData);

      if (Array.isArray(parsedData)) {
        return parsedData;
      }
    }
  } catch (error) {
    console.error(`Unable to load ${key} from localStorage:`, error);
  }

  return initialData;
}

// Load the previously selected page
function loadActivePage() {
  try {
    const savedPage = localStorage.getItem("shopsphere_activePage");

    const validPages = [
      "Dashboard",
      "Products",
      "Orders",
      "Customers",
      "Inventory",
      "Reports",
    ];

    if (savedPage && validPages.includes(savedPage)) {
      return savedPage;
    }
  } catch (error) {
    console.error("Unable to load active page:", error);
  }

  return "Dashboard";
}

function App() {
  const [activePage, setActivePage] = useState(loadActivePage);

  const [products, setProducts] = useState(() =>
    loadData("shopsphere_products", initialProducts)
  );

  const [orders, setOrders] = useState(() =>
    loadData("shopsphere_orders", initialOrders)
  );

  const [customers, setCustomers] = useState(() =>
    loadData("shopsphere_customers", initialCustomers)
  );

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Save selected page
  useEffect(() => {
    try {
      localStorage.setItem("shopsphere_activePage", activePage);
    } catch (error) {
      console.error("Unable to save active page:", error);
    }
  }, [activePage]);

  // Save products
  useEffect(() => {
    try {
      localStorage.setItem(
        "shopsphere_products",
        JSON.stringify(products)
      );
    } catch (error) {
      console.error("Unable to save products:", error);
    }
  }, [products]);

  // Save orders
  useEffect(() => {
    try {
      localStorage.setItem(
        "shopsphere_orders",
        JSON.stringify(orders)
      );
    } catch (error) {
      console.error("Unable to save orders:", error);
    }
  }, [orders]);

  // Save customers
  useEffect(() => {
    try {
      localStorage.setItem(
        "shopsphere_customers",
        JSON.stringify(customers)
      );
    } catch (error) {
      console.error("Unable to save customers:", error);
    }
  }, [customers]);

  // Render selected page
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

  return (
    <div className="app-layout">
      {mobileMenuOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label="Close navigation menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <Sidebar
        activePage={activePage}
        setActivePage={(page) => {
          setActivePage(page);
          setMobileMenuOpen(false);
        }}
        mobileMenuOpen={mobileMenuOpen}
      />

      <main className="main-content">
        <Header
          activePage={activePage}
          onMenuClick={() =>
            setMobileMenuOpen((open) => !open)
          }
          products={products}
        />

        {renderPage()}
      </main>
    </div>
  );
}

export default App;

