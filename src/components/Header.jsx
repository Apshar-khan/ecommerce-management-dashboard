
import { useState } from "react";
import { Search, Bell, Menu, AlertTriangle, PackageX, X } from "lucide-react";

function Header({ activePage, onMenuClick, products = [] }) {
  const [showNotifications, setShowNotifications] = useState(false);

  const outOfStockProducts = products.filter(
    (product) => Number(product.stock) === 0
  );

  const lowStockProducts = products.filter(
    (product) =>
      Number(product.stock) > 0 && Number(product.stock) <= 10
  );

  const totalNotifications =
    outOfStockProducts.length + lowStockProducts.length;

  return (
    <header className="top-header">
      <div className="header-left">
        <button
          type="button"
          className="mobile-menu-button"
          onClick={onMenuClick}
          aria-label="Toggle menu"
        >
          <Menu size={22} />
        </button>

        <div>
          <p className="breadcrumb">Pages / {activePage}</p>
          <h1>{activePage}</h1>
        </div>
      </div>

      <div className="header-actions">

        <div className="notification-wrapper">
          <button
            type="button"
            className="notification-button"
            aria-label="Notifications"
            aria-expanded={showNotifications}
            onClick={() => setShowNotifications((previous) => !previous)}
          >
            <Bell size={20} />

            {totalNotifications > 0 && (
              <span className="notification-count">
                {totalNotifications > 99 ? "99+" : totalNotifications}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="notification-dropdown">
              <div className="notification-header">
                <div>
                  <h3>Notifications</h3>
                  <p>{totalNotifications} stock alert(s)</p>
                </div>

                <button
                  type="button"
                  className="notification-close"
                  onClick={() => setShowNotifications(false)}
                  aria-label="Close notifications"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="notification-list">
                {outOfStockProducts.map((product) => (
                  <div
                    className="notification-item out-notification"
                    key={`out-${product.id}`}
                  >
                    <div className="notification-icon out-icon">
                      <PackageX size={19} />
                    </div>

                    <div className="notification-content">
                      <strong>Out of Stock</strong>
                      <p>{product.name}</p>
                      <span>SKU: {product.sku || "N/A"} · 0 units left</span>
                    </div>
                  </div>
                ))}

                {lowStockProducts.map((product) => (
                  <div
                    className="notification-item low-notification"
                    key={`low-${product.id}`}
                  >
                    <div className="notification-icon low-icon">
                      <AlertTriangle size={19} />
                    </div>

                    <div className="notification-content">
                      <strong>Low Stock</strong>
                      <p>{product.name}</p>
                      <span>
                        SKU: {product.sku || "N/A"} · {product.stock} units left
                      </span>
                    </div>
                  </div>
                ))}

                {totalNotifications === 0 && (
                  <div className="notification-empty">
                    <Bell size={28} />
                    <strong>All good!</strong>
                    <p>No low-stock or out-of-stock products.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="header-avatar">AD</div>
      </div>
    </header>
  );
}

export default Header;
