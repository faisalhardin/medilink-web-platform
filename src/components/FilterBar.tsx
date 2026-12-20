import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDownIcon, XMarkIcon, FunnelIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';


interface TimeRange {
  preset?: string;
  startDate?: string;
  endDate?: string;
  label?: string;
}

interface TimePreset {
  label: string;
  value: string;
  icon: string;
  startDate: () => Date | null;
  endDate: () => Date | null;
}

interface FilterOption {
  label: string;
  value: string;
}

interface FilterConfig {
  key: string;
  label: string;
  type: 'select' | 'dateRange' | 'timeRange' | 'multiSelect' | 'search' | 'number' | 'boolean';
  icon: string;
  options?: FilterOption[];
  timePresets?: TimePreset[];
  placeholder?: string;
  multiple?: boolean;
  searchable?: boolean;
}

interface FilterBarProps {
  onFiltersChange?: (filters: Record<string, any>) => void;
  defaultFilters?: TimePreset;
}

export const FilterPresetToday = {
  label: 'Today',
  value: 'today',
  icon: '📅',
  startDate: () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  },
  endDate: () => {
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    return today;
  }
}

export function FilterBar({ onFiltersChange, defaultFilters }: FilterBarProps) {
  const { t } = useTranslation();
  const [activeFilters, setActiveFilters] = useState<Record<string, any>>({});
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [dateRangeState, setDateRangeState] = useState<{
    startDate: string | null;
    endDate: string | null;
    isSelectingStart: boolean;
  }>({
    startDate: null,
    endDate: null,
    isSelectingStart: true
  });
  const filterBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (defaultFilters) {
      handleTimePresetSelect(defaultFilters as TimePreset);
      onFiltersChange?.(defaultFilters);
    }
  }, [])

  const timePresets: TimePreset[] = [
    {
      label: t('filter.lastHour'),
      value: 'last_hour',
      icon: '🕐',
      startDate: () => new Date(Date.now() - 60 * 60 * 1000),
      endDate: () => new Date()
    },
    {
      label: t('filter.today'),
      value: 'today',
      icon: '📅',
      startDate: () => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return today;
      },
      endDate: () => {
        const today = new Date();
        today.setHours(23, 59, 59, 999);
        return today;
      }
    },
    {
      label: t('filter.yesterday'),
      value: 'yesterday',
      icon: '📆',
      startDate: () => {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        yesterday.setHours(0, 0, 0, 0);
        return yesterday;
      },
      endDate: () => {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        yesterday.setHours(23, 59, 59, 999);
        return yesterday;
      }
    },
    {
      label: t('filter.last3Days'),
      value: 'last_3_days',
      icon: '📊',
      startDate: () => {
        const date = new Date();
        date.setDate(date.getDate() - 3);
        date.setHours(0, 0, 0, 0);
        return date;
      },
      endDate: () => new Date()
    },
    {
      label: t('filter.last7Days'),
      value: 'last_7_days',
      icon: '📈',
      startDate: () => {
        const date = new Date();
        date.setDate(date.getDate() - 7);
        date.setHours(0, 0, 0, 0);
        return date;
      },
      endDate: () => new Date()
    },
    {
      label: t('filter.last30Days'),
      value: 'last_30_days',
      icon: '📉',
      startDate: () => {
        const date = new Date();
        date.setDate(date.getDate() - 30);
        date.setHours(0, 0, 0, 0);
        return date;
      },
      endDate: () => new Date()
    },
  ];

  const filterConfigs: FilterConfig[]  = [
    {
      key: 'timeRange',
      label: t('filter.timeRange'),
      type: 'timeRange',
      icon: '🕒',
      timePresets
    },
  ];

  // Close dropdown when clicking outside
  useEffect(() => {
    // const handleClickOutside = (event: MouseEvent) => {
    //   if (filterBarRef.current && !filterBarRef.current.contains(event.target as Node)) {
    //     setOpenDropdown(null);
    //   }
    // };

    // if (openDropdown) {
    //   document.addEventListener('mousedown', handleClickOutside);
    // }

    // return () => {
    //   document.removeEventListener('mousedown', handleClickOutside);
    // };
  }, [openDropdown]);

  const handleTimePresetSelect = (preset: TimePreset) => {
    const startDateValue = preset.startDate();
    const endDateValue = preset.endDate();
    
    if (!startDateValue || !endDateValue) {
      return;
    }
    
    // Format dates consistently for storage
    const formatDateForStorage = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    
    const timeRange: TimeRange = {
      preset: preset.value,
      startDate: formatDateForStorage(startDateValue),
      endDate: formatDateForStorage(endDateValue),
      label: preset.label
    };

    handleFilterChange('timeRange', timeRange);
  };

  const handleCalendarDateClick = (selectedDate: string) => {
    if (dateRangeState.isSelectingStart) {
      // First click: Set start date and wait for end date
      setDateRangeState(prev => ({
        ...prev,
        startDate: selectedDate,
        isSelectingStart: false
      }));
    } else {
      // Second click: Set end date and complete the range
      const startDate = new Date(dateRangeState.startDate!);
      const endDate = new Date(selectedDate);
      
      // Ensure start date is before end date
      const [rangeStart, rangeEnd] = startDate.getTime() < endDate.getTime()
        ? [startDate, endDate]
        : [endDate, startDate];
      
      const finalRange: TimeRange = {
        startDate: formatDateForStorage(rangeStart),
        endDate: formatDateForStorage(rangeEnd),
        preset: undefined,
        label: `${formatDateForStorage(rangeStart)} to ${formatDateForStorage(rangeEnd)}`
      };
      
      // Apply the filter and close dropdown
      setActiveFilters(prev => ({ ...prev, timeRange: finalRange }));
      onFiltersChange?.({ ...activeFilters, timeRange: finalRange });
      setOpenDropdown(null);
      
      // Reset state for next selection
      setDateRangeState({
        startDate: null,
        endDate: null,
        isSelectingStart: true
      });
    }
  };


  const handleFilterChange = (key: string, value: any) => {
    const newFilters = { ...activeFilters, [key]: value };
    setActiveFilters(newFilters);
    onFiltersChange?.(newFilters);
    setOpenDropdown(null);
  };

  const clearAllFilters = () => {
    if (defaultFilters) {
      handleTimePresetSelect(defaultFilters as TimePreset);
      return;
    }
    setActiveFilters({});
    onFiltersChange?.({});
  };

  const toggleDropdown = (key: string) => {
    setOpenDropdown(openDropdown === key ? null : key);
  };

  const formatDateForStorage = (date: Date) => {
    // Format date for storage/API - use local date but in ISO format
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Calendar component for date range selection
  const CalendarComponent = () => {
    const [currentMonth, setCurrentMonth] = useState(new Date());
    
    const getDaysInMonth = (date: Date) => {
      const year = date.getFullYear();
      const month = date.getMonth();
      const firstDay = new Date(year, month, 1);
      const lastDay = new Date(year, month + 1, 0);
      const daysInMonth = lastDay.getDate();
      const startingDayOfWeek = firstDay.getDay();
      
      const days = [];
      
      // Add empty cells for days before the first day of the month
      for (let i = 0; i < startingDayOfWeek; i++) {
        days.push(null);
      }
      
      // Add days of the month
      for (let day = 1; day <= daysInMonth; day++) {
        days.push(day);
      }
      
      return days;
    };

    const formatDateForComparison = (date: Date) => {
      // Create date in local timezone to avoid timezone shifts
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const normalizeDateForComparison = (dateStr: string) => {
      // Handle both formats: "2024-01-15" and "2024-01-15T00:00:00+07:00"
      return dateStr.split('T')[0];
    };


    const isDateSelected = (day: number) => {
      if (!day) return false;
      const dateStr = formatDateForComparison(new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day));
      
      // Check activeFilters first (for when calendar is reopened)
      const activeTimeRange = activeFilters.timeRange;
      if (activeTimeRange?.startDate && activeTimeRange?.endDate) {
        return normalizeDateForComparison(activeTimeRange.startDate) === dateStr || 
               normalizeDateForComparison(activeTimeRange.endDate) === dateStr;
      }
      
      // Check dateRangeState (for during selection)
      return dateRangeState.startDate === dateStr || dateRangeState.endDate === dateStr;
    };


    const getRangePosition = (day: number) => {
      if (!day) return null;
      const dateStr = formatDateForComparison(new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day));
      const currentDate = new Date(dateStr);
      
      // Check activeFilters first
      const activeTimeRange = activeFilters.timeRange;
      if (activeTimeRange?.startDate && activeTimeRange?.endDate) {
        const startDate = new Date(activeTimeRange.startDate);
        const endDate = new Date(activeTimeRange.endDate);
        
        if (currentDate >= startDate && currentDate <= endDate) {
          if (normalizeDateForComparison(activeTimeRange.startDate) === dateStr) return 'start';
          if (normalizeDateForComparison(activeTimeRange.endDate) === dateStr) return 'end';
          return 'middle';
        }
      }
      
      // Check dateRangeState
      if (dateRangeState.startDate && dateRangeState.endDate) {
        const startDate = new Date(dateRangeState.startDate);
        const endDate = new Date(dateRangeState.endDate);
        
        if (currentDate >= startDate && currentDate <= endDate) {
          if (dateStr === dateRangeState.startDate) return 'start';
          if (dateStr === dateRangeState.endDate) return 'end';
          return 'middle';
        }
      }
      
      return null;
    };

    const handleDateClick = (day: number) => {
      if (!day) return;
      const dateStr = formatDateForComparison(new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day));
      handleCalendarDateClick(dateStr);
    };

    const navigateMonth = (direction: 'prev' | 'next') => {
      setCurrentMonth(prev => {
        const newMonth = new Date(prev);
        if (direction === 'prev') {
          newMonth.setMonth(prev.getMonth() - 1);
        } else {
          newMonth.setMonth(prev.getMonth() + 1);
        }
        return newMonth;
      });
    };

    const days = getDaysInMonth(currentMonth);
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    return (
      <div className="w-full">
        {/* Calendar Header */}
        <div className="flex items-center justify-between mb-4 sm:mb-4">
          <button
            onClick={() => navigateMonth('prev')}
            className="p-1 hover:bg-gray-100 rounded"
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
          <h3 className="text-xs sm:text-sm font-medium">
            {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
          </h3>
          <button
            onClick={() => navigateMonth('next')}
            className="p-1 hover:bg-gray-100 rounded"
          >
            <ChevronRightIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Day Headers */}
        <div className="grid grid-cols-7 gap-1 mb-2">
          {dayNames.map(day => (
            <div key={day} className="text-xs sm:text-xs text-gray-500 text-center py-1 sm:py-1">
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Days */}
        <div className="grid grid-cols-7 gap-1 sm:gap-0">
          {days.map((day, index) => (
            <button
              key={index}
              onClick={() => handleDateClick(day || 0)}
              disabled={!day}
              className={`
                h-12 sm:h-8 w-full text-sm sm:text-xs transition-colors relative
                ${!day ? 'invisible' : ''}
                ${(() => {
                  const rangePosition = getRangePosition(day || 0);
                  const isSelected = isDateSelected(day || 0);
                  let selectedStyle = '';
                  if (isSelected) {
                    selectedStyle = 'bg-blue-500 text-white font-medium z-10';
                  } 
                  if (rangePosition === 'start') {
                    return `${selectedStyle} rounded-none`;
                  }
                  if (rangePosition === 'end') {
                    return `${selectedStyle}  rounded-none`;
                  } else if (rangePosition === 'middle') {
                    return 'bg-blue-100 text-blue-700 rounded-l-none rounded-r-none';
                  } else {
                    return 'hover:bg-gray-100 text-gray-700';
                  }
                })()}
                ${!dateRangeState.isSelectingStart && day && dateRangeState.startDate
                  ? 'hover:bg-blue-50'
                  : ''
                }
              `}
            >
              {day}
            </button>
          ))}
        </div>

      </div>
    );
  };

  const formatFilterValue = (key: string, value: any) => {
    if (key === 'timeRange' && value) {
      return value.label || 'Custom range';
    }
    return value;
  };

  const selectedRangeLabel =
    (activeFilters.timeRange && formatFilterValue('timeRange', activeFilters.timeRange)) ||
    t('filter.timeRange');

  return (
    <div ref={filterBarRef} className="relative w-full min-w-0 rounded-xl border border-[#D7E3F4] bg-white">
      <div className="flex items-center justify-between gap-2 px-2 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          {filterConfigs.map((config) => (
            <div key={config.key} className="relative min-w-0">
              <button
                type="button"
                onClick={() => toggleDropdown(config.key)}
                aria-expanded={openDropdown === config.key}
                aria-haspopup="listbox"
                className={`
                  inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] font-semibold transition-all duration-200
                  focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20
                  ${activeFilters[config.key]
                    ? 'border-[#D7E3F4] bg-[#E8F1FF] text-[#0B57D0]'
                    : 'border-[#D7E3F4] bg-white text-[#3D4F6F] hover:bg-[#F7FAFF]'
                  }
                  ${openDropdown === config.key ? 'border-[#0B57D0]' : ''}
                `}
              >
                <FunnelIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{selectedRangeLabel}</span>
                <ChevronDownIcon className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                  openDropdown === config.key ? 'rotate-180' : ''
                }`} />
              </button>

              {openDropdown === config.key && (
                <div className="fixed inset-0 z-50 overflow-y-auto bg-white sm:absolute sm:inset-auto sm:left-0 sm:top-full sm:mt-1.5 sm:w-96 sm:rounded-xl sm:border sm:border-[#D7E3F4] sm:shadow-[0_12px_28px_rgba(13,27,42,0.14)]">
                  <div className="flex justify-end p-4 pb-0 sm:hidden">
                    <button
                      type="button"
                      onClick={() => toggleDropdown(config.key)}
                      className="rounded-full p-2 transition-colors hover:bg-[#F7FAFF] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20"
                      aria-label={t('common.close')}
                    >
                      <XMarkIcon className="h-5 w-5 text-[#5C6B80]" />
                    </button>
                  </div>
                  <div className="p-4">
                    {config.type === 'timeRange' ? (
                      <div className="space-y-4">
                        <CalendarComponent />
                        <div className="border-t border-[#E6EEF8] pt-3">
                          <div className="mb-2 text-xs text-[#5C6B80]">{t('filter.quickSelect')}</div>
                          <div className="flex flex-wrap gap-1">
                            {timePresets.map((preset) => (
                              <button
                                key={preset.value}
                                type="button"
                                onClick={() => handleTimePresetSelect(preset)}
                                className={`rounded-full px-2 py-1 text-xs transition-colors focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20 ${
                                  activeFilters.timeRange?.preset === preset.value
                                    ? 'bg-[#E8F1FF] font-semibold text-[#0B57D0]'
                                    : 'bg-[#F4F8FF] text-[#3D4F6F] hover:bg-[#E8F1FF]'
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {config.options?.map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => handleFilterChange(config.key, option.value)}
                            className={`
                              w-full rounded-md px-3 py-2 text-left text-xs transition-colors duration-150 sm:text-sm
                              ${activeFilters[config.key] === option.value
                                ? 'bg-[#E8F1FF] text-[#0B57D0]'
                                : 'text-[#3D4F6F] hover:bg-[#F7FAFF]'
                              }
                            `}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={clearAllFilters}
          className="inline-flex min-h-8 shrink-0 items-center rounded-full px-2.5 py-1 text-[13px] font-medium text-[#3D4F6F] transition-colors duration-150 hover:bg-[#F7FAFF] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20"
        >
          {t('filter.clear')}
        </button>
      </div>
    </div>
  );
}

export default FilterBar;
