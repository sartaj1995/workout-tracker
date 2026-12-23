/**
 * Your gym notes, kept in the exact shape you already write them in.
 *
 * Format:
 *   Push / Pull / Legs / Upper  day heading
 *   Pull: Workout 1           the same, with your own name for it
 *   Name - 80x9 75x8 ...      one exercise; "weight x reps", space separated
 *   70x8+55x3+45x3            a "+" chains drop sets onto the same set
 *   10x15+5                   ... or adds more reps at the same weight
 *   db 10x12 10x10            "db" before the sets means dumbbells
 *   OR                        links the exercise above and below as a choice
 *   (blank line)              everything after it in that day is optional/extra
 *   ... (some note)           trailing parentheses become the exercise note
 *
 * A heading with nothing under it is a day you haven't filled in yet; the app
 * shows it as empty rather than letting you start it.
 *
 * Edit this and the app updates. Use "Reload from notes" in Settings.
 */
export const RAW_NOTES = `
Push
Dumbbell press - 30x10 25x11 25x10 25x9
OR
Chest press (sitting) - 85x9 80x8 75x8 70x8+55x3+45x3
Cable fly (down) - 40x6 35x9 30x11
OR
Pec fly - 70x9 65x9 60x12
Lateral raise - 25x7 22.5x9 22.5x8 20x11+15x4+10x4+7.5x5
OR
Lateral raise machine - 45x13 40x11 40x11 40x10+30x5+20x6
Tricep pushdown (single) - 25x8 20x12 20x8 20x7
OR
Tricep pushdown (cable) - 80x7 70x10 70x7 65x8+55x4+45x4+35x3
OR
Tricep pushdown (bar) - 75x10 70x10 65x10 65x9+50x5+40x5+30x5+25x5
OR
Overhead raise - 12.5x7 10x11 10x9 10x

Dumbbell shoulder press - 15x10 15x10 17.5x8 17.5x9
Rear delt fly (push) - 60x10 60x9
Face pulls (push) - 60x10 60x9

Pull
Chest sup row - 60x8 55x10 50x9 45x11
OR
Machine row - 80x9 75x8 70x9 70x8
Lat pulldown (neutral) - 80x10 75x9 75x8 70x9+50x5+35x9 (make 55 n 45)
Face pulls - 70x10 65x11 60x12 60x12+50x5+40x6+30x6
Shrugs - 45x10 45x9 40x11
Rear delt fly - 60x12 60x12 55x12 (start from 65)
Hanging (sec) - 38 33 35
Hammer curls (sitting, alternate) - 12.5x13 15x10 15x9 17.5x7+12.5x6

Inc Bench row (1st stop) - 30x8 30x7 30x7 30x
Bicep curls (sitting, cable) - 6x11 6x10 7x8 7x7+4x8+3x8
Farmer carry - 15x60 15x70 20x60 20x60
Bicep curls - 12.5x12 15x9 17.5x6 17.5x5+15x4+12.5x4
Skiers - 10x11 10x11 12.5x9 12.5x10
Lat pulldown (wide) - 10x15 12x12 13x10 14x8 (Inc 1st set to plate 11)
Cable row (one-arm) - 5x9 5x8 5x10 6x8
Bicep curls (eezee) - 7.5x15 10x12 15x6 12.5x
Shrugs (bench press machine) - 16x15 20x12 20x12 20x14 (inc)
Rear delt fly (inc bench) - 7.5x15 10x11 12.5x9 12.5x8+7.5x10
Single arm row - 20x12 25x10 30x7 30x8
Deadlift - 20x15 25x12 30x10 35x8

Legs
Leg press - 120x12 120x9 110x10 100x12 (start from 130)
OR
Bulgarian split squats - 20x7 15x8 15x7 15x6
Leg extension - 102.5x10 102.5x10 102.5x10 102.5x10+82.5x2
Hamstring curls - 75x10 70x10 65x11 65x10
Adductor - 85x10 80x9 75x9 70x10
Wall sit - 110s

Upper
Dumbbell press
Chest sup row
Lat pulldown (neutral)
Lateral raise
Tricep pushdown (single)
`

/**
 * Things the notes can't express on their own: which machines are numbered by
 * plate rather than kilos, and which lifts aren't measured in weight x reps.
 */
export const OVERRIDES: Record<string, { unit?: 'plate'; metric?: 'reps' | 'time' | 'weight_time' }> = {
  'hanging-sec': { metric: 'time' },
  'wall-sit': { metric: 'time' },
  'farmer-carry': { metric: 'weight_time' },
  'bicep-curls-sitting-cable': { unit: 'plate' },
  'lat-pulldown-wide': { unit: 'plate' },
  'cable-row-one-arm': { unit: 'plate' },
  'shrugs-bench-press-machine': { unit: 'plate' },
}
