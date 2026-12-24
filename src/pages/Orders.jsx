import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { getOrders, updateOrder, deleteOrder } from "../services/api";

const ORDER_STATUSES = ["Pending", "Processing", "Shipped", "Delivered", "Cancelled"];
const PAYMENT_STATUSES = ["Pending", "Paid", "Failed", "Refunded"];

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

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);

  const loadOrders = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getOrders();
      setOrders(Array.isArray(data) ? data : data?.orders || []);
    } catch (err) {
      console.error("Failed to load orders:", err);
      setError("Could not load orders from backend.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const handleStatusChange = async (order, field, value) => {
    setUpdatingId(order.id);
    setError("");
    try {
      const payload = {
        status: field === "status" ? value : order.status,
        payment_status: field === "payment_status" ? value : order.payment_status,
      };
      await updateOrder(order.id, payload);
      await loadOrders();
    } catch (err) {
      console.error("Failed to update order:", err);
      const serverMsg = err?.response?.data?.error;
      setError(serverMsg || "Could not update order status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (id) => {
    setError("");
    try {
      await deleteOrder(id);
      await loadOrders();
    } catch (err) {
      console.error("Failed to delete order:", err);
      setError("Could not delete order.");
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Orders</h1>
          <p className="muted">View and update customer orders saved in SQLite</p>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="card">
        {loading ? (
          <p className="muted">Loading orders...</p>
        ) : orders.length === 0 ? (
          <p className="muted">No orders found in database.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Customer</th>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Total</th>
                  <th>Date</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id ?? order.order_number}>
                    <td>{order.order_number ?? order.id}</td>
                    <td>{order.customer_name ?? "-"}</td>
                    <td>{order.product_name ?? "-"}</td>
                    <td>{order.quantity ?? 1}</td>
                    <td>{formatINR(order.total_amount ?? order.total)}</td>
                    <td>{formatDate(order.order_date ?? order.date)}</td>
                    <td>
                      <select
                        value={order.payment_status ?? "Pending"}
                        disabled={updatingId === order.id}
                        onChange={(e) =>
                          handleStatusChange(order, "payment_status", e.target.value)
                        }
                      >
                        {PAYMENT_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        value={order.status ?? "Pending"}
                        disabled={updatingId === order.id}
                        onChange={(e) =>
                          handleStatusChange(order, "status", e.target.value)
                        }
                      >
                        {ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="actions-cell">
                      <button
                        type="button"
                        className="icon-button danger"
                        onClick={() => handleDelete(order.id)}
                        title="Delete"
                      >
                        <Trash2 size={15} />
                      </button>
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