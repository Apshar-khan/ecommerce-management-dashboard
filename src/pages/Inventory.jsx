import { useMemo, useState } from "react";
import {
  Boxes,
  Search,
  AlertTriangle,
  PackageX,
  CheckCircle2,
  Plus,
  Minus,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { getStockStatus } from "../utils/helpers";

function Inventory({ products = [], setProducts = () => {} }) {
  const [search, setSearch] = useState("");
  const [stockFilter, setStockFilter] = useState("All");
  const [sortBy, setSortBy] = useState("stock-low");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const [bulkQuantities, setBulkQuantities] = useState({});

  const pageSize = 5;

  const lowStockCount = products.filter(
    (product) => product.stock > 0 && product.stock <= 10
  ).length;

  const outOfStockCount = products.filter(
    (product) => product.stock === 0
  ).length;

  const inStockCount = products.filter(
    (product) => product.stock > 10
  ).length;

  const filteredProducts = useMemo(() => {
    return [...products]
      .filter((product) => {
        const term = search.toLowerCase();

        const matchesSearch =
          product.name.toLowerCase().includes(term) ||
          String(product.sku ?? "").toLowerCase().includes(term);

        const matchesFilter =
          stockFilter === "All" ||
          (stockFilter === "Low Stock" &&
            product.stock > 0 &&
            product.stock <= 10) ||
          (stockFilter === "Out of Stock" && product.stock === 0) ||
          (stockFilter === "In Stock" && product.stock > 10);

        return matchesSearch && matchesFilter;
      })
      .sort((a, b) => {
        if (sortBy === "stock-high") return b.stock - a.stock;
        if (sortBy === "name") return a.name.localeCompare(b.name);
        return a.stock - b.stock;
      });
  }, [products, search, stockFilter, sortBy]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProducts.length / pageSize)
  );

  const currentPage = Math.min(page, totalPages);

  const visibleProducts = filteredProducts.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  function showNotice(message) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3000);
  }

  function updateStock(productId, amount) {
    setProducts((previous) =>
      previous.map((product) => {
        if (product.id !== productId) return product;

        return {
          ...product,
          stock: Math.max(0, Number(product.stock) + amount),
          updated: new Date().toISOString().slice(0, 10),
        };
      })
    );

    showNotice("Inventory updated successfully.");
  }

  function updateBulkStock(productId) {
    const quantity = Number(bulkQuantities[productId]);

    if (
      bulkQuantities[productId] === undefined ||
      String(bulkQuantities[productId]).trim() === "" ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      showNotice("Please enter a valid positive whole number.");
      return;
    }

    setProducts((previous) =>
      previous.map((product) => {
        if (product.id !== productId) return product;

        return {
          ...product,
          stock: Number(product.stock) + quantity,
          updated: new Date().toISOString().slice(0, 10),
        };
      })
    );

    setBulkQuantities((previous) => ({
      ...previous,
      [productId]: "",
    }));

    showNotice(`${quantity} units added successfully.`);
  }

  return (
    <div className="management-page">
      <div className="page-heading">
        <div>
          <h2>Inventory Management</h2>
          <p>Monitor stock levels and prevent inventory shortages.</p>
        </div>
      </div>

      {/* Inventory Summary */}
      <div className="inventory-summary-grid">
        <div className="inventory-summary-card">
          <div className="inventory-summary-icon">
            <Boxes size={22} />
          </div>
          <div>
            <span>Total Products</span>
            <h3>{products.length}</h3>
            <p>Products being tracked</p>
          </div>
        </div>

        <div className="inventory-summary-card">
          <div className="inventory-summary-icon in-stock-icon">
            <CheckCircle2 size={22} />
          </div>
          <div>
            <span>In Stock</span>
            <h3>{inStockCount}</h3>
            <p>More than 10 units</p>
          </div>
        </div>

        <div className="inventory-summary-card">
          <div className="inventory-summary-icon low-stock-icon">
            <AlertTriangle size={22} />
          </div>
          <div>
            <span>Low Stock</span>
            <h3>{lowStockCount}</h3>
            <p>10 units or fewer</p>
          </div>
        </div>

        <div className="inventory-summary-card">
          <div className="inventory-summary-icon out-stock-icon">
            <PackageX size={22} />
          </div>
          <div>
            <span>Out of Stock</span>
            <h3>{outOfStockCount}</h3>
            <p>Requires restocking</p>
          </div>
        </div>
      </div>

      {/* Stock Alert */}
      {outOfStockCount > 0 && (
        <div className="inventory-alert" role="status">
          <AlertTriangle size={20} />
          <div>
            <strong>Stock alert</strong>
            <p>
              {outOfStockCount} product(s) are out of stock. Update their
              inventory to keep your store ready for orders.
            </p>
          </div>
        </div>
      )}

      {/* Stock Overview */}
      <section className="panel products-panel">
        <div className="panel-header inventory-panel-header">
          <div>
            <h3>Stock Overview</h3>
            <p>
              View and adjust stock quantities for each product.
            </p>
          </div>
        </div>

        {/* Search, Filter and Sort */}
        <div className="products-toolbar">
          <label className="table-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Search product or SKU..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>

          <select
            className="filter-select"
            value={stockFilter}
            onChange={(event) => {
              setStockFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Filter stock status"
          >
            <option value="All">All Stock Statuses</option>
            <option value="In Stock">In Stock</option>
            <option value="Low Stock">Low Stock</option>
            <option value="Out of Stock">Out of Stock</option>
          </select>

          <select
            className="filter-select"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
            aria-label="Sort inventory"
          >
            <option value="stock-low">Lowest Stock First</option>
            <option value="stock-high">Highest Stock First</option>
            <option value="name">Sort by Name</option>
          </select>
        </div>

        {/* Inventory Table */}
        <div className="table-responsive">
          <table className="data-table inventory-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU</th>
                <th>Category</th>
                <th>Stock Level</th>
                <th>Stock Status</th>
                <th>Last Updated</th>
                <th>Adjust Stock</th>
                <th>Bulk Update</th>
              </tr>
            </thead>

            <tbody>
              {visibleProducts.map((product) => {
                const status = getStockStatus(product.stock);

                const stockClass =
                  product.stock === 0
                    ? "stock-out"
                    : product.stock <= 10
                      ? "stock-low"
                      : "stock-good";

                const stockPercent = Math.min(
                  100,
                  (product.stock / 60) * 100
                );

                return (
                  <tr key={product.id}>
                    <td>
                      <div className="product-name-cell">
                        <div className="product-placeholder">
                          <Boxes size={19} />
                        </div>
                        <strong>{product.name}</strong>
                      </div>
                    </td>

                    <td>{product.sku}</td>
                    <td>{product.category}</td>

                    <td>
                      <div className="stock-level-cell">
                        <strong>{product.stock} units</strong>
                        <div className="stock-progress">
                          <div
                            className={`stock-progress-fill ${stockClass}`}
                            style={{ width: `${stockPercent}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className={`stock-badge ${stockClass}`}>
                        {status}
                      </span>
                    </td>

                    <td>{product.updated || "—"}</td>

                    {/* Increase or decrease by one */}
                    <td>
                      <div className="stock-adjust-actions">
                        <button
                          type="button"
                          className="stock-adjust-button"
                          disabled={Number(product.stock) === 0}
                          onClick={() => updateStock(product.id, -1)}
                          aria-label={`Decrease ${product.name} stock`}
                          title="Decrease stock by one"
                        >
                          <Minus size={15} />
                        </button>

                        <button
                          type="button"
                          className="stock-adjust-button add-stock-button"
                          onClick={() => updateStock(product.id, 1)}
                          aria-label={`Increase ${product.name} stock`}
                          title="Increase stock by one"
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                    </td>

                    {/* Bulk stock update */}
                    <td>
                      <div className="bulk-stock-actions">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          className="bulk-stock-input"
                          placeholder="Qty"
                          aria-label={`Quantity to add for ${product.name}`}
                          value={bulkQuantities[product.id] ?? ""}
                          onChange={(event) =>
                            setBulkQuantities((previous) => ({
                              ...previous,
                              [product.id]: event.target.value,
                            }))
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              updateBulkStock(product.id);
                            }
                          }}
                        />

                        <button
                          type="button"
                          className="bulk-stock-button"
                          onClick={() => updateBulkStock(product.id)}
                        >
                          Add
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Empty State */}
        {filteredProducts.length === 0 && (
          <div className="empty-state">
            <Boxes size={34} />
            <h3>No inventory items found</h3>
            <p>Try changing the search term or stock filter.</p>
          </div>
        )}

        {/* Pagination */}
        <div className="table-pagination">
          <span>
            Showing{" "}
            {filteredProducts.length === 0
              ? 0
              : (currentPage - 1) * pageSize + 1}
            {"–"}
            {Math.min(
              currentPage * pageSize,
              filteredProducts.length
            )}
            {" of "}
            {filteredProducts.length} products
          </span>

          <div className="pagination-buttons">
            <button
              type="button"
              className="pagination-button"
              disabled={currentPage === 1}
              onClick={() =>
                setPage((previous) => Math.max(1, previous - 1))
              }
              aria-label="Previous page"
            >
              <ChevronLeft size={17} />
            </button>

            <span className="page-number">
              {currentPage} / {totalPages}
            </span>

            <button
              type="button"
              className="pagination-button"
              disabled={currentPage === totalPages}
              onClick={() =>
                setPage((previous) =>
                  Math.min(totalPages, previous + 1)
                )
              }
              aria-label="Next page"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>

      {/* Success or Validation Message */}
      {notice && (
        <div className="toast-message" role="status">
          {notice}
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default Inventory;

