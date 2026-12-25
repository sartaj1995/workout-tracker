# Manual

Everything the [README](../README.md) doesn't need to say up front: the full
notes format, backups, and the handful of design decisions that explain why the
app behaves the way it does.

- [Writing your notes](#writing-your-notes)
- [Editing exercises in the app](#editing-exercises-in-the-app)
- [Training in more than one place](#training-in-more-than-one-place)
- [Fixing a saved workout](#fixing-a-saved-workout)
- [Other activities](#other-activities)
- [How progress is scored](#how-progress-is-scored)
- [When a lift stops moving](#when-a-lift-stops-moving)
- [Bests](#bests)
- [Workload](#workload)
- [Backups](#backups)
- [Backing up to Google Drive](#backing-up-to-google-drive)
- [Design decisions](#design-decisions)
- [Project layout](#project-layout)

---

## Writing your notes

Everything comes from [`src/data/notes.ts`](../src/data/notes.ts), which holds
your notes in the exact shape you already write them:

```
Push
Chest press (sitting) - 85x9 80x8 75x8 70x8+55x3+45x3
OR
Dumbbell press - 30x10 25x11 25x10 25x9
```

| Syntax | Meaning |
| --- | --- |
| `Push` / `Pull` / `Legs` / `Upper` | Day heading |
| `Pull: Workout 1` | The same day, under your own name for it |
| `Name - 80x9 75x8` | Exercise, then `weight x reps` per set |
| `70x8+55x3` | `+` chains drop sets onto the same set |
| `10x15+5` | Five more reps at the same weight, done differently |
| `OR` between two lines | Makes them alternatives you pick between |
| A blank line inside a day | Everything below it is optional / extra |
| `... (note)` after the sets | Becomes the exercise note |
| A bare name, no ` - ` | Reuses an exercise from an earlier day |
| `110s` / `20x45s` | A timed hold, or a carry — weight × seconds |
| `plate` before the sets | The numbers are pin positions, not kilos |
| `db` before the sets | Dumbbells. Not needed if the name says so |

Machines numbered by plate rather than kilos, and lifts measured in reps or
seconds instead of weight, are listed in `OVERRIDES` at the bottom of the same
file.

Anything measured in seconds gets a **stopwatch** beside its set, since you
can't count a wall sit in your head while you're in it. Tapping it doesn't
start counting straight away — it starts a **get-ready countdown**, five
seconds by default, silent at first and then ticking on the last three with a
higher tone for *go*. That's your time to get to the bar. Tapping again before
*go* cancels, and records nothing.

Once it's counting, the row is a large clock you tap anywhere to stop. Walking
back to the phone is part of that span, so a fixed **trim** comes off the end —
two seconds by default. Both numbers live in **Settings → Timed holds**, and
`0` turns either off.

Stopping writes the seconds in and ticks the set off, which starts your rest —
you shouldn't have to go hunting for the tick the moment you come off the bar.
The number is always rounded **down**, because it feeds your best-hold chart
and an error there should lean towards under-crediting rather than inventing a
best you never held. A hold with under a second left after the trim records
nothing at all, rather than a zero that would look ticked and then vanish when
the workout saves. Typing a number in by hand still works, for correcting one.

Edit, redeploy, and the app picks the changes up on its own — it fingerprints
the notes and rebuilds the catalog when they differ. **Settings → Reload
exercises from notes** forces the same thing. Everything you've logged is left
alone either way.

Removing an exercise from the notes *retires* it rather than deleting it: it
stops being offered in new workouts, but past sessions and its progress chart
still render.

---

## Editing exercises in the app

**Settings → Edit exercises** opens the same notes in a text box. No deploy, no
laptop — add a machine your gym just got while you're standing in front of it.

**Your edits win from then on.** The notes in `src/data/notes.ts` are the
starting point, not a standing instruction, so redeploying the app won't
overwrite what you've written. The same screen has *Go back to the notes in the
app build* if you want the file back in charge.

### Renaming, and why it asks

Exercise ids are made from names, so tidying `Chest sup row` into `Chest
supported row` looks to the app like one exercise disappearing and an unrelated
one arriving. Left alone, every session, chart, best and stall count would stay
behind on a name you can no longer see, and the new one would start from zero.

So anything that both appears and disappears in the same edit gets a question
before the edit counts: *is this a rename, or something new?* Answer "renamed
from" and the exercise keeps its id under the new name — history, chart, best,
and how it's measured all come with it. The app pre-selects a guess when two
names are close, but it only ever pre-selects; the confirmation is yours.

### Removing

Taking an exercise out of the notes **retires** it. It stops being offered in
new workouts, and everything logged under it stays exactly where it is. Put the
name back and it returns, history and all. Nothing you write in this box can
delete a workout.

### Before you save

Under the box is a running count per day, which should match what the home
screen says, plus warnings for lines that parsed to nothing — a name above the
first day heading, a bare name that matches no earlier exercise, or the long
dash a phone keyboard makes instead of ` - `. That's the part a deploy used to
do for you.

---

## Training in more than one place

The button at the top of the Train screen says where you are. Tap it to switch,
or to add somewhere new. The app remembers the last one, so there's nothing to
answer on the days you haven't moved. Once you have more than one place, the
Start button names it too, which is your last chance to notice you forgot.

| Belongs to the place | Goes with you |
| --- | --- |
| Exercises, and which side of each `OR` you use | Every saved workout |
| Last time's numbers | Streak, week strip, eight-week grid |
| Bar, plates, weight jump and heaviest dumbbell | What's up next |
| Exercise notes, like seat height | Rest timer, sound, rep ceiling |

So a Push day in one city still makes Pull the one that's due in the next, and
the grey numbers are always ones you lifted on the equipment in front of you.

### Gym 1 and Gym 2

Two smaller gyms come with the app, already filled in. Tap the pencil beside one
to give it its real name, which is saved on your phone and in your own backups,
and nowhere else. That's why they're only numbered in the code: the project is
public, and a real name there would say where you train.

Each is added once. Edit it like any other place, or remove it if it's no use to
you, and it won't come back or change with an update.

### Adding one

Give it a name, then either copy the exercises from a place you already have or
start empty. Either way you land in the same notes box as **Edit exercises**. If
you copied, change the numbers too: they're what you'll see the first time.

A place only has the days its notes have headings for, in the order they're
listed. If you don't split by Push, Pull and Legs there, put the closest one in
front of your own name, like `Pull: Workout 1`. The app shows *Workout 1*
everywhere, and still knows what it counts as when working out what's up next.

### Same lift, or a different one?

Before a new place is saved, the app asks about any exercise you may already
track somewhere else.

- **Same as** gives both places one history and one best. Right when the weight
  means the same thing in each: dumbbells, your own bodyweight.
- **New here** starts its own. Right for machines and cables, where 50 on one
  stack isn't 50 on another.

**Same as** is only ever picked for you when the names match and both sides are
known to be dumbbells or bodyweight. A name alone isn't enough: a rear delt fly
can be dumbbells in one gym and a machine in the next. Names are compared
ignoring plurals and word order.

Even a shared exercise keeps its last-time numbers and its *not moving* warning
per place. A rack that stops at 20 kg would otherwise suggest 30, then tell you
you've stalled. Only exercises measured the same way are offered, so kilos never
end up on a chart with plate numbers.

To change your mind later, rename the exercise in **Edit exercises** and answer
the question again. Workouts already logged stay with the history they went to.

### When the dumbbells run out

**Settings → Heaviest dumbbell** is per place. Once you're lifting it, the app
suggests one more rep instead of a weight that isn't there. **Dumbbell jump** is
the gap between one pair and the next, for a rack that goes up in different
steps from the machines. Both only apply to exercises marked `db`, or with
*dumbbell* in the name.

### Progress in several places

Progress shows one place at a time, starting with where you are. **Everywhere**
puts a shared exercise on a single chart. *Not moving* is left out of that view,
and Workload doesn't offer it, because with gyms mixed both would mostly be
telling you which gym you were in.

### Forgot to switch?

In **History**, open the workout and tap *change place*. Exercises the other
place also has, by name, move onto its history. Any it doesn't have stay where
they were, and it tells you which before you save.

### Leaving one behind

Tap the pencil beside a place to rename or archive it. Archiving only takes it
off the list. A place you never logged anything at can be removed outright.

---

## Fixing a saved workout

Open **History**, tap a workout to expand it, then tap any exercise line. You
can correct a number you mistyped, add the set you forgot to tick off, remove
an exercise from that day, or delete the workout outright. Clearing a set's
numbers removes the set; removing the last exercise removes the workout.

**The date is editable too**, from *change date* on the same expanded card.
Both timestamps move together by whole days, so a duration that was actually
measured survives the move. It's worth being careful with: your streak, the
eight-week grid, "last trained" and which session comes up next all read from
these dates.

**Deleting one is undoable for eight seconds.** A bar appears with the workout
you removed and an *Undo* button; past that, only a backup brings it back. The
confirmation before it stays, because it tells you what's at stake — how many
sets go, and that the charts lose those points.

Undo puts the prefills back too, not just the row. Deleting the newest session
holding an exercise moves its ghost numbers to the one before it, so restoring
the session has to move them again.

### A workout you forgot to log

Start the day as normal, tap in what you did from memory, and set **Date** in
the finish sheet to the day it happened. It defaults to today, so it stays out
of the way the rest of the time.

A workout logged this way carries **no duration**. The minutes it took to type
in aren't the minutes it took to do, and a made-up duration sitting beside real
ones is worse than admitting the time is unknown.

It also won't become next session's prefill unless it deserves to be. Prefills
come from the newest session holding that exercise, so reconstructing last
Tuesday leaves this Friday's numbers in charge — and moving a date around
recomputes which session wins.

The prefill follows the correction. A seed — the ghost numbers you see next
session — is only ever "whatever the latest session said", so fixing a wrong
number moves it too. Otherwise next week's ghosts would still show the mistake,
and accepting them would write it straight back in. Correcting an *older*
session leaves the seed alone, because a newer one still has the last word, and
deleting the only session an exercise appears in puts its seed back to the
starting numbers in your notes.

Notes turn up wherever the numbers they explain do. Tap a point on either
Progress chart and you get that session underneath it — the date, the figure,
what you actually did, and the note. On Workload the exercise and set counts
come too, because a low point is usually a session cut short, and *3 exercises ·
7 sets* against the usual ten says so before the note has to. The lists below
each chart show notes as well, so a run of sessions can be read without tapping
through them.

Each workout also carries a **note** of its own — how you slept, what hurt,
what to change next time. It's offered when you save the workout, since that's
the only moment you still remember, and it can be added or edited here later.
That's separate from an exercise's note, which is a standing setup reminder
that shows every time you train it.

---

## Other activities

Anything that isn't one of your gym days — squash, a run, a swim. **Log another
activity** on the home screen takes a name, a day and an optional number of
minutes. The day is editable because these usually get logged the next morning
rather than on the spot.

They count towards your week and your streak, since you plainly trained. They
never change which session is up next, though: a game of squash isn't a
substitute for Push day.

**Correcting one.** Tap it in History. The same sheet that logs an activity
opens pre-filled, so the name suggestions are there for fixing a typo as much
as for the first entry. Changing only the name leaves the timestamp exactly
where it was — correcting a spelling shouldn't quietly restamp when the thing
happened. Changing the day moves it, and the list re-sorts.

**Deleting one** asks first, then leaves eight seconds to undo — the same as a
workout. The question is there because tapping the row opens the editor, which
makes the cross beside it the easy thing to hit by mistake; it catches that
before anything changes, where you're already looking. The undo is for saying
yes about the wrong one, and brings back the same row rather than a copy. That
offer stands even when what you deleted was the last thing in your history.

---

## How progress is scored

Every exercise gets one number per session — its *score* — and that's what the
Progress tab charts. The score is always taken from the **single best set** of
that exercise in that session, never a sum or an average, so adding a fourth set
doesn't move the curve unless it was your hardest.

What "best" means depends on how the exercise is measured:

| Metric | Example | Score | Chart label |
| --- | --- | --- | --- |
| `weight_reps` | `80x9` | `weight × (1 + reps / 30)` — Epley | est. 1RM (kg) |
| `reps` | pull-ups | best rep count | best set |
| `time` | wall sit | best hold in seconds | best hold |
| `weight_time` | farmer's carry | `weight × seconds` | best hold |

The percentage beside the chart compares the first session on record with the
latest — not with your best — so a deliberate deload shows as a dip rather than
being hidden.

**On Epley.** It assumes a weight you can move for 9 reps sits about 30% below
your true single. It's reasonable between 1 and 10 reps and increasingly
optimistic above that; at 20 reps it claims `weight × 1.67`. It's also slightly
wrong at the bottom — a true single scores `weight × 1.033`, not `weight`. None
of this matters much for tracking yourself over time, because the bias is
consistent: the curve's shape is trustworthy even where its absolute value
isn't. Don't read the number as a weight to load on a bar.

**Drop sets are excluded.** `70x8+55x3+45x3` scores identically to `70x8`. The
drops are accumulated fatigue rather than evidence of a higher ceiling, so
counting them would inflate the estimate on exactly the sessions where you were
most tired. They *are* counted in session volume, which is what History totals.

**Plate-numbered machines** still run through Epley, and the axis reads
`est. 1RM (plate)`. Since the input is a plate index rather than kilos, the
output is only meaningful compared against itself on that same machine.

An exercise appears in the Progress picker as soon as it has one saved session,
but the curve only says anything from the second onwards.

---

## When a lift stops moving

Every exercise is counted against its own best: **sessions since your best** is
how many you've logged since the last time you beat it. Zero means the most
recent session *was* the best one.

Past four, the app says so — in the workout itself as a chip on the exercise
card, and at the top of **Progress → Lifts** as a list of everything that has
stopped going up, worst first. Four is low enough to catch a plateau while
there's still something to do about it, and high enough that one ordinary week,
or a session you went into tired, doesn't set it off.

Progress also offers somewhere to restart from: about a tenth off the weight,
rounded to a jump you can actually make. The point isn't the lighter weight —
it's clearing the old number with room to spare, so the way past it comes with
it. Nothing is offered for rep-only exercises, because there's no weight to come
down to and telling you to do fewer pull-ups isn't a plan.

Counting from the best, rather than from a rolling average, is deliberate: it's
what progressive overload actually asks. Sooner or later the number has to go
up again.

---

## Bests

**Progress → Bests** lists every exercise's single hardest set, newest first,
with a *new* badge on anything set in the last three weeks. Tapping a row opens
that exercise's chart.

Sorted by *when* rather than by size or name on purpose. The size of a best
isn't comparable between exercises — 43 on a dumbbell press and 18 on a
plate-numbered pulldown aren't the same kind of number — so ranking by it would
invite a comparison that means nothing. When you last moved something is a real
question.

It's the counterpart to *Not moving* on the Lifts tab: that lists what has
stopped going up, this lists what went up and when. An exercise near the bottom
of Bests and near the top of Not moving is the same fact told twice.

The best is whichever session scored highest, which isn't always the most
recent one — it's scored the same way the charts are, so drop sets don't count
towards it.

---

## Workload

**Progress → Workload** adds up every kilo you moved in a session — weight ×
reps across every set and drop set — and charts it over time, with the last four
sessions compared against the four before them.

**One day at a time, never all on one line.** A Legs session moves several times
the tonnage of a Push one, so a combined chart would be a sawtooth that tracks
which day it was rather than whether you're doing more.

Only lifts measured in kilos count. Plate-numbered machines and timed holds are
left out: their numbers aren't kilos, and adding them in would make the total
mean nothing.

**Dumbbell and one-arm work counts twice.** You write down what's in one hand,
so a 30 kg dumbbell press moves 60 kg on every rep. Without counting both, the
same slot swings wildly for no reason — 3 sets of dumbbell press read 825 kg
against 2,005 kg for the machine press it alternates with, which says nothing
about how hard either was.

Which exercises those are isn't guessable from a name, so **Settings → Which
exercises count twice** asks. Tick anything where the number is per hand and
both sides get worked: two dumbbells, or one arm at a time logged as a single
set. For alternating work it comes down to what your reps mean — tick it if
`12.5x13` is thirteen per arm, leave it if thirteen is the whole set.

Every workload figure is worked out fresh from your sets, so ticking one
corrects your whole history rather than only what comes next.

**Progress charts are deliberately left alone.** A dumbbell number there means
one dumbbell, which is how dumbbell lifts are normally quoted, and the chart is
about your own progression rather than a claim about total load. Workload is
the opposite: it says "kg moved", so it has to be true.

---

## Backups

Data lives in `localStorage`, so clearing your browser data erases it.
Under **Settings → Your data**, **Export backup** writes a JSON file and
**Import backup** restores it.

### Taking the data elsewhere

**Settings → Export sets as CSV** writes one row per set, oldest first, for a
spreadsheet. That grain is deliberate: a set is the atomic thing this app
records, and a session's volume, an exercise's best or a month's tonnage are
all a pivot away from it. Anything coarser would bake one summary in and throw
the rest away.

Drop sets get their own rows, flagged in `kind` and carrying their parent's set
number. They count towards volume but not towards a score, and separate rows
are the only shape that lets a spreadsheet honour both.

The `score` and `volume_kg` columns carry the app's own rules rather than
leaving you to rebuild them — Epley, drops excluded from scoring, per-side work
doubled, plate-numbered and timed exercises left out of the kilo total. Sum
`volume_kg` for a date and you get exactly what the Workload chart shows.

It's an export, not a backup: nothing reads a CSV back in. The JSON backup is
still the one to keep.

---

## Backing up to Google Drive

Better: connect Google Drive in Settings and it keeps one backup file in your
own Drive, re-uploaded automatically after every workout you save. Free, no
server of your own, and the same file restores onto a laptop.

It uses the [`drive.file`](https://developers.google.com/identity/protocols/oauth2/scopes)
scope, which reaches only files the app itself created — Google classes that as
non-sensitive, so there's no verification and no "unverified app" warning, and
none of your other Drive files are visible to it.

Setup is once, about fifteen minutes:

1. In [Google Cloud Console](https://console.cloud.google.com), create a project.
2. **APIs & Services → Library**, search *Google Drive API*, **Enable**.
3. **OAuth consent screen** → **External**. Fill in app name and your email.
4. **Publish** the app rather than leaving it in Testing. `drive.file` is
   non-sensitive so publishing needs no review, and Testing mode expires your
   sign-in every 7 days.
5. **Credentials → Create credentials → OAuth client ID → Web application**.
   Under *Authorised JavaScript origins* add your deployed URL, and
   `http://localhost:5173` if you run it locally. Leave redirect URIs empty —
   this flow doesn't use them.
6. Copy the client ID.
7. In Vercel, **Settings → Environment Variables**, add
   `VITE_GOOGLE_CLIENT_ID` with that value, then **redeploy**. Vite bakes env
   vars in at build time, so a redeploy is required.

The client ID is public — it ends up in the JavaScript bundle by design, and is
not a secret. Without it the Drive section just says it isn't configured.

**Conflicts:** a backup never overwrites a copy this device hasn't seen. If you
log on two devices, Settings says so and lets you choose which one wins rather
than silently picking.

**Signing in again:** Google's browser sign-in lasts about an hour and can't be
renewed unattended, so by the end of a workout it has usually lapsed. Saving the
workout renews it — that tap is what lets the app ask — and Google normally
settles it without asking anything, since you've already granted access. If
you're offline it doesn't try, and the backup waits for signal instead.

---

## Design decisions

**Substitute days.** `Upper` is marked as a substitute rather than part of the
rotation (the `rotation` flag on `DAYS` in [`src/data/parse.ts`](../src/data/parse.ts)).
It sits under *Short on time* on the home screen, never claims the **Up next**
badge, and training it doesn't change which rotation day comes next — swapping
it in for a Push day leaves Push just as overdue as it was.

**Shared exercises.** A day can reuse an exercise from an earlier day by listing
its name on its own, with no sets — that's how `Upper` is built out of Push and
Pull lifts. It's the **same exercise**, not a copy: one history, one progress
chart, and it brings its `OR` alternatives with it. Which side of a pair you're
using is remembered per day, though — dumbbells on Push and the machine on Upper
is fine, and switching one doesn't disturb the other.

**One name, one exercise.** Ids are made from names, so writing the same name
under two days doesn't give you two of them — the second line can only point at
the first, and you'd get one shared history spread across both days. Writing it
twice *with sets* is flagged for that reason: the first line's numbers stand,
the day still gets the exercise, and a warning tells you what happened.

When you want the same movement tracked separately on two days — the same
rear delt fly done heavy on Pull and as a finisher on Push, say — give them
different names. `Rear delt fly` and `Rear delt fly (push)` are two exercises
with their own history, charts and stall detection, which is the same trick
`Tricep pushdown (single)` and `(bar)` already use.

Two gyms whose machines share names don't need that trick — see
[Training in more than one place](#training-in-more-than-one-place), and
[MULTI-GYM.md](MULTI-GYM.md) for how it's put together.

**Switching an `OR` never costs you work.** Tapping the other side of a pair
swaps it in while the card is still empty — that's the everyday case, deciding
what you're doing before you start. Once anything is typed or ticked, the
alternative is added *below* instead of replacing it, so the sets you already
logged stay put and you can log both halves in one session. That's also how you
deliberately do both: log a set on one, then tap the other.

**Defaults come from the notes.** Whichever side of an `OR` pair is listed
**first** is the one offered by default. Because the notes decide that, editing
them clears any choice you'd swapped to inside the app — otherwise an old in-app
pick would quietly override the order you just wrote.

**The set stopwatch counts from the wall clock.** It stores the moment you
started rather than a running total, so the number is right no matter what the
page was doing in between — a locked screen or a backgrounded tab throttles the
interval that repaints it, but not the subtraction.

**The hold countdown uses sound, and unlike the rest alert it is reliable.**
The same technique — tones handed to the audio clock ahead of time — with the
opposite outcome. Five seconds fired from a tap, with the page in front of you
and the screen held awake, never lasts long enough to reach the suspension that
breaks the alert below. That difference is why the two live in separate
modules rather than sharing one.

**Rest alerts fire from the audio clock.** The beep is scheduled when rest
*starts* rather than played when a timer notices zero — a backgrounded page has
its timers throttled to the point of never firing. The screen is also held awake
while a workout is open (**Settings → Keep screen on**).

That alone wasn't enough, because the audio clock has a way of stopping too. A
context with nothing playing is suspended the moment the page goes to the
background, and its clock stops with it — so the beep waiting on that clock
either arrives late by however long the phone was away, or never arrives. Two
things now hold it together: a tone far too low and too quiet to hear plays for
the length of each rest, which is enough to keep the context running; and on
coming back to the app the two clocks are compared, so any time the audio clock
slept through is corrected for. If rest is already over by then it sounds
straight away, which is worse than on time and much better than never.

**Empty days.** A heading with nothing under it is a day you haven't filled in
yet. It shows on the home screen as *Not set up yet* and can't be started. A day
with no heading at all isn't shown.

---

## Project layout

```
src/
  data/notes.ts      your notes, verbatim
  data/gyms.ts       other gyms the app comes with, numbered rather than named
  data/parse.ts      notes -> exercise catalog
  lib/types.ts       data model
  lib/calc.ts        1RM, volume, plate maths, progression hints
  lib/state.tsx      app state + localStorage persistence
  lib/storage.ts     load/save/export/import, and upgrading older saves
  lib/places.ts      which exercises and sessions belong to which gym
  lib/useRestTimer.ts
  lib/useWakeLock.ts
  lib/drive.ts       Google Drive auth + REST calls
  lib/sync.ts        backup/restore orchestration and conflict handling
  components/        screens and the exercise card
public/sw.js         offline cache
scripts/make-icons.mjs  regenerates the PWA icons (npm run icons)
```

```bash
npm run dev      # vite dev server
npm run build    # tsc -b && vite build
npm run lint     # oxlint
npm run icons    # regenerate the PWA icons
```
