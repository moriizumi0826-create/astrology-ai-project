// The API uses annual_category_aspects for both projections. A month is
// clipped at its boundaries. Keep each response intact, including gaps.
export function categoryAspectPeriods(forecast, month) {
  // Month numbers are 1–12. An empty month must not inherit the annual list.
  const periods = month == null ? undefined : forecast?.monthCategoryAspects?.[month];
  return periods ?? forecast?.annual_category_aspects ?? forecast?.annualCategoryAspects;
}

// Intersect the *transiting* planet's motion with this row's displayed dates.
// Direction changes never split or extend an aspect.
export function aspectRetrogrades({transitPlanet, startDate, endDate}, ranges) {
  if (!startDate || !endDate || startDate > endDate) return [];
  return (ranges[transitPlanet] ?? [])
    .filter(([from,to]) => from <= endDate && to >= startDate)
    .map(([from,to]) => [from < startDate ? startDate : from, to > endDate ? endDate : to]);
}
