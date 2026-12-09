# Electronic Apprentice 核心架构说明（Phase 1）

本文档说明「电子徒弟（Electronic Apprentice）」的**防预训练知识泄露双层架构**与核心数据流设计，适用于开源贡献者阅读及竞赛答辩技术阐述。

---

## 1. 为什么普通 Prompt 无法实现“真正的电子徒弟”？

如果直接用系统提示词要求大模型“假装你只懂老师刚才讲的内容”，强模型在面对常见学科题（如牛顿第一定律、求导、HTTP 301/302）时，会因**预训练先验过强**而频繁出现两类“穿帮（Knowledge Leakage）”：

1. **擅自纠偏**：学生把规则教错（如“302 是永久重定向”），模型在考场上依然回答标准答案 `301`，导致学生误以为自己教对了。
2. **偷用未教知识**：大脑为空或尚未教到边界条件（如未教虚拟语气、未教指针），模型依然用预训练常识解出难题，破坏“以教促学”的暴露效果。

---

## 2. 双层防泄露架构（Explicit Belief Graph + Grounded CoT Verifier）

本项目将对话历史与徒弟认知状态彻底解耦，构造**“提示词物理隔离 + 代码级确定性拦截”**双层防线：

```mermaid
flowchart TD
    Student["学生（师父）讲解"] --> Extractor["Role 1: 大脑记录官 Extractor"]
    Extractor -->|"忠实转录（保留误解与空白边界）"| Brain["ApprenticeBrain JSON<br/>concepts / rules / gaps / sourceMessageIds"]
    Brain -->|"serializeBrainForExam()<br/>剥离对话历史"| IsoView["IsolatedExamBrainView"]
    IsoView --> ExamLLM["Role 2B: 受限盲答徒弟<br/>(Closed-World Grounded CoT)"]
    ExamLLM --> Verifier{"代码级校验器<br/>verifyExamGroundedness()"}
    Verifier -->|"检测到空脑作答 / 伪造ID / 无引用推理"| Retry["注入违规详情自动重试"]
    Retry --> ExamLLM
    Verifier -->|"通过 Grounded CoT"| Examiner["Role 3: 隐形考官 Examiner"]
    Examiner --> Trace["traceRuleOrigins()<br/>确定性反向溯源至师父原话 msg_id"]
```

### 第一层：认知隔离与受限推理（Prompt Layer）
* **忠实记录误解（`Extractor`）**：显式禁止记录官替学生纠错，未说明的边界条件统一标为 `未说明适用边界` 并生成 `KnowledgeGap`。
* **物理剥离上下文（`serializeBrainForExam`）**：考场模式**绝不传入聊天记录**，仅注入压缩后的 `IsolatedExamBrainView`。
* **封闭世界协议（`Grounded CoT`）**：强制要求每一步非猜测推理（`isGuess: false`）都必须显式标注引用的 `usedRuleIds` 或 `usedConceptIds`。

### 第二层：代码级确定性校验与自动拦截（Code Layer）
在 `src/core/brain/verifier.ts` 中，`verifyExamGroundedness()` 对模型输出执行 4 项确定性检查：
1. `EMPTY_BRAIN_ANSWER`：大脑为空却声称可非猜测作答；
2. `INVALID_RULE_ID`：引用了脑图谱中不存在的规则 ID（防编造）；
3. `INVALID_CONCEPT_ID`：引用了不存在的概念 ID；
4. `UNGROUNDED_STEP`：非猜测推理步骤未引用任何脑内节点（疑似偷用外部知识）。

一旦触发违规，`ApprenticeEngine.takeExam()` 自动构造精准违规反馈并触发受限重试。

---

## 3. 确定性错因溯源（Traceability）

每条概念（`ConceptNode`）和规则（`LearnedRule`）在写入时都会自动绑定 `sourceMessageIds`（指向学生原话 `m1, m2, ...`）。  
考试答错后，`traceRuleOrigins()` 直接沿着 `blamedRuleIds → relatedConceptIds → sourceMessageIds` 精确回溯到**“是你在第几轮讲的哪句话导致徒弟记错”**，不依赖大模型凭记忆猜测对话位置，保证溯源 100% 准确。

---

## 4. 如何运行 Phase 1 验证与真实模型评测

```bash
# 1. 类型检查与单元测试
npm run typecheck
npm test

# 2. 离线模拟评测（无需 API Key，验证全流程）
npm run eval:dry

# 3. 接入真实模型（DeepSeek / 通义千问 / OpenAI / 本地 Ollama）跑 10 题防泄露 A/B 评测
cp .env.example .env
# 编辑 .env 填入 LLM_BASE_URL / LLM_API_KEY / LLM_MODEL
npm run eval

# 4. 终端直接体验教徒弟 + 小测 + 错因溯源
npm run playground
```
