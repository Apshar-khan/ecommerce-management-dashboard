import { useEffect, useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  TrendingUp,
  ShoppingBag,
  Users,
  IndianRupee,
  Package,
} from "lucide-react";
import { getDashboard } from "../services/api";

const FALLBACK_WEEKLY_SALES = [
  { day: "Mon", total: 1800 },
  { day: "Tue", total: 4200 },
  { day: "Wed", total: 3100 },
  { day: "Thu", total: 5600 },
  { day: "Fri", total: 4400 },
  { day: "Sat", total: 6200 },
  { day: "Sun", total: 4900 },
];

const formatINR = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));

const formatDate = (raw) => {
  if (!raw) return "-";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-GB");
};

export default function Dashboard({
  products = [],
  orders = [],
  customers = [],
  onNavigate = () => {},
}) {
  const [apiData, setApiData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    getDashboard()
      .then((data) => {
        if (!active) return;
        setApiData(data);
      })
      .catch((err) => {
        if (!active) return;
        console.error("Dashboard API error:", err);
        setError("Could not reach backend API. Showing local data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    if (apiData?.kpis) {
      return {
        totalRevenue: apiData.kpis.totalRevenue ?? 0,
        totalOrders: apiData.kpis.totalOrders ?? 0,
        totalCustomers: apiData.kpis.totalCustomers ?? 0,
        totalProducts: apiData.kpis.totalProducts ?? 0,
        lowStock: apiData.kpis.lowStock ?? 0,
        outOfStock: apiData.kpis.outOfStock ?? 0,
      };
    }

    const totalRevenue = orders.reduce(
      (sum, o) => sum + Number(o.total_amount ?? o.total ?? 0),
      0
    );
    const lowStock = products.filter((p) => Number(p.stock) > 0 && Number(p.stock) <= 10).length;
    const outOfStock = products.filter((p) => Number(p.stock) === 0).length;

    return {
      totalRevenue,
      totalOrders: orders.length,
      totalCustomers: customers.length,
      totalProducts: products.length,
      lowStock,
      outOfStock,
    };
  }, [apiData, products, orders, customers]);

  const weeklySales = useMemo(() => {
    if (Array.isArray(apiData?.weeklySales) && apiData.weeklySales.length > 0) {
      return apiData.weeklySales;
    }
    return FALLBACK_WEEKLY_SALES;
  }, [apiData]);

  const recentOrders = useMemo(() => {
    if (Array.isArray(apiData?.recentOrders)) {
      return apiData.recentOrders;
    }
    return orders;
  }, [apiData, orders]);

  return (
    <div className="dashboard-page">
      <div className="dashboard-header">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Store overview from SQLite backend</p>
        </div>
        {error && <span className="badge warning">{error}</span>}
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon">
            <IndianRupee size={20} />
          </div>
          <div>
            <span className="muted">Total Revenue</span>
            <h2>{formatINR(kpis.totalRevenue)}</h2>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon">
            <ShoppingBag size={20} />
          </div>
          <div>
            <span className="muted">Total Orders</span>
            <h2>{kpis.totalOrders}</h2>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon">
            <Users size={20} />
          </div>
          <div>
            <span className="muted">Customers</span>
            <h2>{kpis.totalCustomers}</h2>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon">
            <Package size={20} />
          </div>
          <div>
            <span className="muted">Products</span>
            <h2>{kpis.totalProducts}</h2>
          </div>
        </div>
      </div>

      {/* Chart + Stock Summary */}
      <div className="dashboard-grid">
        <div className="card chart-card">
          <div className="card-header">
            <h3>Sales Trend</h3>
            <TrendingUp size={18} />
          </div>
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklySales}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="day" />
                <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(value) => formatINR(value)} />
                <Area
                  type="monotone"
                  dataKey="total"
                  stroke="#2563eb"
                  fill="#93c5fd"
                  fillOpacity={0.35}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card stock-card">
          <h3>Stock Summary</h3>
          <div className="stock-row">
            <span>Low stock</span>
            <strong>{kpis.lowStock}</strong>
          </div>
          <div className="stock-row">
            <span>Out of stock</span>
            <strong>{kpis.outOfStock}</strong>
          </div>
          <div className="stock-row">
            <span>Total products</span>
            <strong>{kpis.totalProducts}</strong>
          </div>
          <button
            type="button"
            className="primary-button full-width"
            onClick={() => onNavigate("products")}
          >
            Manage Products
          </button>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Recent Orders</h3>
            <span className="muted">{recentOrders.length} total orders</span>
          </div>
        </div>

        {loading && !apiData ? (
          <p className="muted">Loading orders...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Customer</th>
                  <th>Date</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
                  <tr key={order.id ?? order.order_number}>
                    <td>{order.order_number ?? order.id}</td>
                    <td>{order.customer_name ?? order.customer ?? "-"}</td>
                    <td>{formatDate(order.order_date ?? order.date)}</td>
                    <td>{formatINR(order.total_amount ?? order.total)}</td>
                    <td>
                      <span className="badge">
                        {order.payment_status ?? order.payment ?? "Pending"}
                      </span>
                    </td>
                    <td>
                      <span className="badge">
                        {order.status ?? "Pending"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}