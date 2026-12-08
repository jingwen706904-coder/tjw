# 仓库研究结构与原有目录对照

| 研究环节 | 统一入口 | 实际内容位置 |
|---|---|---|
| 类型与规则 | [规则](../01-rules/README.md) | 根目录 `01-rules/`；书批次及世界设计史批次各有规则快照 |
| 来源 | [来源与批次总览](SOURCES.md) | `02-sources/`；各书批次内的 `02-sources/` 或 `sources/` |
| 对象与证据 | [知识库](../03-knowledge/README.md) | `03-knowledge/`；各批次内部知识元、精读记录、图示及证据 |
| 精读与审查 | [处理记录](../04-processing/README.md) | `04-processing/`；书批次 `04-processing/` / `07-boundary/`；世界设计史 `04-boundary/` |
| 跨来源研究 | [研究总入口](README.md) | `06-research/`，是本次新增的导航和待审线索，不取代原始批次记录 |
| 自动核验与重建 | [脚本说明](../05-scripts/README.md) | `05-scripts/` 和各批次脚本，依赖原目录与本地来源的情况请看各自说明 |
| 交互浏览 | [知识图谱说明](../knowledge-graph/README.md) | `knowledge-graph/`，固定数据快照 |

物理目录保留是因为文件之间的引用、图谱数据和校验脚本使用原路径，且世界设计史中保存的早期源工程有依赖用途。研究入口按功能整合，来源记录各自可追溯；不是把文件复制一份后宣称已消重。世界设计史内部映射详见 [LAYER-MAP](../batches/world-design-history-37/LAYER-MAP.md)。
