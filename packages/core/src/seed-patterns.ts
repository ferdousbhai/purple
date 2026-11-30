import type { ShowcasePattern } from "./showcase-patterns.ts";
import type { MoodId } from "./moods.ts";

export interface SeedPattern extends ShowcasePattern {
  /** The mood this piece is filed under, or null for the gallery alone. */
  mood: MoodId | null;
}

/**
 * The opening set for the public gallery, filed by mood, each piece inside
 * Purple's safe Strudel surface and exercised against the real engine in
 * packages/ui/src/strudel-examples.test.ts. scripts/seed-patterns.mjs turns
 * the list into the migration that loads it into D1. Append only: gallery
 * order and the stored ids both follow from position and title. A piece that
 * comes out of the list goes into RETIRED_SEED_TITLES, which deletes its row.
 */
export const SEED_PATTERNS: readonly SeedPattern[] = [
  {
    title: "Warehouse 4AM",
    mood: "energy",
    code: `stack(
  s("bd*4").bank("RolandTR909").gain(.9).mask("<1 1 1 1 1 1 1 [1 0]>/4"),
  s("[~ hh]*4").bank("RolandTR909").gain("[.5 .8]*4").cut(1).mask("<0 1 1 1 1 1 1 1>/4"),
  s("~ cp ~ cp").bank("RolandTR909").room(.3).gain(.6).mask("<0 0 1 1 0 1 1 1>/4"),
  s("~ ~ ~ [~ oh]").bank("RolandTR909").gain(.4).cut(1).mask("<0 0 0 0 1 1 1 1>/4"),
  note("<c1 c1 c1 [c1 eb1]>*4".add("<0 0 0 0 0 0 5 3>/2")).s("sawtooth").lpf(saw.rangex(200, 1800).slow(16)).lpq(6).ftype("ladder").decay(.15).sustain(0).gain(.7),
  s("metal:3*8").hpf(3000).gain(perlin.range(.1, .35)).pan(rand).mask("<1 1 1 0 1 1 1 1>/4")
).cpm(130/4)`,
  },
  {
    title: "Lagos Rooftop",
    mood: "energy",
    code: `stack(
  s("bd ~ bd ~, ~ ~ rim ~, [~ hh]*4").bank("RolandTR707").gain(.8),
  s("perc:2 ~ perc:4 perc:1 ~ perc:3 ~ perc:5").gain(.5).pan("0.3 0.7").room(.2).mask("<1 1 0 1>/4"),
  stack(
    note("<[e2 ~ e2 g2] [a2 ~ a2 b2]>").mask("<1 0>/8"),
    note("<[c2 ~ c2 e2] [d2 ~ d2 f#2]>").mask("<0 1>/8")
  ).s("jvbass").lpf(900).gain(.8),
  stack(
    n("<0 2 4 3> [~ 5] <7 6> ~".add("<0 2>")).mask("<1 0>/8"),
    n("<7 6 4 5> [~ <4 5>] <2 3> [~ <0 1>]".add("<0 1>")).mask("<0 1>/8")
  ).scale("E4:minor").s("pluck").delay(.3).gain(.6).sometimes(x => x.add(note(12)))
).cpm(118/4)`,
  },
  {
    title: "Amen Sunrise",
    mood: "energy",
    code: `stack(
  s("breaks165").fit().chop(16).gain(.85).sometimesBy(.2, x => x.speed(-1)).lastOf(8, x => x.ply(2)),
  s("bd ~ ~ bd ~ ~ bd ~").bank("RolandTR909").gain(.7).mask("<1 1 1 [1 0]>/4"),
  note("<g1 g1 [g1 bb1] f1 g1 g1 [g1 bb1] f1 eb1 eb1 [eb1 g1] f1 c1 c1 [c1 eb1] d1>").s("jungbass:3").lpf(300).gain(.9).clip(.8),
  note("<[g3,bb3,d4] [f3,a3,c4] [g3,bb3,d4] [f3,a3,c4] [eb3,g3,bb3] [f3,a3,c4] [c3,eb3,g3] [d3,f#3,a3]>/2").s("pad").attack(.5).release(2).gain(.3).room(.7).hpf(400)
).cpm(165/4)`,
  },
  {
    title: "Garage Skip",
    mood: "energy",
    code: `stack(
  s("bd ~ ~ bd ~ ~ bd ~").bank("RolandTR909").gain(.85),
  s("~ cp ~ cp").bank("RolandTR909").gain(.6).room(.2),
  s("[~ hh] [hh ~] [~ hh] [hh oh]").bank("RolandTR909").gain(.5).swingBy(1/5, 8).cut(1),
  stack(
    note("<[e2 ~ e2 ~] [~ g2 ~ b1]>").mask("<1 0>/8"),
    note("<[c2 ~ c2 ~] [~ e2 ~ g1] [d2 ~ d2 ~] [~ f#2 ~ a1] [c2 ~ c2 ~] [~ e2 ~ g1] [b1 ~ b1 ~] [~ d#2 ~ b1]>").mask("<0 1>/8")
  ).s("bass3").lpf(600).gain(.85),
  stack(
    n("<[7 ~ 5 ~] [~ 4 ~ 2]>".add("<0 0 -3 2>")).mask("<1 0>/8"),
    n("<[7 ~ 4 ~] [~ 2 ~ 4] [8 ~ 6 ~] [~ 3 ~ 6] [9 ~ 7 ~] [~ 5 ~ 4] [8 ~ 4 ~] [~ 4 ~ 1]>").mask("<0 1>/8")
  ).scale("E3:minor").s("square").lpf(1200).decay(.2).sustain(0).delay(".3:.1875:.5").gain(.4),
  note("<b4 ~ ~ [g4 e4]>").s("sax:2").gain(.3).room(.5).sometimes(x => x.hurry(.5)).mask("<1 1 0 1>/4")
).cpm(132/4)`,
  },
  {
    title: "Tokyo Arcade",
    mood: "arcade",
    code: `stack(
  stack(
    n("0 4 7 12 7 4 <2 3> 0".add("<0 5 3 -2>")).decay(.1).sustain(.2).mask("<1 0>/8"),
    n("<[5 ~ 7 9] [8 6 4 ~] [6 ~ 4 2] [5 4 5 7] [8 ~ 5 3] [4 6 8 ~] [9 7 4 7] [8 6 [4 6] 8]>").decay(.2).sustain(.3).mask("<0 1>/8")
  ).scale("C4:major").s("z_square").gain(.45).delay(".25:.125:.3"),
  stack(
    note("<c2 f2 g2 a2>*2").mask("<1 0>/8"),
    note("<f2 g2 e2 a2 d2 g2 c2 g2>").ply(2).mask("<0 1>/8")
  ).s("z_triangle").gain(.6),
  s("sbd*4, ~ [white*2] ~ white").decay(.08).sustain(0).gain(.6),
  n("<[0 2 4 5] [7 5 4 2]>*2".add(12)).scale("C4:major").s("z_sawtooth").gain(.2).pan(sine.slow(4)).mask("<1 1 0 1>/4")
).cpm(150/4)`,
  },
  {
    title: "Neon Boulevard",
    mood: null,
    code: `stack(
  s("bd ~ sd ~").bank("LinnDrum").gain(.9).room(.4),
  s("[hh hh] [hh oh] hh [hh hh]").bank("LinnDrum").gain(.45).cut(1),
  note("<a1 f1 c2 g1>*8").s("sawtooth").lpf(800).decay(.15).sustain(0).gain(.6).pan("0.4 0.6"),
  chord("<Am F C G Am F C G F G Am C F G Dm G>").voicing().s("supersaw").detune(.3).unison(4).spread(.6).attack(.05).release(.3).lpf(2000).gain(.35).struct("x ~ x ~ x [~ x] x ~"),
  stack(
    note("<e5 [~ c5] d5 [e5 g5]>/2").mask("<1 0>/8"),
    note("<[a5 ~ ~ g5] [~ e5 ~ ~] [e5 ~ d5 e5] [g5 ~ ~ ~] [a5 ~ ~ c6] [b5 ~ g5 ~] [a5 ~ f5 d5] [~ b4 d5 ~]>").mask("<0 1>/8")
  ).s("square").lpf(1500).vib("5:.2").delay(".4:.375:.5").gain(.3)
).cpm(100/4)`,
  },
  {
    title: "Boom Bap Dust",
    mood: "lofi",
    code: `stack(
  s("bd ~ [~ bd] ~ [bd ~] ~ bd ~, ~ ~ sd ~ ~ ~ sd ~").bank("EmuSP12").gain(.9).swingBy(1/8, 8),
  s("hh*8").bank("EmuSP12").gain("[.5 .3 .6 .3]*2").swingBy(1/8, 8).cut(1),
  stack(
    n("<0 3 5 7>".add("<0 [0 2]>")).mask("<1 0>/8"),
    n("<[7 ~ 5 ~] [2 ~ ~ 4] [3 ~ 6 ~] [4 ~ ~ 1] [7 ~ 9 ~] [9 ~ ~ 7] [8 ~ 6 ~] [4 ~ 1 ~]>").mask("<0 1>/8")
  ).scale("F3:minor").s("gtr").coarse(6).lpf(1800).gain(.5).delay(".2:.375:.3"),
  note("<f1 [~ f1] ab1 [c2 eb2] f1 [~ f1] ab1 [c2 eb2] db2 [~ db2] eb2 [eb2 c2] db2 [~ db2] eb2 [c2 eb2]>").s("bass").lpf(450).gain(.9),
  s("crackle").density(.3).gain(.3)
).cpm(90/4)`,
  },
  {
    title: "Moon Pool",
    mood: "energy",
    code: `stack(
  s("bd*4").bank("RolandTR909").gain(.85).mask("<1 1 1 [1 0]>/4"),
  s("[~ hh]*4").bank("RolandTR909").gain(.4).cut(1),
  s("~ ~ ~ [~ sh]").bank("RolandTR727").gain(.4),
  chord("<Fm9 Ab^7 Db^7 Eb9 Fm9 Ab^7 Db^7 Eb9 Bbm9 Eb9 Ab^7 Db^7 Bbm9 Eb9 Fm9 C7>").voicing().s("piano").struct("~ x ~ [~ x]").lpf(1600).room(.5).gain(.45),
  note("<f1 ab1 db2 eb1 f1 ab1 db2 eb1 bb1 eb1 ab1 db2 bb1 eb1 f1 c2>").s("bass1").lpf(400).gain(.85).struct("x ~ ~ x ~ x ~ ~"),
  stack(
    note("<c5 ~ ~ eb5 ~ f5 ~ ~>/2").mask("<1 0>/8"),
    note("<[~ db5 ~ f5] [~ ~ g5 ~] [~ c5 ~ eb5] [~ f5 ~ ~] [~ db5 ~ f5] [~ g5 ~ f5] [~ ab5 ~ g5] [~ e5 ~ ~]>").mask("<0 1>/8")
  ).s("sine").fm(2).attack(.02).release(.8).delay(".5:.375:.6").gain(.3)
).cpm(120/4)`,
  },
  {
    title: "Halftime Machine",
    mood: null,
    code: `stack(
  s("bd ~ ~ [~ bd] ~ ~ bd ~, ~ ~ ~ ~ sd ~ ~ ~").bank("RolandTR808").gain(.9).mask("<1 1 1 1 1 1 1 [1 0]>/2"),
  s("hh*8").bank("RolandTR808").gain("[.5 .3]*4").sometimes(x => x.ply(2)).cut(1),
  note("<c1 ~ [~ c1] eb1 c1 ~ [~ c1] eb1 f1 ~ [~ f1] g1 f1 ~ [~ f1] eb1>").s("808bd").speed("<1 1 .9 1.1>").gain(.9).release(1),
  stack(
    n("<0 [~ 2] 3 [~ 1]>".add("<0 -2>")).mask("<1 0>/8"),
    n("<[5 ~ 3 ~] [~ 4] [7 ~ 5 3] [~ 4] [5 ~ 7 ~] [~ 8] [7 ~ 5 3] [~ 2]>").mask("<0 1>/8")
  ).scale("C4:minor").s("bleep").delay(".4:.375:.6").gain(.35).room(.4)
).cpm(70/4)`,
  },
  {
    title: "Window Seat",
    mood: "lofi",
    code: `stack(
  s("bd ~ [~ bd] ~, ~ sd ~ sd").bank("EmuSP12").gain(.8).swingBy(1/6, 4),
  s("hh*8").bank("EmuSP12").gain("[.25 .45 .3 .5]*2").swingBy(1/6, 8).cut(1),
  n("<[0 2 4 ~] [7 ~ 4 2] [0 ~ 2 4] [5 4 2 ~] [0 2 4 ~] [7 ~ 4 2] [0 ~ 2 4] [4 3 1 ~] [3 5 7 ~] [9 ~ 7 5] [7 ~ 5 4] [4 ~ 1 [3 1]] [0 2 4 ~] [7 ~ 4 2] [0 ~ 2 4] [5 4 2 0]>").scale("G3:minor").s("gtr").lpf(1600).coarse(4).gain(.45).delay(".25:.375:.3").room(.3),
  note("<g1 eb1 bb1 f1 g1 eb1 bb1 d2 c2 c2 eb1 d2 g1 eb1 bb1 f1>").s("bass2").lpf(400).gain(.85),
  s("wind:2").slow(8).gain(.15).hpf(500)
).cpm(84/4)`,
  },
  {
    title: "Left Hand Waltz",
    mood: "piano",
    code: `stack(
  note("<[c2 [e3,g3] [e3,g3]] [a1 [e3,a3] [e3,a3]] [f2 [f3,a3] [f3,a3]] [g1 [d3,g3] [d3,g3]] [c2 [e3,g3] [e3,g3]] [a1 [e3,a3] [c3,e3]] [d2 [f3,a3] [f3,a3]] [g1 [d3,f3] [d3,f3]] [f2 [a3,c4] [a3,c4]] [g2 [b3,d4] [b3,d4]] [e2 [g3,b3] [g3,b3]] [a1 [e3,a3] [e3,a3]] [f2 [f3,a3] [f3,a3]] [d2 [f3,a3] [f3,a3]] [g1 [d3,f3] [d3,f3]] [c2 [e3,g3] g2]>").s("piano").velocity("[.85 .55 .6]").gain(.9).room(.4),
  n("<[4 ~ 2] [0@2 -2] [5 4 2] [1@2 -1] [4 ~ 7] [7 5 4] [3 2 1] [1 -1 1] [5 [4 5] 7] [6 [5 6] 8] [6 4 2] [4 [2 0] -2] [0 2 5] [5 3 1] [1 [2 1] -1] [0 ~ ~]>".add("<0 [0,-5]>/16")).scale("C5:major").s("piano").gain(.9).room(.5).delay(".2:.33:.3")
).cpm(108/3)`,
  },
  {
    title: "Continue Screen",
    mood: "arcade",
    code: `stack(
  n("<[0 2 4 7] [4 2 0 -1] [-3 0 2 4] [2 1 0 ~] [0 2 4 7] [9 7 4 2] [3 5 7 5] [4 2 1 ~] [5 ~ 3 5] [4 ~ 1 4] [2 4 6 4] [5 ~ ~ 2] [3 5 7 9] [8 6 4 ~] [7 4 2 0] [1 ~ -1 ~]>").scale("F4:major").s("z_triangle").decay(.4).sustain(.2).gain(.4).delay(".4:.375:.4"),
  note("<[f2,a2,c3] [d2,f2,a2] [bb1,d2,f2] [c2,e2,g2] [f2,a2,c3] [d2,f2,a2] [bb1,d2,f2] [c2,e2,g2] [bb1,d2,f2] [c2,e2,g2] [a1,c2,e2] [d2,f2,a2] [bb1,d2,f2] [c2,e2,g2] [f2,a2,c3] [c2,e2,g2]>").s("z_square").attack(.05).release(.3).gain(.2).lpf(1200),
  s("~ white ~ [white white]").decay(.04).sustain(0).gain(.3).hpf(5000)
).cpm(88/4)`,
  },
];

/**
 * Seeds cut from the gallery. The migration deletes their rows, so a title
 * stays here for good and is never used for a seed again.
 */
export const RETIRED_SEED_TITLES: readonly string[] = [
  "Desk Lamp",
  "Slow Clock",
  "Paper Boats",
  "Rooftop Laundry",
  "Acid Corridor",
  "Berlin Minimal",
  "Drop Zone",
  "Dub Echo Chamber",
  "First Light",
  "Kyoto Rain",
  "Sitar Dusk",
  "Long Division",
  "Low Orbit",
  "Boss Corridor",
  "Save Point",
  "Graph Paper",
  "Second Coffee",
  "Blue Hour",
  "Morning Pages",
  "Empty Hall",
  "Glass House",
  "Night Ferry",
  "Tidewater",
];
