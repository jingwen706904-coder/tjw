# 批次

本仓库按**来源批次**保存资料，并通过 [研究总入口](../06-research/README.md) 跨批次浏览。各批次的证据、状态与校验口径各自保留。

| 批次 | 来源 | 规模或状态 | 入口 |
|---|---|---|---|
| `art-deco`（仓库根目录） | 20 篇 Art Deco 研究文献 | 56 张卡 / 111 条陈述 / 19 张示例图 | [逐篇精读](../04-processing/reports/art-deco/README.md) |
| [`book-2012`](book-2012/) | 高兵强等著《装饰艺术运动》（2012） | 105 张卡；第 1 章逐节精读，第 2–5 章及结语为首批种子卡 | [批次说明](book-2012/README.md) |
| `design-history-16` | 16 篇设计史文献 | 125 条对象候选 / 99 条主张候选 / 105 条关系候选 | [逐篇精读](../04-processing/close-reading/design-history-16/README.md) |
| [`world-design-history-37`](world-design-history-37/) | 《世界设计史》I、II 两卷 | 37 章 / 729 小节 / 12,537 条知识元记录；含待审与拒绝记录 | [批次说明](world-design-history-37/BATCH-README.md) |

## Art Deco 的两个批次

- 根目录下的 20 篇文献批次有自己的来源登记、论文记录与核对脚本（`05-scripts/verify_repository.py`），
  其 `03-knowledge/units` 与 `_index.json`、`04-processing/catalog/decisions.json` 一一对应；
  把新来源直接混入会让原有核对失去对象。
- 书批次有 10 份转写文档、105 张卡与 105 份证据表，沿用 01-rules 至 05-scripts 的层级，
  加 06-workflow、07-boundary 两步产出独立成批。
- 两批共用 `kds-15` 类型规则；书批次另存自己的类型适配表（11 类适用），不修改根批次的配置。

## 同一对象对照

| 对象 | 研究文献知识卡 | 书批次知识卡 |
|---|---|---|
| 装饰艺术运动 | [研究文献](../03-knowledge/units/cultures/art-deco-movement.md) | [《装饰艺术运动》](book-2012/03-knowledge/units/cultures/art-deco-movement.md) |
| 1925 年巴黎国际博览会 | [研究文献](../03-knowledge/units/events/paris-1925.md) | [《装饰艺术运动》](book-2012/03-knowledge/units/events/paris-1925.md) |

各卡的陈述和引文沿用对应来源的证据表。[按类型浏览两批卡片](../03-knowledge/README.md)

## 核对

- [论文批次脚本](../05-scripts/verify_repository.py) · [书批次脚本](book-2012/05-scripts/verify_counts.py) · [书批次文件清单](book-2012/04-processing/manifest.json)
- 书批次共 772 个文件。清单记录其中 771 个文件的字节数和 SHA-256，清单自身单独计数。
- [第 1 章关系表](book-2012/04-processing/relations-ch1.json)保留原始的关系端点写法，其中 9 个端点用文字描述。表内的 `brandt-five-panel-screen`、`false-space-and-anti-space`、`oxyacetylene-electroplating` 分别对应[勃兰特装饰屏](book-2012/03-knowledge/units/works/brandt-screen.md)、[假空间／反空间](book-2012/03-knowledge/units/terms/false-space.md)、[氧乙炔熔接与电镀](book-2012/03-knowledge/units/procedures/oxyacetylene-plating.md)三张卡。
