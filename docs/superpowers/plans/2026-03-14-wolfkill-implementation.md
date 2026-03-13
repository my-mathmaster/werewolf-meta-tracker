# 狼人杀位置学模拟器 Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在现有 `Vite + React + TailwindCSS` 项目中完成 12 人预女猎白位置学练习网站重构，支持真随机发牌、真预+悍跳狼、预言家查验、练习/比赛双模式、网杀/面杀双布局、基于 `rule.md` 的智能提示与完整复盘结算。

**Architecture:** 先补齐 `Vitest + Testing Library` 测试基础设施，再将当前 735 行的 `src/App.tsx` 拆成“常量数据层 + 纯函数游戏引擎 + 规则/推荐引擎 + 轻量组件层”。所有提示、日志、高光、翻车、翻牌统计都从 `eventHistory` 和 `players` 派生，推荐结果使用规格里确定的字典序排序，不允许自由调权重。

**Tech Stack:** React 19, TypeScript, Vite 6, TailwindCSS 4, Vitest, Testing Library, Web Crypto API, lucide-react

---

## Context Notes

- 当前工作区**没有 `.git` 仓库**；下面的“Commit”步骤请视为“本地检查点”。如果后续初始化了 git，再按建议提交信息执行。
- 当前核心代码集中在 `src/App.tsx:1`，需要拆分但不要额外引入状态管理库。
- 当前已有可用命令：`npm run dev`、`npm run build`、`npm run lint`。
- 本计划默认使用 `npm`。

## File Map

**Modify**
- `package.json`
- `src/App.tsx`
- `src/index.css`
- `vite.config.ts`

**Create**
- `vitest.config.ts`
- `vitest.setup.ts`
- `src/test/smoke.test.ts`
- `src/types/game.ts`
- `src/data/board.ts`
- `src/data/board.test.ts`
- `src/lib/random.ts`
- `src/lib/random.test.ts`
- `src/lib/game.ts`
- `src/lib/game.test.ts`
- `src/lib/rules.ts`
- `src/lib/rules.test.ts`
- `src/lib/recommend.ts`
- `src/lib/recommend.test.ts`
- `src/components/GameBoard.tsx`
- `src/components/GameBoard.test.tsx`
- `src/components/RecommendationPanel.tsx`
- `src/components/RecommendationPanel.test.tsx`
- `src/components/ActionPopover.tsx`
- `src/components/ActionPopover.test.tsx`
- `src/components/ReviewPanel.tsx`
- `src/components/ReviewPanel.test.tsx`
- `src/components/ActivityLog.tsx`
- `src/components/ActivityLog.test.tsx`
- `src/App.test.tsx`

---

## Chunk 1: Test Harness & Domain Foundations

### Task 1: Add Vitest + Testing Library harness

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Create: `vitest.setup.ts`
- Create: `src/test/smoke.test.ts`

- [ ] **Step 1: Write the failing harness smoke test**

```ts
import {describe, expect, it} from 'vitest';

// src/test/smoke.test.ts

describe('test harness', () => {
  it('runs in jsdom', () => {
    expect(typeof window).toBe('object');
    expect(document.createElement('div')).toBeInstanceOf(HTMLDivElement);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- src/test/smoke.test.ts`

Expected: script missing or Vitest config missing.

- [ ] **Step 3: Add dependencies, scripts, and config**

Run: `npm install -D vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event`

Update `package.json` scripts to include:

```json
{
  "test": "vitest",
  "test:run": "vitest run"
}
```

Create `vitest.config.ts`:

```ts
import path from 'path';
import {defineConfig} from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  define: {
    'process.env.GEMINI_API_KEY': JSON.stringify(process.env.GEMINI_API_KEY ?? ''),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    globals: true,
  },
});
```

Create `vitest.setup.ts`:

```ts
import '@testing-library/jest-dom/vitest';
```

- [ ] **Step 4: Run smoke test to verify it passes**

Run: `npm run test:run -- src/test/smoke.test.ts`

Expected: PASS

- [ ] **Step 5: Record checkpoint**

If git is available later:

```bash
git add package.json vitest.config.ts vitest.setup.ts src/test/smoke.test.ts
git commit -m "test: add vitest harness"
```

### Task 2: Extract domain types and board constants

**Files:**
- Create: `src/types/game.ts`
- Create: `src/data/board.ts`
- Create: `src/data/board.test.ts`

- [ ] **Step 1: Write the failing constants test**

```ts
import {describe, expect, it} from 'vitest';
import {ROLE_SETUP, THREE_ROWS, FOUR_QUADRANTS, TWO_ROWS, TRIANGLES, ONLINE_BOARD_ROWS} from './board';

describe('board data', () => {
  it('defines a 12-player 预女猎白 setup', () => {
    expect(ROLE_SETUP).toHaveLength(12);
    expect(ROLE_SETUP.filter((role) => role === '预言家')).toHaveLength(1);
    expect(ROLE_SETUP.filter((role) => role === '女巫')).toHaveLength(1);
    expect(ROLE_SETUP.filter((role) => role === '猎人')).toHaveLength(1);
    expect(ROLE_SETUP.filter((role) => role === '白痴')).toHaveLength(1);
    expect(ROLE_SETUP.filter((role) => role === '狼人')).toHaveLength(4);
    expect(ROLE_SETUP.filter((role) => role === '村民')).toHaveLength(4);
  });

  it('matches rule.md seat groups', () => {
    expect(THREE_ROWS).toHaveLength(6);
    expect(THREE_ROWS[0].seats).toEqual([1, 2, 3, 7, 8, 9]);
    expect(FOUR_QUADRANTS).toHaveLength(3);
    expect(FOUR_QUADRANTS[0].seats).toEqual([1, 7, 4, 10]);
    expect(TWO_ROWS).toHaveLength(6);
    expect(TWO_ROWS[5].seats).toEqual([6, 1, 12, 7]);
    expect(TRIANGLES).toHaveLength(4);
    expect(TRIANGLES[2].seats).toEqual([3, 7, 11]);
    expect(ONLINE_BOARD_ROWS[0]).toEqual([1, 7]);
    expect(ONLINE_BOARD_ROWS[5]).toEqual([6, 12]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- src/data/board.test.ts`

Expected: FAIL with missing module exports.

- [ ] **Step 3: Write minimal type and data modules**

`src/types/game.ts` should define at minimum:

```ts
export type Role = '预言家' | '女巫' | '猎人' | '白痴' | '村民' | '狼人';
export type Alignment = 'good' | 'wolf';
export type Phase = 'idle' | 'seer-check' | 'playing' | 'finished';
export type Mode = 'practice' | 'competitive';
export type LayoutMode = 'offline' | 'online';

export type Player = { /* id, role, alignment, revealed, knownSource, guessResult */ };
export type EventRecord = { /* kind, tone, message, seat, actualAlignment, actualRole, result, timestamp */ };
export type RuleHit = { /* rule, reason, supportCount */ };
export type Recommendation = { /* seat, wolfHitCount, candidateCount, informationGain, triggeredRules, summary, isBest */ };
export type GameState = { /* phase, mode, layout, players, seerSeat, fakeSeerSeat, seerCheckSeat, selectedSeat, eventHistory, showRecommendationPanel */ };
```

`src/data/board.ts` should export the exact seat groups from the approved spec, with named entries that keep `name` + `seats` together for UI reuse.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:run -- src/data/board.test.ts`

Expected: PASS

- [ ] **Step 5: Record checkpoint**

```bash
git add src/types/game.ts src/data/board.ts src/data/board.test.ts
git commit -m "feat: extract board constants"
```

### Task 3: Add crypto-based random helpers

**Files:**
- Create: `src/lib/random.ts`
- Create: `src/lib/random.test.ts`

- [ ] **Step 1: Write the failing random helper tests**

```ts
import {describe, expect, it} from 'vitest';
import {cryptoShuffle, cryptoIndex} from './random';

describe('random helpers', () => {
  it('returns an index inside bounds', () => {
    expect(cryptoIndex(4)).toBeGreaterThanOrEqual(0);
    expect(cryptoIndex(4)).toBeLessThan(4);
  });

  it('shuffles without mutating or losing items', () => {
    const source = [1, 2, 3, 4];
    const result = cryptoShuffle(source);

    expect(source).toEqual([1, 2, 3, 4]);
    expect([...result].sort()).toEqual([1, 2, 3, 4]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- src/lib/random.test.ts`

Expected: FAIL with missing exports.

- [ ] **Step 3: Write minimal crypto wrappers**

```ts
export function cryptoIndex(max: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % max;
}

export function cryptoShuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = cryptoIndex(index + 1);
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:run -- src/lib/random.test.ts`

Expected: PASS

- [ ] **Step 5: Record checkpoint**

```bash
git add src/lib/random.ts src/lib/random.test.ts
git commit -m "feat: add crypto random helpers"
```

**Chunk review:** dispatch a plan-review subagent with this chunk plus `docs/superpowers/specs/2026-03-14-wolfkill-positional-simulator-design.md` before starting Chunk 2.

---

## Chunk 2: Game Engine & Recommendation Engine

### Task 4: Build game initialization and phase transitions

**Files:**
- Create: `src/lib/game.ts`
- Create: `src/lib/game.test.ts`
- Reuse: `src/types/game.ts`
- Reuse: `src/data/board.ts`
- Reuse: `src/lib/random.ts`

- [ ] **Step 1: Write the failing game-start test**

```ts
import {describe, expect, it} from 'vitest';
import {createGame} from './game';

describe('createGame', () => {
  it('starts in seer-check with exactly one seer and one fake seer revealed', () => {
    const game = createGame('practice');

    expect(game.phase).toBe('seer-check');
    expect(game.players).toHaveLength(12);
    expect(game.seerSeat).not.toBeNull();
    expect(game.fakeSeerSeat).not.toBeNull();
    expect(game.players.filter((player) => player.revealed)).toHaveLength(2);
    expect(game.eventHistory.at(-1)?.kind).toBe('system');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- src/lib/game.test.ts -t createGame`

Expected: FAIL with missing function or wrong shape.

- [ ] **Step 3: Implement the minimal game factory**

`src/lib/game.ts` should export:
- `createGame(mode: Mode, layout?: LayoutMode)`
- `buildPlayer(role, seat)`
- `createSystemEvent(message)`

Data shape must include:
- `players`
- `phase`
- `mode`
- `layout`
- `seerSeat`
- `fakeSeerSeat`
- `seerCheckSeat`
- `selectedSeat`
- `eventHistory`
- `showRecommendationPanel`

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:run -- src/lib/game.test.ts -t createGame`

Expected: PASS

- [ ] **Step 5: Record checkpoint**

```bash
git add src/lib/game.ts src/lib/game.test.ts
git commit -m "feat: add game creation flow"
```

### Task 5: Add seer-check, guess, flip, finish, and derived summaries

**Files:**
- Modify: `src/lib/game.ts`
- Modify: `src/lib/game.test.ts`

- [ ] **Step 1: Write failing action tests**

```ts
import {applySeerCheck, applySeatAction, deriveSummary, createGame} from './game';

it('allows exactly one seer check before playing', () => {
  const game = createGame('practice');
  const target = game.players.find((player) => !player.revealed && player.id !== game.fakeSeerSeat)!;

  const checked = applySeerCheck(game, target.id);
  expect(checked.phase).toBe('playing');
  expect(checked.seerCheckSeat).toBe(target.id);

  expect(() => applySeerCheck(checked, target.id)).toThrow();
});

it('marks direct flips separately from correct guesses', () => {
  const game = createGame('practice');
  const afterCheck = applySeerCheck(game, game.players.find((player) => !player.revealed && player.id !== game.fakeSeerSeat)!.id);
  const wolf = afterCheck.players.find((player) => !player.revealed && player.alignment === 'wolf')!;
  const good = afterCheck.players.find((player) => !player.revealed && player.alignment === 'good')!;

  const guessed = applySeatAction(afterCheck, wolf.id, 'guess-wolf');
  const flipped = applySeatAction(guessed, good.id, 'flip');
  const summary = deriveSummary(flipped);

  expect(summary.guessedWolves).toContain(wolf.id);
  expect(summary.revealRecords).toHaveLength(1);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:run -- src/lib/game.test.ts`

Expected: FAIL on missing action functions or wrong summary derivation.

- [ ] **Step 3: Implement action reducers and summary derivation**

Add:
- `applySeerCheck(game, seat)`
- `applySeatAction(game, seat, action)`
- `isGameFinished(game)`
- `deriveSummary(game)`

`deriveSummary(game)` must derive all of these from `eventHistory` alone:
- `highlights`
- `mistakes`
- `revealRecords`
- `guessedWolves`
- `logEntries`

`players` only provides current seat truth and reveal state; it must not become a second source for summary counters.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test:run -- src/lib/game.test.ts`

Expected: PASS

- [ ] **Step 5: Record checkpoint**

```bash
git add src/lib/game.ts src/lib/game.test.ts
git commit -m "feat: add game actions and summary derivation"
```

### Task 6: Build rule evaluation helpers and legal wolf layout enumeration

**Files:**
- Create: `src/lib/rules.ts`
- Create: `src/lib/rules.test.ts`
- Reuse: `src/data/board.ts`
- Reuse: `src/types/game.ts`

- [ ] **Step 1: Write failing rules tests**

```ts
import {describe, expect, it} from 'vitest';
import {enumerateLegalWolfLayouts, countRuleEvidence} from './rules';

describe('rules engine', () => {
  it('enumerates only remaining wolves, not four unknown wolves', () => {
    const layouts = enumerateLegalWolfLayouts({
      knownWolves: [8],
      knownGoods: [1, 3],
      unknownSeats: [2, 4, 5, 6, 7, 9, 10, 11, 12],
    });

    expect(layouts.every((layout) => layout.includes(8))).toBe(true);
    expect(layouts.every((layout) => layout).toHaveLength(4);
  });

  it('returns structure counts needed by lexicographic ranking', () => {
    const evidence = countRuleEvidence([1, 5, 8, 9], {
      knownWolves: [8],
      knownGoods: [2, 4],
    });

    expect(evidence).toHaveProperty('threeRowsHitSeats');
    expect(evidence).toHaveProperty('fourQuadrantHitSeats');
    expect(evidence).toHaveProperty('twoRowsHitSeats');
    expect(evidence).toHaveProperty('triangleHitSeats');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- src/lib/rules.test.ts`

Expected: FAIL with missing rules module.

- [ ] **Step 3: Implement the minimal rules engine**

`src/lib/rules.ts` should export:
- `enumerateLegalWolfLayouts(input)`
- `countRuleEvidence(layout, knownFacts)`
- `isSeatInBlindZone(...)`
- `buildHeuristicFlags(...)`

Implementation constraints:
- `remainingWolfCount = 4 - knownWolves.length`
- use spec-approved constant groups only
- no probabilistic reweighting outside the approved lexicographic order

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:run -- src/lib/rules.test.ts`

Expected: PASS

- [ ] **Step 5: Record checkpoint**

```bash
git add src/lib/rules.ts src/lib/rules.test.ts
git commit -m "feat: add position rules engine"
```

### Task 7: Build recommendation ranking and reason generation

**Files:**
- Create: `src/lib/recommend.ts`
- Create: `src/lib/recommend.test.ts`
- Reuse: `src/lib/game.ts`
- Reuse: `src/lib/rules.ts`

- [ ] **Step 1: Write failing recommendation tests**

```ts
import {describe, expect, it} from 'vitest';
import {rankRecommendations} from './recommend';

describe('rankRecommendations', () => {
  it('uses the approved lexicographic order', () => {
    const [first] = rankRecommendations({
      legalSeatScores: [
        {seat: 5, threeRowsHitCount: 2, fourQuadrantHitCount: 0, twoRowsHitCount: 1, triangleHitCount: 1, heuristicHitCount: 1, informationGain: 3, wolfRate: 0.5},
        {seat: 6, threeRowsHitCount: 2, fourQuadrantHitCount: 1, twoRowsHitCount: 0, triangleHitCount: 2, heuristicHitCount: 0, informationGain: 1, wolfRate: 0.9},
      ],
    });

    expect(first.seat).toBe(6);
  });

  it('returns all ties as best recommendations', () => {
    const ranked = rankRecommendations({
      legalSeatScores: [
        {seat: 5, threeRowsHitCount: 1, fourQuadrantHitCount: 1, twoRowsHitCount: 0, triangleHitCount: 0, heuristicHitCount: 0, informationGain: 2, wolfRate: 0.5},
        {seat: 9, threeRowsHitCount: 1, fourQuadrantHitCount: 1, twoRowsHitCount: 0, triangleHitCount: 0, heuristicHitCount: 0, informationGain: 2, wolfRate: 0.5},
      ],
    });

    expect(ranked.filter((item) => item.isBest)).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- src/lib/recommend.test.ts`

Expected: FAIL with missing ranking logic.

- [ ] **Step 3: Implement recommendation assembly**

`src/lib/recommend.ts` should export:
- `buildRecommendations(game)`
- `rankRecommendations(input)`
- `formatRecommendationReason(...)`

Each recommendation must include:
- `seat`
- `wolfHitCount`
- `candidateCount`
- `informationGain`
- `triggeredRules`
- `summary`
- `wolfRate`
- `isBest`

Also add one integration-style test for `buildRecommendations(game)` that asserts:
- remaining wolves use `4 - knownWolves.length`
- best seats use full lexicographic order `三行 > 四象 > 两行 > 三角补充 > 启发式 > 信息增益 > 狼概率 > 座位号`
- complete ties yield multiple `isBest = true` results
- the rendered reasons include at least one concrete rule label from the spec

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:run -- src/lib/recommend.test.ts`

Expected: PASS

- [ ] **Step 5: Record checkpoint**

```bash
git add src/lib/recommend.ts src/lib/recommend.test.ts
git commit -m "feat: add recommendation engine"
```

**Chunk review:** dispatch a plan-review subagent with this chunk plus the spec before starting Chunk 3.

---

## Chunk 3: UI Decomposition, Integration, and Polish

### Task 8: Build `GameBoard` and `RecommendationPanel`

**Files:**
- Create: `src/components/GameBoard.tsx`
- Create: `src/components/GameBoard.test.tsx`
- Create: `src/components/RecommendationPanel.tsx`
- Create: `src/components/RecommendationPanel.test.tsx`
- Modify: `src/index.css`

- [ ] **Step 1: Write failing component tests**

```tsx
import {render, screen} from '@testing-library/react';
import {GameBoard} from './GameBoard';

it('renders online mode as 6 rows x 2 columns', () => {
  render(<GameBoard layout="online" players={mockPlayers} phase="playing" onSeatClick={() => {}} bestSeatIds={[]} />);
  expect(screen.getByText('1')).toBeInTheDocument();
  expect(screen.getByText('7')).toBeInTheDocument();
});
```

```tsx
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {RecommendationPanel} from './RecommendationPanel';

it('can collapse and reopen the recommendation panel', async () => {
  const user = userEvent.setup();
  render(<RecommendationPanel visible recommendations={mockRecommendations} onClose={() => {}} onOpen={() => {}} />);
  expect(screen.getByText('推荐排查位')).toBeInTheDocument();
  await user.click(screen.getByRole('button', {name: /关闭/i}));
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:run -- src/components/GameBoard.test.tsx src/components/RecommendationPanel.test.tsx`

Expected: FAIL with missing components.

- [ ] **Step 3: Implement the minimal presentational components**

`GameBoard` props should include:
- `layout`
- `players`
- `phase`
- `selectedSeat`
- `bestSeatIds`
- `highlightSeats`
- `onSeatClick`

`RecommendationPanel` props should include:
- `visible`
- `recommendations`
- `onClose`
- `onOpen`
- `mode`

CSS requirements:
- left-docked recommendation panel for practice mode
- separate layout classes for `offline` and `online`
- recommendation button stays outside seat cluster

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test:run -- src/components/GameBoard.test.tsx src/components/RecommendationPanel.test.tsx`

Expected: PASS

- [ ] **Step 5: Record checkpoint**

```bash
git add src/components/GameBoard.tsx src/components/GameBoard.test.tsx src/components/RecommendationPanel.tsx src/components/RecommendationPanel.test.tsx src/index.css
git commit -m "feat: add board and recommendation panel"
```

### Task 9: Build `ActionPopover`, `ReviewPanel`, and `ActivityLog`

**Files:**
- Create: `src/components/ActionPopover.tsx`
- Create: `src/components/ActionPopover.test.tsx`
- Create: `src/components/ReviewPanel.tsx`
- Create: `src/components/ReviewPanel.test.tsx`
- Create: `src/components/ActivityLog.tsx`
- Create: `src/components/ActivityLog.test.tsx`
- Modify: `src/index.css`

- [ ] **Step 1: Write failing component tests**

Add tests for:
- right/left anchored popover selection
- popover falls back to `anchorSide='center'` when space is insufficient
- review panel shows all 12 identities in online 6x2 format
- review panel shows `高光盲狙`、`翻车错盘`、`直接翻牌`
- activity log renders ordered event messages

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:run -- src/components/ActionPopover.test.tsx src/components/ReviewPanel.test.tsx src/components/ActivityLog.test.tsx`

Expected: FAIL with missing components.

- [ ] **Step 3: Implement the minimal components**

Implementation requirements:
- `ActionPopover` accepts `anchorSide: 'left' | 'right' | 'center'` and exposes a class hook for non-blocking seat-adjacent placement
- `ReviewPanel` always renders identity grid in online 6x2 order
- `ActivityLog` receives `eventHistory` and maps `tone` to UI variants
- `RecommendationPanel` and `ActionPopover` together must cover the full hint payload: 推荐强度、规则命中、狼比例、翻牌价值、并列差异

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test:run -- src/components/ActionPopover.test.tsx src/components/ReviewPanel.test.tsx src/components/ActivityLog.test.tsx`

Expected: PASS

- [ ] **Step 5: Record checkpoint**

```bash
git add src/components/ActionPopover.tsx src/components/ActionPopover.test.tsx src/components/ReviewPanel.tsx src/components/ReviewPanel.test.tsx src/components/ActivityLog.tsx src/components/ActivityLog.test.tsx src/index.css
git commit -m "feat: add action and review components"
```

### Task 10: Recompose `App.tsx` around the engine and validate end-to-end flow

**Files:**
- Modify: `src/App.tsx`
- Create: `src/App.test.tsx`
- Modify: `src/index.css`

- [ ] **Step 1: Write failing app flow tests**

`src/App.test.tsx` should cover:
- start practice game → enters `seer-check`
- seer check completes exactly once and enters `playing`
- practice mode shows recommendation panel and seat-specific reasons
- competitive mode hides recommendation panel and seat-specific reasons
- online layout and offline circular layout both render correctly when toggled
- finish state shows all identities, guessed wolves, highlight/mistake/reveal sections

Representative test skeleton:

```tsx
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

it('completes the seer-check gate before normal play', async () => {
  const user = userEvent.setup();
  render(<App />);

  await user.click(screen.getByRole('button', {name: /练习模式/i}));
  expect(screen.getByText(/请作为预言家查验一张牌/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:run -- src/App.test.tsx`

Expected: FAIL against current monolithic app behavior.

- [ ] **Step 3: Rebuild `App.tsx` as a thin composition layer**

`src/App.tsx` should only:
- hold React state wiring
- call `createGame`, `applySeerCheck`, `applySeatAction`, `buildRecommendations`, `deriveSummary`
- render `GameBoard`, `RecommendationPanel`, `ActionPopover`, `ReviewPanel`, `ActivityLog`
- avoid re-implementing rules or summary logic inline

- [ ] **Step 4: Run focused tests to verify they pass**

Run: `npm run test:run -- src/App.test.tsx src/components/GameBoard.test.tsx src/components/ReviewPanel.test.tsx src/lib/game.test.ts src/lib/recommend.test.ts`

Expected: PASS

- [ ] **Step 5: Run project-wide verification**

Run: `npm run test:run`

Expected: PASS

Run: `npm run lint`

Expected: PASS

Run: `npm run build`

Expected: PASS

- [ ] **Step 6: Record final checkpoint**

```bash
git add src/App.tsx src/App.test.tsx src/index.css src/components src/lib src/data src/types package.json vitest.config.ts vitest.setup.ts
git commit -m "feat: complete wolfkill positional simulator"
```

**Chunk review:** dispatch a final plan-review subagent with this chunk plus the spec before execution handoff.

---

## Execution Notes

- Do not introduce `zustand`, `redux`, or `xstate` in this pass.
- Do not move game logic back into `src/App.tsx` once extracted.
- Keep recommendation ranking deterministic and spec-locked; no hidden weight tuning.
- If UI polish conflicts with readability, prefer readability.
- If a test exposes a spec mismatch, update the plan and spec before changing behavior.

## Ready Check

Plan complete and saved to `docs/superpowers/plans/2026-03-14-wolfkill-implementation.md`. Ready to execute?
