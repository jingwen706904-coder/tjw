# 核对脚本

[生成内容融合索引](build_fusion_index.py)：读取知识图谱快照生成待核对结果；使用方式见[融合说明](../06-research/knowledge-fusion/融合说明.md)。

- [全仓库核对](verify_repository.py)检查 Art Deco 批次的卡片、证据、图像和站内链接。
- [设计史第一步核对](verify_design_history_types.py)复核四套类型注册表及 16 份来源文件。
- [设计史第二步核对](validate_design_history_candidates.py)复核候选、关系线索、图片观测、边界记录和规则来源。
- [候选发现](discover_design_history_candidates.py)重新扫描设计史 Markdown 中的字面候选、关系线索和图片引用。
- [跨体系候选整理](review_design_history_candidates.py)生成筛选候选与边界审查表。
- [设计史第三步适配](adapt_design_history_workflow.py)建立逐篇逐段工作流、信号、提案和阅读队列。
- [设计史第三步核验](validate_design_history_workflow.py)检查源行引用、全篇行覆盖、候选状态和工作流规则锚点。
- [设计史第四步精读索引生成](build_design_history_close_reading_audit.py)按仓库内原始Markdown重建主张、关系、图示证据索引和精读队列；缺少仓库转写时尝试桌面“设计史论文献”目录。

在仓库根目录运行脚本。来源文件需放在本机桌面的“设计史论文献”目录，规则来源需保留在本机“知识库”目录。
