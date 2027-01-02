import type { MuscleId } from './muscles';

/** So many slow repetitions, or so many holds of so many seconds. */
export type Dose =
  | {
      reps: number;
      /** seconds one repetition takes, there and back */
      tempo: number;
    }
  | {
      sets: number;
      hold: number;
      /** seconds between two holds */
      rest: number;
    };

/** A line in both languages; the Russian one shows when exercise names are Russian. */
export type Line = [en: string, ru: string];

export interface Stretch {
  id: string;
  en: string;
  /** Russian name */
  name: string;
  dose: Dose;
  /** done on the left, then on the right: what there are two of, and what is left or right about it ("left knee down") */
  sides?: { each: 'side' | 'leg'; now: string };
  /** seconds to get into position and to change sides, where the usual time is too short */
  ready?: number;
  swap?: number;
  /** what it is for */
  why: Line;
  /** how to set up, what to do, what to mind */
  how: [Line, Line, Line];
  /** where you feel it */
  area: Line;
  /** what it stretches, the main one first; none for those that build strength, so they are not suggested after a workout */
  muscles: MuscleId[];
}

export const STRETCHES: Stretch[] = [
  {
    id: 'cat_cow',
    en: 'Cat-Cow',
    name: 'Кошка-корова',
    dose: { reps: 8, tempo: 5 },
    why: ['Warms up the spine.', 'Разогревает позвоночник.'],
    how: [
      ['On all fours: hands under the shoulders, knees under the hips.', 'На четвереньках: ладони под плечами, колени под тазом.'],
      ['Breathe in: belly down, look up. Breathe out: round the back, head down.', 'Вдох: живот вниз, взгляд вверх. Выдох: спина дугой, голова вниз.'],
      ['Slow and easy, no force at either end.', 'Медленно и мягко, без усилия в крайних точках.'],
    ],
    area: ['Whole spine', 'Весь позвоночник'],
    muscles: ['lower_back', 'upper_back'],
  },
  {
    id: 'worlds_greatest',
    en: "World's Greatest Stretch",
    name: 'Лучшая растяжка в мире',
    dose: { reps: 4, tempo: 7 },
    sides: { each: 'side', now: 'foot ahead' },
    ready: 12,
    swap: 8,
    why: ["Opens the hips and the upper back, so the lower back doesn't move for them.", 'Раскрывает бёдра и грудной отдел, чтобы поясница не двигалась за них.'],
    how: [
      ['A long lunge: the front foot outside your hands, the back leg straight.', 'Длинный выпад: передняя стопа снаружи от рук, задняя нога прямая.'],
      ['Sink the elbow next to the front foot, then open the same arm to the ceiling.', 'Опусти локоть рядом с передней стопой, потом раскрой эту же руку к потолку.'],
      ['Your eyes follow the hand, the hips stay where they are.', 'Взгляд идёт за рукой, таз остаётся на месте.'],
    ],
    area: ['Hips · Upper back · Chest', 'Бёдра · Грудной отдел · Грудь'],
    muscles: ['glutes', 'upper_back', 'chest_mid', 'quads'],
  },
  {
    id: 'curl_up',
    en: 'McGill Curl-Up',
    name: 'Скручивание Макгилла',
    dose: { sets: 5, hold: 10, rest: 4 },
    why: ['Builds the abs without bending the lower back.', 'Укрепляет пресс, не сгибая поясницу.'],
    how: [
      ['On your back: one knee bent, the other leg straight, hands under the lower back.', 'Лёжа на спине: одно колено согнуто, другая нога прямая, ладони под поясницей.'],
      ['Brace, then lift the head and shoulders as one piece, only a little.', 'Напряги пресс и чуть приподними голову и плечи как одно целое.'],
      ['The lower back does not move. Keep breathing.', 'Поясница не двигается. Не задерживай дыхание.'],
    ],
    area: ['Abs', 'Пресс'],
    muscles: [],
  },
  {
    id: 'side_plank',
    en: 'Side Plank',
    name: 'Боковая планка',
    dose: { sets: 5, hold: 10, rest: 4 },
    sides: { each: 'side', now: 'elbow down' },
    why: ['Builds your sides: they hold the back in deadlifts and squats.', 'Укрепляет бока, они держат спину в тяге и приседе.'],
    how: [
      ['Elbow under the shoulder, legs straight, one foot on the other.', 'Локоть под плечом, ноги прямые, стопа на стопе.'],
      ['Lift the hips until head, hips and feet are in one line.', 'Подними таз, чтобы голова, таз и стопы были на одной линии.'],
      ["Don't let the hips sag. Too hard? Hold it from the knees.", 'Таз не проседает. Тяжело? Держи с опорой на колени.'],
    ],
    area: ['Sides of the waist', 'Бока, косые мышцы живота'],
    muscles: [],
  },
  {
    id: 'bird_dog',
    en: 'Bird-Dog',
    name: 'Птица-собака',
    dose: { sets: 5, hold: 10, rest: 4 },
    sides: { each: 'side', now: 'leg back' },
    why: ['Teaches the back to stay flat while the arms and legs move.', 'Учит держать спину ровно, пока двигаются руки и ноги.'],
    how: [
      ['On all fours with a flat back.', 'На четвереньках, спина ровная.'],
      ['Reach one leg back and the opposite arm forward, no higher than the back.', 'Вытяни ногу назад и противоположную руку вперёд, не выше спины.'],
      ['The hips stay level, the lower back does not arch.', 'Таз не разворачивается, поясница не прогибается.'],
    ],
    area: ['Lower back · Glutes', 'Поясница · Ягодицы'],
    muscles: [],
  },
  {
    id: 'knee_wall',
    en: 'Knee-to-Wall',
    name: 'Колено к стене',
    dose: { reps: 10, tempo: 4 },
    sides: { each: 'leg', now: 'foot ahead' },
    why: ['Ankle mobility, so your heels stay down in the squat.', 'Подвижность голеностопа, чтобы пятки не отрывались в приседе.'],
    how: [
      ['Hands on a wall, the front foot about a hand away from it.', 'Ладони на стене, передняя стопа примерно в ладони от неё.'],
      ['Bring the knee to the wall over the toes, and back. The heel stays down.', 'Веди колено к стене над носком и обратно. Пятка прижата к полу.'],
      ['Easy to reach? Move the foot a little further away.', 'Достаёшь легко? Отодвинь стопу чуть дальше.'],
    ],
    area: ['Ankle · Calf', 'Голеностоп · Икра'],
    muscles: ['calves'],
  },
  {
    id: 'deep_squat',
    en: 'Deep Squat Hold',
    name: 'Глубокий присед',
    dose: { sets: 2, hold: 30, rest: 15 },
    why: ['Gets you used to the bottom of the squat.', 'Привыкаешь к нижней точке приседа.'],
    how: [
      ['Feet a little wider than the shoulders, toes slightly out.', 'Стопы чуть шире плеч, носки немного наружу.'],
      ['Sit as low as you can with the heels down and the chest up.', 'Сядь как можно ниже: пятки на полу, грудь вверх.'],
      ['The elbows gently push the knees out.', 'Локти мягко разводят колени.'],
    ],
    area: ['Inner thighs · Glutes · Ankles', 'Внутренняя часть бедра · Ягодицы · Голеностоп'],
    muscles: ['adductors', 'glutes'],
  },
  {
    id: 'hamstring_towel',
    en: 'Lying Hamstring Stretch with Towel',
    name: 'Бицепс бедра лёжа с полотенцем',
    dose: { sets: 2, hold: 60, rest: 10 },
    sides: { each: 'leg', now: 'leg up' },
    ready: 15,
    swap: 12,
    why: ['Back of the thigh, for hinges and Romanian deadlifts.', 'Задняя поверхность бедра, для наклонов и румынской тяги.'],
    how: [
      ['On your back, a towel round one foot, the other leg flat on the floor.', 'Лёжа на спине: полотенце вокруг стопы, вторая нога прямая на полу.'],
      ['Raise the straight leg and pull it in with the towel until you feel the stretch.', 'Подними прямую ногу и подтягивай её полотенцем, пока не почувствуешь растяжение.'],
      ['The hips and the other leg stay on the floor.', 'Таз и вторая нога остаются на полу.'],
    ],
    area: ['Back of the thigh', 'Задняя поверхность бедра'],
    muscles: ['hamstrings'],
  },
  {
    id: 'hip_flexor',
    en: 'Half-Kneeling Hip Flexor Stretch',
    name: 'Сгибатели бедра на колене',
    dose: { sets: 2, hold: 60, rest: 10 },
    sides: { each: 'leg', now: 'knee down' },
    why: ['Front of the hip, often tight from sitting.', 'Перед бедра, он часто зажат от сидения.'],
    how: [
      ['One knee on the floor, the other foot in front.', 'Одно колено на полу, вторая стопа впереди.'],
      ["Squeeze the glute and don't arch the lower back.", 'Напряги ягодицу и не прогибай поясницу.'],
      ['Then bring the hips forward, the trunk stays upright.', 'Потом подай таз вперёд, корпус остаётся прямым.'],
    ],
    area: ['Front of the hip and thigh', 'Перед бедра'],
    muscles: ['quads'],
  },
  {
    id: 'frog',
    en: 'Frog Stretch',
    name: 'Лягушка',
    dose: { sets: 2, hold: 60, rest: 10 },
    why: ['Inner thighs, for a deep squat.', 'Внутренняя часть бедра, для глубокого приседа.'],
    how: [
      ['On your forearms, knees wide, feet turned out.', 'Встань на предплечья, колени широко, стопы развёрнуты наружу.'],
      ['Slowly let the hips sink back until you feel the inner thighs.', 'Медленно уводи таз назад, пока не почувствуешь внутреннюю часть бедра.'],
      ['Flat back, slow breaths, no bouncing.', 'Спина ровная, дыши спокойно, не пружинь.'],
    ],
    area: ['Inner thighs', 'Внутренняя часть бедра'],
    muscles: ['adductors'],
  },
];

export const STRETCH_BY_ID: Record<string, Stretch> = Object.fromEntries(STRETCHES.map((s) => [s.id, s]));

export interface StretchRoutine {
  id: string;
  title: string;
  about: string;
  moves: string[];
}

/** The three blocks, in the order they are done. */
export const STRETCH_ROUTINES: StretchRoutine[] = [
  { id: 'core', title: 'Back & Core', about: 'Warm up the spine, then the muscles that hold it', moves: ['cat_cow', 'worlds_greatest', 'curl_up', 'side_plank', 'bird_dog'] },
  { id: 'squat', title: 'Squat Prep', about: 'Ankles and the bottom position', moves: ['knee_wall', 'deep_squat'] },
  { id: 'long', title: 'Long Stretches', about: 'Hamstrings, hips and inner thighs', moves: ['hamstring_towel', 'hip_flexor', 'frog'] },
];

/** All three, one after the other. */
export const FULL_ROUTINE: StretchRoutine = { id: 'all', title: 'Full Routine', about: 'All three blocks in one go', moves: STRETCH_ROUTINES.flatMap((r) => r.moves) };
