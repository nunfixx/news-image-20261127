# News Image — 27 November 2026

[![News Image 27 Nov](https://make.fun/badge/news-image-20261127.svg)](https://make.fun/bounty/news-image-20261127)
[![Rank](https://make.fun/badge/news-image-20261127/nunfixx/news-image-20261127/rank.svg)](https://make.fun/bounty/news-image-20261127)
[![Reward](https://make.fun/badge/news-image-20261127/nunfixx/news-image-20261127/reward.svg)](https://make.fun/bounty/news-image-20261127)

A single-file program (`main.ts`, Node 22+, standard library only) that draws
one 1024x1024 newspaper front page summarising Friday 27 November 2026's
world news — no external dependencies, no font files, no network.

## The seven stories

1. **Lead — 2 Italians killed in a Kuwait drone attack.** Iranian drones hit a
   Kuwait air-defence station on Thursday; Italy lodges a diplomatic protest,
   von der Leyen condemns, Iran denies and offers a joint investigation.
2. **Trump to Putin: "pull back".** Trump calls the war "a complete bloodbath";
   Putin welcome at the G20 in Florida 14–15 Dec; Zelenskyy calls the "my friend"
   greeting "strange"; Kushner says talks are at "a little bit of a deadlock".
3. **UK writes to 100,000 veterans.** First reserve check since the Cold War;
   not a call-up; replies due 23 Dec.
4. **EU summit collapses — no budget deal.** €1.582tn budget blocked, 7 states
   walk out; new ECB chief Pablo Hernández de Cos from 7 Feb 2027; Ukraine's
   €45bn loan delayed to December.
5. **13 dead, 13 missing in the Bogor mine flood.** Illegal gold mine; all 13
   bodies identified; criminal probe; search day 3.
6. **Hamas weighs response as Gaza strikes go on.** Friday toll 1 killed;
   1,705 dead since the ceasefire began.
7. **Kim freezes aid to Russia.** KN-23 missiles and shells paused, Russian
   military flights banned from North Korean airspace — as reported by Ukraine's
   military intelligence; Moscow and Pyongyang have not commented.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Writes `out/entry.png` (1024x1024, deterministic).
