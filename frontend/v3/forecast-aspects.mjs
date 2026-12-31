// The API uses annual_category_aspects for both projections. A month is
// clipped at its boundaries. Keep each response intact, including gaps.
export function categoryAspectPeriods(forecast, month) {
  // Month numbers are 1–12. An empty month must not inherit the annual list.
  const periods = month == null ? undefined : forecast?.monthCategoryAspects?.[month];
  return periods ?? forecast?.annual_category_aspects ?? forecast?.annualCategoryAspects;
}
