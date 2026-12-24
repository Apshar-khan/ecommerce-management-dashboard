
import React from "react";
import {
  IndianRupee,
  ShoppingCart,
  Users,
  Package,
  TrendingUp,
} from "lucide-react";
import { formatCurrency } from "../utils/helpers";

function DashboardAnalytics({
  products = [],
  orders = [],
  customers = [],
}) {
  const paidOrders = orders.filter(
    (order) => order.payment === "Paid"
  );

  const revenue = paidOrders.reduce(
    (sum, order) => sum + Number(order.total || 0),
    0
  );

  const pendingOrders = orders.filter(
    (order) =>
      (order.status || "").toLowerCase() === "pending"
  ).length;

  const analytics = [
    {
      title: "Total Revenue",
      value: formatCurrency(revenue),
      icon: IndianRupee,
    },
    {
      title: "Total Orders",
      value: orders.length,
      icon: ShoppingCart,
    },
    {
      title: "Total Customers",
      value: customers.length,
      icon: Users,
    },
    {
      title: "Total Products",
      value: products.length,
      icon: Package,
    },
  ];

  return (
    <section className="analytics-section">
      <div className="analytics-heading">
        <div>
          <h2>Dashboard Analytics</h2>
          <p>Store performance overview</p>
        </div>
        <TrendingUp size={24} />
      </div>

      <div className="analytics-grid">
        {analytics.map((item) => {
          const Icon = item.icon;

          return (
            <div className="analytics-card" key={item.title}>
              <div className="analytics-icon">
                <Icon size={22} />
              </div>
              <p>{item.title}</p>
              <h3>{item.value}</h3>
            </div>
          );
        })}
      </div>

      <div className="analytics-pending">
        <strong>Pending Orders:</strong> {pendingOrders}
      </div>
    </section>
  );
}

export default DashboardAnalytics;

