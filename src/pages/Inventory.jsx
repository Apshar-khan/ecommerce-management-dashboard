import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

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

import { adjustStock } from "../services/api";

// =====================================
// INVENTORY MANAGEMENT
// =====================================

function Inventory({
  products = [],
  setProducts = () => {},
}) {
  // Search, filter and sorting
  const [search, setSearch] =
    useState("");

  const [stockFilter, setStockFilter] =
    useState("All");

  const [sortBy, setSortBy] =
    useState("stock-low");

  // Pagination
  const [page, setPage] =
    useState(1);

  // Notifications
  const [notice, setNotice] =
    useState("");

  const [noticeType, setNoticeType] =
    useState("success");

  // Bulk stock quantities
  const [bulkQuantities, setBulkQuantities] =
    useState({});

  // Track currently updating products
  const [updatingIds, setUpdatingIds] =
    useState(new Set());

  const pendingUpdates = useRef(new Set());

  const noticeTimer = useRef(null);

  const mountedRef = useRef(true);

  const pageSize = 5;

  // =====================================
  // CLEAN UP NOTIFICATIONS
  // =====================================

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      if (noticeTimer.current) {
        window.clearTimeout(
          noticeTimer.current
        );
      }
    };
  }, []);

  // =====================================
  // INVENTORY SUMMARY
  // =====================================

  const lowStockCount = products.filter(
    (product) =>
      Number(product.stock) > 0 &&
      Number(product.stock) <= 10
  ).length;

  const outOfStockCount = products.filter(
    (product) =>
      Number(product.stock) === 0
  ).length;

  const inStockCount = products.filter(
    (product) =>
      Number(product.stock) > 10
  ).length;

  // =====================================
  // SEARCH, FILTER AND SORT
  // =====================================

  const filteredProducts = useMemo(() => {
    return [...products]

      .filter((product) => {
        const term =
          search.trim().toLowerCase();

        const stock =
          Number(product.stock);

        const matchesSearch =
          String(product.name || "")
            .toLowerCase()
            .includes(term) ||

          String(product.sku || "")
            .toLowerCase()
            .includes(term) ||

          String(product.category || "")
            .toLowerCase()
            .includes(term);

        const matchesFilter =
          stockFilter === "All" ||

          (
            stockFilter === "Low Stock" &&
            stock > 0 &&
            stock <= 10
          ) ||

          (
            stockFilter === "Out of Stock" &&
            stock === 0
          ) ||

          (
            stockFilter === "In Stock" &&
            stock > 10
          );

        return (
          matchesSearch &&
          matchesFilter
        );
      })

      .sort((a, b) => {
        if (sortBy === "stock-high") {
          return (
            Number(b.stock) -
            Number(a.stock)
          );
        }

        if (sortBy === "name") {
          return String(a.name || "")
            .localeCompare(
              String(b.name || "")
            );
        }

        return (
          Number(a.stock) -
          Number(b.stock)
        );
      });

  }, [
    products,
    search,
    stockFilter,
    sortBy,
  ]);

  // =====================================
  // PAGINATION CALCULATIONS
  // =====================================

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredProducts.length / pageSize
    )
  );

  const currentPage =
    Math.min(page, totalPages);

  const visibleProducts =
    filteredProducts.slice(
      (currentPage - 1) * pageSize,
      currentPage * pageSize
    );

  // =====================================
  // SHOW NOTIFICATION
  // =====================================

  function showNotice(
    message,
    type = "success"
  ) {
    if (!mountedRef.current) return;

    if (noticeTimer.current) {
      window.clearTimeout(
        noticeTimer.current
      );
    }

    setNotice(message);
    setNoticeType(type);

    noticeTimer.current =
      window.setTimeout(() => {
        setNotice("");
      }, 4000);
  }

  // =====================================
  // UPDATE STOCK THROUGH BACKEND
  // =====================================

  async function updateStock(
    productId,
    amount,
    successMessage =
      "Inventory updated successfully."
  ) {
    // Validate quantity
    if (
      !Number.isSafeInteger(amount) ||
      amount === 0 ||
      Math.abs(amount) > 100000
    ) {
      showNotice(
        "Enter a valid stock adjustment.",
        "error"
      );

      return false;
    }

    // Prevent duplicate requests
    if (
      pendingUpdates.current.has(productId)
    ) {
      return false;
    }

    pendingUpdates.current.add(productId);

    setUpdatingIds(
      new Set(pendingUpdates.current)
    );

    try {
      // Save stock changes to SQLite
      const updatedProduct =
        await adjustStock(
          productId,
          amount
        );

      if (
        !updatedProduct ||
        updatedProduct.id == null ||
        String(updatedProduct.id) !==
          String(productId)
      ) {
        throw new Error(
          "Invalid backend response"
        );
      }

      // Synchronize frontend with backend
      setProducts((previous) =>
        previous.map((product) =>
          String(product.id) ===
          String(productId)

            ? {
                ...product,
                ...updatedProduct,

                stock: Number(
                  updatedProduct.stock
                ),

                price: Number(
                  updatedProduct.price
                ),
              }

            : product
        )
      );

      showNotice(
        successMessage,
        "success"
      );

      return true;

    } catch (error) {
      console.error(
        "Stock update error:",
        error
      );

      const status =
        error.response?.status;

      const serverMessage =
        error.response?.data?.error ||
        error.response?.data?.message;

      const confirmedRejection =
        status >= 400 &&
        status < 500 &&
        status !== 408;

      showNotice(
        confirmedRejection
          ? serverMessage ||
            "Unable to update inventory."

          : "Stock update could not be confirmed. Wait for the dashboard to refresh before retrying.",

        "error"
      );

      return false;

    } finally {
      pendingUpdates.current.delete(
        productId
      );

      if (mountedRef.current) {
        setUpdatingIds(
          new Set(pendingUpdates.current)
        );
      }
    }
  }

  // =====================================
  // BULK STOCK UPDATE
  // =====================================

  async function updateBulkStock(
    productId
  ) {
    const enteredQuantity =
      bulkQuantities[productId];

    const quantity =
      Number(enteredQuantity);

    if (
      enteredQuantity === undefined ||

      String(enteredQuantity).trim() === "" ||

      !Number.isSafeInteger(quantity) ||

      quantity <= 0 ||

      quantity > 100000
    ) {
      showNotice(
        "Please enter a valid positive whole number between 1 and 100000.",
        "error"
      );

      return;
    }

    const updated = await updateStock(
      productId,

      quantity,

      `${quantity} units added successfully.`
    );

    // Clear input only after successful update
    if (updated && mountedRef.current) {
      setBulkQuantities((previous) => ({
        ...previous,
        [productId]: "",
      }));
    }
  }

  // =====================================
  // FORMAT DATE
  // =====================================

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (
      Number.isNaN(date.getTime())
    ) {
      return String(value);
    }

    return date.toLocaleDateString(
      "en-IN"
    );
  }

  // =====================================
  // INVENTORY INTERFACE
  // =====================================

  return (
    <div className="management-page">

      {/* PAGE HEADING */}
      <div className="page-heading">
        <div>
          <h2>Inventory Management</h2>

          <p>
            Monitor stock levels and prevent
            inventory shortages.
          </p>
        </div>
      </div>

      {/* =====================================
          INVENTORY SUMMARY
          ===================================== */}

      <div className="inventory-summary-grid">

        {/* TOTAL PRODUCTS */}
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

        {/* IN STOCK */}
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

        {/* LOW STOCK */}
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

        {/* OUT OF STOCK */}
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

      {/* =====================================
          STOCK ALERT
          ===================================== */}

      {outOfStockCount > 0 && (
        <div
          className="inventory-alert"
          role="status"
        >
          <AlertTriangle size={20} />

          <div>
            <strong>Stock alert</strong>

            <p>
              {outOfStockCount} product(s) are
              out of stock. Update their inventory
              to keep your store ready for orders.
            </p>
          </div>
        </div>
      )}

      {/* =====================================
          STOCK OVERVIEW
          ===================================== */}

      <section className="panel products-panel">

        <div className="panel-header inventory-panel-header">

          <div>
            <h3>Stock Overview</h3>

            <p>
              View and adjust stock quantities
              for each product.
            </p>
          </div>
        </div>

        {/* SEARCH, FILTER AND SORT */}
        <div className="products-toolbar">

          {/* SEARCH */}
          <label className="table-search">

            <Search size={18} />

            <input
              type="search"
              placeholder="Search product or SKU..."
              aria-label="Search inventory"
              value={search}
              onChange={(event) => {
                setSearch(
                  event.target.value
                );

                setPage(1);
              }}
            />

          </label>

          {/* FILTER */}
          <select
            className="filter-select"
            value={stockFilter}
            aria-label="Filter stock status"
            onChange={(event) => {
              setStockFilter(
                event.target.value
              );

              setPage(1);
            }}
          >
            <option value="All">
              All Stock Statuses
            </option>

            <option value="In Stock">
              In Stock
            </option>

            <option value="Low Stock">
              Low Stock
            </option>

            <option value="Out of Stock">
              Out of Stock
            </option>
          </select>

          {/* SORT */}
          <select
            className="filter-select"
            value={sortBy}
            aria-label="Sort inventory"
            onChange={(event) => {
              setSortBy(
                event.target.value
              );

              setPage(1);
            }}
          >
            <option value="stock-low">
              Lowest Stock First
            </option>

            <option value="stock-high">
              Highest Stock First
            </option>

            <option value="name">
              Sort by Name
            </option>
          </select>
        </div>

        {/* =====================================
            INVENTORY TABLE
            ===================================== */}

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
                const stock =
                  Number(product.stock);

                const status =
                  getStockStatus(stock);

                const isUpdating =
                  updatingIds.has(
                    product.id
                  );

                const stockClass =
                  stock === 0
                    ? "stock-out"

                    : stock <= 10
                      ? "stock-low"

                      : "stock-good";

                const stockPercent =
                  Math.max(
                    0,
                    Math.min(
                      100,
                      (stock / 60) * 100
                    )
                  );

                return (
                  <tr key={product.id}>

                    {/* PRODUCT NAME */}
                    <td>
                      <div className="product-name-cell">

                        <div className="product-placeholder">

                          <Boxes size={19} />

                        </div>

                        <strong>
                          {product.name}
                        </strong>
                      </div>
                    </td>

                    {/* SKU */}
                    <td>
                      {product.sku || "—"}
                    </td>

                    {/* CATEGORY */}
                    <td>
                      {product.category || "—"}
                    </td>

                    {/* STOCK LEVEL */}
                    <td>
                      <div className="stock-level-cell">

                        <strong>
                          {stock} units
                        </strong>

                        <div
                          className="stock-progress"
                          role="progressbar"
                          aria-label={`${product.name} stock indicator`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={stockPercent}
                        >

                          <div
                            className={`stock-progress-fill ${stockClass}`}
                            style={{
                              width: `${stockPercent}%`,
                            }}
                          />

                        </div>
                      </div>
                    </td>

                    {/* STOCK STATUS */}
                    <td>
                      <span
                        className={`stock-badge ${stockClass}`}
                      >
                        {status}
                      </span>
                    </td>

                    {/* LAST UPDATED */}
                    <td>
                      {formatDate(
                        product.updated_at ||
                        product.updated
                      )}
                    </td>

                    {/* =====================================
                        INCREASE OR DECREASE STOCK
                        ===================================== */}

                    <td>

                      <div className="stock-adjust-actions">

                        {/* DECREASE STOCK */}
                        <button
                          type="button"
                          className="stock-adjust-button"
                          disabled={
                            isUpdating ||
                            stock <= 0
                          }
                          onClick={() =>
                            updateStock(
                              product.id,
                              -1
                            )
                          }
                          aria-label={`Decrease ${product.name} stock`}
                          title="Decrease stock by one"
                        >
                          <Minus size={15} />
                        </button>

                        {/* INCREASE STOCK */}
                        <button
                          type="button"
                          className="stock-adjust-button add-stock-button"
                          disabled={isUpdating}
                          onClick={() =>
                            updateStock(
                              product.id,
                              1
                            )
                          }
                          aria-label={`Increase ${product.name} stock`}
                          title="Increase stock by one"
                        >
                          <Plus size={15} />
                        </button>

                      </div>

                      {isUpdating && (
                        <small role="status">
                          Saving...
                        </small>
                      )}

                    </td>

                    {/* =====================================
                        BULK STOCK UPDATE
                        ===================================== */}

                    <td>

                      <div className="bulk-stock-actions">

                        <input
                          type="number"
                          min="1"
                          max="100000"
                          step="1"
                          className="bulk-stock-input"
                          placeholder="Qty"
                          disabled={isUpdating}
                          aria-label={`Quantity to add for ${product.name}`}
                          value={
                            bulkQuantities[
                              product.id
                            ] ?? ""
                          }
                          onChange={(event) =>
                            setBulkQuantities(
                              (previous) => ({
                                ...previous,

                                [product.id]:
                                  event.target.value,
                              })
                            )
                          }
                          onKeyDown={(event) => {
                            if (
                              event.key === "Enter"
                            ) {
                              event.preventDefault();

                              updateBulkStock(
                                product.id
                              );
                            }
                          }}
                        />

                        <button
                          type="button"
                          className="bulk-stock-button"
                          disabled={isUpdating}
                          onClick={() =>
                            updateBulkStock(
                              product.id
                            )
                          }
                        >
                          {isUpdating
                            ? "Saving..."
                            : "Add"}
                        </button>

                      </div>

                    </td>
                  </tr>
                );
              })}

            </tbody>
          </table>
        </div>

        {/* =====================================
            EMPTY STATE
            ===================================== */}

        {filteredProducts.length === 0 && (
          <div className="empty-state">

            <Boxes size={34} />

            <h3>
              No inventory items found
            </h3>

            <p>
              Try changing your search term
              or stock filter.
            </p>

          </div>
        )}

        {/* =====================================
            PAGINATION
            ===================================== */}

        <div className="table-pagination">

          <span>
            Showing{" "}

            {filteredProducts.length === 0
              ? 0
              : (currentPage - 1) *
                  pageSize + 1}

            {"–"}

            {Math.min(
              currentPage * pageSize,
              filteredProducts.length
            )}

            {" of "}

            {filteredProducts.length}

            {" products"}
          </span>

          <div className="pagination-buttons">

            {/* PREVIOUS PAGE */}
            <button
              type="button"
              className="pagination-button"
              disabled={
                currentPage === 1
              }
              onClick={() =>
                setPage(
                  Math.max(
                    1,
                    currentPage - 1
                  )
                )
              }
              aria-label="Previous page"
            >
              <ChevronLeft size={17} />
            </button>

            {/* PAGE NUMBER */}
            <span className="page-number">
              {currentPage} / {totalPages}
            </span>

            {/* NEXT PAGE */}
            <button
              type="button"
              className="pagination-button"
              disabled={
                currentPage === totalPages
              }
              onClick={() =>
                setPage(
                  Math.min(
                    totalPages,
                    currentPage + 1
                  )
                )
              }
              aria-label="Next page"
            >
              <ChevronRight size={17} />
            </button>

          </div>
        </div>
      </section>

      {/* =====================================
          SUCCESS OR ERROR NOTIFICATION
          ===================================== */}

      {notice && (
        <div
          className="toast-message"
          role={
            noticeType === "error"
              ? "alert"
              : "status"
          }
          style={{
            backgroundColor:
              noticeType === "error"
                ? "#dc2626"
                : "#16a34a",

            color: "#ffffff",
          }}
        >
          {notice}

          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => {
              setNotice("");

              if (noticeTimer.current) {
                window.clearTimeout(
                  noticeTimer.current
                );
              }
            }}
          >
            ×
          </button>
        </div>
      )}

    </div>
  );
}

export default Inventory;