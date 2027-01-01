/**
 * Names the same exercises carry in Hevy (English and Russian), so that searching
 * for the name you know from Hevy finds them. Search only: they are never shown.
 * Only names the search would otherwise miss, or list another exercise first for.
 */
export const HEVY_NAMES: Record<string, string[]> = {
  // chest
  db_bench_press: ['жим лежа (гантели)'],
  incline_db_press: ['жим в наклоне лежа (гантель)'],
  decline_db_press: ['наклонный жим лежа (гантель)'],
  db_fly: ['разводка (гантель)'],
  cable_crossover: ['сведение рук в кроссовере'],
  low_cable_fly: ['low cable fly crossovers', 'нижнии сведения рук в кроссовере'],
  dips_chest: ['chest dip', 'отжимания от груди'],
  seated_cable_fly: ['seated chest flys (cable)'],
  // back
  lat_pulldown_wide: ['вертикальная тяга широчайшими (блок)'],
  lat_pulldown_close: ['lat pulldown - close grip (cable)'],
  lat_pulldown_reverse: ['reverse grip lat pulldown (cable)', 'тяга вниз обратным хватом (блок)'],
  band_pulldown: ['вертикальная тяга широчайшими (экспандер)'],
  straight_arm_pulldown: ['straight arm lat pulldown (cable)'],
  seated_row_bar: ['горизонтальная тяга блока'],
  seated_row_wide: ['seated cable row - bar wide grip', 'горизонтальная тяга блока - широким хватом'],
  chest_supported_db_row: ['тяга в наклоне в упоре груди (гантель)'],
  db_deadlift: ['становая тяга (гантели)'],
  // shoulders and traps
  ohp: ['жим над головой (штанга)'],
  db_shoulder_press: ['seated overhead press (dumbbell)', 'жим сидя над головой (гантель)'],
  arnold_press: ['жим арнольда (гантель)'],
  machine_shoulder_press: ['жим с плеч сидя (тренажёр)'],
  lateral_raise: ['боковые подъемы (гантель)'],
  seated_lateral_raise: ['боковые подъемы сидя (гантель)'],
  cable_lateral_raise: ['single arm lateral raise (cable)'],
  machine_lateral_raise: ['боковой подъем (тренажёр)'],
  front_raise: ['подъем перед собой (гантель)'],
  rear_delt_fly: ['махи в наклоне (гантели)'],
  cable_rear_delt_fly: ['rear delt reverse fly (cable)'],
  face_pull: ['тяга к подбородку (face pull)'],
  cable_upright_row: ['вертикальный тяга (блок)'],
  db_shrug: ['шраги (гантель)'],
  // biceps and forearms
  bb_curl: ['сгибание рук на бицепс (штанга)'],
  db_curl: ['сгибание рук на бицепс (гантель)'],
  cable_curl: ['сгибание рук на бицепс (блок)'],
  ez_curl: ['сгибание рук с ez-штангой на бицепс'],
  drag_curl: ['тяга с завитком'],
  incline_db_curl: ['наклонные сгибания на бицепс сидя (гантель)'],
  db_preacher_curl: ['сгибание рук на скамье скотта (гантель)'],
  hammer_curl: ['сгибание молоток (гантель)'],
  rope_hammer_curl: ['сгибание молоток (блок)'],
  cross_body_hammer: ['сгибание рук молотком к плечу'],
  zottman_curl: ['zottman curl (dumbbell)', 'сгибания зоотмана (гантель)'],
  // triceps
  rope_pushdown: ['разгибание рук на трицепс с канатом (блок)'],
  bar_pushdown: ['разгибание рук на трицепс (блок)'],
  db_overhead_ext: ['разгибание на трицепс (гантель)'],
  bb_overhead_ext: ['разгибание на трицепс (штанга)'],
  single_db_overhead: ['single arm tricep extension (dumbbell)'],
  french_press: ['skullcrusher (barbell)', 'французский жим лежа (штанга)'],
  dips_triceps_weighted: ['отжимания на брусьях на трицепс (с утяжелителем)'],
  // legs
  db_squat: ['присед (гантель)'],
  bulgarian_split_squat: ['болгарский выпад'],
  db_lunges: ['выпад (гантель)'],
  rdl: ['румынская становая тяга (штанга)'],
  leg_press_horizontal: ['горизонтальный жим ногами (тренажёр)'],
  single_leg_calf_raise: ['подъем на носки стоя на одной ноге'],
  // abs
  cable_crunch: ['скручивание на блоке'],
};
