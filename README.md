<h1 align="center">GAINZONE.</h1>

<p align="center">
  <b>A local-first workout tracker for iPhone — routines, live logging with rest timer, PRs, history calendar, stretching, body measurements, progress photos and stats.</b><br />
  Part of the *ZONE family (GrindZone · GainZone). Built with Expo SDK 58, React Native 0.88, TypeScript and Supabase.
</p>

---

## Features

| Area | What it does |
|---|---|
| **Dashboard** | The home screen. The buttons next to the title open the **3D muscle model**, **progress photos**, the calendar and the dashboard's settings. The calendar button opens **Activity**: a month calendar plus a GitHub-style year heatmap (a day with a workout is filled with your accent colour; the Workouts habit page draws a ring per day, as full as you rated that workout, with the month's average, rated days and best day); the Weigh-In habit has its own page with streaks. **Weekly Workouts**: the days you trained plus the sets, exercises and muscles you actually did — routines that are only created never count; a running workout counts from its first ticked set. Swipe for **Weekly Pace** (workouts vs. goal, volume and time vs. your last 4 weeks). **Insights & Analytics** tiles with a mini chart: *Workouts* (sets of the last 7 workouts) and *Weight Trend* (smoothed bodyweight, last 7 days). **Habits** tiles (Weigh-In, Workouts) show a 30-day mini heatmap and "N this week". **Muscle Groups** tiles (chest, back, biceps, triceps, shoulders, legs by default) show sets in the last 7 days; *See All* lists Upper and Lower groups where you choose which groups show on the dashboard, and each group has its own page. **Progress · last 7 days** (bottom): a tile for every exercise where you set a record or did more sets than last time, with before → now and the workout it happened in. **Standing Still**: exercises whose weight has not moved for four workouts or more, with something to try. The sliders button opens **Your Dashboard**: one switch per block, chips for what is inside it, drag to reorder. |
| **Train** | The whole month on top with the workout's name on every day you trained, inside its rating ring once you rate it (swipe sideways for other months); tap a day for every exercise and set, **+ LOG** on a past day to record a workout you forgot. The calendar button opens **the whole year** on one screen: twelve small months, tap any day. Below it a recovery strip (days since chest / back / shoulders / arms / legs / core were trained). Routines as cards with exercise thumbnails; the one you haven't done for longest is marked **UP NEXT**. |
| **Workout button** | The raised button in the middle of the tab bar: start an empty workout or any routine; while a workout runs it becomes **LIVE** and takes you back in. Starting a new one while another runs asks first. |
| **Live workout** | A page over the tabs: pull its top bar down to minimise, pull the **LIVE** strip up to come back. Hevy-style set table: SET · PREVIOUS · KG · REPS · ✓, prefilled with last time (tap PREVIOUS to copy). One-arm / one-leg exercises log **left and right reps**. Swipe a set left to delete it (with undo). Warm-up / drop / failure sets, **Add warm-up sets** (bar, ~50%, ~75%), **plate calculator** for barbell lifts, **supersets** (no rest between the paired exercises), a **"go up to X kg"** hint when you hit your reps on every set last time, **several notes per exercise** (the latest 2 show again next time), replace (your **remembered swaps** are offered first), remove, and **press and hold an exercise to reorder** by dragging (also in the routine editor). When a weight has stood still for four workouts the exercise says so and suggests what to change. **Don't count today (other gym)** in the exercise's menu keeps the sets in the log but out of records, maximums, charts and hints. Saved on every keystroke. A 3h+ session warns you and lets you fix the duration. |
| **Rest timer** | Ticking a set starts the exercise's rest timer: a dock with a ring that fills up (+15 / skip), tap for full screen. Exact in the background; haptics and a notification with your iPhone’s default alert sound, open or locked (the app’s own short beep if notifications are off). |
| **PRs** | Checked against everything you have ever logged the moment you tick a set: **heaviest weight**, **most reps at that weight**, or a stronger set by estimated 1RM (Epley). A message, a trophy on the set and a line under the exercise say what you beat; fixing or unticking a set updates them. Exercises on time, cardio and assisted ones (gravitron, where less help is better) have records of their own. A day marked as not counted sets no records and is not compared with. |
| **Stretching** | *You → Stretching*: ten exercises in three blocks (**Back & Core**, **Squat Prep**, **Long Stretches**), each with its own dose, what it is for and how to do it; start all ten, one block, a single exercise, or the ones that fit your last workout. Every exercise has a **moving 3D model** with the working muscles in your accent colour. In the guided timer the model moves with you (and is mirrored for the other side) while the clock counts holds, repetitions, sets and rests; it beeps and vibrates, and pauses when you leave the app. Sessions are kept in their own list and never count as gym workouts. |
| **Measurements** | *You → Measurements*: weight, body fat, waist, chest, shoulders, arm, forearm, hips, thigh, calf, neck. A tile with a mini chart for each, its own page with chart, change and history; fill in only what you measured. |
| **Progress photos** | The pictures button at the top of the Dashboard: a month calendar with the photo on its day, front / side / back, and **before / after** with a slider or next to each other, with the time and weight between them. |
| **Finish** | Unticked sets with numbers can be ticked for you instead of dropped. Then **How was the workout?**: turn the ring (0–100%, the same dial as GrindZone) to rate it, or skip; you can change it later from the workout's page. Summary with time, volume, sets, reps, PRs, change vs. last time, muscles worked; rate how you felt, energy, note, bodyweight, update the routine. |
| **Muscle Activity** | The body button at the top of the Dashboard: a 3D body heat map of the week or month, each muscle parted into its heads (six-pack, three deltoid heads, quads, calves…), then a two-column grid of muscle tiles whose pictures take your accent colour. Tapping one highlights it on the body, draws a line out of the muscle with its sets written on it, and shows its exercises and, for chest, back, shoulders and abs, each part (e.g. upper / mid / lower chest) as a square. **A set counts once**, for the muscle group of its exercise (and one part of it); muscles that only help get no sets, so the groups add up to the sets you did. |
| **History** | Full log grouped by month (TRAIN → RECENT → ALL). Any finished workout can be **edited afterwards** (fix numbers, add / delete sets), repeated, saved as a routine or deleted (with undo). |
| **Library** | 255 exercises, nearly all with animations and round thumbnails, search (also in Russian gym slang and by Hevy names), **All Equipment / All Muscles** filter sheets, your recently picked exercises on top (also within a muscle or equipment filter) and your last top set next to each exercise. Exercise page: animation, % share per muscle, records, progress chart, sessions (the eye on a day takes it out of the records and the chart, or back in); **add to the live workout** from there. *Settings → Exercise names* switches the names between English and Russian; search finds both. Custom exercises too, with **your own picture** (from Photos or the camera). |
| **You** | Profile, goal, workouts-per-week target, bodyweight log, recent records, strongest lifts with the change over the last 30 days, next goals, lifetime stats, full statistics, JSON backup, theme and accent. The build number is at the bottom (to check which update your phone runs). |

Menus and questions are drawn by the app itself, and every bottom sheet closes by dragging it down.

## Data safety

- **Local-first.** Every change is written to the phone first (AsyncStorage) and synced to Supabase in the background (push dirty rows, pull changes since a cursor, last-write-wins enforced on both sides). The app works fully offline.
- **Nothing is ever erased.** Deletes are soft (tombstones + undo). The tables have **no DELETE policy**, so the app physically cannot remove a row, and a trigger archives **every previous version** of every row in `gain_history`.
- Signing out with unsynced data keeps it on the phone; switching accounts parks the other account's unsynced rows instead of dropping them.
- If the phone's storage can't be read, the app stops on an error screen and writes nothing, rather than starting empty over your data.
- Tables or columns the database does not have yet (a migration that was not run) hold back only the rows that need them: those wait on the phone and go up by themselves afterwards.
- **Progress photos** are saved on the phone first, then to a private bucket where only your own account can read your folder. Unlike rows, a deleted picture is really deleted, from the phone and the cloud. The JSON backup has no pictures in it.
- A row the database refuses stays on the phone and holds back only itself; everything else still syncs.
- One-tap JSON export from *Settings*, and **Restore from backup** to read such a file back (it adds what is missing and never replaces newer data). Worth doing now and then: the Supabase free plan has no downloadable backups and pauses a project after about a week without activity (the phone keeps working and uploads after you resume it).

## Backend

GainZone shares the *ZONE Supabase project with GrindZone (one account for both apps) and keeps its data in its own `gain_*` tables:

`gain_profile`, `gain_exercises` (custom), `gain_templates` (routines, exercises as jsonb), `gain_workouts` (sessions, exercises + sets as jsonb), `gain_metrics` (bodyweight and measurements), `gain_stretches`, `gain_photos` (the pictures are in the private bucket `gain-photos`), `gain_history` (audit trail).

**Forgot password** on the sign-in screen uses Supabase Auth's recovery email and takes the code or the link from it. The built-in email service of Supabase sends only a few emails an hour; set your own SMTP for more. The password is shared with GrindZone.

Schema, RLS and triggers: [`supabase/migrations/20261126150000_gainzone_core_schema.sql`](supabase/migrations/20261126150000_gainzone_core_schema.sql) — run it once in the Supabase SQL editor (it is idempotent). Then run the later files in `supabase/migrations/` in order. Until it is applied the app keeps everything on the phone and uploads it automatically afterwards.

## Open it on your iPhone

1. Install **Expo Go** (SDK 58) and sign in with the Expo account that owns the project (`azatkabulov`) — since May 2026 Expo Go only loads EAS updates for the project owner / organization members.
2. Scan with the iPhone camera → **Open in Expo Go**:

<p align="center"><img src="docs/expo-go-qr.png" width="220" alt="Expo Go QR code for GainZone" /></p>

Or open on the phone: `exp://u.expo.dev/10b59227-b7c4-433a-a8a9-95a95e3cc525?channel-name=main&runtime-version=exposdk:58.0.0`

It always loads the latest published version (EAS Update, channel `main`).

## Run locally

```bash
npm install
npx expo start            # scan the QR code with the iPhone camera → Expo Go
```

Publish an over-the-air update (Expo Go, channel `main`):

```bash
npm run publish
```

## Stack

Expo SDK 58 · React Native 0.88 · React 19 · Expo Router · Zustand (persisted) · Supabase (Postgres, Auth, RLS) · Reanimated 4 · react-native-svg · expo-audio · expo-notifications · expo-haptics · expo-image · Bebas Neue / Oswald (Cyrillic) / Inter / JetBrains Mono.


---

## По-русски: как запустить

1. **База (один раз).** Supabase → проект *ZONE (тот же, что у GrindZone) → SQL Editor → вставить содержимое `supabase/migrations/20261126150000_gainzone_core_schema.sql` → Run. Пока это не сделано, всё хранится на телефоне и само загрузится в облако после. Для замеров, растяжки и фото так же выполнить `supabase/migrations/20261231200000_gainzone_body_stretch_photos.sql`.
2. **Вход.** Тот же email и пароль, что и в GrindZone (или «Continue offline»).
3. **Открыть в Expo Go.** Войти в Expo Go под аккаунтом `azatkabulov`, отсканировать QR выше камерой iPhone или открыть ссылку `exp://u.expo.dev/10b59227-b7c4-433a-a8a9-95a95e3cc525?channel-name=main&runtime-version=exposdk:58.0.0`. Всегда открывается последняя опубликованная версия — компьютер не нужен.
4. **Звук конца отдыха.** Настройки iPhone → Звуки, тактильные сигналы → Уведомления по умолчанию → «Рубеж» (или любой другой).

Exercise animations: [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) (MIT for data; media © [Gym visual](https://gymvisual.com/), redistributed there at 180×180 with permission — keep the attribution; get your own Gym visual licence before publishing the app in a store). Files in `assets/exgif/`, mapping in `src/data/exerciseGifs.ts`. Where the dataset shows a different movement, the demo is two photos from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain) instead (`PHOTO_DEMOS`).

3D anatomical model: sculpted and segmented for GainZone from [Mint Free 3D Models — Athletic Male Base Mesh](https://mint.gg/free-3d-models/athletic-male-base-mesh) (CC0 1.0 Public Domain). Provenance in `assets/anatomy/`, reproducible Blender pipeline in `scripts/anatomy/build-mannequin-mesh.py`, packed GZM2 geometry in `src/data/anatomyMesh.json`. The moving models of the stretching exercises are the same body, posed and rendered by `scripts/stretch/` into `assets/stretch/`.

