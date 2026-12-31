import type { MuscleId } from './muscles';

export type Pt = [number, number];

/**
 * A figure in a 200 × 200 box, floor at y = 182. Limbs are lines through joints; the first of a pair is
 * the one nearer to you. `feel` is where the stretch is felt and is drawn in the accent colour.
 */
export interface Figure {
  head: Pt;
  /** neck → hips; a point in between bends the back */
  body: Pt[];
  arms: Pt[][];
  legs: Pt[][];
  feel: Pt[][];
  /** seen from the front: left and right are equally near */
  front?: boolean;
  prop?: 'wall-left' | 'wall-right' | 'door' | 'mat';
}

export interface Stretch {
  id: string;
  en: string;
  /** Russian name and cue, shown when exercise names are Russian */
  name: string;
  cue: string;
  cueRu: string;
  /** done once on the left and once on the right */
  sides?: boolean;
  /** what it stretches, the main one first */
  muscles: MuscleId[];
  fig: Figure;
}

const S = (id: string, en: string, name: string, muscles: MuscleId[], sides: boolean, cue: string, cueRu: string, fig: Figure): Stretch => ({ id, en, name, muscles, sides, cue, cueRu, fig });

export const STRETCHES: Stretch[] = [
  S('neck_side', 'Neck Side Stretch', 'Наклон головы вбок', ['traps'], true,
    'Ear towards the shoulder. The hand only rests on the head, it does not pull.', 'Ухо к плечу. Рука просто лежит на голове, не тянет.',
    { front: true, head: [115, 42], body: [[100, 66], [100, 114]], arms: [[[113, 68], [144, 58], [124, 30]], [[87, 68], [78, 94], [76, 118]]], legs: [[[91, 118], [89, 150], [87, 179]], [[109, 118], [111, 150], [113, 179]]], feel: [[[90, 63], [103, 52]]] }),
  S('cross_body', 'Cross-Body Shoulder Stretch', 'Рука через грудь', ['delts_rear', 'delts_side'], true,
    'Pull the arm across your chest, shoulder down and away from the ear.', 'Притяните руку к груди, плечо опущено, не к уху.',
    { front: true, head: [100, 40], body: [[100, 66], [100, 114]], arms: [[[114, 69], [88, 76], [58, 74]], [[87, 69], [70, 92], [84, 72]]], legs: [[[91, 118], [89, 150], [87, 179]], [[109, 118], [111, 150], [113, 179]]], feel: [[[116, 68], [96, 74]]] }),
  S('overhead_triceps', 'Overhead Triceps Stretch', 'Трицепс за головой', ['triceps', 'lats'], true,
    'Hand between the shoulder blades, elbow gently back with the other hand.', 'Ладонь между лопаток, другой рукой мягко отведите локоть назад.',
    { front: true, head: [100, 44], body: [[100, 68], [100, 114]], arms: [[[113, 68], [122, 30], [106, 58]], [[87, 68], [76, 34], [114, 24]]], legs: [[[91, 118], [89, 150], [87, 179]], [[109, 118], [111, 150], [113, 179]]], feel: [[[115, 62], [122, 34]]] }),
  S('doorway_chest', 'Doorway Chest Stretch', 'Грудь в дверном проёме', ['chest_mid', 'chest_upper', 'delts_front'], false,
    'Forearms on the frame, elbows at shoulder height, then a small step forward.', 'Предплечья на косяках, локти на высоте плеч, маленький шаг вперёд.',
    { front: true, head: [100, 40], body: [[100, 66], [100, 114]], arms: [[[114, 68], [146, 72], [148, 40]], [[86, 68], [54, 72], [52, 40]]], legs: [[[91, 118], [89, 150], [87, 179]], [[109, 118], [111, 150], [113, 179]]], feel: [[[86, 75], [114, 75]]], prop: 'door' }),
  S('biceps_wall', 'Wall Biceps Stretch', 'Бицепс у стены', ['biceps', 'chest_mid'], true,
    'Palm flat on the wall behind you, arm straight, turn away from it slowly.', 'Ладонь на стене позади, рука прямая, медленно отвернитесь от неё.',
    { head: [88, 42], body: [[91, 68], [94, 114]], arms: [[[94, 72], [124, 74], [154, 70]], [[88, 72], [78, 96], [70, 116]]], legs: [[[94, 118], [88, 148], [86, 176], [74, 179]], [[96, 118], [106, 148], [112, 176], [100, 179]]], feel: [[[98, 73], [132, 73]]], prop: 'wall-right' }),
  S('forearm', 'Forearm Stretch', 'Растяжка предплечья', ['forearms'], true,
    'Arm straight, palm forward, pull the fingers towards you. Then fingers down.', 'Рука прямая, ладонь вперёд, тяните пальцы на себя. Потом пальцы вниз.',
    { head: [104, 42], body: [[106, 68], [106, 114]], arms: [[[104, 72], [74, 74], [44, 74], [42, 58]], [[104, 72], [84, 96], [48, 60]]], legs: [[[105, 118], [102, 148], [102, 176], [90, 179]], [[108, 118], [112, 148], [114, 176], [102, 179]]], feel: [[[74, 75], [48, 75]]] }),
  S('side_bend', 'Standing Side Bend', 'Наклон в сторону стоя', ['lats', 'obliques'], true,
    'Reach up and over. Hips stay still, both feet press into the floor.', 'Тянитесь вверх и в сторону. Таз на месте, обе стопы прижаты к полу.',
    { front: true, head: [133, 50], body: [[118, 72], [106, 90], [99, 116]], arms: [[[108, 66], [128, 28], [160, 24]], [[126, 80], [140, 104], [112, 112]]], legs: [[[92, 120], [84, 150], [78, 179]], [[107, 120], [114, 150], [120, 179]]], feel: [[[102, 70], [92, 92], [88, 114]]] }),
  S('childs_pose', "Child's Pose", 'Поза ребёнка', ['lats', 'lower_back'], false,
    'Sit back on your heels, walk the hands far forward and let the chest sink.', 'Сядьте на пятки, уведите руки далеко вперёд, грудь опускается вниз.',
    { head: [66, 160], body: [[82, 152], [112, 126], [142, 146]], arms: [[[84, 156], [54, 168], [22, 176]]], legs: [[[142, 150], [100, 172], [158, 176]]], feel: [[[86, 142], [112, 122], [138, 136]]] }),
  S('cat_cow', 'Cat–Cow', 'Кошка – корова', ['lower_back', 'upper_back'], false,
    'Breathe out and round the back up, breathe in and let it sink. Slowly.', 'Выдох: спина вверх дугой, вдох: прогнитесь вниз. Медленно.',
    { head: [46, 130], body: [[66, 116], [100, 82], [136, 118]], arms: [[[66, 120], [66, 148], [64, 177]]], legs: [[[136, 122], [136, 173], [174, 177]]], feel: [[[74, 101], [100, 88], [128, 102]]] }),
  S('thread_needle', 'Thread the Needle', 'Скрутка с рукой под собой', ['upper_back', 'delts_rear'], true,
    'On all fours, slide one arm under you until the shoulder rests on the floor.', 'Стоя на четвереньках, проведите руку под собой, плечо ложится на пол.',
    { head: [56, 166], body: [[78, 152], [108, 122], [138, 116]], arms: [[[80, 160], [104, 176], [132, 177]], [[76, 154], [48, 162], [24, 176]]], legs: [[[138, 120], [136, 173], [174, 177]]], feel: [[[82, 144], [104, 124]]] }),
  S('cobra', 'Cobra', 'Кобра', ['abs', 'chest_lower'], false,
    'Hips stay on the floor, shoulders away from the ears, look straight ahead.', 'Таз на полу, плечи дальше от ушей, смотрите прямо перед собой.',
    { head: [62, 94], body: [[72, 120], [82, 164], [124, 168]], arms: [[[76, 126], [84, 152], [74, 177]]], legs: [[[124, 170], [156, 174], [188, 177]]], feel: [[[72, 134], [82, 162], [116, 172]]] }),
  S('supine_twist', 'Lying Twist', 'Скрутка лёжа', ['lower_back', 'obliques', 'glutes'], true,
    'Knee across the body, both shoulders stay on the floor, look the other way.', 'Колено через тело, обе лопатки на полу, взгляд в другую сторону.',
    { front: true, head: [100, 36], body: [[100, 60], [100, 110]], arms: [[[87, 62], [56, 60], [26, 60]], [[113, 62], [144, 60], [174, 60]]], legs: [[[106, 114], [60, 120], [66, 160]], [[102, 114], [106, 148], [110, 182]]], feel: [[[114, 84], [112, 110], [86, 118]]], prop: 'mat' }),
  S('knee_chest', 'Knee to Chest', 'Колено к груди лёжа', ['glutes', 'lower_back'], true,
    'Pull one knee in with both hands, the other leg stays long on the floor.', 'Притяните колено двумя руками, вторая нога прямая на полу.',
    { head: [176, 160], body: [[152, 168], [104, 168]], arms: [[[148, 160], [146, 132], [118, 126]]], legs: [[[104, 164], [128, 124], [92, 112]], [[104, 170], [64, 173], [22, 176]]], feel: [[[118, 176], [98, 168], [110, 146]]] }),
  S('figure_four', 'Lying Figure Four', 'Ягодицы лёжа, «четвёрка»', ['glutes'], true,
    'Ankle on the other knee, pull the thigh towards you. Head stays down.', 'Лодыжка на другом колене, тяните бедро к себе. Голова на полу.',
    { head: [178, 162], body: [[154, 168], [108, 168]], arms: [[[150, 160], [122, 136], [88, 138]]], legs: [[[108, 164], [116, 112], [76, 116]], [[104, 164], [78, 118], [36, 122]]], feel: [[[116, 176], [96, 166], [90, 144]]] }),
  S('hip_flexor', 'Half-Kneeling Hip Flexor', 'Сгибатели бедра на колене', ['quads', 'abs'], true,
    'Squeeze the glute of the back leg and move the hips forward. Back upright.', 'Сожмите ягодицу задней ноги и подайте таз вперёд. Спина прямая.',
    { head: [98, 42], body: [[100, 68], [104, 118]], arms: [[[100, 72], [90, 98], [70, 118]]], legs: [[[108, 122], [128, 172], [172, 177]], [[102, 122], [62, 126], [64, 176], [50, 179]]], feel: [[[106, 118], [122, 154]]] }),
  S('standing_quad', 'Standing Quad Stretch', 'Квадрицепс стоя', ['quads'], true,
    'Heel to the glute, knees next to each other, hips forward. Hold a wall if you need it.', 'Пятка к ягодице, колени рядом, таз вперёд. Можно держаться за стену.',
    { head: [100, 40], body: [[102, 66], [104, 114]], arms: [[[106, 70], [128, 92], [142, 122]], [[100, 70], [72, 78], [46, 68]]], legs: [[[106, 118], [112, 156], [142, 128]], [[102, 118], [98, 148], [98, 176], [84, 179]]], feel: [[[101, 122], [106, 152]]] }),
  S('forward_fold', 'Standing Forward Fold', 'Наклон вперёд стоя', ['hamstrings', 'lower_back'], false,
    'Knees slightly soft, fold from the hips and let the head hang.', 'Колени чуть мягкие, сгибайтесь в тазу, голова свободно висит.',
    { head: [70, 158], body: [[82, 136], [96, 106], [122, 100]], arms: [[[84, 140], [92, 160], [90, 177]]], legs: [[[122, 104], [118, 142], [116, 176], [102, 179]]], feel: [[[126, 110], [123, 142], [121, 160]]] }),
  S('seated_hamstring', 'Seated Hamstring Stretch', 'Задняя поверхность бедра сидя', ['hamstrings'], true,
    'One leg long, toes up. Lean forward with a straight back.', 'Одна нога прямая, носок вверх. Наклон вперёд с прямой спиной.',
    { head: [92, 98], body: [[108, 118], [142, 160]], arms: [[[108, 122], [84, 144], [56, 156]]], legs: [[[142, 168], [98, 172], [52, 174], [48, 158]], [[142, 168], [108, 158], [122, 177]]], feel: [[[134, 175], [96, 178]]] }),
  S('pigeon', 'Pigeon Pose', 'Поза голубя', ['glutes'], true,
    'Front shin across, back leg long. Sink with the hips and stay tall or fold forward.', 'Передняя голень поперёк, задняя нога прямая. Опускайте таз, корпус ровно или вперёд.',
    { head: [94, 82], body: [[102, 108], [120, 158]], arms: [[[102, 112], [84, 140], [70, 176]]], legs: [[[120, 164], [66, 170], [102, 178]], [[122, 164], [156, 172], [190, 177]]], feel: [[[130, 158], [112, 172], [92, 170]]] }),
  S('butterfly', 'Butterfly', 'Бабочка сидя', ['adductors'], false,
    'Soles together, back tall, let the knees sink. Do not bounce.', 'Стопы вместе, спина прямая, колени опускаются сами. Не пружиньте.',
    { front: true, head: [100, 60], body: [[100, 86], [100, 146]], arms: [[[113, 90], [126, 124], [106, 168]], [[87, 90], [74, 124], [94, 168]]], legs: [[[106, 152], [152, 160], [106, 176]], [[94, 152], [48, 160], [94, 176]]], feel: [[[112, 154], [142, 160]], [[88, 154], [58, 160]]] }),
  S('side_lunge', 'Side Lunge Stretch', 'Боковой выпад', ['adductors', 'hamstrings'], true,
    'Sit into one leg, keep the other straight with the whole foot on the floor.', 'Сядьте на одну ногу, вторая прямая, вся стопа на полу.',
    { front: true, head: [122, 54], body: [[120, 80], [116, 126]], arms: [[[132, 84], [144, 106], [122, 110]], [[107, 84], [98, 106], [120, 110]]], legs: [[[122, 132], [158, 136], [154, 179]], [[108, 132], [68, 154], [28, 178]]], feel: [[[102, 138], [58, 162]]] }),
  S('calf_wall', 'Wall Calf Stretch', 'Икры у стены', ['calves'], true,
    'Back leg straight, heel pressed down, lean into the wall.', 'Задняя нога прямая, пятка прижата, корпус к стене.',
    { head: [76, 54], body: [[86, 78], [106, 122]], arms: [[[86, 82], [60, 86], [32, 78]]], legs: [[[108, 126], [134, 150], [160, 175], [146, 179]], [[104, 126], [76, 144], [80, 176], [66, 179]]], feel: [[[137, 150], [158, 170]]], prop: 'wall-left' }),
  S('down_dog', 'Downward Dog', 'Собака мордой вниз', ['calves', 'hamstrings', 'lats'], false,
    'Hips high, back long. Press one heel down, then the other.', 'Таз высоко, спина длинная. Опускайте то одну пятку, то другую.',
    { head: [76, 150], body: [[74, 126], [112, 82]], arms: [[[74, 128], [52, 150], [30, 176]]], legs: [[[114, 86], [138, 130], [160, 174], [146, 179]]], feel: [[[122, 92], [144, 132], [160, 162]]] }),
  S('deep_squat', 'Deep Squat Hold', 'Глубокий присед с удержанием', ['adductors', 'glutes', 'lower_back'], false,
    'Heels down, elbows push the knees out, chest up.', 'Пятки на полу, локти разводят колени, грудь вверх.',
    { head: [84, 74], body: [[96, 100], [126, 150]], arms: [[[96, 104], [84, 130], [62, 114]]], legs: [[[126, 156], [74, 136], [92, 174], [74, 179]]], feel: [[[122, 163], [86, 148]]] }),
];

export const STRETCH_BY_ID: Record<string, Stretch> = Object.fromEntries(STRETCHES.map((s) => [s.id, s]));

export interface StretchRoutine {
  id: string;
  title: string;
  about: string;
  moves: string[];
}

export const STRETCH_ROUTINES: StretchRoutine[] = [
  { id: 'full', title: 'Full Body', about: 'Everything once, head to toe', moves: ['neck_side', 'doorway_chest', 'overhead_triceps', 'side_bend', 'childs_pose', 'cobra', 'hip_flexor', 'forward_fold', 'figure_four'] },
  { id: 'upper', title: 'Upper Body', about: 'Chest, back, shoulders and arms', moves: ['cross_body', 'doorway_chest', 'overhead_triceps', 'biceps_wall', 'forearm', 'side_bend', 'thread_needle', 'childs_pose'] },
  { id: 'lower', title: 'Legs & Glutes', about: 'After squats, deadlifts and lunges', moves: ['standing_quad', 'hip_flexor', 'seated_hamstring', 'figure_four', 'butterfly', 'calf_wall', 'down_dog'] },
  { id: 'back', title: 'Back & Posture', about: 'For a stiff back and long days at a desk', moves: ['cat_cow', 'thread_needle', 'childs_pose', 'cobra', 'doorway_chest', 'supine_twist', 'knee_chest'] },
  { id: 'hips', title: 'Hips', about: 'For a deeper and easier squat', moves: ['hip_flexor', 'pigeon', 'butterfly', 'side_lunge', 'deep_squat'] },
  { id: 'quick', title: 'Quick Reset', about: 'Between things, no mat needed', moves: ['neck_side', 'side_bend', 'doorway_chest', 'standing_quad', 'forward_fold'] },
];
