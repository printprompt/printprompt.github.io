// PrintPrompt web — stima di tempi e prezzo: le stesse formule dell'app (model/Estimator.kt).
export const PRICING = { SETUP_FEE: 2, COMMISSION: 0.12, SHIPPING_ITALY: 7, QUEUE_DAYS: 1, MARGIN_DAYS: 1, COURIER_DAYS: 2, PRINT_HOURS_PER_DAY: 20 };
export const DENSITY = { "PLA": 1.24, "PETG": 1.27, "ABS": 1.04, "ASA": 1.07, "TPU": 1.21, "PC": 1.20, "PA": 1.14, "PLA-CF": 1.29, "PETG-CF": 1.30, "PA-CF": 1.20,
  "Resina standard": 1.10, "Resina ABS-like": 1.10, "Resina lavabile in acqua": 1.10 };
export const MATERIALS = {
  FDM: ["PLA", "PETG", "TPU", "ABS", "ASA", "PC", "PA", "PLA-CF", "PETG-CF", "PA-CF"],
  RESIN: ["Resina standard", "Resina ABS-like", "Resina lavabile in acqua"],
};
MATERIALS.ALL = [...MATERIALS.FDM, ...MATERIALS.RESIN];
export const PARAMS = { shell: 0.30, infill: 0.15, support: 0.10, setupMinutes: 6 };

/** model: riga di printer_models (est_flow_mm3s, est_z_speed_mm_h, technology). */
export function estimate(model, volumeCm3, heightMm, material, p = PARAMS) {
  const resin = model?.technology === "Resina";
  const rho = DENSITY[material] ?? (resin ? 1.10 : 1.24);
  if (resin) {
    const vz = model?.est_z_speed_mm_h;
    if (!vz) return null;
    const v = volumeCm3 * (1 + p.support);
    return { grams: v * rho, minutes: (heightMm / vz) * 60 + p.setupMinutes };
  }
  const flow = model?.est_flow_mm3s;
  if (!flow) return null;
  const v = volumeCm3 * (p.shell + (1 - p.shell) * p.infill) * (1 + p.support);
  return { grams: v * rho, minutes: (v * 1000) / flow / 60 + p.setupMinutes };
}

/** Quota di pareti piene dal file (StlMath.shellFraction): superficie × 1,2 mm / volume, tra 5% e 100%. */
export const shellFraction = (cm3, areaMm2) => (cm3 <= 0 ? 1 : Math.min(1, Math.max(0.05, (areaMm2 * 1.2) / (cm3 * 1000))));

/** P = (m · c_mat + t · c_h + c_fix) · (1 + r) + c_sped, come PriceCalculator.quote */
export function quote({ model, hourlyRate, gramRate, material, volumeCm3, heightMm, quantity = 1, shipping = false, params = PARAMS, shipFn = null }) {
  const one = estimate(model, volumeCm3, heightMm, material, { ...PARAMS, ...params });
  if (!one) return null;
  const q = Math.max(1, quantity);
  const grams = one.grams * q;
  const minutes = (one.minutes - PARAMS.setupMinutes) * q + PARAMS.setupMinutes;
  const materialCost = grams * gramRate, machineCost = (minutes / 60) * hourlyRate;
  const subtotal = materialCost + machineCost + PRICING.SETUP_FEE;
  const commission = subtotal * PRICING.COMMISSION;
  const ship = shipping ? (shipFn ? shipFn(subtotal + commission) : PRICING.SHIPPING_ITALY) : 0;
  const printDays = Math.max(1, Math.ceil(minutes / 60 / PRICING.PRINT_HOURS_PER_DAY));
  const ready = Math.max(1, PRICING.QUEUE_DAYS + printDays + PRICING.MARGIN_DAYS - 1);
  return { quantity: q, grams, minutes, materialCost, machineCost, setupFee: PRICING.SETUP_FEE, subtotal, commission, shipping: ship,
    total: subtotal + commission + ship, readyInDays: ready, deliveryInDays: ready + (shipping ? PRICING.COURIER_DAYS : 0) };
}

// 124 · Spese di spedizione del maker per misura del pacco (come Shipping.kt dell'app)
export const shipRatesOk = (r) => !!r && r.s != null && r.m != null && r.l != null;
export function shipSizeClass(x, y, z, quantity = 1) {
  const longest = Math.max(x, y, z) + 20, box = ((x + 20) * (y + 20) * (z + 20)) / 1000 * Math.max(1, quantity);
  return longest <= 250 && box <= 2500 ? "s" : longest <= 450 && box <= 20000 ? "m" : "l";
}
export function shipCost(rates, x, y, z, quantity, goods) {
  if (!shipRatesOk(rates)) return PRICING.SHIPPING_ITALY;
  if (rates.free_over > 0 && goods >= rates.free_over) return 0;
  return Number(rates[shipSizeClass(x, y, z, quantity)]);
}
