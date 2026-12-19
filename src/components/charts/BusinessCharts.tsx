import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTranslation } from 'react-i18next';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

export interface TimeSeriesPoint {
  date: string;
  revenue: number;
  profit?: number;
  expenses?: number;
  salesCount?: number;
}

interface RevenueProfitAreaChartProps {
  data: TimeSeriesPoint[];
  currency: string;
  height?: number;
  showProfit?: boolean;
}

const formatShortDate = (iso: string): string => {
  if (!iso || iso.length < 10) return iso;
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
};

const formatCompactNumber = (value: number): string => {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(value);
};

export const RevenueProfitAreaChart = ({
  data,
  currency,
  height = 240,
  showProfit = true,
}: RevenueProfitAreaChartProps) => {
  const { t } = useTranslation();
  const safeId = currency.replace(/[^a-zA-Z0-9]/g, '') || 'cur';

  if (data.length === 0) {
    return (
      <div
        className="w-full rounded-xl border border-dashed flex items-center justify-center"
        style={{ height, borderColor: 'var(--yambi-border)' }}
      >
        <TextSmallYambi text={t('sales')} />
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 10, right: 12, left: -8, bottom: 0 }}
        >
          <defs>
            <linearGradient id={`revGrad-${safeId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--yambi-accent)" stopOpacity={0.36} />
              <stop offset="95%" stopColor="var(--yambi-accent)" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id={`profGrad-${safeId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--yambi-accent-2)" stopOpacity={0.34} />
              <stop offset="95%" stopColor="var(--yambi-accent-2)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="var(--yambi-border)"
            opacity={0.7}
          />
          <XAxis
            dataKey="date"
            tickFormatter={formatShortDate}
            tick={{ fontSize: 11, fill: 'var(--yambi-gray)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={formatCompactNumber}
            tick={{ fontSize: 11, fill: 'var(--yambi-gray)' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
              borderRadius: '12px',
              fontSize: '12px',
              color: 'var(--yambi-text)',
              boxShadow: '0 10px 30px rgba(0,0,0,0.18)',
            }}
            labelFormatter={(label) => formatShortDate(String(label || ''))}
            formatter={(value, name) => [
              `${Number(value || 0).toLocaleString()} ${currency}`,
              name === 'revenue' ? t('revenue') : t('total_profit'),
            ]}
          />
          <Area
            type="monotone"
            dataKey="revenue"
            stroke="var(--yambi-accent)"
            strokeWidth={2.4}
            fill={`url(#revGrad-${safeId})`}
            activeDot={{ r: 5 }}
          />
          {showProfit && (
            <Area
              type="monotone"
              dataKey="profit"
              stroke="var(--yambi-accent-2)"
              strokeWidth={2.2}
              fill={`url(#profGrad-${safeId})`}
              activeDot={{ r: 4 }}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

interface RevenueVsExpensesBarChartProps {
  data: TimeSeriesPoint[];
  currency: string;
  height?: number;
}

export const RevenueVsExpensesBarChart = ({
  data,
  currency,
  height = 220,
}: RevenueVsExpensesBarChartProps) => {
  const { t } = useTranslation();

  if (data.length === 0) {
    return (
      <div
        className="w-full rounded-xl border border-dashed flex items-center justify-center"
        style={{ height, borderColor: 'var(--yambi-border)' }}
      >
        <TextSmallYambi text={t('sales')} />
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="var(--yambi-border)"
            opacity={0.7}
          />
          <XAxis
            dataKey="date"
            tickFormatter={formatShortDate}
            tick={{ fontSize: 11, fill: 'var(--yambi-gray)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={formatCompactNumber}
            tick={{ fontSize: 11, fill: 'var(--yambi-gray)' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: 'var(--yambi-like-border)', opacity: 0.35 }}
            contentStyle={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
              borderRadius: '12px',
              fontSize: '12px',
              color: 'var(--yambi-text)',
            }}
            labelFormatter={(label) => formatShortDate(String(label || ''))}
            formatter={(value, name) => [
              `${Number(value || 0).toLocaleString()} ${currency}`,
              name === 'revenue' ? t('revenue') : t('expenses'),
            ]}
          />
          <Bar
            dataKey="revenue"
            fill="var(--yambi-accent)"
            radius={[6, 6, 0, 0]}
            maxBarSize={32}
          />
          <Bar
            dataKey="expenses"
            fill="var(--yambi-accent-3)"
            radius={[6, 6, 0, 0]}
            maxBarSize={32}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export interface PaymentPieItem {
  name: string;
  value: number;
  count: number;
}

interface PaymentMethodsDonutChartProps {
  data: PaymentPieItem[];
  currency: string;
  height?: number;
}

const PIE_COLORS = [
  'var(--yambi-accent)',
  'var(--yambi-accent-2)',
  'var(--yambi-accent-3)',
  'var(--yambi-success)',
  'var(--yambi-error)',
];

export const PaymentMethodsDonutChart = ({
  data,
  currency,
  height = 200,
}: PaymentMethodsDonutChartProps) => {
  const { t } = useTranslation();

  if (data.length === 0) {
    return (
      <div
        className="w-full rounded-xl border border-dashed flex items-center justify-center"
        style={{ height, borderColor: 'var(--yambi-border)' }}
      >
        <TextSmallYambi text={t('payment_type')} />
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div style={{ width: 180, height }} className="shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={48}
              outerRadius={76}
              paddingAngle={3}
            >
              {data.map((entry, idx) => (
                <Cell
                  key={entry.name}
                  fill={PIE_COLORS[idx % PIE_COLORS.length]}
                />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
                borderRadius: '12px',
                fontSize: '12px',
                color: 'var(--yambi-text)',
              }}
              formatter={(value) => [
                `${Number(value || 0).toLocaleString()} ${currency}`,
                '',
              ]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="flex-1 w-full flex flex-col gap-2">
        {data.map((item, idx) => (
          <div
            key={item.name}
            className="flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
              />
              <YambiText
                size="small"
                weight="medium"
                text={`${item.name} (${item.count})`}
                numberLines={1}
              />
            </div>
            <YambiText
              size="small"
              bold
              className="font-mono shrink-0"
              text={`${item.value.toLocaleString()} ${currency}`}
            />
          </div>
        ))}
      </div>
    </div>
  );
};
