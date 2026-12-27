# DrawSeat

[Try DrawSeat · 在线体验](https://loaff123.github.io/drawseat/)

Two applicants list A, B and C in the same order. In this six-person example, their chance of receiving offers from the same program falls from **33.33% to 28.56%** when each program draws its own tie-break order. Multiplying the two applicants' individual probabilities and adding across programs would predict 46.33% and 41.60%. They compete for the same seats.

DrawSeat lets a class or community group change one assumption at a time, count the joint outcomes of applicant-proposing deferred acceptance and replay a draw behind each result. All four cases are invented. The model makes no prediction about an actual admission.

## Try it

Use Node 22.12+ with no packages or network for the CLI.

```sh
node cli.mjs
```

```text
common | 16 assignments | 16 leaves | same program for 1 and 2: 240/720 (33.3333%)
separate | 63 assignments | 214 leaves | same program for 1 and 2: 106617600/373248000 (28.5648%)
```

For the web lab, serve a fresh static build and open [the local project path](http://127.0.0.1:8000/drawseat/). The build refuses to overwrite an existing directory. Pass a fresh destination to `sh build.sh` for subsequent builds.

```sh
sh build.sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

1. Keep the six applicants. Choose **Replay together** for the separate draws. Use the arrows or the slider to follow rejections until both offers hold. The final roster stays visible for comparison.
2. Edit the first seat count from 2 to 1. Compare the chance of a shared offer. Two people without offers never count as together.
3. Return to six applicants and set the search limit to 5. Stripes show how much the probability could still increase. Expand the counts for the exact integers.
4. Try twelve identical lists. Select #1 and #3. The lab can replay an example where they share a program even if the default representative seats them apart.

## Inputs and reports

An editable [profile](results/profile.json) contains exactly three arrays. Programs are numbered from zero in JSON and displayed as A–F. Each choice list ranks acceptable programs in strict order. An empty list skips all programs. Each program has one priority row in applicant order. Lower digits win and the lottery resolves ties. For example, save the following as `case.json`.

```json
{"seats":[1,1],"choices":[[0,1],[0,1],[1]],"tiers":[[0,0,0],[0,0,0]]}
```

```sh
node cli.mjs --json common case.json 10000 > report.json
node cli.mjs --verify report.json
node cli.mjs --json separate results/profile.json > six.json
node cli.mjs --verify six.json
```

Reports count complete orders as decimal strings. Assignment entries are program indices or −1 for no offer. Orders list zero-based applicants, best first. From nine applicants the UI and CLI group interchangeable names. A group's `ways` covers all `copies` equiprobable assignments in it. The saved order replays one example. Verification replays all representatives, checks stability and recomputes the report including unresolved weight. It checks internal consistency only. Importing in the browser recalculates both rules from the profile and ignores saved outcomes.

Use invented numeric data only. Computation stays on your device. Limits are 2–12 applicants, 1–6 programs, 0–12 seats per program, tiers 0–9, 10,000 nodes in the browser and up to 50,000 on the CLI. The web importer rejects files over 10 MB or reports above its node limit. Some problems stay largely unresolved. There are no linked family applications, guarantees, waitlists, quotas within programs or changing priorities.

## Reproduction

```sh
npm test
BENCH=1 npm test
npm ci --ignore-scripts --no-audit --no-fund
BROWSER=1 CHROMIUM=/usr/bin/chromium CAPTURE="$PWD/dist/screens" npm test
```

Only browser tests need the locked packages and an installed Chromium. Use an empty capture directory. The suite expects the deliberately damaged report to fail. See the [acceptance criteria](ACCEPTANCE.md), [technical report](REPORT.md), [reference export](results/six.json) and [timings](results/bench.json). MIT licensed. No external fonts, assets, analytics or runtime packages.

## 中文说明

六人案例中，1 号和 2 号都依次选择 A、B、C。各项目共用一个抽签顺序时，两人被同一项目录取的概率为 **33.33%**。各项目独立抽签时为 **28.56%**。若将两人的个人概率相乘再按项目相加，会得到 46.33% 和 41.60%。名额有限，两人的录取结果相互关联。

DrawSeat 适合课堂和社区讨论。用 Node 22.12 或更高版本运行 `node cli.mjs` 即可离线复现。按上方命令构建并启动网页，打开项目子路径，点击右上角“中文”。选两位申请人，点击“回放同项目结果”，通过方向键或滑块观察谁被拒绝、谁递补。再把 A 的名额从 2 减到 1，比较两种抽签规则。两人均未录取不计入同一项目。

在“编辑样例”中，每人一行，按顺序填写项目字母，无志愿填减号。优先级每个项目一行，每人一位数字，越小越优先，同级才抽签。JSON 中项目和申请人从 0 编号，结果 −1 表示没有录取。9 人起自动归并志愿和各项优先级完全相同的申请人，整组计数除以分配种数即为单种分配的计数。网页导入只按配置重算，核对完整报告请运行 `node cli.mjs --verify report.json`。

仅使用虚构数据。支持 2 至 12 人、1 至 6 个项目，每个项目 0 至 12 个名额。网页每种规则最多搜索一万个节点，导入文件最多 10 MB。命令行最多五万个节点。将上限调为 5 可观察未决概率，条纹代表可能增加的范围。复杂案例的区间可能很宽。模型不处理家庭联动、候补或动态优先级，不能用于预测真实招生。运行 `npm test` 复核计数和损坏样本，性能与网页测试见上方命令。代码及自编样例采用 MIT 许可。
