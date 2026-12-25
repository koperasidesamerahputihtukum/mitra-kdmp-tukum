import type { DailySalesPoint } from '../lib/adminDashboard';
import { formatRupiah } from '../lib/adminDashboard';

interface SalesChartProps {
  data: DailySalesPoint[];
}

function formatCompactRupiah(amount: number): string {
  if (amount <= 0) return '0';
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1).replace('.', ',')}jt`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}rb`;
  }
  return String(Math.round(amount));
}

export function SalesChart({ data }: SalesChartProps) {
  const maxAmount = Math.max(...data.map((point) => point.totalAmount), 0);
  const hasSales = maxAmount > 0;

  return (
    <div className="sales-chart">
      <div
        className="sales-chart-bars"
        role="img"
        aria-label={
          hasSales
            ? 'Grafik penjualan 7 hari terakhir'
            : 'Belum ada transaksi penjualan pada 7 hari terakhir'
        }
      >
        {data.map((point) => {
          const heightPercent = hasSales
            ? Math.max((point.totalAmount / maxAmount) * 100, point.totalAmount > 0 ? 6 : 0)
            : 0;

          return (
            <div
              key={point.dateKey}
              className="sales-chart-col"
              title={`${point.label}: ${formatRupiah(point.totalAmount)}`}
            >
              <span className="sales-chart-amount">
                {formatCompactRupiah(point.totalAmount)}
              </span>
              <div className="sales-chart-track">
                <div
                  className={
                    point.totalAmount > 0
                      ? 'sales-chart-bar'
                      : 'sales-chart-bar sales-chart-bar--zero'
                  }
                  style={{ height: point.totalAmount > 0 ? `${heightPercent}%` : '4px' }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="sales-chart-labels">
        {data.map((point) => (
          <span key={point.dateKey} className="sales-chart-day">
            {point.label}
          </span>
        ))}
      </div>

      {!hasSales && (
        <p className="sales-chart-empty-note">
          Belum ada data penjualan pada 7 hari terakhir. Grafik akan terisi
          otomatis setelah transaksi penjualan dicatat.
        </p>
      )}
    </div>
  );
}
