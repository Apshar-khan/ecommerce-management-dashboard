
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
  Boxes,
  Store,
  ChevronRight,
  BarChart3,
  Headphones,
  Sparkles,
} from "lucide-react";

const menuItems = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Products", icon: Package },
  { label: "Orders", icon: ShoppingCart },
  { label: "Customers", icon: Users },
  { label: "Inventory", icon: Boxes },
  { label: "Reports", icon: BarChart3 },
];

function Sidebar({ activePage, setActivePage, mobileMenuOpen }) {
  return (
    <aside
      className={`sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
      {/* Brand */}
      <div className="sidebar-brand">
        <div className="brand-icon">
          <Store size={22} />
        </div>

        <div>
          <h2>EasyMart</h2>
          <span className="brand-caption">STORE MANAGEMENT</span>
        </div>
      </div>

      {/* Navigation */}
      <p className="sidebar-label">MAIN MENU</p>

      <nav className="sidebar-nav">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.label;

          return (
            <button
              type="button"
              key={item.label}
              className={`nav-item ${active ? "active" : ""}`}
              onClick={() => setActivePage(item.label)}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={19} />

              <span>{item.label}</span>

              {active && (
                <ChevronRight size={16} className="nav-arrow" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Sidebar bottom */}
      <div className="sidebar-bottom">
        {/* Help card */}
        <div className="sidebar-help">
          <div className="sidebar-help-icon">
            <Headphones size={19} />
          </div>

          <div className="sidebar-help-content">
            <strong>Need assistance?</strong>
            <p>We're here to help you.</p>
          </div>

          <a
            className="sidebar-help-button"
            href="mailto:support@shopsphere.com"
          >
            Contact Support
          </a>
        </div>

        {/* AI Assistant profile */}
        <div className="sidebar-profile">
          <div className="profile-avatar">
            <Sparkles size={19} />
          </div>

          <div className="profile-info">
            <strong>Net AI Assistant</strong>
            <span>Smart Store Assistant</span>
          </div>

          <span
            className="profile-status"
            title="Assistant"
            aria-label="Assistant"
          />
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
