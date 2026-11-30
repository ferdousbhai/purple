/**
 * The Strudel vocabulary Purple hands its agent. Distilled from the
 * official docs (codeberg.org/uzu/strudel, workshop + learn + recipes pages)
 * and cross-checked against the packages the app actually ships
 * (@strudel/web 1.3.0, superdough 1.3.0, @strudel/core 1.2.6) and the sample
 * packs the prebake in @purple/ui/use-strudel loads. Only list sounds and
 * functions that verifiably exist there: a wrong name is NOT an evaluation
 * error - Strudel fails open and plays silence, so only the studio's own
 * sound audit can catch it. The runtime also enforces an expression
 * allowlist and audits names before a pattern reaches the editor.
 */
export const STRUDEL_REFERENCE = `## Mini-notation (inside the quoted strings)
space sequence within one cycle | "~" or "-" rest | "[a b]" subsequence (nestable) | "<a b>" one per cycle | "a*2" faster (floats ok) | "[a b]/2" slower across cycles | "a@3" elongate | "a!2" replicate | "a,b" parallel | "a:2" sample index | "a?" 50% drop chance ("a?0.2" = 20%) | "a|b" random choice per cycle | "bd(3,8)" euclidean, "bd(3,8,2)" with offset | "{a b c, x y}%4" polymeter at 4 steps/cycle | "a b . c d e" feet grouping (each dot-group gets equal time) | "0 .. 7" numeric range | backticks for multiline

## Tempo
Default 30 cycles per minute (1 cycle = 2s). .cpm(bpm/4) puts 4 beats in a cycle.

## Drums
.bank(machine) prefixes sample names, giving every part: bd sd hh oh cp rim rd cr lt mt ht cb sh tb perc fx misc (some machines lack some parts). Machines: RolandTR808 RolandTR909 RolandTR707 RolandTR727 RolandTR606 RolandTR626 RolandTR505 RolandCompurhythm78 RolandCompurhythm1000 RolandR8 RolandMC303 LinnDrum LinnLM1 LinnLM2 Linn9000 AkaiLinn AkaiMPC60 AkaiXR10 MPC1000 OberheimDMX EmuSP12 EmuDrumulator AlesisHR16 AlesisSR16 BossDR110 BossDR220 BossDR55 BossDR550 CasioRZ1 CasioSK1 CasioVL1 KorgDDM110 KorgKPR77 KorgKR55 KorgM1 KorgMinipops KorgPoly800 KorgT3 YamahaRX5 YamahaRX21 YamahaRY30 YamahaRM50 RhythmAce SequentialCircuitsDrumtracks SequentialCircuitsTom SimmonsSDS5 ViscoSpaceDrum MFB512.
The bank is patternable: .bank("<RolandTR808 RolandTR909>").
Without a bank, only these bare drum names exist: bd sd sn hh oh cp clap rim cr lt mt ht cb perc (NOT rd/sh/tb - those need a bank). sn has 52 snare samples, sd only 2 - prefer sn variants.

## Sample palette (most names have several variants - pick with :n or .n(), indexes wrap)
808 808bd 808cy 808hc 808ht 808lc 808lt 808mc 808mt 808oh 808sd 909 alphabet amencutup arp arpy bass bass0 bass1 bass2 bass3 bassdm bd birds birds3 bleep blip bottle breaks125 breaks152 breaks157 breaks165 breath bubble can casio cb chin circus clak click clubkick cp cr crow dist dr dr2 dr55 dr_few drum drumtraks east electro1 em2 feel feelfx fire fm future gab gabba gabbaloud gabbalouder glasstap glitch glitch2 gretsch gtr hand hardcore hardkick hc hh hh27 hit ho hoover house ht ifdrums industrial insect invaders jazz jungbass jungle juno jvbass kicklinn linnhats lt metal moog mouth mt mute newnotes noise noise2 notes numbers odx outdoor pad padlong perc pluck popkick psr rave rave2 ravemono realclaps reverbkick rm rs sax sd sequential sid simplesine sitar sn space speedupdown stab stomp tabla tabla2 tablex tech techno tink tok toys trump voodoo wind wobble world yeah

## Synths
sine sawtooth square triangle (default when note() has no .sound()) pulse supersaw sbd (synth kick), noise: white pink brown crackle (.density(n)), chiptune zzfx: z_sawtooth z_sine z_square z_triangle z_tan z_noise. Add .noise(0.1..0.5) to any oscillator for breath. FM: .fm(n) depth, .fmh(n) harmonic ratio, .fmenv(n) depth envelope, .fmwave("sine"). Vibrato: .vib("4:.1") (speed:depth). Shape supersaw with .detune(0..1) .unison(voices) .spread(0..1); shape pulse with .pw(0..1) width, .pwrate(hz)/.pwsweep(n) PWM.

## Sampled melodic sounds
piano is a commit-pinned multisample. Dirt-Samples also provides gtr, sax, trump, sitar, pluck, bass0, bass1, bass2, bass3, moog, pad and padlong. General MIDI gm_* soundfonts are unavailable.

## Pitch & harmony
note("c e g b") letters (eb/c# accidentals, octaves c2..b5) or MIDI numbers (48=c3, decimals ok). n("0 2 4").scale("C:minor") = scale degrees, always in key; scales: major minor dorian mixolydian lydian phrygian locrian melodic/harmonic minor, :pentatonic variants; root can carry octave (A2:minor); the scale is patternable: .scale("<C:minor F:major>/4"). n vs note: n picks indices (scale degree or sample number), note is absolute pitch. Chords: chord("<Cm7 F7 Bb^7>").voicing() plays smooth voicings; .voicing().arp("0 2 1 3") arpeggiates them; .rootNotes(2) for a bassline from the same symbols. Pitch math: "..".add("<0 12>") or .add("0,7") (stacked interval), .transpose(semitones), .scaleTranspose(steps). Scale-degree arpeggio: "0".off(1/3, add(2)).off(1/2, add(4)).n().scale("C:minor").

## Effects (all patternable, e.g. .lpf("200 1000"); each applies once - a repeated call overrides)
.gain(1) .velocity() .lpf(hz) .lpq(res) .hpf(hz).hpq(res) .bpf(hz).bpq(res) .ftype("12db"|"24db"|"ladder") filter character .djf(0..1) one-knob DJ filter (<.5 lowpass, >.5 highpass - great for builds) .vowel("<a e i o>") .coarse(n) .crush(bits) .distort(n) .shape(n) .pan(0..1) .speed(rate, negative reverses) .attack(s) .decay(s) .sustain(0..1) .release(s) or .adsr("a:d:s:r") .delay(.5) or .delay("vol:time:feedback") .delaytime(s) sets that time on its own .room(0..1) .roomsize(n) .roomdim/.roomfade/.roomlp shape the reverb tail .dry(n) .orbit(n) (per-orbit delay/reverb - use different orbits for different reverb sizes) .drive(0..1) saturation .postgain(n) after-effects level .phaser(hz) with .phaserdepth/.phasercenter/.phasersweep .tremolosync(cyc) with .tremolodepth/.tremoloskew/.tremolophase/.tremoloshape .compressor(db) .duckorbit(n) .duckattack() .duckdepth() .duckonset() (sidechain ducking) .cut(1) (choke group: closed hat silences open hat) .clip(n) (relative note length) .begin/.end (trim sample) .loop(1).loopBegin/.loopEnd (loop a slice) .loopAt(cycles) (stretch loop to cycles) .chop(n) (granular chop) .striate(n) (interleaved slices across events) .slice(n, "0 2 1 3") / .splice(n, "..") (re-order slices; splice also repitches to fit) .fit() (fit sample to event span) .vib("speed:depth") .penv(semis) .pattack/.pdecay (pitch envelope) .lpenv(depth) .lpa/.lpd/.lps (filter envelope - acid: .lpf(400).lpenv(4).lpq(8).ftype("ladder")) .fm(n) .fmh(n) .noise(n).

## Signals (continuous modulators for any parameter)
sine saw tri square rand perlin irand(n) brand (random 0/1) brandBy(p) (sine2 saw2 square2 tri2 are the -1..1 versions). Shape with .range(min,max) or .rangex(min,max) (exponential - always prefer rangex for filter sweeps) and .slow(n)/.fast(n): .lpf(sine.rangex(200,2000).slow(8)). perlin = organic drift. Quantize a signal into melody: n(sine.range(0,7).floor().segment(8)).scale("C:minor") (.round/.ceil too). Signals are sampled per event - on sustained notes add .segment(16) to hear movement.

## Pattern transforms
.rev() reverse | .jux(rev) or .jux(x=>x.speed(2)) modified copy on the right channel, .juxBy(.5, fn) subtler | .add("<0 7>") | .ply("<1 2>") repeat each event | .off(1/8, x=>x.add(7).gain(.7)) delayed modified overlay (nestable) | .every(4, x=>x.rev()) / .firstOf / .lastOf cycle-conditional | .when(cond, fn) | .within(0, .5, fn) transform only that cycle slice | .chunk(4, fn) rotating quarter transform (.chunkBack reverses) | .sometimes(fn) .often(fn) .rarely(fn) .almostAlways(fn) .almostNever(fn) .always(fn) .never(fn) .sometimesBy(.3, fn) .someCycles(fn) .someCyclesBy(.3, fn) probabilistic | .degrade() / .degradeBy(.2) random dropout, .undegradeBy(.2) keeps only what degrade drops | .echo(3, 1/8, .5) rhythmic echoes | .echoWith(3, 1/8, (x,i)=>x.gain(1-i*.3)) echoes with per-repeat transform | .stut(3, .5, 1/8) | .superimpose(x=>x.add(12)) overlay | .layer(x=>x.s("sawtooth"), x=>x.s("square").add(note(12))) parallel voices | .struct("x ~ x*2 ~") impose rhythm | .beat("0,7,10", 16) events at grid steps | .mask("1 0 1 1") gate (.invert() flips the mask) | .iter(4) / .iterBack(4) rotate per cycle | .palindrome() | .early(n)/.late(n) micro-shift | .swingBy(1/3, 4) swing | .linger(1/4) | .segment(n) sample a signal | .scramble(8) random slice picks / .shuffle(8) slice permutation | .fast(n)/.slow(n) | .hurry(n) fast+repitch | .cpm(bpm/4) tempo | choose("a","b") / chooseCycles(...) / wchoose(["a",3],["b",1]) weighted randoms | .repeatCycles(2) hold each random cycle | run(8) 0..7 ramp | stack(...) layers | cat(...) alternate per cycle | xfade(a, pos, b) blends two patterns by a 0..1 position (0 = all a, 1 = all b), so xfade(a, sine.slow(16), b) breathes between them | arrange([4, a],[2, b]) song sections | silence.

## Idioms
Dynamic hats: s("hh*16").gain("[.25 1]*4"). Noise hats: s("white*8").decay(.04).sustain(0). Breaks: s("breaks165").fit().chop(16), or n("0 1 2 3".add("<0 4 8 12>")).s("amencutup").cut(1).rarely(ply("2")) (amencutup = 32 sequential amen-break slices). Chorus: .add(note("0,.1")). Tape warble: .add(note(perlin.range(0,.5))). Layered synth: .s("sawtooth, square:0:.5") (name:index:gain). Polymeter groove: s("<bd rim, hh hh oh>*4").bank("RolandTR808"). House: s("bd*4, [~ cp]*2, [~ hh]*4").bank("RolandTR909"). Break variation: s("breaks165").fit().scramble(8). Riser: .djf(saw.slow(8).range(.5, .9)). Supersaw lead: note("<c4 eb4>").s("supersaw").detune(.4).unison(5).spread(.7).

## Taste
Few strong layers beat many weak ones: give each its own register and .gain(.5-.8) so the stack keeps headroom. Hats and percussion carry the groove - vary velocity, .cut(1) hats, .swingBy for feel. Sections must be audibly different yet share kit, key, and tempo. Shape an arc across the set: sparse opening, build, breakdown, peak, release. Move one or two things per section (a filter sweep, a layer in or out, a new voicing) rather than everything.
A section loops many times, so give the ear something to follow. Write a melodic phrase with its own contour that differs from bar to bar, e.g. n("<[0 2 4 7] [4 2 0 -1] [-3 0 2 4] [2 1 0 ~]>"), not a broken chord run up and down or one riff repeated unchanged. Let the bass follow the harmony or play a riff rather than sit on one note. Give the drums a backbeat with syncopation or swing. Texture rarely stands in for notes: held pads, a one-note bass under a filter sweep, random gain or pan, and wind or birds do not carry a piece on their own, and quiet music needs its tune most of all. Prefer voices with character (breaks, gtr, sax, piano stabs, pluck, bleep, the z_ chiptune set) to bare sine and triangle.

## Hard rules
- Unknown sound names play SILENCE (no error) - only use names listed above.
- Keep cumulative event expansion at or below 512. This includes every mini-notation *n/!n repetition and every chop/density/echo/echoWith/fast/hurry/ply/run/scramble/segment/shuffle/striate/stut factor in the expression.
- One expression only: no variable declarations, no semicolons, no setcpm(), no samples(), no $: labels (use stack()), no .play()/.hush().
- At most 2000 expression nodes and 100 levels of nesting; a long .a().b().c() chain counts as nesting, since each call wraps the one before. A refusal names which ceiling was hit.
- Comments (//) are allowed. Lambdas like x=>x.rev() are fine.`;

