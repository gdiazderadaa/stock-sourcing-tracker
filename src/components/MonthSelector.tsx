import { useState, useEffect } from 'react';

interface MonthSelectorProps {
  selectedMonth: string | null;
  onMonthChange: (month: string | null) => void;
}

export default function MonthSelector({ selectedMonth, onMonthChange }: MonthSelectorProps) {
  const [months, setMonths] = useState<Array<{ value: string; label: string }>>([]);

  useEffect(() => {
    const generateMonths = () => {
      const monthOptions: Array<{ value: string; label: string }> = [];
      const now = new Date();

      for (let i = 0; i < 24; i++) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const value = date.toISOString().slice(0, 7);
        const label = date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
        monthOptions.push({ value, label });
      }

      setMonths(monthOptions);
    };

    generateMonths();
  }, []);

  return (
    <div className="flex items-center gap-2">
      <label htmlFor="month-selector" className="text-sm font-medium text-gray-700">
        Period:
      </label>
      <select
        id="month-selector"
        value={selectedMonth || 'all'}
        onChange={(e) => onMonthChange(e.target.value === 'all' ? null : e.target.value)}
        className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
      >
        <option value="all">All Time</option>
        {months.map((month) => (
          <option key={month.value} value={month.value}>
            {month.label}
          </option>
        ))}
      </select>
    </div>
  );
}
