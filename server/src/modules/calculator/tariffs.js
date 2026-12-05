export const rulesVersion = 'rates-v2';
export const currency = 'RUB';

// Фундамент и крыша рассчитываются по площади основания, стены — по общей площади.
export const tariffs = {
  foundation: { strip: 8000, slab: 10000, column: 6000 },
  wallMaterial: { brick: 24000, wood: 18000, aerated: 20000 },
  roof: { flat: 7000, pitched: 9000 },
  options: { balcony: 150000, terrace: 200000, garage: 400000 },
};
