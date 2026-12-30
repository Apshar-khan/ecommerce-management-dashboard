import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ShoppingCart,
  Search,
  Package,
  LogOut,
  Plus,
  Minus,
  Trash2,
  User,
  Truck,
  CheckCircle2,
  MapPin,
  Banknote,
  RefreshCw,
} from "lucide-react";

import {
  getProducts,
  getMyOrders,
  placeCustomerOrder,
} from "../services/api";

import "../Auth.css";

// =====================================
// HELPER FUNCTIONS
// =====================================

function formatPrice(price) {
  const value = Number(price);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(
    Number.isFinite(value) ? value : 0
  );
}

function formatDate(date) {
  if (!date) return "—";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return String(date);
  }

  return parsedDate.toLocaleDateString("en-IN");
}

function generateRequestKey() {
  const bytes = new Uint8Array(16);

  window.crypto.getRandomValues(bytes);

  return Array.from(bytes)
    .map((byte) =>
      byte.toString(16).padStart(2, "0")
    )
    .join("");
}

function calculateTotal(items) {
  return (
    items.reduce(
      (sum, item) =>
        sum +
        Math.round(Number(item.price) * 100) *
          Number(item.quantity),
      0
    ) / 100
  );
}

// =====================================
// CUSTOMER DASHBOARD
// =====================================

function CustomerDashboard({
  user,
  onLogout,
}) {
  // Navigation
  const [activeTab, setActiveTab] =
    useState("products");

  // Backend data
  const [products, setProducts] =
    useState([]);

  const [orders, setOrders] =
    useState([]);

  // Loading and error states
  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  // Product search and category
  const [search, setSearch] =
    useState("");

  const [category, setCategory] =
    useState("All");

  // Shopping cart
  const [cart, setCart] =
    useState([]);

  // Checkout status
  const [message, setMessage] =
    useState("");

  const [success, setSuccess] =
    useState("");

  const [submitting, setSubmitting] =
    useState(false);

  // Retain the same request when retrying
  const [checkoutAttempt, setCheckoutAttempt] =
    useState(null);

  const submittingRef = useRef(false);

  // Delivery details
  const [delivery, setDelivery] =
    useState({
      name: user?.name || "",
      phone: "",
      address: "",
      city: "",
      pincode: "",
    });

  const checkoutLocked =
    submitting || Boolean(checkoutAttempt);

  // =====================================
  // LOAD PRODUCTS AND CUSTOMER ORDERS
  // =====================================

  useEffect(() => {
    let mounted = true;
    let requestRunning = false;

    async function loadCustomerData() {
      if (!mounted || requestRunning) {
        return;
      }

      requestRunning = true;

      try {
        const results =
          await Promise.allSettled([
            getProducts(),
            getMyOrders(),
          ]);

        if (!mounted) return;

        const authenticationError =
          results.some(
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
        ] = results;

        // Products from SQLite
        if (
          productsResult.status === "fulfilled"
        ) {
          const data = productsResult.value;

          const rows = Array.isArray(data)
            ? data
            : Array.isArray(data?.products)
              ? data.products
              : [];

          setProducts(
            rows.map((product) => ({
              ...product,
              price: Number(product.price),
              stock: Number(product.stock),
            }))
          );
        }

        // Customer-specific order history
        if (
          ordersResult.status === "fulfilled"
        ) {
          const data = ordersResult.value;

          setOrders(
            Array.isArray(data)
              ? data
              : Array.isArray(data?.orders)
                ? data.orders
                : []
          );
        }

        // Check for failed API requests
        if (
          results.some(
            (result) =>
              result.status === "rejected"
          )
        ) {
          setError(
            "Unable to load some data. Please check your backend connection."
          );
        } else {
          setError("");
        }

      } catch (error) {
        console.error(
          "Customer data error:",
          error
        );

        if (mounted) {
          setError(
            "Unable to connect to the backend."
          );
        }

      } finally {
        requestRunning = false;

        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadCustomerData();

    // Refresh products and order status
    // every 15 seconds
    const interval = window.setInterval(
      loadCustomerData,
      15000
    );

    return () => {
      mounted = false;
      window.clearInterval(interval);
    };

  }, [
    refreshKey,
    onLogout,
  ]);

  // =====================================
  // MANUAL REFRESH
  // =====================================

  function refreshData() {
    setRefreshKey(
      (previous) => previous + 1
    );
  }

  // =====================================
  // PRODUCT CATEGORIES
  // =====================================

  const categories = [
    "All",
    ...new Set(
      products
        .map((product) => product.category)
        .filter(Boolean)
    ),
  ];

  // =====================================
  // FILTER PRODUCTS
  // =====================================

  const filteredProducts = products.filter(
    (product) => {
      const term =
        search.trim().toLowerCase();

      const matchesSearch =
        String(product.name || "")
          .toLowerCase()
          .includes(term) ||

        String(product.sku || "")
          .toLowerCase()
          .includes(term);

      const matchesCategory =
        category === "All" ||
        product.category === category;

      return (
        matchesSearch &&
        matchesCategory
      );
    }
  );

  // =====================================
  // CART CALCULATIONS
  // =====================================

  // Always display current product details
  const cartItems = cart.map((item) => {
    const currentProduct = products.find(
      (product) =>
        product.id === item.id
    );

    return {
      ...item,
      ...(currentProduct || {}),
      quantity: item.quantity,
      unavailable: !currentProduct,
    };
  });

  const cartCount = cartItems.reduce(
    (sum, item) =>
      sum + item.quantity,
    0
  );

  const cartTotal =
    calculateTotal(cartItems);

  // Keep original submitted checkout prices
  // when retrying an unconfirmed order
  const checkoutItems = checkoutAttempt
    ? checkoutAttempt.items.map((item) => ({
        ...item,
        id: item.productId,
      }))
    : cartItems;

  const checkoutTotal =
    calculateTotal(checkoutItems);

  // =====================================
  // CHANGE NAVIGATION TAB
  // =====================================

  function changeTab(tab) {
    if (submitting) return;

    setMessage("");
    setSuccess("");

    setActiveTab(tab);

    if (
      tab === "orders" ||
      tab === "products"
    ) {
      refreshData();
    }
  }

  // =====================================
  // ADD PRODUCT TO CART
  // =====================================

  function addToCart(product) {
    if (checkoutLocked) return;

    setCart((previous) => {
      const stock = Number(product.stock);

      if (
        !Number.isSafeInteger(stock) ||
        stock <= 0
      ) {
        return previous;
      }

      const existing = previous.find(
        (item) =>
          item.id === product.id
      );

      if (existing) {
        if (
          existing.quantity >= stock
        ) {
          return previous;
        }

        return previous.map((item) =>
          item.id === product.id
            ? {
                ...item,
                quantity:
                  item.quantity + 1,
              }
            : item
        );
      }

      return [
        ...previous,
        {
          ...product,
          quantity: 1,
        },
      ];
    });
  }

  // =====================================
  // CHANGE CART QUANTITY
  // =====================================

  function changeQuantity(id, amount) {
    if (checkoutLocked) return;

    setCart((previous) =>
      previous
        .map((item) => {
          if (item.id !== id) {
            return item;
          }

          const product = products.find(
            (product) =>
              product.id === id
          );

          const stock =
            Number(product?.stock || 0);

          if (amount < 0) {
            return {
              ...item,
              quantity: Math.max(
                0,
                item.quantity - 1
              ),
            };
          }

          if (
            !product ||
            !Number.isSafeInteger(stock) ||
            item.quantity >= stock
          ) {
            return item;
          }

          return {
            ...item,
            quantity: Math.min(
              stock,
              item.quantity + 1
            ),
          };
        })
        .filter(
          (item) => item.quantity > 0
        )
    );
  }

  // =====================================
  // REMOVE PRODUCT FROM CART
  // =====================================

  function removeFromCart(id) {
    if (checkoutLocked) return;

    setCart((previous) =>
      previous.filter(
        (item) => item.id !== id
      )
    );
  }

  // =====================================
  // DELIVERY FORM
  // =====================================

  function handleDeliveryChange(event) {
    if (checkoutLocked) return;

    const { name, value } = event.target;

    setDelivery((previous) => ({
      ...previous,
      [name]: value,
    }));

    setMessage("");
  }

  // =====================================
  // PLACE ORDER THROUGH BACKEND
  // =====================================

  async function placeOrder(event) {
    event.preventDefault();

    // Prevent multiple button submissions
    if (submittingRef.current) return;

    setMessage("");

    let payload = checkoutAttempt;

    // Create a new checkout request
    if (!payload) {
      if (cartItems.length === 0) {
        setMessage(
          "Your shopping cart is empty."
        );
        return;
      }

      if (
        !delivery.name.trim() ||
        !delivery.address.trim() ||
        !delivery.city.trim()
      ) {
        setMessage(
          "Please complete all delivery details."
        );
        return;
      }

      if (
        !/^[6-9]\d{9}$/.test(
          delivery.phone.trim()
        )
      ) {
        setMessage(
          "Enter a valid 10-digit mobile number."
        );
        return;
      }

      if (
        !/^[1-9]\d{5}$/.test(
          delivery.pincode.trim()
        )
      ) {
        setMessage(
          "Enter a valid 6-digit PIN code."
        );
        return;
      }

      const unavailable =
        cartItems.some(
          (item) =>
            item.unavailable ||

            !Number.isSafeInteger(
              Number(item.stock)
            ) ||

            Number(item.stock) <
              item.quantity ||

            !Number.isFinite(
              Number(item.price)
            ) ||

            Number(item.price) < 0
        );

      if (unavailable) {
        setMessage(
          "Some products are unavailable or have insufficient stock. Please review your cart."
        );

        refreshData();
        return;
      }

      try {
        payload = {
          requestKey: generateRequestKey(),

          items: cartItems.map((item) => ({
            productId: item.id,
            name: item.name,
            quantity: item.quantity,
            price: Number(item.price),
          })),

          delivery: {
            name: delivery.name.trim(),

            phone: delivery.phone.trim(),

            address: delivery.address.trim(),

            city: delivery.city.trim(),

            pincode: delivery.pincode.trim(),
          },
        };

        setCheckoutAttempt(payload);

      } catch (error) {
        console.error(
          "Checkout request error:",
          error
        );

        setMessage(
          "Unable to initialize checkout. Please try again."
        );

        return;
      }
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      // Save order in SQLite
      const response =
        await placeCustomerOrder(payload);

      if (!response?.order?.id) {
        throw new Error(
          "Order confirmation was incomplete"
        );
      }

      const createdOrder = response.order;

      // Display the newly created order
      setOrders((previous) => [
        createdOrder,

        ...previous.filter(
          (order) =>
            order.id !== createdOrder.id
        ),
      ]);

      // Clear cart only after backend success
      setCart([]);

      setCheckoutAttempt(null);

      setSuccess(
        "Your order has been placed successfully!"
      );

      setActiveTab("orders");

      // Fetch updated stock and order history
      refreshData();

    } catch (error) {
      console.error(
        "Place order error:",
        error
      );

      const status =
        error.response?.status;

      if (
        status === 401 ||
        status === 403
      ) {
        onLogout();
        return;
      }

      const serverMessage =
        error.response?.data?.message ||
        error.response?.data?.error;

      // Confirmed rejection from backend
      if (
        status >= 400 &&
        status < 500 &&
        status !== 408
      ) {
        setCheckoutAttempt(null);

        setMessage(
          serverMessage ||
          "Unable to place your order."
        );

        refreshData();

      } else {
        // Keep the same checkout request
        // to avoid creating duplicate orders
        setMessage(
          "Order confirmation could not be received. Please retry this checkout without refreshing or logging out."
        );
      }

    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  // =====================================
  // CUSTOMER PORTAL INTERFACE
  // =====================================

  return (
    <div className="customer-dashboard">

      {/* HEADER */}
      <header className="customer-header">
        <div>
          <h2>EasyMart</h2>
          <p>Customer Portal</p>
        </div>

        <div className="shop-header-actions">

          <button
            type="button"
            className="shop-cart-button"
            disabled={submitting}
            onClick={() =>
              changeTab("cart")
            }
          >
            <ShoppingCart size={20} />

            Cart ({cartCount})
          </button>

          <button
            type="button"
            className="logout-button"
            disabled={submitting}
            onClick={onLogout}
          >
            <LogOut size={18} />

            Logout
          </button>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="customer-main">

        {/* WELCOME BANNER */}
        <div className="customer-welcome">
          <h1>
            Welcome,{" "}
            {user?.name || "Customer"}!
          </h1>

          <p>
            Discover products and enjoy shopping.
          </p>
        </div>

        {/* NAVIGATION */}
        <nav className="shop-navigation">
          {[
            ["products", "Browse Products"],
            ["cart", `My Cart (${cartCount})`],
            ["orders", "My Orders"],
            ["profile", "My Profile"],
          ].map(([tab, label]) => (
            <button
              type="button"
              key={tab}
              disabled={submitting}
              className={
                activeTab === tab
                  ? "active"
                  : ""
              }
              onClick={() =>
                changeTab(tab)
              }
            >
              {label}
            </button>
          ))}
        </nav>

        {/* BACKEND CONNECTION ERROR */}
        {error && (
          <div
            className="customer-card"
            role="alert"
          >
            <div className="checkout-error">
              {error}
            </div>

            <button
              type="button"
              className="shop-primary-button"
              onClick={refreshData}
            >
              <RefreshCw size={18} />

              Retry Connection
            </button>
          </div>
        )}

        {/* UNCONFIRMED CHECKOUT */}
        {checkoutAttempt &&
          !submitting &&
          activeTab !== "checkout" && (
            <div
              className="customer-card"
              role="status"
            >
              <p>
                You have an unconfirmed checkout.
                Retry the same request to avoid
                creating a duplicate order.
              </p>

              <button
                type="button"
                className="shop-primary-button"
                onClick={() =>
                  changeTab("checkout")
                }
              >
                Return to Checkout
              </button>
            </div>
          )}

        {/* =====================================
            BROWSE PRODUCTS
            ===================================== */}

        {activeTab === "products" && (
          <section>

            {/* SEARCH AND CATEGORY FILTER */}
            <div className="shop-toolbar">

              <div className="shop-search">
                <Search size={20} />

                <input
                  type="search"
                  placeholder="Search products..."
                  aria-label="Search products"
                  value={search}
                  onChange={(event) =>
                    setSearch(
                      event.target.value
                    )
                  }
                />
              </div>

              <select
                value={category}
                aria-label="Filter products by category"
                onChange={(event) =>
                  setCategory(
                    event.target.value
                  )
                }
              >
                {categories.map((item) => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <div
                className="customer-card"
                role="status"
              >
                <p>Loading products...</p>
              </div>
            ) : (
              <>
                {/* PRODUCT CARDS */}
                <div className="shop-product-grid">
                  {filteredProducts.map(
                    (product) => {
                      const quantityInCart =
                        cart.find(
                          (item) =>
                            item.id === product.id
                        )?.quantity || 0;

                      const available =
                        Number.isSafeInteger(
                          product.stock
                        ) &&
                        product.stock > 0 &&
                        Number.isFinite(
                          product.price
                        ) &&
                        product.price >= 0;

                      return (
                        <div
                          className="shop-product-card"
                          key={product.id}
                        >
                          <div className="shop-product-image">

                            {product.image ? (
                              <img
                                src={product.image}
                                alt={product.name}
                                loading="lazy"
                              />
                            ) : (
                              <Package size={60} />
                            )}

                          </div>

                          <div className="shop-product-details">

                            <span className="shop-category">
                              {product.category}
                            </span>

                            <h3>{product.name}</h3>

                            <h2>
                              {formatPrice(
                                product.price
                              )}
                            </h2>

                            <p>
                              {available
                                ? `${product.stock} units available`
                                : "Out of Stock"}
                            </p>

                            <button
                              type="button"
                              className="shop-primary-button"
                              disabled={
                                checkoutLocked ||
                                !available ||
                                quantityInCart >=
                                  product.stock
                              }
                              onClick={() =>
                                addToCart(product)
                              }
                            >
                              <ShoppingCart size={18} />

                              {!available
                                ? "Out of Stock"
                                : quantityInCart >=
                                    product.stock
                                  ? "Maximum Added"
                                  : "Add to Cart"}
                            </button>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>

                {filteredProducts.length === 0 && (
                  <div className="customer-card">
                    <div className="shop-empty-state">
                      <Package size={48} />

                      <h3>No products available</h3>

                      <p>
                        Try another search or category.
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* =====================================
            SHOPPING CART
            ===================================== */}

        {activeTab === "cart" && (
          <section className="customer-card">

            <h2>My Shopping Cart</h2>

            {cartItems.length === 0 ? (
              <div className="shop-empty-state">

                <ShoppingCart size={48} />

                <h3>
                  Your shopping cart is empty
                </h3>

                <button
                  type="button"
                  className="shop-primary-button"
                  onClick={() =>
                    changeTab("products")
                  }
                >
                  Continue Shopping
                </button>
              </div>
            ) : (
              <>
                {cartItems.map((item) => (
                  <div
                    className="shop-cart-item"
                    key={item.id}
                  >
                    <Package size={32} />

                    <div className="shop-cart-info">

                      <h3>{item.name}</h3>

                      <p>
                        {formatPrice(item.price)}
                      </p>

                      {(
                        item.unavailable ||
                        item.quantity >
                          Number(item.stock)
                      ) && (
                        <p className="checkout-error">
                          Stock has changed.
                        </p>
                      )}
                    </div>

                    {/* QUANTITY ADJUSTMENT */}
                    <div className="shop-quantity">

                      <button
                        type="button"
                        disabled={checkoutLocked}
                        aria-label="Decrease quantity"
                        onClick={() =>
                          changeQuantity(
                            item.id,
                            -1
                          )
                        }
                      >
                        <Minus size={16} />
                      </button>

                      <span>
                        {item.quantity}
                      </span>

                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={
                          checkoutLocked ||
                          item.unavailable ||
                          item.quantity >=
                            Number(item.stock)
                        }
                        onClick={() =>
                          changeQuantity(
                            item.id,
                            1
                          )
                        }
                      >
                        <Plus size={16} />
                      </button>
                    </div>

                    <strong>
                      {formatPrice(
                        item.price * item.quantity
                      )}
                    </strong>

                    {/* REMOVE PRODUCT */}
                    <button
                      type="button"
                      disabled={checkoutLocked}
                      aria-label={`Remove ${item.name}`}
                      onClick={() =>
                        removeFromCart(item.id)
                      }
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}

                {/* CART TOTAL */}
                <div className="shop-cart-total">

                  <h2>
                    Total: {formatPrice(cartTotal)}
                  </h2>

                  <button
                    type="button"
                    className="shop-primary-button"
                    disabled={submitting}
                    onClick={() =>
                      changeTab("checkout")
                    }
                  >
                    {checkoutAttempt
                      ? "Return to Checkout"
                      : "Proceed to Checkout"}
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {/* =====================================
            CHECKOUT PAGE
            ===================================== */}

        {activeTab === "checkout" && (
          <section className="customer-card">

            <div className="checkout-title">
              <MapPin size={26} />

              <h2>Checkout</h2>
            </div>

            <p>
              Enter your delivery details.
            </p>

            <form
              className="checkout-form"
              onSubmit={placeOrder}
            >

              {/* FULL NAME */}
              <label htmlFor="delivery-name">
                Full Name
              </label>

              <input
                id="delivery-name"
                type="text"
                name="name"
                value={delivery.name}
                onChange={handleDeliveryChange}
                autoComplete="name"
                maxLength={120}
                disabled={checkoutLocked}
                required
              />

              {/* MOBILE NUMBER */}
              <label htmlFor="delivery-phone">
                Mobile Number
              </label>

              <input
                id="delivery-phone"
                type="tel"
                name="phone"
                placeholder="Enter mobile number"
                maxLength={10}
                value={delivery.phone}
                onChange={handleDeliveryChange}
                autoComplete="tel-national"
                inputMode="numeric"
                disabled={checkoutLocked}
                required
              />

              {/* DELIVERY ADDRESS */}
              <label htmlFor="delivery-address">
                Delivery Address
              </label>

              <textarea
                id="delivery-address"
                name="address"
                placeholder="House number, street and area"
                value={delivery.address}
                onChange={handleDeliveryChange}
                autoComplete="street-address"
                maxLength={500}
                disabled={checkoutLocked}
                required
              />

              {/* CITY AND PIN CODE */}
              <div className="checkout-address-grid">

                <div>
                  <label htmlFor="delivery-city">
                    City
                  </label>

                  <input
                    id="delivery-city"
                    type="text"
                    name="city"
                    placeholder="Enter city"
                    value={delivery.city}
                    onChange={handleDeliveryChange}
                    autoComplete="address-level2"
                    maxLength={120}
                    disabled={checkoutLocked}
                    required
                  />
                </div>

                <div>
                  <label htmlFor="delivery-pincode">
                    PIN Code
                  </label>

                  <input
                    id="delivery-pincode"
                    type="text"
                    name="pincode"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Enter PIN code"
                    value={delivery.pincode}
                    onChange={handleDeliveryChange}
                    autoComplete="postal-code"
                    disabled={checkoutLocked}
                    required
                  />
                </div>
              </div>

              {/* PAYMENT METHOD */}
              <div className="checkout-payment">

                <h3>Payment Method</h3>

                <div className="checkout-payment-option">

                  <Banknote size={24} />

                  <div>
                    <strong>
                      Cash on Delivery
                    </strong>

                    <p>
                      Pay when your order arrives.
                    </p>
                  </div>

                  <CheckCircle2 size={20} />

                </div>
              </div>

              {/* ORDER SUMMARY */}
              <div className="checkout-summary">

                <h3>Order Summary</h3>

                {checkoutItems.map((item) => (
                  <div
                    className="checkout-summary-row"
                    key={item.id}
                  >
                    <span>
                      {item.name} ×{" "}
                      {item.quantity}
                    </span>

                    <strong>
                      {formatPrice(
                        item.price *
                        item.quantity
                      )}
                    </strong>
                  </div>
                ))}

                <div className="checkout-final-total">

                  <strong>Total Amount</strong>

                  <h2>
                    {formatPrice(checkoutTotal)}
                  </h2>
                </div>
              </div>

              {/* CHECKOUT ERROR */}
              {message && (
                <div
                  className="checkout-error"
                  role="alert"
                >
                  {message}
                </div>
              )}

              {/* UNCONFIRMED REQUEST MESSAGE */}
              {checkoutAttempt &&
                !submitting &&
                !message && (
                  <div
                    className="checkout-error"
                    role="status"
                  >
                    Please retry the same checkout
                    to confirm your order.
                  </div>
                )}

              {/* PLACE ORDER BUTTON */}
              <button
                type="submit"
                className="shop-primary-button"
                disabled={
                  submitting ||
                  (
                    !checkoutAttempt &&
                    cartItems.length === 0
                  )
                }
              >
                <CheckCircle2 size={20} />

                {submitting
                  ? "Placing Order..."
                  : checkoutAttempt
                    ? "Retry Order Confirmation"
                    : "Place Order"}
              </button>

              <button
                type="button"
                className="checkout-back-button"
                disabled={submitting}
                onClick={() =>
                  changeTab("cart")
                }
              >
                Back to Cart
              </button>
            </form>
          </section>
        )}

        {/* =====================================
            MY ORDERS
            ===================================== */}

        {activeTab === "orders" && (
          <section className="customer-card">

            <h2>My Orders</h2>

            <button
              type="button"
              className="report-export-button"
              onClick={refreshData}
              disabled={submitting}
            >
              <RefreshCw size={16} />

              Refresh Orders
            </button>

            {/* ORDER SUCCESS MESSAGE */}
            {success && (
              <div
                className="order-success"
                role="status"
              >
                <CheckCircle2 size={22} />

                {success}
              </div>
            )}

            {loading ? (
              <p role="status">
                Loading your orders...
              </p>
            ) : orders.length === 0 ? (
              <div className="shop-empty-state">

                <Package size={48} />

                <h3>No orders yet</h3>

                <p>
                  Your placed orders will appear here.
                </p>

                <button
                  type="button"
                  className="shop-primary-button"
                  onClick={() =>
                    changeTab("products")
                  }
                >
                  Start Shopping
                </button>
              </div>
            ) : (
              orders.map((order) => {
                const steps = [
                  "Pending",
                  "Processing",
                  "Shipped",
                  "Delivered",
                ];

                const currentStep =
                  steps.indexOf(order.status);

                return (
                  <div
                    className="customer-order-card"
                    key={order.id}
                  >

                    {/* ORDER HEADER */}
                    <div className="customer-order-header">

                      <div>
                        <h3
                          style={{
                            overflowWrap: "anywhere",
                          }}
                        >
                          {order.order_number ||
                            order.orderId ||
                            order.id}
                        </h3>

                        <p>
                          Date:{" "}
                          {formatDate(
                            order.order_date ||
                            order.date
                          )}
                        </p>
                      </div>

                      <span
                        className={`customer-order-status ${
                          order.status === "Delivered"
                            ? "delivered"
                            : order.status === "Cancelled"
                              ? "cancelled"
                              : ""
                        }`}
                      >
                        {order.status}
                      </span>
                    </div>

                    {/* ORDER ITEMS */}
                    <div className="customer-order-items">

                      {Array.isArray(order.items) &&
                        order.items.map(
                          (item, index) => (
                            <div
                              className="checkout-summary-row"
                              key={item.id ?? index}
                            >
                              <span>
                                {item.name} ×{" "}
                                {item.quantity}
                              </span>

                              <strong>
                                {formatPrice(
                                  item.price *
                                  item.quantity
                                )}
                              </strong>
                            </div>
                          )
                        )}
                    </div>

                    {/* ORDER INFORMATION */}
                    <p>
                      <strong>Total:</strong>{" "}

                      {formatPrice(
                        order.total_amount ??
                        order.total
                      )}
                    </p>

                    <p>
                      <strong>
                        Payment Method:
                      </strong>{" "}

                      {order.paymentMethod ||
                        "N/A"}
                    </p>

                    <p>
                      <strong>
                        Payment Status:
                      </strong>{" "}

                      {order.payment_status ||
                        order.payment ||
                        "Pending"}
                    </p>

                    <p>
                      <strong>
                        Delivery Address:
                      </strong>{" "}

                      {[
                        order.address,
                        order.city,
                        order.pincode,
                      ]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </p>

                    {/* ORDER TRACKING */}
                    <div className="order-tracking">

                      <h3>
                        <Truck size={20} />

                        Track Order
                      </h3>

                      {order.status === "Cancelled" ? (
                        <p className="checkout-error">
                          This order has been cancelled.
                        </p>
                      ) : (
                        <div className="tracking-steps">

                          {steps.map(
                            (step, index) => (
                              <div
                                key={step}
                                className={`tracking-step ${
                                  index <= currentStep
                                    ? "completed"
                                    : ""
                                }`}
                              >
                                <div className="tracking-circle">

                                  {index <= currentStep ? (
                                    <CheckCircle2 size={20} />
                                  ) : (
                                    index + 1
                                  )}

                                </div>

                                <span>{step}</span>
                              </div>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* =====================================
            MY PROFILE
            ===================================== */}

        {activeTab === "profile" && (
          <div className="customer-card">

            <User size={36} />

            <h2>My Profile</h2>

            <p>
              <strong>Name:</strong>{" "}
              {user?.name}
            </p>

            <p>
              <strong>Email:</strong>{" "}
              {user?.email}
            </p>

            <p>
              <strong>
                Account Type:
              </strong>{" "}

              Customer
            </p>

            <p>
              <strong>
                Total Orders:
              </strong>{" "}

              {orders.length}
            </p>

            <p>
              <strong>
                Delivered Orders:
              </strong>{" "}

              {
                orders.filter(
                  (order) =>
                    order.status === "Delivered"
                ).length
              }
            </p>
          </div>
        )}

      </main>

      {/* FOOTER */}
      <footer className="customer-footer">
        © {new Date().getFullYear()} EasyMart.
        All rights reserved.
      </footer>

    </div>
  );
}

export default CustomerDashboard;