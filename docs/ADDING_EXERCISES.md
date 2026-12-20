# 扩展新动作指南（面向未来 Coding Agent）

「动弹动弹 / MoveBit」的动作库采用声明式注册结构，新增动作只需改动以下 3 个文件，无需改动调度器、看板或设置界面：

1. **`src/data/exerciseCatalog.ts`**
   - 在 `EXERCISE_CATALOG` 中追加一个 `ExerciseDefinition` 条目，指定唯一 `id`、`tier`（`'micro' | 'macro'`）、`part`（`'颈部' | '肩背' | '上肢' | '下肢与有氧'`）、`mode`（`'reps' | 'hold'`）、`defaultTarget`、`unit`、`met`、`estimatedSecPerSet`、`cue` 与 `requiresStanding`。
2. **`src/engine/exerciseEvaluators.ts`**
   - 在 `createExerciseEvaluator(exerciseId, strictness, silentJumpMode)` 的 `switch` 中添加对应 `id` 的判定逻辑。
   - 必须使用肩宽 `shoulderWidth` 或耳距做尺度归一化，兼容笔记本前置摄像头略低仰拍（可能拍不到脚踝）的视角，并遵守 `strictness` 系数（`gentle: 0.82`、`standard: 1.0`、`strict: 1.18`）。
3. **`src/components/ExerciseFigureSvg.tsx`**
   - 在 `renderExerciseGraphic(exId)` 中补充对应的坐姿/站姿矢量人物与方向引导箭头动画。

添加完成后运行 `npm run typecheck && npm test` 即可验证新动作的判定与统计集成。
