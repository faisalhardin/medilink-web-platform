import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowsPointingInIcon,
  ArrowsPointingOutIcon,
} from '@heroicons/react/24/outline';
import { format, parseISO } from 'date-fns';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getProductStatistics } from '@requests/productStatistics';
import {
  Granularity,
  ProductStatisticsResponse,
} from '@models/productStatistics';
import { formatPrice } from '@utils/common';
import {
  buildStatisticsTimeRange,
  dateToInputValue,
  daysBetweenInclusive,
  exceedsMaxRangeDays,
  getDefault7DayRange,
  isEndBeforeOrEqualStart,
  mergeEndDateInput,
  mergeStartDateInput,
  mergeTimeInput,
  timeToInputValue,
} from '@utils/productStatisticsTime';

const MAX_RANGE_DAYS = 31;
const HOUR_GRANULARITY_MAX_DAYS = 3;

const fieldClass =
  'h-9 rounded-full border border-[#D7E3F4] bg-white px-3 text-sm text-[#0D1B2A] outline-none focus:border-[#0B57D0] focus:ring-4 focus:ring-[#0B57D0]/15';
const primaryButton =
  'h-9 shrink-0 rounded-full bg-[#0B57D0] px-4 text-sm font-semibold text-white hover:bg-[#0847B0] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/25 disabled:opacity-50';

const GRANULARITY_OPTIONS: Granularity[] = ['hour', 'day', 'week'];

type ChartPoint = {
  label: string;
  revenue: number;
  quantity: number;
};

function formatAxisLabel(periodStart: string, granularity: Granularity): string {
  const date = parseISO(periodStart);
  if (granularity === 'hour') return format(date, 'HH:mm');
  if (granularity === 'week') return format(date, 'MMM d');
  return format(date, 'MMM d');
}

function SummaryRow({
  totalRevenue,
  totalQuantity,
  topProductName,
  topProductRevenue,
}: {
  totalRevenue: number;
  totalQuantity: number;
  topProductName?: string;
  topProductRevenue?: number;
}) {
  const { t } = useTranslation();
  return (
    <dl className="grid grid-cols-2 gap-4 border-b border-[#E6EEF8] py-4 sm:grid-cols-3">
      <div>
        <dt className="text-[13px] text-[#5C6B80]">{t('institution.statsRevenue')}</dt>
        <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[#0D1B2A]">
          {formatPrice(totalRevenue)}
        </dd>
      </div>
      <div>
        <dt className="text-[13px] text-[#5C6B80]">{t('institution.statsQuantity')}</dt>
        <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[#0D1B2A]">{totalQuantity}</dd>
      </div>
      <div className="col-span-2 sm:col-span-1">
        <dt className="text-[13px] text-[#5C6B80]">{t('institution.statsTopProduct')}</dt>
        <dd className="mt-1 truncate text-[15px] font-semibold text-[#0D1B2A]">
          {topProductName ?? '—'}
        </dd>
        {topProductRevenue != null && (
          <dd className="text-[13px] tabular-nums text-[#5C6B80]">{formatPrice(topProductRevenue)}</dd>
        )}
      </div>
    </dl>
  );
}

function GranularityToggle({
  granularity,
  hourGranularityDisabled,
  onChange,
}: {
  granularity: Granularity;
  hourGranularityDisabled: boolean;
  onChange: (g: Granularity) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="inline-flex rounded-full bg-[#F4F8FF] p-1" role="group" aria-label={t('institution.statsGranularity')}>
      {GRANULARITY_OPTIONS.map((value) => {
        const disabled = value === 'hour' && hourGranularityDisabled;
        const active = granularity === value;
        return (
          <button
            key={value}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onChange(value)}
            className={`h-8 rounded-full px-3 text-[13px] font-semibold outline-none focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20 ${
              active ? 'bg-white text-[#0D1B2A] shadow-sm' : 'text-[#5C6B80] hover:text-[#0D1B2A]'
            } ${disabled ? 'cursor-not-allowed opacity-40' : ''}`}
          >
            {t(`institution.statsGranularity_${value}`)}
          </button>
        );
      })}
    </div>
  );
}

function StatisticsChart({
  chartData,
  expanded,
}: {
  chartData: ChartPoint[];
  expanded: boolean;
}) {
  const { t } = useTranslation();
  const revenueLabel = t('institution.statsRevenue');
  const quantityLabel = t('institution.statsQuantity');
  return (
    <ResponsiveContainer width="100%" height={expanded ? 360 : 280}>
      <ComposedChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E6EEF8" />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: '#5C6B80' }}
          interval="preserveStartEnd"
        />
        <YAxis
          yAxisId="revenue"
          tick={{ fontSize: 11, fill: '#5C6B80' }}
          tickFormatter={(v) => formatPrice(v)}
          width={90}
        />
        <YAxis
          yAxisId="quantity"
          orientation="right"
          tick={{ fontSize: 11, fill: '#5C6B80' }}
        />
        <Tooltip
          formatter={(value, name, entry) => {
            const num = typeof value === 'number' ? value : Number(value);
            const isRevenue =
              entry?.dataKey === 'revenue' ||
              String(name) === revenueLabel;
            return isRevenue ? formatPrice(num) : num;
          }}
          labelStyle={{ color: '#0D1B2A' }}
          contentStyle={{
            borderRadius: '16px',
            border: '1px solid #D7E3F4',
            fontSize: '12px',
          }}
        />
        <Legend wrapperStyle={{ fontSize: '12px', color: '#3D4F6F' }} />
        <Bar
          yAxisId="revenue"
          dataKey="revenue"
          name={revenueLabel}
          fill="#0B57D0"
          radius={[4, 4, 0, 0]}
          maxBarSize={48}
        />
        <Line
          yAxisId="quantity"
          type="monotone"
          dataKey="quantity"
          name={quantityLabel}
          stroke="#0D1B2A"
          strokeWidth={2}
          dot={{ r: 3 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

const ProductOrderStatistics = () => {
  const { t } = useTranslation();
  const defaultRange = useMemo(() => getDefault7DayRange(), []);
  const [expanded, setExpanded] = useState(false);
  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [granularity, setGranularity] = useState<Granularity>('day');
  const [appliedStart, setAppliedStart] = useState(defaultRange.start);
  const [appliedEnd, setAppliedEnd] = useState(defaultRange.end);
  const [appliedGranularity, setAppliedGranularity] = useState<Granularity>('day');
  const [data, setData] = useState<ProductStatisticsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const queryRange = expanded
    ? { start: appliedStart, end: appliedEnd }
    : defaultRange;
  const queryGranularity: Granularity = expanded ? appliedGranularity : 'day';

  const draftRangeDays = daysBetweenInclusive(startDate, endDate);
  const hourGranularityDisabled = draftRangeDays > HOUR_GRANULARITY_MAX_DAYS;

  const draftRangeError = isEndBeforeOrEqualStart(startDate, endDate)
    ? t('institution.statsEndAfterStart')
    : exceedsMaxRangeDays(startDate, endDate, MAX_RANGE_DAYS)
      ? t('institution.statsMaxRange', { days: MAX_RANGE_DAYS })
      : null;

  const isDirty =
    expanded &&
    (startDate.getTime() !== appliedStart.getTime() ||
      endDate.getTime() !== appliedEnd.getTime() ||
      granularity !== appliedGranularity);

  const fetchStatistics = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const { startTime, endTime } = buildStatisticsTimeRange(
      queryRange.start,
      queryRange.end
    );
    const result = await getProductStatistics(
      startTime,
      endTime,
      queryGranularity
    );
    if (!result) {
      setError(t('institution.statsLoadFailed'));
      setData(null);
    } else {
      setData(result);
    }
    setIsLoading(false);
  }, [queryRange.start, queryRange.end, queryGranularity, t]);

  useEffect(() => {
    fetchStatistics();
  }, [fetchStatistics]);

  useEffect(() => {
    if (expanded && hourGranularityDisabled && granularity === 'hour') {
      setGranularity('day');
    }
  }, [expanded, hourGranularityDisabled, granularity]);

  const chartData = useMemo<ChartPoint[]>(
    () =>
      (data?.buckets ?? []).map((bucket) => ({
        label: formatAxisLabel(bucket.period_start, queryGranularity),
        revenue: bucket.total_revenue,
        quantity: bucket.total_quantity,
      })),
    [data?.buckets, queryGranularity]
  );

  const isEmpty =
    !isLoading &&
    !error &&
    (data?.buckets.length === 0 || data?.summary.total_quantity === 0);

  const topProduct = data?.summary.top_products_by_revenue[0];

  const handleStartDateChange = (value: string) => {
    const nextStart = mergeStartDateInput(startDate, value);
    setStartDate(nextStart);
    if (nextStart > endDate) {
      setEndDate(mergeEndDateInput(endDate, value));
    }
  };

  const handleEndDateChange = (value: string) => {
    const nextEnd = mergeEndDateInput(endDate, value);
    if (nextEnd < startDate) {
      setStartDate(mergeStartDateInput(startDate, value));
    }
    setEndDate(nextEnd);
  };

  const handleStartTimeChange = (value: string) => {
    setStartDate(mergeTimeInput(startDate, value));
  };

  const handleEndTimeChange = (value: string) => {
    setEndDate(mergeTimeInput(endDate, value));
  };

  const handleToggleExpanded = () => {
    setExpanded((prev) => {
      const next = !prev;
      if (next) {
        setStartDate(appliedStart);
        setEndDate(appliedEnd);
        setGranularity(appliedGranularity);
      }
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftRangeError) return;
    setAppliedStart(startDate);
    setAppliedEnd(endDate);
    setAppliedGranularity(granularity);
  };

  return (
    <div className="w-full">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0D1B2A]">
            {t('institution.statsTitle')}
          </h2>
          <p className="mt-1 text-[13px] text-[#5C6B80]">
            {expanded ? t('institution.statsCustomRange') : t('institution.statsLast7Days')}
          </p>
        </div>
        <button
          type="button"
          onClick={handleToggleExpanded}
          className="shrink-0 rounded-full p-2 text-[#5C6B80] transition-colors hover:bg-[#F4F8FF] hover:text-[#0D1B2A] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20"
          aria-expanded={expanded}
          aria-label={expanded ? t('institution.statsCollapse') : t('institution.statsExpand')}
          title={expanded ? t('institution.statsCollapse') : t('institution.statsExpand')}
        >
          {expanded ? (
            <ArrowsPointingInIcon className="h-5 w-5" aria-hidden="true" />
          ) : (
            <ArrowsPointingOutIcon className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {!expanded && data && !isLoading && !error && !isEmpty && (
        <SummaryRow
          totalRevenue={data.summary.total_revenue}
          totalQuantity={data.summary.total_quantity}
          topProductName={topProduct?.name}
          topProductRevenue={topProduct?.total_revenue}
        />
      )}

      {expanded && (
        <form
          onSubmit={handleSubmit}
          className="mt-4 flex flex-wrap items-end gap-4 border-b border-[#E6EEF8] pb-4"
        >
          <label className="flex flex-col gap-1 text-[13px] font-medium text-[#3D4F6F]">
            {t('institution.statsFrom')}
            <div className="flex gap-2">
              <input
                type="date"
                value={dateToInputValue(startDate)}
                onChange={(e) => handleStartDateChange(e.target.value)}
                className={fieldClass}
              />
              <input
                type="time"
                value={timeToInputValue(startDate)}
                onChange={(e) => handleStartTimeChange(e.target.value)}
                className={fieldClass}
              />
            </div>
          </label>
          <label className="flex flex-col gap-1 text-[13px] font-medium text-[#3D4F6F]">
            {t('institution.statsTo')}
            <div className="flex gap-2">
              <input
                type="date"
                value={dateToInputValue(endDate)}
                onChange={(e) => handleEndDateChange(e.target.value)}
                className={fieldClass}
              />
              <input
                type="time"
                value={timeToInputValue(endDate)}
                onChange={(e) => handleEndTimeChange(e.target.value)}
                className={fieldClass}
              />
            </div>
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-[13px] font-medium text-[#3D4F6F]">{t('institution.statsGranularity')}</span>
            <GranularityToggle
              granularity={granularity}
              hourGranularityDisabled={hourGranularityDisabled}
              onChange={setGranularity}
            />
          </div>
          {isDirty && (
            <div className="flex flex-col gap-1">
              {draftRangeError && (
                <p className="text-[13px] text-[#9B2C2C]">{draftRangeError}</p>
              )}
              <button type="submit" disabled={!!draftRangeError} className={primaryButton}>
                {t('institution.statsApply')}
              </button>
            </div>
          )}
        </form>
      )}

      {expanded && data && !isLoading && !error && (
        <SummaryRow
          totalRevenue={data.summary.total_revenue}
          totalQuantity={data.summary.total_quantity}
          topProductName={topProduct?.name}
          topProductRevenue={topProduct?.total_revenue}
        />
      )}

      <div className={expanded ? 'pt-2' : 'pt-3'}>
        {isLoading && (
          <div className="flex items-center justify-center py-16" aria-busy="true">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0B57D0] border-t-transparent" />
          </div>
        )}

        {!isLoading && error && (
          <p className="rounded-2xl bg-[#FDECEC] px-4 py-3 text-sm text-[#9B2C2C]">{error}</p>
        )}

        {!isLoading && !error && isEmpty && (
          <div className="rounded-[28px] border border-dashed border-[#D7E3F4] px-6 py-16 text-center text-[15px] text-[#5C6B80]">
            {t('institution.statsEmpty')}
          </div>
        )}

        {!isLoading && !error && !isEmpty && chartData.length > 0 && (
          <StatisticsChart chartData={chartData} expanded={expanded} />
        )}
      </div>
    </div>
  );
};

export default ProductOrderStatistics;
