
import { useMemo } from "react";
import {
  BarChart3,
  IndianRupee,
  ShoppingBag,
  Package,
  Download,
  TrendingUp,
  FileText,
} from "lucide-react";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

function Reports({ products = [], orders = [] }) {
  // Paid orders
  const paidOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          String(order.payment || "").toLowerCase() === "paid"
      ),
    [orders]
  );

  // Summary calculations
  const totalRevenue = paidOrders.reduce(
    (sum, order) => sum + Number(order.total || 0),
    0
  );

  const totalOrders = orders.length;

  const totalProductsSold = paidOrders.reduce(
    (sum, order) => {
      if (!Array.isArray(order.items)) return sum;

      return (
        sum +
        order.items.reduce(
          (itemSum, item) =>
            itemSum + Number(item.quantity || 0),
          0
        )
      );
    },
    0
  );

  // Best-selling products
  const productPerformance = useMemo(() => {
    const soldMap = {};

    paidOrders.forEach((order) => {
      if (!Array.isArray(order.items)) return;

      order.items.forEach((item) => {
        const name =
          item.name ||
          item.productName ||
          item.title ||
          "Product";

        soldMap[name] =
          (soldMap[name] || 0) +
          Number(item.quantity || 0);
      });
    });

    return Object.entries(soldMap)
      .map(([name, quantity]) => ({
        name,
        quantity,
      }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);
  }, [paidOrders]);

  // Monthly revenue
  const revenueByMonth = useMemo(() => {
    const monthNames = [
      "Jan", "Feb", "Mar", "Apr",
      "May", "Jun", "Jul", "Aug",
      "Sep", "Oct", "Nov", "Dec",
    ];

    const totals = {};

    paidOrders.forEach((order) => {
      if (!order.date) return;

      const date = new Date(order.date);

      if (Number.isNaN(date.getTime())) return;

      const key =
        `${date.getFullYear()}-${date.getMonth()}`;

      if (!totals[key]) {
        totals[key] = {
          month:
            `${monthNames[date.getMonth()]} ${date.getFullYear()}`,
          revenue: 0,
          sortDate:
            date.getFullYear() * 12 + date.getMonth(),
        };
      }

      totals[key].revenue += Number(order.total || 0);
    });

    return Object.values(totals)
      .sort((a, b) => a.sortDate - b.sortDate)
      .slice(-6);
  }, [paidOrders]);

  // Currency formatting
  function formatCurrency(value) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(Number(value) || 0);
  }

  // Export CSV
  function exportCSV() {
    const rows = [
      ["ShopSphere Sales Report"],
      ["Total Revenue", totalRevenue],
      ["Total Orders", totalOrders],
      ["Paid Orders", paidOrders.length],
      ["Products Sold", totalProductsSold],
      [],
      ["Monthly Revenue"],
      ["Month", "Revenue (INR)"],
      ...revenueByMonth.map((item) => [
        item.month,
        item.revenue,
      ]),
      [],
      ["Best-Selling Products"],
      ["Product", "Units Sold"],
      ...productPerformance.map((item) => [
        item.name,
        item.quantity,
      ]),
      [],
      ["Inventory Summary"],
      ["Product", "SKU", "Category", "Stock"],
      ...products.map((item) => [
        item.name || "",
        item.sku || "",
        item.category || "",
        item.stock ?? 0,
      ]),
    ];

    const csv = rows
      .map((row) =>
        row
          .map((value) => {
            const safeValue = String(value ?? "")
              .replace(/"/g, '""');

            return `"${safeValue}"`;
          })
          .join(",")
      )
      .join("\r\n");

    const blob = new Blob(
      ["\uFEFF" + csv],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "shopsphere-report.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  }

  // Export PDF
  function exportPDF() {
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text("ShopSphere Sales Report", 14, 20);

    doc.setFontSize(10);
    doc.text(
      `Generated: ${new Date().toLocaleDateString("en-IN")}`,
      14,
      28
    );

    autoTable(doc, {
      startY: 35,
      head: [["Summary", "Value"]],
      body: [
        ["Total Paid Revenue", formatCurrency(totalRevenue)],
        ["Total Orders", String(totalOrders)],
        ["Paid Orders", String(paidOrders.length)],
        ["Products Sold", String(totalProductsSold)],
        ["Total Products", String(products.length)],
      ],
      theme: "grid",
      headStyles: { fillColor: [79, 70, 229] },
    });

    let nextY = doc.lastAutoTable.finalY + 10;

    autoTable(doc, {
      startY: nextY,
      head: [["Month", "Revenue"]],
      body:
        revenueByMonth.length > 0
          ? revenueByMonth.map((item) => [
              item.month,
              formatCurrency(item.revenue),
            ])
          : [["No monthly revenue data", "-"]],
      theme: "grid",
      headStyles: { fillColor: [79, 70, 229] },
    });

    nextY = doc.lastAutoTable.finalY + 10;

    autoTable(doc, {
      startY: nextY,
      head: [["Product", "Units Sold"]],
      body:
        productPerformance.length > 0
          ? productPerformance.map((item) => [
              item.name,
              String(item.quantity),
            ])
          : [["No sales data", "-"]],
      theme: "grid",
      headStyles: { fillColor: [79, 70, 229] },
    });

    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 10,
      head: [["Product", "SKU", "Category", "Stock"]],
      body:
        products.length > 0
          ? products.map((item) => [
              item.name || "",
              item.sku || "",
              item.category || "",
              String(item.stock ?? 0),
            ])
          : [["No products", "-", "-", "0"]],
      theme: "grid",
      headStyles: { fillColor: [79, 70, 229] },
      styles: { fontSize: 8 },
    });

    doc.save("shopsphere-report.pdf");
  }

  return (
    <div className="management-page reports-page">
      {/* Page heading */}
      <div className="page-heading reports-heading">
        <div>
          <h2>Reports &amp; Analytics</h2>
          <p>
            Track your store performance and sales insights.
          </p>
        </div>

        <div className="reports-actions">
          <button
            type="button"
            className="report-export-button"
            onClick={exportCSV}
          >
            <Download size={17} />
            Export CSV
          </button>

          <button
            type="button"
            className="report-export-button pdf-export-button"
            onClick={exportPDF}
          >
            <FileText size={17} />
            Export PDF
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="report-summary-grid">
        <div className="report-summary-card">
          <div className="report-card-icon revenue-icon">
            <IndianRupee size={22} />
          </div>
          <span>Total Paid Revenue</span>
          <h3>{formatCurrency(totalRevenue)}</h3>
          <p>From paid orders</p>
        </div>

        <div className="report-summary-card">
          <div className="report-card-icon orders-icon">
            <ShoppingBag size={22} />
          </div>
          <span>Total Orders</span>
          <h3>{totalOrders}</h3>
          <p>All order statuses</p>
        </div>

        <div className="report-summary-card">
          <div className="report-card-icon products-sold-icon">
            <Package size={22} />
          </div>
          <span>Products Sold</span>
          <h3>{totalProductsSold}</h3>
          <p>Units in paid orders</p>
        </div>

        <div className="report-summary-card">
          <div className="report-card-icon inventory-icon">
            <BarChart3 size={22} />
          </div>
          <span>Total Products</span>
          <h3>{products.length}</h3>
          <p>Products in catalog</p>
        </div>
      </div>

      {/* Monthly revenue chart */}
      <section className="panel report-panel">
        <div className="panel-header">
          <div>
            <h3>Monthly Revenue</h3>
            <p>
              Revenue from paid orders, grouped by month.
            </p>
          </div>
          <TrendingUp size={21} />
        </div>

        {revenueByMonth.length > 0 ? (
          <div className="report-chart">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={revenueByMonth}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis dataKey="month" />
                <YAxis
                  tickFormatter={(value) =>
                    value >= 1000
                      ? `₹${(value / 1000).toFixed(0)}k`
                      : `₹${value}`
                  }
                />
                <Tooltip
                  formatter={(value) => [
                    formatCurrency(value),
                    "Revenue",
                  ]}
                />
                <Bar
                  dataKey="revenue"
                  fill="#6366f1"
                  radius={[5, 5, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="report-empty-state">
            No paid order data available for the revenue chart.
          </div>
        )}
      </section>

      {/* Best-selling products */}
      <section className="panel report-panel">
        <div className="panel-header">
          <div>
            <h3>Best-Selling Products</h3>
            <p>
              Top products by units sold in paid orders.
            </p>
          </div>
        </div>

        {productPerformance.length > 0 ? (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Product</th>
                  <th>Units Sold</th>
                </tr>
              </thead>

              <tbody>
                {productPerformance.map((item, index) => (
                  <tr key={item.name}>
                    <td>#{index + 1}</td>
                    <td>{item.name}</td>
                    <td>{item.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="report-empty-state">
            No product sales data available yet.
          </div>
        )}
      </section>
    </div>
  );
}

export default Reports;

