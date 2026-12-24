
import { TrendingUp, TrendingDown } from "lucide-react";

function StatCard({
  title,
  value,
  change,
  positive = true,
  icon: Icon,
  description,
}) {
  return (
    <div className="stat-card">
      <div className="stat-card-top">
        <div className="stat-card-title">{title}</div>

        <div className="stat-card-icon">
          {Icon && <Icon size={21} />}
        </div>
      </div>

      <h2 className="stat-card-value">{value}</h2>

      <div className="stat-card-footer">
        <span
          className={`stat-change ${
            positive ? "positive" : "negative"
          }`}
        >
          {positive ? (
            <TrendingUp size={15} />
          ) : (
            <TrendingDown size={15} />
          )}

          {change}
        </span>

        <span className="stat-description">
          {description || "vs. previous period"}
        </span>
      </div>
    </div>
  );
}

export default StatCard;
