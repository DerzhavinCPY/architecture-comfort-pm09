export const houseOptions = {
  foundation: [
    { value: 'strip', label: 'Ленточный' },
    { value: 'slab', label: 'Плитный' },
    { value: 'column', label: 'Столбчатый' },
  ],
  wallMaterial: [
    { value: 'brick', label: 'Кирпич' },
    { value: 'wood', label: 'Дерево' },
    { value: 'aerated', label: 'Газобетон' },
  ],
  roof: [
    { value: 'flat', label: 'Плоская' },
    { value: 'pitched', label: 'Скатная' },
  ],
  options: [
    { value: 'balcony', label: 'Балкон' },
    { value: 'terrace', label: 'Терраса' },
    { value: 'garage', label: 'Гараж' },
  ],
};

export function getOptionLabel(group, value) {
  return houseOptions[group].find((item) => item.value === value)?.label;
}
