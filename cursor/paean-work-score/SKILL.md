---
name: paean-work-score
description: 给 8x 作品做与人工编辑同量程的 −10.0 至 +10.0 自评。适用于游戏、Remix、自动宣传作品、互动工具与 3D 资产的质量评审、版本对照和发版前打分，包含平台权益、SDK、商业可行性及 JSONL/Git 证据核对。
---

# 8x 作品自评 (Cursor)

评审用户指定的作品和版本，给出 **−10.0 至 +10.0** 的可复核自评分。先记录作品名、类型、版本或提交号、来源以及实际测试环境。对已发布作品，区分本地构建与线上版本。自评本身只需读取证据和运行适用的本地验证。

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-work-score` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

## 怎样给分

按[十维评分表](reference/rubric.json)逐项评审。每个维度有五个检查点，每项完全达到且有直接证据得 **+0.2**，部分达到得 **+0.1**，中性、不适用、缺证据或暂未达到得 **0.0**。实测有局部负面影响得 **−0.1**，有可复现的严重损害或证据直接反驳作品声明得 **−0.2**。每维合计 **−1.0 至 +1.0**，十维直接相加，保留一位小数。正负满分各需五十个检查点的对应证据。逐项区分未验证、中性和实测问题，避免对同一缺陷重复扣分。

例如，作品选择开放许可，独享检查点可记 0.0；声称独享却与保留的上游授权直接冲突，可按具体影响扣分。宣传无实际传播数据、没有付费设计、缺少旧版 Git 或未测低端机，都不能单凭缺项记负分。若实测付费失败仍扣款、最低支持设备必现白屏、提交的历史与作品内容明显矛盾，则记录版本、复现依据和影响后再扣分。一个维度的五项评为 +0.2、+0.2、+0.1、0.0、−0.1 时，该维为 +0.4。报告里标清分数来源。人工编辑当前使用 −10 到 +10 的整数，自评保留一位小数，仅用于对照。

试玩或实际使用作品，抽查源代码、资产生成器、许可证和可用的私有创作记录。证据写成可定位的文件与行号、提交号、测试条件与测量结果、协议条款，或观察到的具体玩家行为。保护会话内容、身份信息与凭证。只有发布页时，可以给可见行为评分，同时注明代码与私有历史的证据缺口。

代码行数只说明核查范围。前沿模型能力通过有日期、可重复的同类基准衡量。热门梗要说明当时的受众与玩法联系。平台独享分只授予协议明确覆盖且权利来源一致的部分，尊重开放许可和 Remix 上游条款。评审已有协议即可。涉及付费或 SDK 的测试采用已授权的环境，记录模拟或实测条件。

对工具，把游戏循环替换成实际任务、复杂输入、错误恢复及重复使用。对 3D 资产，验证重建、几何与材质、不同视角、集成和性能预算。对程序化预告，验证导演代码、镜头推进、真实玩法结果与重播。保持同一套分值，并说明采用的等价检查。

## 计算与交付

```sh
node "$SKILL_DIR/scripts/score.mjs" --template > review.json
node "$SKILL_DIR/scripts/score.mjs" review.json
```

按评分表的顺序填入 50 个检查点的分值与证据，再运行第二条命令。交付时列出总分、版本、十项分数及每项最关键的证据或缺口。给出最值得改进的两三项，并说明复测动作。比较版本时使用相同口径，注明变化来自作品更新还是证据补全。把结果标为 Agent 自评，平台认证和榜单结果以平台记录为准。
