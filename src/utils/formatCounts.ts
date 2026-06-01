export const formatCompactCount = (value: number) => {
  const safeValue = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

  if (safeValue <= 500) return safeValue.toString();
  if (safeValue < 1000) return "1k";

  const units = [
    { value: 1_000_000_000_000, suffix: "T" },
    { value: 1_000_000_000, suffix: "B" },
    { value: 1_000_000, suffix: "M" },
    { value: 1_000, suffix: "k" }
  ];

  const unit = units.find((item) => safeValue >= item.value);
  if (!unit) return safeValue.toString();

  const compact = safeValue / unit.value;
  const rounded = compact >= 100 ? Math.floor(compact) : Math.floor(compact * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}${unit.suffix}`;
};
