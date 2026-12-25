import type { Gear } from '../lib/types'

/**
 * Other gyms that come with the app, each added to your places once.
 *
 * Numbered on purpose. This repo is public, and a real name here would tell
 * anyone reading it where someone trains. Rename them in the app instead: the
 * name is saved on the phone and never comes back here.
 *
 * Only a starting point. Once added, a gym is edited in the app like any other
 * place, and changing it here does nothing to a phone that already has it.
 */
export interface StarterGym {
  /** Goes in front of its exercise ids, so it can never change. */
  id: string
  name: string
  /** Same format as `RAW_NOTES`. */
  notes: string
  gear: Partial<Gear>
  /**
   * Slug of a name here -> the first place's exercise it shares a history with.
   * Dumbbell lifts only: the weight on a machine means nothing in another gym.
   */
  shared: Record<string, string>
}

export const STARTER_GYMS: StarterGym[] = [
  {
    id: 'gym-1',
    name: 'Gym 1',
    gear: { weightStep: 7, maxDumbbell: 10, dumbbellStep: 2 },
    shared: {
      'lateral-raises': 'lateral-raise',
      'bulgarian-split-squats': 'bulgarian-split-squats',
    },
    notes: `
Push
Chest press - 77x10 77x8 77x6
Shoulder press - 50x9 50x8 50x8
Triceps (single) - db 10x9 10x9 10x8
Lateral raises - db 10x21 10x18

Pull
Row - 70x9 70x9 70x8
Pulldown - 70x9 70x8 70x8
Face pulls - 43x11 43x10
Rear delt fly - db 10x11 10x12
Dumbbell curls - db 10x15+5

Legs
Bulgarian split squats - db 10x24 10x15
Leg extension - 70x9 70x9 70x10 70x9
Hamstring curls - 29x6 29x7 29x8
`,
  },
  {
    id: 'gym-2',
    name: 'Gym 2',
    gear: { weightStep: 2.5, maxDumbbell: 40, dumbbellStep: 2 },
    shared: {
      'dumbbell-press': 'dumbbell-press',
      'lateral-raises': 'lateral-raise',
      'hammer-curls': 'hammer-curls-sitting-alternate',
    },
    notes: `
Pull: Workout 1
Leg press - 210x11 210x9 210x8 (h4)
Pullups - 11 7 6
Inclined bench row - db 24x10 24x10
OR
Row - 26.25x12 26.25x12 26.25x13
Facepulls - 26.25x13 28.75x11 28.75x10 (h10, start from 31.25)
Hammer curls - db 12x11+1 12x6+5 12x1+7
Shrugs - db 40x7 40x6

Push: Workout 2
Dumbbell press - db 28x9 28x8 24x10
Cable fly - 18.75x11 18.75x11 18.75x10 (h7)
Lateral raises - db 20x7 20x7 20x8
Triceps (cable) pushdown - 28.75x11 28.75x9 28.75x10
`,
  },
]
