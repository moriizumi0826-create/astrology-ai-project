// The API uses annual_category_aspects for both projections. A month is
// clipped at its boundaries. Keep each response intact, including gaps.
export function categoryAspectPeriods(forecast, month) {
  // Month numbers are 1–12. An empty month must not inherit the annual list.
  const periods = month == null ? undefined : forecast?.monthCategoryAspects?.[month];
  return periods ?? forecast?.annual_category_aspects ?? forecast?.annualCategoryAspects;
}

// Genre copy belongs to direct motion. During retrograde use the authored
// transit reading for those days, even if the aspect started in direct motion.
export function motionReadings(periods, directText, canRead = true) {
  if (!Array.isArray(periods)) return [];
  const direct = directText?.trim();
  return periods.map(({start_date, end_date, retrograde, description}) => ({
    startDate: start_date,
    endDate: end_date,
    retrograde,
    text: !canRead ? "" : !retrograde && direct && direct !== "-" ? direct : description,
  }));
}
