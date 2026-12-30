export function calculateNextDate(date, annual = false) {
  const [year, month, day] = date.split('-').map(Number);

  const now = new Date();

  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  function buildDate(targetYear) {
    const lastDay = new Date(
      targetYear,
      month,
      0
    ).getDate();

    return new Date(
      targetYear,
      month - 1,
      Math.min(day, lastDay)
    );
  }

  let nextDate = buildDate(year);

  if (annual) {
    nextDate = buildDate(
      Math.max(year, today.getFullYear())
    );

    if (nextDate < today) {
      nextDate = buildDate(
        nextDate.getFullYear() + 1
      );
    }
  }

  const toUTC = value => Date.UTC(
    value.getFullYear(),
    value.getMonth(),
    value.getDate()
  );

  const daysRemaining = Math.round(
    (toUTC(nextDate) - toUTC(today)) / 86400000
  );

  return {
    nextDate,
    daysRemaining,
    isToday: daysRemaining === 0,
    isPast: daysRemaining < 0
  };
}