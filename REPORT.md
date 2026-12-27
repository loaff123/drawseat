# Counting school lottery outcomes

## Question and scope

If two people enter the same list, how often do they finish together? The six-person [case](results/profile.json) separates the effect of the tie-break rule from the effects of tastes and capacity. Keep every preference and priority fixed. Under shared draws, 240 of 720 orders put the pair together. Under separate draws the numerator is 106,617,600 out of 373,248,000. The 4.77 percentage point difference belongs to this roster. No ranking of policies follows from it.

[NYC's admissions guide](https://www.schools.nyc.gov/enrollment/enroll-grade-by-grade/how-students-get-offers-to-doe-public-schools/random-numbers-in-admissions) illustrates priority ties and changes in offers as applicants move. [Research on tie breaking](https://web.stanford.edu/~iashlagi/papers/jet-ties.pdf) motivates the comparison. The lab omits local policy details. The proposed classroom use has not been tested with learners. The examples use no applicant records.

## Why the counts work

* In `engine.mjs`, a search state holds tentative seats, free applicants, next choices and a transitively closed predecessor mask per applicant per draw. Proposals can be batched because a program only keeps its best applicants so far. Delaying a rejection changes when the next proposal happens, but each rejected applicant still advances and a filled program's cutoff can only improve. The usual deferred acceptance rejection argument applies under each fixed strict lottery order.
* Fixed tiers are processed first. If a tier straddles capacity, branch over subsets of just the required size. Every winner in the split tier must precede every loser. Propagate the winners and their predecessors to the losers and their successors. Reject a cycle. Every consistent complete draw picks exactly one subset, so branches are disjoint and exhaustive. Shared draws accumulate constraints from all programs in one order.
* A leaf need not have determined all comparisons. Count linear extensions by removing each eligible minimum and memoising by remaining subset. With k involved people, each ordering extends to n!/k! full permutations. Per-order counts fit in 32 bits for n ≤ 12. Independent orders multiply as BigInts. A topological order gives a witness. A second FIFO replay checks the roster and looks for blocking pairs.
* `symmetry.mjs` starts with classes of identical lists and tier vectors. Each class splits by its entire win/loss history. Any permutation within a surviving cell preserves all past decisions. For a given number of winners per cell, keep one subset and multiply by the product of binomial coefficients. Descendants inherit only the smaller cells. Thus every visited leaf includes all permutations of names in the original classes, even at an early stop. Equal final multisets within each class form a family. The number of distinct labelled assignments is the product of the class multinomials. Each has the same weight by relabelling.
* Marginals average over names in the class. A pair in one class samples two distinct positions without replacement. Two classes use the cross product. For a positive pair example, swap names in both the orders and the roster. The UI can therefore show a replay even when the saved representative splits this particular pair. The group weight and the chance of the selected pair being together describe different events.
* For known event count L, remaining mass U and total T, the interval is [L/T, (L+U)/T]. The UI rounds endpoints outwards. A single displayed percentage is rounded. The interval covers missing branches and says nothing about the uncertainty of the model itself. Never extrapolate from the traversal order.

Search may grow exponentially. A split scans at most 2^12 candidate subsets per node. A fresh order count costs at most O(k 2^k) time and O(2^n) working space. There is a bounded 50,000-entry order cache plus output and depth-first state. The node cap limits work without promising a response time. Browser calculations run synchronously. Use the CLI for expensive cases.

## Evidence and counterexamples

[Oracle output](results/oracle.json) records 486 full distribution checks against an independent simultaneous-round matcher over 179,200 explicit draws. Among 972 short-budget checks 334 really stopped early. Every known category had at most its true weight. The residual covered every missing count. Negative controls broke priority, capacity and a count. The [damaged CLI report](results/broken.json) adds one to the first weight but preserves the witness, so checking only stability would miss it.

[Additional checks](results/check.json) compare 302 grouped profile/rule cases with the full labelled distributions, check 4,602 individual and pair probabilities and bounds, and independently replay 1,642 selected pair examples. For [Featherstone and Niederle, p. 12](https://web.stanford.edu/~niederle/FeatherstoneNiederle.Expt.pdf) we averaged equally over eight preference profiles and six shared orders for three applicants, two one-seat programs and two equally likely independent rankings. Applicant 1 got first choice in 24 of 48, second choice in 8, and no offer in 16.

For the six-person separate draw, the reference takes all 720 orders per program. Remove non-listers and apply tiers. The highest capacity-many eligible names always win if they apply, so their internal order can be dropped. Keep their set and the ordered remainder. Combining the weighted classes gives 12 × 360 × 120 = 518,400 tuples. The independent matcher agreed on every one of the 63 assignment weights. The production solver visited 362 nodes and 214 leaves. For the shared draw it took 36 nodes and 16 leaves for 16 assignments.

### [Benchmark record](results/bench.json)

Single JS thread, Node 24.22.3 on Linux x64, AMD EPYC 9V74. Same inputs, 10 s per invocation and 512 MiB benchmark process limit checked after measurement. Peak RSS 133,844 KiB. Mean milliseconds for three calls each, excluding CLI startup and disk I/O.

| Six applicants | Exact solver with witnesses | Weighted or full reference | 20,000 sampled draws |
|---|---:|---:|---:|
| Shared | 0.736 | 3.243 | 45.717 |
| Separate | 1.279 | 1530.344 | 52.491 |

Sampling used Fisher–Yates with xorshift32 seed 243907 and the independent matcher. It returned only the pair frequency. Across the six samples the absolute error ranged from 0.040 to 0.942 percentage points. Runtime depends on JIT warmup and host load. The three-applicant shared example favoured direct enumeration at 0.025 vs 0.041 ms over 500 runs.

With twelve identical lists and six two-seat programs, either draw rule gives 7,484,400 equally probable assignments. Each person has probability 1/6 per program and a selected pair stays together with probability 1/11. Plain search found only 8,484 assignments at 10,000 nodes. Grouped search finished in six nodes. Change just the last program's tiers as in [late-tiers.json](results/late-tiers.json). Those tiers cannot affect the last two remaining seats here, but our conservative grouping still separates the applicants. At the same budget separate draws left 99.55% unresolved. The displayed bounds then give little practical information.

### Browser and release review

The browser suite serves the static allowlist at /drawseat/ and accepts a live URL as an optional argument. Chromium 156.0.8078.79 at widths 1280, 390 and 320 passed the English and Chinese scans with no axe violations reported. It checked keyboard and touch emulation, refresh, network and console errors, editing, malformed inputs, both types of draws, truncated results, pair relabelling, language persistence within a replay and 15 JSON downloads. Desktop tests compared final holds for all 79 default outcomes. These checks do not cover physical phones, assistive technology users or other engines.

Review found that an imported CLI budget above 10,000 could be silently reduced and changing language could drop a pair replay. The web app now rejects oversized budgets and preserves replay state across language changes. Tests exercise both. No runtime dependencies. Test-only Playwright and playwright-core use Apache-2.0, axe-core uses MPL-2.0, and optional macOS fsevents uses MIT. None ship in the static build.
