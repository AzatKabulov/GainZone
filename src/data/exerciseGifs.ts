// Animated demos from hasaneyldrm/exercises-dataset (media © Gym visual — https://gymvisual.com/, 180×180).
// Exercises without an entry (rowing, stair climber, glute kickback) show no demo.
export const EXERCISE_GIFS: Record<string, number> = {
  'ab_wheel': require('../../assets/exgif/ab_wheel.gif'), // wheel rollerout
  'arnold_press': require('../../assets/exgif/arnold_press.gif'), // dumbbell arnold press
  'assisted_pullup': require('../../assets/exgif/assisted_pullup.gif'), // assisted pull-up
  'bar_pushdown': require('../../assets/exgif/bar_pushdown.gif'), // cable pushdown
  'barbell_row': require('../../assets/exgif/barbell_row.gif'), // barbell bent over row
  'bb_curl': require('../../assets/exgif/bb_curl.gif'), // barbell curl
  'bb_lunges': require('../../assets/exgif/bb_lunges.gif'), // barbell lunge
  'bb_shrug': require('../../assets/exgif/bb_shrug.gif'), // barbell shrug
  'bench_dips': require('../../assets/exgif/bench_dips.gif'), // bench dip on floor
  'bench_press': require('../../assets/exgif/bench_press.gif'), // barbell bench press
  'bike': require('../../assets/exgif/bike.gif'), // stationary bike walk
  'bulgarian_bb': require('../../assets/exgif/bulgarian_bb.gif'), // barbell single leg split squat
  'bulgarian_smith': require('../../assets/exgif/bulgarian_smith.gif'), // smith single leg split squat
  'bulgarian_split_squat': require('../../assets/exgif/bulgarian_split_squat.gif'), // dumbbell single leg split squat
  'cable_crossover': require('../../assets/exgif/cable_crossover.gif'), // cable upper chest crossovers
  'cable_crunch': require('../../assets/exgif/cable_crunch.gif'), // cable kneeling crunch
  'cable_curl': require('../../assets/exgif/cable_curl.gif'), // cable curl
  'cable_kickback': require('../../assets/exgif/cable_kickback.gif'), // cable kickback
  'cable_lateral_raise': require('../../assets/exgif/cable_lateral_raise.gif'), // cable lateral raise
  'cable_rear_delt_fly': require('../../assets/exgif/cable_rear_delt_fly.gif'), // cable supine reverse fly
  'cable_shrug': require('../../assets/exgif/cable_shrug.gif'), // cable shrug
  'cable_upright_row': require('../../assets/exgif/cable_upright_row.gif'), // cable upright row
  'captain_chair': require('../../assets/exgif/captain_chair.gif'), // captains chair straight leg raise
  'chest_supported_db_row': require('../../assets/exgif/chest_supported_db_row.gif'), // dumbbell incline row
  'chest_supported_tbar': require('../../assets/exgif/chest_supported_tbar.gif'), // lever reverse t-bar row
  'chinup': require('../../assets/exgif/chinup.gif'), // chin-up
  'close_grip_bench': require('../../assets/exgif/close_grip_bench.gif'), // barbell close-grip bench press
  'concentration_curl': require('../../assets/exgif/concentration_curl.gif'), // dumbbell concentration curl
  'cross_body_hammer': require('../../assets/exgif/cross_body_hammer.gif'), // dumbbell cross body hammer curl
  'crunch': require('../../assets/exgif/crunch.gif'), // crunch floor
  'db_bench_press': require('../../assets/exgif/db_bench_press.gif'), // dumbbell bench press
  'db_curl': require('../../assets/exgif/db_curl.gif'), // dumbbell biceps curl
  'db_fly': require('../../assets/exgif/db_fly.gif'), // dumbbell fly
  'db_lunges': require('../../assets/exgif/db_lunges.gif'), // dumbbell lunge
  'db_overhead_ext': require('../../assets/exgif/db_overhead_ext.gif'), // dumbbell seated triceps extension
  'db_preacher_curl': require('../../assets/exgif/db_preacher_curl.gif'), // dumbbell preacher curl
  'db_pullover': require('../../assets/exgif/db_pullover.gif'), // dumbbell pullover
  'db_rdl': require('../../assets/exgif/db_rdl.gif'), // dumbbell romanian deadlift
  'db_row': require('../../assets/exgif/db_row.gif'), // dumbbell one arm bent-over row
  'db_shoulder_press': require('../../assets/exgif/db_shoulder_press.gif'), // dumbbell seated shoulder press
  'db_shrug': require('../../assets/exgif/db_shrug.gif'), // dumbbell shrug
  'deadlift': require('../../assets/exgif/deadlift.gif'), // barbell deadlift
  'decline_bench_press': require('../../assets/exgif/decline_bench_press.gif'), // barbell decline bench press
  'decline_crunch': require('../../assets/exgif/decline_crunch.gif'), // decline crunch
  'decline_db_press': require('../../assets/exgif/decline_db_press.gif'), // dumbbell decline bench press
  'decline_machine_press': require('../../assets/exgif/decline_machine_press.gif'), // lever decline chest press
  'dips_chest': require('../../assets/exgif/dips_chest.gif'), // chest dip
  'dips_triceps': require('../../assets/exgif/dips_triceps.gif'), // triceps dip
  'dips_weighted': require('../../assets/exgif/dips_weighted.gif'), // weighted tricep dips
  'elliptical': require('../../assets/exgif/elliptical.gif'), // walk elliptical cross trainer
  'ez_curl': require('../../assets/exgif/ez_curl.gif'), // ez barbell curl
  'face_pull': require('../../assets/exgif/face_pull.gif'), // cable rear delt row (with rope)
  'french_press': require('../../assets/exgif/french_press.gif'), // barbell lying triceps extension skull crusher
  'french_press_db': require('../../assets/exgif/french_press_db.gif'), // dumbbell lying triceps extension
  'front_raise': require('../../assets/exgif/front_raise.gif'), // dumbbell front raise
  'front_raise_cable': require('../../assets/exgif/front_raise_cable.gif'), // cable front raise
  'front_squat': require('../../assets/exgif/front_squat.gif'), // barbell front squat
  'glute_bridge': require('../../assets/exgif/glute_bridge.gif'), // low glute bridge on floor
  'goblet_squat': require('../../assets/exgif/goblet_squat.gif'), // dumbbell goblet squat
  'good_morning': require('../../assets/exgif/good_morning.gif'), // barbell good morning
  'hack_squat': require('../../assets/exgif/hack_squat.gif'), // sled hack squat
  'hammer_curl': require('../../assets/exgif/hammer_curl.gif'), // dumbbell hammer curl
  'hanging_leg_raise': require('../../assets/exgif/hanging_leg_raise.gif'), // hanging leg raise
  'high_row_machine': require('../../assets/exgif/high_row_machine.gif'), // lever high row
  'hip_abduction': require('../../assets/exgif/hip_abduction.gif'), // lever seated hip abduction
  'hip_adduction': require('../../assets/exgif/hip_adduction.gif'), // lever seated hip adduction
  'hip_thrust': require('../../assets/exgif/hip_thrust.gif'), // barbell glute bridge
  'hyperextension': require('../../assets/exgif/hyperextension.gif'), // hyperextension
  'incline_bench_press': require('../../assets/exgif/incline_bench_press.gif'), // barbell incline bench press
  'incline_cable_fly': require('../../assets/exgif/incline_cable_fly.gif'), // cable incline fly
  'incline_db_curl': require('../../assets/exgif/incline_db_curl.gif'), // dumbbell incline curl
  'incline_db_fly': require('../../assets/exgif/incline_db_fly.gif'), // dumbbell incline fly
  'incline_db_press': require('../../assets/exgif/incline_db_press.gif'), // dumbbell incline bench press
  'incline_machine_press': require('../../assets/exgif/incline_machine_press.gif'), // lever incline chest press
  'inverted_row': require('../../assets/exgif/inverted_row.gif'), // inverted row
  'jm_press': require('../../assets/exgif/jm_press.gif'), // barbell jm bench press
  'jump_rope': require('../../assets/exgif/jump_rope.gif'), // jump rope
  'kickback': require('../../assets/exgif/kickback.gif'), // dumbbell kickback
  'lat_pulldown_close': require('../../assets/exgif/lat_pulldown_close.gif'), // cable pulldown
  'lat_pulldown_reverse': require('../../assets/exgif/lat_pulldown_reverse.gif'), // cable underhand pulldown
  'lat_pulldown_wide': require('../../assets/exgif/lat_pulldown_wide.gif'), // cable pulldown (pro lat bar)
  'lateral_raise': require('../../assets/exgif/lateral_raise.gif'), // dumbbell lateral raise
  'leg_extension': require('../../assets/exgif/leg_extension.gif'), // lever leg extension
  'leg_press': require('../../assets/exgif/leg_press.gif'), // sled 45° leg press (side pov)
  'leg_press_calf': require('../../assets/exgif/leg_press_calf.gif'), // sled calf press on leg press
  'low_cable_fly': require('../../assets/exgif/low_cable_fly.gif'), // cable low fly
  'lunges_bw': require('../../assets/exgif/lunges_bw.gif'), // forward lunge (male)
  'lying_cable_curl': require('../../assets/exgif/lying_cable_curl.gif'), // cable lying bicep curl
  'lying_leg_curl': require('../../assets/exgif/lying_leg_curl.gif'), // lever lying leg curl
  'lying_leg_raise': require('../../assets/exgif/lying_leg_raise.gif'), // lying leg raise flat bench
  'machine_chest_press': require('../../assets/exgif/machine_chest_press.gif'), // lever chest press
  'machine_crunch': require('../../assets/exgif/machine_crunch.gif'), // lever seated crunch
  'machine_curl': require('../../assets/exgif/machine_curl.gif'), // lever bicep curl
  'machine_dip': require('../../assets/exgif/machine_dip.gif'), // lever seated dip
  'machine_lateral_raise': require('../../assets/exgif/machine_lateral_raise.gif'), // lever lateral raise
  'machine_row': require('../../assets/exgif/machine_row.gif'), // lever seated row
  'machine_shoulder_press': require('../../assets/exgif/machine_shoulder_press.gif'), // lever shoulder press
  'machine_shrug': require('../../assets/exgif/machine_shrug.gif'), // lever shrug
  'machine_triceps_ext': require('../../assets/exgif/machine_triceps_ext.gif'), // lever triceps extension
  'mid_cable_fly': require('../../assets/exgif/mid_cable_fly.gif'), // cable middle fly
  'oblique_crunch': require('../../assets/exgif/oblique_crunch.gif'), // oblique crunches floor
  'ohp': require('../../assets/exgif/ohp.gif'), // barbell standing close grip military press
  'overhead_cable_curl': require('../../assets/exgif/overhead_cable_curl.gif'), // cable overhead curl
  'overhead_rope_ext': require('../../assets/exgif/overhead_rope_ext.gif'), // cable overhead triceps extension (rope attachment)
  'pallof_press': require('../../assets/exgif/pallof_press.gif'), // band horizontal pallof press
  'plank': require('../../assets/exgif/plank.gif'), // weighted front plank
  'preacher_curl': require('../../assets/exgif/preacher_curl.gif'), // barbell preacher curl
  'prone_incline_curl': require('../../assets/exgif/prone_incline_curl.gif'), // dumbbell prone incline curl
  'pullup': require('../../assets/exgif/pullup.gif'), // pull-up
  'pullup_neutral': require('../../assets/exgif/pullup_neutral.gif'), // pull up (neutral grip)
  'pullup_weighted': require('../../assets/exgif/pullup_weighted.gif'), // weighted pull-up
  'pushups': require('../../assets/exgif/pushups.gif'), // push-up
  'rack_pull': require('../../assets/exgif/rack_pull.gif'), // barbell rack pull
  'rdl': require('../../assets/exgif/rdl.gif'), // barbell romanian deadlift
  'rear_delt_fly': require('../../assets/exgif/rear_delt_fly.gif'), // dumbbell rear fly
  'reverse_barbell_row': require('../../assets/exgif/reverse_barbell_row.gif'), // barbell reverse grip bent over row
  'reverse_crunch': require('../../assets/exgif/reverse_crunch.gif'), // reverse crunch
  'reverse_curl': require('../../assets/exgif/reverse_curl.gif'), // barbell reverse curl
  'reverse_lunge': require('../../assets/exgif/reverse_lunge.gif'), // dumbbell rear lunge
  'reverse_pec_deck': require('../../assets/exgif/reverse_pec_deck.gif'), // lever seated reverse fly
  'reverse_pushdown': require('../../assets/exgif/reverse_pushdown.gif'), // cable reverse-grip pushdown
  'reverse_wrist_curl': require('../../assets/exgif/reverse_wrist_curl.gif'), // dumbbell reverse wrist curl
  'rope_hammer_curl': require('../../assets/exgif/rope_hammer_curl.gif'), // cable hammer curl (with rope)
  'rope_pullover': require('../../assets/exgif/rope_pullover.gif'), // cable straight arm pulldown (with rope)
  'rope_pushdown': require('../../assets/exgif/rope_pushdown.gif'), // cable pushdown (with rope attachment)
  'russian_twist': require('../../assets/exgif/russian_twist.gif'), // russian twist
  'seated_calf_raise': require('../../assets/exgif/seated_calf_raise.gif'), // lever seated calf raise
  'seated_db_curl': require('../../assets/exgif/seated_db_curl.gif'), // dumbbell seated bicep curl
  'seated_french_press': require('../../assets/exgif/seated_french_press.gif'), // ez barbell seated triceps extension
  'seated_leg_curl': require('../../assets/exgif/seated_leg_curl.gif'), // lever seated leg curl
  'seated_ohp': require('../../assets/exgif/seated_ohp.gif'), // barbell seated overhead press
  'seated_row_single': require('../../assets/exgif/seated_row_single.gif'), // cable seated one arm alternate row
  'seated_row_v': require('../../assets/exgif/seated_row_v.gif'), // cable seated high row (v-bar)
  'seated_row_wide': require('../../assets/exgif/seated_row_wide.gif'), // cable seated wide-grip row
  'side_bend': require('../../assets/exgif/side_bend.gif'), // dumbbell side bend
  'side_plank': require('../../assets/exgif/side_plank.gif'), // bodyweight incline side plank
  'single_arm_overhead_cable': require('../../assets/exgif/single_arm_overhead_cable.gif'), // cable standing reverse grip one arm overhead tricep extension
  'single_arm_pulldown': require('../../assets/exgif/single_arm_pulldown.gif'), // cable one arm pulldown
  'single_arm_pushdown': require('../../assets/exgif/single_arm_pushdown.gif'), // cable one arm tricep pushdown
  'single_db_overhead': require('../../assets/exgif/single_db_overhead.gif'), // dumbbell seated reverse grip one arm overhead tricep extension
  'smith_bench_press': require('../../assets/exgif/smith_bench_press.gif'), // smith bench press
  'smith_decline_press': require('../../assets/exgif/smith_decline_press.gif'), // smith decline bench press
  'smith_incline_press': require('../../assets/exgif/smith_incline_press.gif'), // smith incline bench press
  'smith_ohp': require('../../assets/exgif/smith_ohp.gif'), // smith seated shoulder press
  'smith_row': require('../../assets/exgif/smith_row.gif'), // smith bent over row
  'smith_shrug': require('../../assets/exgif/smith_shrug.gif'), // smith shrug
  'smith_squat': require('../../assets/exgif/smith_squat.gif'), // smith squat
  'spider_curl': require('../../assets/exgif/spider_curl.gif'), // ez barbell spider curl
  'squat': require('../../assets/exgif/squat.gif'), // barbell full squat
  'standing_calf_raise': require('../../assets/exgif/standing_calf_raise.gif'), // lever standing calf raise
  'standing_leg_curl': require('../../assets/exgif/standing_leg_curl.gif'), // standing single leg curl
  'step_up': require('../../assets/exgif/step_up.gif'), // dumbbell step-up
  'stiff_leg_dl': require('../../assets/exgif/stiff_leg_dl.gif'), // dumbbell stiff leg deadlift
  'straight_arm_pulldown': require('../../assets/exgif/straight_arm_pulldown.gif'), // cable straight arm pulldown
  'sumo_deadlift': require('../../assets/exgif/sumo_deadlift.gif'), // barbell sumo deadlift
  'tbar_row': require('../../assets/exgif/tbar_row.gif'), // lever t bar row
  'treadmill': require('../../assets/exgif/treadmill.gif'), // run (equipment)
  'upright_row': require('../../assets/exgif/upright_row.gif'), // barbell upright row
  'vbar_pushdown': require('../../assets/exgif/vbar_pushdown.gif'), // cable triceps pushdown (v-bar)
  'walking_lunges': require('../../assets/exgif/walking_lunges.gif'), // walking lunge
  'woodchop': require('../../assets/exgif/woodchop.gif'), // cable twist
  'wrist_curl': require('../../assets/exgif/wrist_curl.gif'), // barbell wrist curl
  'wrist_roller': require('../../assets/exgif/wrist_roller.gif'), // wrist rollerer
  'zottman_curl': require('../../assets/exgif/zottman_curl.gif'), // dumbbell zottman curl
  'machine_fly': require('../../assets/exgif/machine_fly.gif'), // cable middle fly
  'pec_deck': require('../../assets/exgif/pec_deck.gif'), // cable standing fly
  'lying_db_curl': require('../../assets/exgif/lying_db_curl.gif'), // dumbbell lying supine curl
  'machine_preacher_curl': require('../../assets/exgif/machine_preacher_curl.gif'), // dumbbell preacher curl
  'bayesian_curl': require('../../assets/exgif/bayesian_curl.gif'), // cable curl
  'nordic_curl': require('../../assets/exgif/nordic_curl.gif'), // inverse leg curl (bench support)
  'smith_calf_raise': require('../../assets/exgif/smith_calf_raise.gif'), // smith standing leg calf raise
};
