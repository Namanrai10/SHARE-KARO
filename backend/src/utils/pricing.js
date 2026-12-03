function calculateQuote({ startDate, endDate, rentPerDay, deposit }) {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  const days = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
  const rent = Number((days * Number(rentPerDay)).toFixed(2));
  const feePercent = Math.min(Math.max(Number(process.env.PLATFORM_FEE_PERCENT) || 5, 0), 25);
  const platformFee = Number((rent * feePercent / 100).toFixed(2));
  const itemDeposit = Number(deposit);
  const total = Number((rent + platformFee + itemDeposit).toFixed(2));
  return { days, rent, platformFee, deposit: itemDeposit, total, feePercent };
}

module.exports = { calculateQuote };
