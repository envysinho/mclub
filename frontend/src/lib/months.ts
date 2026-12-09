export function formatMonthValue(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${date.getFullYear()}-${month}`;
}

export function buildMonthOptions(): { value: string; label: string }[] {
  const currentDate = new Date();
  const currentMonth = formatMonthValue(currentDate);
  const startDate = new Date(2026, 7, 1);
  const endDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
  const firstMonth = startDate > endDate ? endDate : startDate;
  const options: { value: string; label: string }[] = [];

  for (const date = new Date(firstMonth); date <= endDate; date.setMonth(date.getMonth() + 1)) {
    const value = formatMonthValue(date);
    options.push({
      value,
      label: value === currentMonth ? `${value} · este mes` : value,
    });
  }

  return options;
}
